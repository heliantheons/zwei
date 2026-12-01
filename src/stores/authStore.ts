import { create } from 'zustand';
import { getStorageItem, removeStorageItem, setStorageItem } from './storage';

export const AMBROSIA_ACCESS_TOKEN_KEY = 'ambrosia_access_token';
export const AMBROSIA_REFRESH_TOKEN_KEY = 'ambrosia_refresh_token';
export const AMBROSIA_TOKEN_EXPIRES_AT_KEY = 'ambrosia_token_expires_at';
export const IRIS_ACCESS_TOKEN_KEY = 'iris_access_token';
export const IRIS_REFRESH_TOKEN_KEY = 'iris_refresh_token';
export const IRIS_TOKEN_EXPIRES_AT_KEY = 'iris_token_expires_at';
export const USER_INFO_KEY = 'user_info';

export type TokenAudience = 'ambrosia' | 'iris';

export interface UserInfo {
  openid: string;
  nickname?: string;
  avatar?: string;
  phone?: string;
  email?: string;
  email_verified?: boolean;
  gender?: 0 | 1 | 2;
}

export interface TokenPayload {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in: number;
  scope?: string;
  id_token?: string;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  expiresAt: number | null;
  irisAccessToken: string | null;
  irisRefreshToken: string | null;
  irisExpiresAt: number | null;
  userInfo: UserInfo | null;
  hydrated: boolean;
  hydrate: () => void;
  setAudienceTokens: (audience: TokenAudience, tokens: TokenPayload) => void;
  getAccessTokenFor: (audience: TokenAudience) => string | null;
  getRefreshTokenFor: (audience: TokenAudience) => string | null;
  setUserInfo: (info: UserInfo | null) => void;
  clearAuth: () => void;
  isAuthenticated: () => boolean;
  isTokenExpiringSoon: (audience: TokenAudience) => boolean;
}

function readInitialAuth() {
  return {
    accessToken: getStorageItem<string>(AMBROSIA_ACCESS_TOKEN_KEY),
    refreshToken: getStorageItem<string>(AMBROSIA_REFRESH_TOKEN_KEY),
    expiresAt: getStorageItem<number>(AMBROSIA_TOKEN_EXPIRES_AT_KEY),
    irisAccessToken: getStorageItem<string>(IRIS_ACCESS_TOKEN_KEY),
    irisRefreshToken: getStorageItem<string>(IRIS_REFRESH_TOKEN_KEY),
    irisExpiresAt: getStorageItem<number>(IRIS_TOKEN_EXPIRES_AT_KEY),
    userInfo: getStorageItem<UserInfo>(USER_INFO_KEY),
  };
}

function computeExpiresAt(expiresIn: number): number {
  // 提前 5 分钟触发刷新，避免临界点失效
  return Date.now() + Math.max(expiresIn - 300, 0) * 1000;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  ...readInitialAuth(),
  hydrated: true,

  hydrate: () => {
    set({ ...readInitialAuth(), hydrated: true });
  },

  setAudienceTokens: (audience: TokenAudience, tokens: TokenPayload) => {
    const expiresAt = computeExpiresAt(tokens.expires_in);
    if (audience === 'iris') {
      const nextRefresh = tokens.refresh_token ?? get().irisRefreshToken;
      setStorageItem(IRIS_ACCESS_TOKEN_KEY, tokens.access_token);
      if (nextRefresh) {
        setStorageItem(IRIS_REFRESH_TOKEN_KEY, nextRefresh);
      }
      setStorageItem(IRIS_TOKEN_EXPIRES_AT_KEY, expiresAt);
      set({
        irisAccessToken: tokens.access_token,
        irisRefreshToken: nextRefresh,
        irisExpiresAt: expiresAt,
      });
      return;
    }

    const nextRefresh = tokens.refresh_token ?? get().refreshToken;
    setStorageItem(AMBROSIA_ACCESS_TOKEN_KEY, tokens.access_token);
    if (nextRefresh) {
      setStorageItem(AMBROSIA_REFRESH_TOKEN_KEY, nextRefresh);
    }
    setStorageItem(AMBROSIA_TOKEN_EXPIRES_AT_KEY, expiresAt);
    set({
      accessToken: tokens.access_token,
      refreshToken: nextRefresh,
      expiresAt,
    });
  },

  getAccessTokenFor: (audience: TokenAudience) => {
    const state = get();
    if (audience === 'iris') {
      return (
        state.irisAccessToken || getStorageItem<string>(IRIS_ACCESS_TOKEN_KEY)
      );
    }
    return (
      state.accessToken || getStorageItem<string>(AMBROSIA_ACCESS_TOKEN_KEY)
    );
  },

  getRefreshTokenFor: (audience: TokenAudience) => {
    const state = get();
    if (audience === 'iris') {
      return (
        state.irisRefreshToken || getStorageItem<string>(IRIS_REFRESH_TOKEN_KEY)
      );
    }
    return (
      state.refreshToken || getStorageItem<string>(AMBROSIA_REFRESH_TOKEN_KEY)
    );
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
    removeStorageItem(AMBROSIA_ACCESS_TOKEN_KEY);
    removeStorageItem(AMBROSIA_REFRESH_TOKEN_KEY);
    removeStorageItem(AMBROSIA_TOKEN_EXPIRES_AT_KEY);
    removeStorageItem(IRIS_ACCESS_TOKEN_KEY);
    removeStorageItem(IRIS_REFRESH_TOKEN_KEY);
    removeStorageItem(IRIS_TOKEN_EXPIRES_AT_KEY);
    removeStorageItem(USER_INFO_KEY);
    set({
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
      irisAccessToken: null,
      irisRefreshToken: null,
      irisExpiresAt: null,
      userInfo: null,
    });
  },

  isAuthenticated: () => {
    const token =
      get().accessToken || getStorageItem<string>(AMBROSIA_ACCESS_TOKEN_KEY);
    return Boolean(token);
  },

  isTokenExpiringSoon: (audience: TokenAudience) => {
    const expiresAt =
      audience === 'iris'
        ? (get().irisExpiresAt ??
          getStorageItem<number>(IRIS_TOKEN_EXPIRES_AT_KEY))
        : (get().expiresAt ??
          getStorageItem<number>(AMBROSIA_TOKEN_EXPIRES_AT_KEY));
    if (!expiresAt) return true;
    return Date.now() >= expiresAt;
  },
}));
