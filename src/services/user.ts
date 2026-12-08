/**
 * 用户与认证服务（Aegis OAuth 2.1 + PKCE 与 Iris 资料端点）
 *
 * 认证协议：
 * 1. POST {AEGIS_API_URL}/idps/{wxmp|almp|ttmp} (PKCE S256 + multi-audience: ambrosia, iris) → 获取标准授权码
 * 2. POST {AEGIS_API_URL}/token (grant_type=authorization_code + code_verifier) → 换取双 audience Token
 *
 * 用户资料：
 * - GET   {AEGIS_API_URL}/profile (Iris Bearer Token)
 * - PATCH {AEGIS_API_URL}/profile (Iris Bearer Token)
 */
import Taro from '@tarojs/taro';
import request, { refreshAccessTokenSingleFlight } from './api';
import { getFavorites } from './favorite';
import { getViewHistory } from './history';
import {
  generateCodeChallengeS256,
  generateCodeVerifier,
  generateState,
} from './pkce';
import apiConfig from '../config/api.config';
import {
  useAuthStore,
  type TokenAudience,
  type TokenPayload,
  type UserInfo,
} from '../stores/authStore';
import {
  getAlipayUserProfile,
  getPlatformIdP,
  getPlatformLoginCode,
  getTTUserProfile,
  type PlatformIdP,
  type PlatformUserProfile,
} from '../platform';

export type { UserInfo };
export type TokenResponse = TokenPayload;

interface AegisProfileResponse {
  id: string;
  nickname?: string;
  picture?: string;
  email?: string;
  email_verified?: boolean;
  phone?: string;
}

type AegisMultiAudienceTokenResponse = Record<string, TokenPayload>;

interface AegisIDPExchangeResponse {
  code: string;
  state?: string;
}

function mapAegisProfile(
  profile: AegisProfileResponse,
  existing?: UserInfo | null
): UserInfo {
  return {
    openid: profile.id,
    nickname: profile.nickname,
    avatar: profile.picture,
    email: profile.email,
    email_verified: profile.email_verified,
    phone: profile.phone,
    gender: existing?.gender,
  };
}

function extractErrorDescription(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (
      typeof record.error_description === 'string' &&
      record.error_description
    ) {
      return record.error_description;
    }
    if (typeof record.message === 'string' && record.message) {
      return record.message;
    }
    if (typeof record.error === 'string' && record.error) {
      return record.error;
    }
  }
  return fallback;
}

