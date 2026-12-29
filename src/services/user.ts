/**
 * 用户与认证服务（Aegis OAuth 2.1 + PKCE 与 Iris 资料端点）
 *
 * 认证协议：
 * 1. POST {AEGIS_API_URL}/authorize (PKCE S256 + multi-audience: ambrosia, iris) → 获取 auth-session
 * 2. POST {AEGIS_API_URL}/login ({ connection: wxmp | almp | ttmp, proof: platformCode }) → 获取授权码
 * 3. POST {AEGIS_API_URL}/token (grant_type=authorization_code + code_verifier) → 换取双 audience Token
 *
 * 用户资料：
 * - GET    {AEGIS_API_URL}/profile (Iris Bearer Token)
 * - PATCH  {AEGIS_API_URL}/profile (Iris Bearer Token，仅非敏感基础资料)
 * - POST   {AEGIS_API_URL}/challenge (type=mfa:verify) → PUT {AEGIS_API_URL}/phone (X-Challenge-Token)
 * - DELETE {AEGIS_API_URL}/phone (Iris Bearer Token)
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

function getHeaderIgnoreCase(
  headers: Record<string, unknown> | undefined,
  name: string
): string | null {
  if (!headers) return null;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      if (Array.isArray(value)) {
        return value.map(String).join('; ');
      }
      if (typeof value === 'string' && value.length > 0) {
        return value;
      }
    }
  }
  return null;
}

function extractSessionCookie(
  response: {
    header?: Record<string, unknown>;
    cookies?: string[];
  },
  cookieName = 'auth-session'
): string | null {
  const candidates: string[] = [];
  if (Array.isArray(response.cookies)) {
    candidates.push(...response.cookies);
  }
  const setCookieHeader = getHeaderIgnoreCase(response.header, 'set-cookie');
  if (setCookieHeader) {
    candidates.push(setCookieHeader);
  }

  const matcher = new RegExp(`(?:^|[,;\\s])${cookieName}=([^;\\s,]+)`);
  for (const raw of candidates) {
    const match = matcher.exec(raw);
    if (match?.[1]) {
      return `${cookieName}=${match[1]}`;
    }
  }
  return null;
}

function parseQueryParam(url: string, key: string): string | null {
  const queryIndex = url.indexOf('?');
  if (queryIndex < 0) return null;
  const hashIndex = url.indexOf('#', queryIndex);
  const query =
    hashIndex >= 0
      ? url.slice(queryIndex + 1, hashIndex)
      : url.slice(queryIndex + 1);
  for (const pair of query.split('&')) {
    const eqIndex = pair.indexOf('=');
    const rawKey = eqIndex >= 0 ? pair.slice(0, eqIndex) : pair;
    if (decodeURIComponent(rawKey) === key) {
      const rawVal = eqIndex >= 0 ? pair.slice(eqIndex + 1) : '';
      return decodeURIComponent(rawVal.replace(/\+/g, ' '));
    }
  }
  return null;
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

  // Step 1: 创建 Aegis 认证会话（申请 ambrosia + iris 双 audience）
  const authorizeRes = await Taro.request({
    url: aegisUrl('/authorize'),
    method: 'POST',
    header: { 'Content-Type': 'application/json' },
    data: {
      response_type: 'code',
      client_id: apiConfig.AEGIS_CLIENT_ID,
      redirect_uri: apiConfig.AEGIS_REDIRECT_URI,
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

  if (authorizeRes.statusCode !== 300) {
    throw new Error(
      extractErrorDescription(
        authorizeRes.data,
        `创建认证会话失败 (${authorizeRes.statusCode})`
      )
    );
  }

  const sessionCookie = extractSessionCookie(
    authorizeRes as { header?: Record<string, unknown>; cookies?: string[] }
  );
  if (!sessionCookie) {
    throw new Error('认证会话 Cookie 缺失，请检查 Aegis 会话配置');
  }

  // Step 2: 提交小程序平台凭证（wxmp / almp / ttmp）换取 Aegis 授权码
  const loginRes = await Taro.request({
    url: aegisUrl('/login'),
    method: 'POST',
    header: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
    },
    data: {
      connection,
      proof: platformCode,
    },
    timeout: apiConfig.API_TIMEOUT,
    enableCookie: true,
  });

  if (loginRes.statusCode !== 300) {
    throw new Error(
      extractErrorDescription(
        loginRes.data,
        `平台身份验证失败 (${loginRes.statusCode})`
      )
    );
  }

  const location = getHeaderIgnoreCase(
    loginRes.header as Record<string, unknown> | undefined,
    'location'
  );
  if (!location) {
    throw new Error('登录未返回授权回调地址');
  }

  const authCode = parseQueryParam(location, 'code');
  const returnedState = parseQueryParam(location, 'state');
  if (!authCode) {
    const authErr =
      parseQueryParam(location, 'error_description') ||
      parseQueryParam(location, 'error');
    throw new Error(authErr || '未获取到 Aegis 授权码');
  }
  if (returnedState !== state) {
    throw new Error('登录状态校验失败，请重试');
  }

  // Step 3: 用授权码 + PKCE code_verifier 换取双 audience Token
  const formBody = [
    'grant_type=authorization_code',
    `code=${encodeURIComponent(authCode)}`,
    `redirect_uri=${encodeURIComponent(apiConfig.AEGIS_REDIRECT_URI)}`,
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
 * 通过 Aegis Challenge Exchange（wxmp / ttmp / almp）换取一次性 challenge_token，
 * 再携带 X-Challenge-Token 调用 PUT /phone 绑定手机号。
 */
export async function bindPhone(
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
      expires_in?: number;
    }>('/challenge', {
      service: 'aegis',
      method: 'POST',
      skipAuth: true,
      data: {
        client_id: apiConfig.AEGIS_CLIENT_ID,
        audience: apiConfig.AEGIS_IRIS_AUDIENCE,
        type: 'mfa:verify',
        channel_type: idp,
        channel: phoneCode,
      },
    });

    if (!challengeRes?.challenge_token) {
      throw new Error('未获取到手机号验证凭证，请重试');
    }

    const profile = await request<AegisProfileResponse>('/phone', {
      service: 'aegis',
      method: 'PUT',
      headers: {
        'X-Challenge-Token': challengeRes.challenge_token,
      },
    });
    const store = useAuthStore.getState();
    const mapped = mapAegisProfile(profile, store.userInfo);
    store.setUserInfo(mapped);
    return mapped;
  } catch (error) {
    console.error('[User] 绑定手机号失败:', error);
    throw error;
  }
}

/**
 * 解绑当前用户的手机号（DELETE /phone）
 */
export async function unbindPhone(): Promise<UserInfo | null> {
  const validToken = await ensureValidToken('iris');
  if (!validToken) {
    return null;
  }

  try {
    const profile = await request<AegisProfileResponse>('/phone', {
      service: 'aegis',
      method: 'DELETE',
    });
    const store = useAuthStore.getState();
    const mapped = mapAegisProfile(profile, store.userInfo);
    store.setUserInfo(mapped);
    return mapped;
  } catch (error) {
    console.error('[User] 解绑手机号失败:', error);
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
