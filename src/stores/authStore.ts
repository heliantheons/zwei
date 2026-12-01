import { create } from 'zustand';
import { getStorageItem, removeStorageItem, setStorageItem } from './storage';

export const ACCESS_TOKEN_KEY = 'access_token';
export const REFRESH_TOKEN_KEY = 'refresh_token';
export const TOKEN_EXPIRES_AT_KEY = 'token_expires_at';
export const USER_INFO_KEY = 'user_info';

export interface UserInfo {
  openid: string;
  nickname?: string;
  avatar?: string;
  phone?: string;
  gender?: 0 | 1 | 2;
}

export interface TokenPayload {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  userInfo: UserInfo | null;
  hydrated: boolean;
  hydrate: () => void;
  setTokens: (tokens: TokenPayload) => void;
  setUserInfo: (info: UserInfo | null) => void;
  clearAuth: () => void;
  isAuthenticated: () => boolean;
  isTokenExpiringSoon: () => boolean;
}

function readInitialAuth() {
  return {
    accessToken: getStorageItem<string>(ACCESS_TOKEN_KEY),
    refreshToken: getStorageItem<string>(REFRESH_TOKEN_KEY),
    expiresAt: getStorageItem<number>(TOKEN_EXPIRES_AT_KEY),
    userInfo: getStorageItem<UserInfo>(USER_INFO_KEY),
  };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  ...readInitialAuth(),
  hydrated: true,

  hydrate: () => {
    set({ ...readInitialAuth(), hydrated: true });
  },

  setTokens: (tokens: TokenPayload) => {
    // 提前 5 分钟触发刷新，避免临界点失效
    const expiresAt = Date.now() + Math.max(tokens.expires_in - 300, 0) * 1000;
    setStorageItem(ACCESS_TOKEN_KEY, tokens.access_token);
    setStorageItem(REFRESH_TOKEN_KEY, tokens.refresh_token);
    setStorageItem(TOKEN_EXPIRES_AT_KEY, expiresAt);
    set({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt,
    });
  },

  setUserInfo: (info: UserInfo | null) => {
    if (info) {
      setStorageItem(USER_INFO_KEY, info);
    } else {
      removeStorageItem(USER_INFO_KEY);
    }
    set({ userInfo: info });
  },

  clearAuth: () => {
    removeStorageItem(ACCESS_TOKEN_KEY);
    removeStorageItem(REFRESH_TOKEN_KEY);
    removeStorageItem(TOKEN_EXPIRES_AT_KEY);
    removeStorageItem(USER_INFO_KEY);
    set({
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
      userInfo: null,
    });
  },

  isAuthenticated: () => {
    const token = get().accessToken || getStorageItem<string>(ACCESS_TOKEN_KEY);
    return Boolean(token);
  },

  isTokenExpiringSoon: () => {
    const expiresAt =
      get().expiresAt ?? getStorageItem<number>(TOKEN_EXPIRES_AT_KEY);
    if (!expiresAt) return true;
    return Date.now() >= expiresAt;
  },
}));