function aegisUrl(path: string): string {
  const base = apiConfig.AEGIS_API_URL.replace(/\/$/, '');
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalized}`;
}

export async function ensureValidToken(
  audience: TokenAudience = 'ambrosia'
): Promise<string | null> {
  const store = useAuthStore.getState();
  const token = store.getAccessTokenFor(audience);
  if (!token) return null;

  if (store.isTokenExpiringSoon(audience)) {
    const ok = await refreshAccessTokenSingleFlight(audience);
    if (!ok) {
      if (audience === 'ambrosia') {
        store.clearAuth();
      }
      return null;
    }
    return useAuthStore.getState().getAccessTokenFor(audience);
  }

  return token;
}

export function getCurrentPlatformIdP(): PlatformIdP {
  return getPlatformIdP();
}

export function getUserProfileForTT(): Promise<PlatformUserProfile | null> {
  return getTTUserProfile();
}

export function getUserProfileForAlipay(): Promise<PlatformUserProfile | null> {
  return getAlipayUserProfile();
}

/**
 * 跨平台静默登录（微信 wxmp / 支付宝 almp / 抖音 ttmp）
 * 严格遵循 Aegis OAuth 2.1 + PKCE（S256）多 audience 协议
 */
export async function wxLogin(): Promise<TokenResponse> {
  const platformCode = await getPlatformLoginCode();
  const connection = getCurrentPlatformIdP();
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallengeS256(codeVerifier);
  const state = generateState();

  const ambrosiaAud = apiConfig.AEGIS_AMBROSIA_AUDIENCE;
  const irisAud = apiConfig.AEGIS_IRIS_AUDIENCE;

  // Step 1: 通过无状态 IDP 交换接口用小程序平台凭证换取标准 Aegis 授权码（申请 ambrosia + iris 双 audience）
  const exchangeRes = await Taro.request({
    url: aegisUrl(`/idps/${encodeURIComponent(connection)}`),
    method: 'POST',
    header: { 'Content-Type': 'application/json' },
    data: {
      client_id: apiConfig.AEGIS_CLIENT_ID,
      proof: platformCode,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      state,
      audiences: {
        [ambrosiaAud]: { scope: 'openid profile offline_access' },
        [irisAud]: { scope: 'openid profile offline_access' },
      },
    },
    timeout: apiConfig.API_TIMEOUT,
  });

  if (exchangeRes.statusCode < 200 || exchangeRes.statusCode >= 300) {
    throw new Error(
      extractErrorDescription(
        exchangeRes.data,
        `平台身份验证失败 (${exchangeRes.statusCode})`
      )
    );
  }

  const exchangeData = exchangeRes.data as AegisIDPExchangeResponse | undefined;
  const authCode = exchangeData?.code?.trim();
  if (!authCode) {
    throw new Error('未获取到 Aegis 授权码');
  }
  if (exchangeData?.state !== state) {
    throw new Error('登录状态校验失败，请重试');
  }

  // Step 2: 用标准授权码 + PKCE code_verifier 换取双 audience Token
  const formBody = [
    'grant_type=authorization_code',
    `code=${encodeURIComponent(authCode)}`,
    `client_id=${encodeURIComponent(apiConfig.AEGIS_CLIENT_ID)}`,
    `code_verifier=${encodeURIComponent(codeVerifier)}`,
  ].join('&');

  const tokenRes = await Taro.request({
    url: aegisUrl('/token'),
    method: 'POST',
    header: { 'Content-Type': 'application/x-www-form-urlencoded' },
    data: formBody,
    timeout: apiConfig.API_TIMEOUT,
  });

  if (tokenRes.statusCode < 200 || tokenRes.statusCode >= 300) {
    throw new Error(
      extractErrorDescription(
        tokenRes.data,
        `换取 Token 失败 (${tokenRes.statusCode})`
      )
    );
  }

  const data = tokenRes.data as AegisMultiAudienceTokenResponse;
  const ambrosiaToken = data?.[ambrosiaAud];
  const irisToken = data?.[irisAud];
  if (!ambrosiaToken?.access_token || !irisToken?.access_token) {
    throw new Error('Token 响应缺少 ambrosia 或 iris 访问凭证');
  }

  const authStore = useAuthStore.getState();
  authStore.setAudienceTokens('ambrosia', ambrosiaToken);
  authStore.setAudienceTokens('iris', irisToken);

  return ambrosiaToken;
}

export function logout(): void {
  useAuthStore.getState().clearAuth();
}

export function isLoggedIn(): boolean {
  return useAuthStore.getState().isAuthenticated();
}

export async function fetchProfile(): Promise<UserInfo | null> {
  const validToken = await ensureValidToken('iris');
  if (!validToken) {
    return null;
  }

  try {
    const profile = await request<AegisProfileResponse>('/profile', {
      service: 'aegis',
    });
    const store = useAuthStore.getState();
    const mapped = mapAegisProfile(profile, store.userInfo);
    store.setUserInfo(mapped);
    return mapped;
  } catch (error) {
    console.error('[User] 获取 profile 失败:', error);
    return null;
  }
}

export async function updateProfile(data: {
  nickname?: string;
  avatar?: string;
  gender?: 0 | 1 | 2;
}): Promise<UserInfo | null> {
  const validToken = await ensureValidToken('iris');
  if (!validToken) {
    return null;
  }

  const payload: Record<string, string> = {};
  if (data.nickname !== undefined) payload.nickname = data.nickname;
  if (data.avatar !== undefined) payload.picture = data.avatar;

  const store = useAuthStore.getState();
  if (Object.keys(payload).length === 0) {
    if (!store.userInfo) return null;
    const updated: UserInfo = { ...store.userInfo, gender: data.gender };
    store.setUserInfo(updated);
    return updated;
  }

  try {
    const profile = await request<AegisProfileResponse>('/profile', {
      service: 'aegis',
      method: 'PATCH',
      data: payload,
    });
    const mapped = mapAegisProfile(profile, {
      ...store.userInfo,
      openid: profile.id,
      gender: data.gender ?? store.userInfo?.gender,
    });
    store.setUserInfo(mapped);
    return mapped;
  } catch (error) {
    console.error('[User] 更新 profile 失败:', error);
    throw error;
  }
}

/**
 * 通过 Aegis Challenge Exchange（wxmp / almp）交换手机号并更新用户资料
 */
export async function updateIdpProfile(
  idp: PlatformIdP | string,
  phoneCode: string
): Promise<UserInfo | null> {
  const validToken = await ensureValidToken('iris');
  if (!validToken) {
    return null;
  }

  try {
    const challengeRes = await request<{
      challenge_token?: string;
      phone?: string;
    }>('/challenge', {
      service: 'aegis',
      method: 'POST',
      data: {
        client_id: apiConfig.AEGIS_CLIENT_ID,
        audience: apiConfig.AEGIS_IRIS_AUDIENCE,
        type: 'bind_phone',
        channel_type: idp,
        channel: phoneCode,
      },
    });

    if (challengeRes.phone) {
      const profile = await request<AegisProfileResponse>('/profile', {
        service: 'aegis',
        method: 'PATCH',
        data: { phone: challengeRes.phone },
      });
      const store = useAuthStore.getState();
      const mapped = mapAegisProfile(profile, store.userInfo);
      store.setUserInfo(mapped);
      return mapped;
    }

    return await fetchProfile();
  } catch (error) {
    console.error('[User] 绑定手机号失败:', error);
    throw error;
  }
}

export interface StatsResponse {
  favorites: number;
  history: number;
}

export async function fetchStats(): Promise<StatsResponse | null> {
  const validToken = await ensureValidToken('ambrosia');
  if (!validToken) {
    return null;
  }

  try {
    const [favoritesRes, historyRes] = await Promise.all([
      getFavorites({ limit: 1, offset: 0 }),
      getViewHistory({ limit: 1, offset: 0 }),
    ]);
    return {
      favorites: favoritesRes.total,
      history: historyRes.total,
    };
  } catch (error) {
    console.error('[User] 获取统计数据失败:', error);
    return null;
  }
}
