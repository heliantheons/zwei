/**
 * 用户与认证服务
 *
 * Token 机制：
 * - access_token: 2小时有效，用于 API 认证
 * - refresh_token: 7天有效，用于刷新 access_token
 */
import Taro from '@tarojs/taro';
import request, { refreshAccessTokenSingleFlight } from './api';
import apiConfig from '../config/api.config';
import {
  useAuthStore,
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

interface TokenRequestParams {
  grant_type: 'authorization_code' | 'refresh_token';
  code?: string;
  refresh_token?: string;
  nickname?: string;
  avatar?: string;
}

async function requestToken(
  params: TokenRequestParams
): Promise<TokenResponse> {
  const parts: string[] = [
    `grant_type=${encodeURIComponent(params.grant_type)}`,
  ];
  if (params.code) parts.push(`code=${encodeURIComponent(params.code)}`);
  if (params.refresh_token) {
    parts.push(`refresh_token=${encodeURIComponent(params.refresh_token)}`);
  }
  if (params.nickname) {
    parts.push(`nickname=${encodeURIComponent(params.nickname)}`);
  }
  if (params.avatar) {
    parts.push(`avatar=${encodeURIComponent(params.avatar)}`);
  }

  const response = await Taro.request({
    url: `${apiConfig.API_BASE_URL.replace(/\/$/, '')}/token`,
    method: 'POST',
    header: { 'Content-Type': 'application/x-www-form-urlencoded' },
    data: parts.join('&'),
    timeout: apiConfig.API_TIMEOUT,
  });

  if (response.statusCode >= 200 && response.statusCode < 300) {
    return response.data as TokenResponse;
  }

  const error = response.data as
    { error?: string; error_description?: string } | undefined;
  throw new Error(error?.error_description || error?.error || '请求失败');
}

export function getAccessToken(): string | null {
  return useAuthStore.getState().accessToken;
}

export function getRefreshToken(): string | null {
  return useAuthStore.getState().refreshToken;
}

export function saveTokens(tokens: TokenResponse): void {
  useAuthStore.getState().setTokens(tokens);
}

export function clearAll(): void {
  useAuthStore.getState().clearAuth();
}

export function getUserInfo(): UserInfo | null {
  return useAuthStore.getState().userInfo;
}

export function saveUserInfo(info: UserInfo): void {
  useAuthStore.getState().setUserInfo(info);
}

export function isTokenExpiringSoon(): boolean {
  return useAuthStore.getState().isTokenExpiringSoon();
}

export async function refreshToken(): Promise<TokenResponse | null> {
  const ok = await refreshAccessTokenSingleFlight();
  if (!ok) {
    clearAll();
    return null;
  }
  const state = useAuthStore.getState();
  if (!state.accessToken || !state.refreshToken) {
    return null;
  }
  return {
    access_token: state.accessToken,
    refresh_token: state.refreshToken,
    token_type: 'Bearer',
    expires_in: 7200,
  };
}

export async function ensureValidToken(): Promise<string | null> {
  const token = getAccessToken();
  if (!token) return null;

  if (isTokenExpiringSoon()) {
    const result = await refreshToken();
    return result?.access_token || null;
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
 * 跨平台静默登录（自动识别微信 / 支付宝 / 抖音）
 * code 格式：idp:actual_code，如 wechat:mp:xxx, tt:mp:xxx, alipay:mp:xxx
 */
export async function wxLogin(): Promise<TokenResponse> {
  const code = await getPlatformLoginCode();
  const idp = getCurrentPlatformIdP();
  const response = await requestToken({
    grant_type: 'authorization_code',
    code: `${idp}:${code}`,
  });

  saveTokens(response);
  return response;
}

export function logout(): void {
  clearAll();
}

export function isLoggedIn(): boolean {
  return useAuthStore.getState().isAuthenticated();
}

export async function fetchProfile(): Promise<UserInfo | null> {
  const validToken = await ensureValidToken();
  if (!validToken) {
    return null;
  }

  try {
    const profile = await request<UserInfo>('/user/profile');
    saveUserInfo(profile);
    return profile;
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
  const validToken = await ensureValidToken();
  if (!validToken) {
    return null;
  }

  try {
    const profile = await request<UserInfo>('/user/profile', {
      method: 'PUT',
      data,
    });
    saveUserInfo(profile);
    return profile;
  } catch (error) {
    console.error('[User] 更新 profile 失败:', error);
    throw error;
  }
}

export async function updateIdpProfile(
  idp: string,
  phoneCode: string
): Promise<UserInfo | null> {
  const validToken = await ensureValidToken();
  if (!validToken) {
    return null;
  }

  try {
    const profile = await request<UserInfo>(`/${idp}/profile`, {
      method: 'POST',
      data: { phone_code: phoneCode },
    });
    saveUserInfo(profile);
    return profile;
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
  const validToken = await ensureValidToken();
  if (!validToken) {
    return null;
  }

  try {
    return await request<StatsResponse>('/stats');
  } catch (error) {
    console.error('[User] 获取统计数据失败:', error);
    return null;
  }
}
