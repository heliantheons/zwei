import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  storage: new Map<string, unknown>(),
  request: vi.fn(),
  env: 'ALIPAY',
  login: vi.fn(),
}));

vi.mock('@tarojs/taro', () => ({
  default: {
    ENV_TYPE: {
      WEAPP: 'WEAPP',
      ALIPAY: 'ALIPAY',
      TT: 'TT',
      WEB: 'WEB',
    },
    getEnv: () => mockState.env,
    getStorageSync: (key: string) => mockState.storage.get(key) ?? '',
    setStorageSync: (key: string, value: unknown) => {
      mockState.storage.set(key, value);
    },
    removeStorageSync: (key: string) => {
      mockState.storage.delete(key);
    },
    request: mockState.request,
    login: mockState.login,
  },
}));

import { fetchProfile, fetchStats, updateProfile, wxLogin } from './user';
import { useAuthStore } from '@/stores/authStore';

describe('services/user (Aegis + Ambrosia alignment)', () => {
  beforeEach(() => {
    mockState.storage.clear();
    mockState.request.mockReset();
    mockState.login.mockReset();
    mockState.env = 'ALIPAY';
    useAuthStore.getState().clearAuth();
  });

  it('exchanges Alipay (almp) login code directly for multi-audience tokens via /token', async () => {
    mockState.login.mockResolvedValue({ code: 'alipay-auth-code-123' });

    let capturedTokenBody: Record<string, unknown> | undefined;

    mockState.request.mockImplementation(
      async (opts: {
        url: string;
        method?: string;
        header?: Record<string, string>;
        data?: unknown;
      }) => {
        if (opts.url.endsWith('/token')) {
          capturedTokenBody = opts.data as Record<string, unknown>;
          return {
            statusCode: 200,
            data: {
              ambrosia: {
                access_token: 'ambrosia-at',
                refresh_token: 'ambrosia-rt',
                token_type: 'Bearer',
                expires_in: 7200,
              },
              iris: {
                access_token: 'iris-at',
                refresh_token: 'iris-rt',
                token_type: 'Bearer',
                expires_in: 7200,
              },
            },
          };
        }

        throw new Error(`Unexpected URL: ${opts.url}`);
      }
    );

    const token = await wxLogin();
    expect(token.access_token).toBe('ambrosia-at');
    expect(mockState.request).toHaveBeenCalledTimes(1);
    expect(capturedTokenBody).toEqual({
      grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
      client_id: 'zwei',
      connection: 'almp',
      code: 'alipay-auth-code-123',
      audiences: {
        ambrosia: { scope: 'openid profile offline_access' },
        iris: { scope: 'openid profile offline_access' },
      },
    });
    expect(useAuthStore.getState().getAccessTokenFor('ambrosia')).toBe(
      'ambrosia-at'
    );
    expect(useAuthStore.getState().getAccessTokenFor('iris')).toBe('iris-at');
  });

  it('fetches and patches user profile via Aegis Iris /profile endpoint', async () => {
    useAuthStore.getState().setAudienceTokens('iris', {
      access_token: 'iris-at',
      refresh_token: 'iris-rt',
      token_type: 'Bearer',
      expires_in: 7200,
    });

    mockState.request.mockImplementation(
      async (opts: {
        url: string;
        method?: string;
        data?: Record<string, unknown>;
      }) => {
        if (opts.method === 'GET' && opts.url.endsWith('/profile')) {
          return {
            statusCode: 200,
            data: {
              id: 'u_001',
              nickname: '择味用户',
              picture: 'https://cdn.example.com/a.png',
              phone: '13800138000',
            },
          };
        }
        if (opts.method === 'PATCH' && opts.url.endsWith('/profile')) {
          expect(opts.data).toEqual({
            nickname: '新昵称',
            picture: 'https://cdn.example.com/b.png',
          });
          return {
            statusCode: 200,
            data: {
              id: 'u_001',
              nickname: '新昵称',
              picture: 'https://cdn.example.com/b.png',
            },
          };
        }
        throw new Error(`Unexpected call: ${opts.method} ${opts.url}`);
      }
    );

    const profile = await fetchProfile();
    expect(profile).toMatchObject({
      openid: 'u_001',
      nickname: '择味用户',
      avatar: 'https://cdn.example.com/a.png',
      phone: '13800138000',
    });

    const updated = await updateProfile({
      nickname: '新昵称',
      avatar: 'https://cdn.example.com/b.png',
    });
    expect(updated).toMatchObject({
      openid: 'u_001',
      nickname: '新昵称',
      avatar: 'https://cdn.example.com/b.png',
    });
  });

  it('aggregates favorites and history totals from Ambrosia list endpoints', async () => {
    useAuthStore.getState().setAudienceTokens('ambrosia', {
      access_token: 'ambrosia-at',
      refresh_token: 'ambrosia-rt',
      token_type: 'Bearer',
      expires_in: 7200,
    });

    mockState.request.mockImplementation(async (opts: { url: string }) => {
      if (opts.url.includes('/user/favorites')) {
        return { statusCode: 200, data: { items: [], total: 12 } };
      }
      if (opts.url.includes('/user/history')) {
        return { statusCode: 200, data: { items: [], total: 34 } };
      }
      throw new Error(`Unexpected URL: ${opts.url}`);
    });

    const stats = await fetchStats();
    expect(stats).toEqual({ favorites: 12, history: 34 });
  });
});
