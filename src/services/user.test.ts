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

import {
  bindPhone,
  fetchProfile,
  fetchStats,
  unbindPhone,
  updateProfile,
  wxLogin,
} from './user';
import { useAuthStore } from '@/stores/authStore';

describe('services/user (Aegis + Ambrosia alignment)', () => {
  beforeEach(() => {
    mockState.storage.clear();
    mockState.request.mockReset();
    mockState.login.mockReset();
    mockState.env = 'ALIPAY';
    useAuthStore.getState().clearAuth();
  });

  it('executes Aegis OAuth 2.1 + PKCE multi-audience login for Alipay (almp)', async () => {
    mockState.login.mockResolvedValue({ code: 'alipay-auth-code-123' });

    let capturedState = '';
    let capturedLoginBody: Record<string, unknown> | undefined;
    let capturedCookie = '';
    let capturedEnableCookie: boolean | undefined;

    mockState.request.mockImplementation(
      async (opts: {
        url: string;
        method?: string;
        header?: Record<string, string>;
        data?: unknown;
        enableCookie?: boolean;
      }) => {
        if (opts.url.endsWith('/authorize')) {
          const body = opts.data as Record<string, unknown>;
          capturedState = String(body.state || '');
          expect(body.code_challenge_method).toBe('S256');
          expect(body.audiences).toHaveProperty('ambrosia');
          expect(body.audiences).toHaveProperty('iris');
          return {
            statusCode: 300,
            header: {
              'Set-Cookie': 'auth-session=sess-xyz; Path=/; HttpOnly; Secure',
              Location: 'https://aegis.heliannuuthus.com/login',
            },
            data: '',
          };
        }

        if (opts.url.endsWith('/login')) {
          capturedLoginBody = opts.data as Record<string, unknown>;
          capturedCookie = opts.header?.Cookie || '';
          capturedEnableCookie = opts.enableCookie;
          return {
            statusCode: 300,
            header: {
              Location: `https://zwei.heliannuuthus.com/auth/callback?code=aegis-code-999&state=${capturedState}`,
            },
            data: '',
          };
        }

        if (opts.url.endsWith('/token')) {
          const form = String(opts.data || '');
          expect(form).toContain('grant_type=authorization_code');
          expect(form).toContain('code=aegis-code-999');
          expect(form).toContain('code_verifier=');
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
    expect(capturedCookie).toBe('auth-session=sess-xyz');
    expect(capturedEnableCookie).toBe(true);
    expect(capturedLoginBody).toEqual({
      connection: 'almp',
      proof: 'alipay-auth-code-123',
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

  it('binds phone by exchanging code for challenge_token then calling PUT /phone', async () => {
    useAuthStore.getState().setAudienceTokens('iris', {
      access_token: 'iris-at',
      refresh_token: 'iris-rt',
      token_type: 'Bearer',
      expires_in: 7200,
    });

    const calls: Array<{
      url: string;
      method?: string;
      header?: Record<string, string>;
      data?: unknown;
    }> = [];

    mockState.request.mockImplementation(
      async (opts: {
        url: string;
        method?: string;
        header?: Record<string, string>;
        data?: unknown;
      }) => {
        calls.push(opts);
        if (opts.method === 'POST' && opts.url.endsWith('/challenge')) {
          expect(opts.header?.Authorization).toBe('Bearer iris-at');
          expect(opts.data).toMatchObject({
            audience: 'iris',
            type: 'mfa:verify',
            channel_type: 'wxmp',
            channel: 'wx-phone-code-123',
          });
          return {
            statusCode: 200,
            data: {
              challenge_token: 'v4.public.bind-phone-token',
              expires_in: 300,
            },
          };
        }
        if (opts.method === 'PUT' && opts.url.endsWith('/phone')) {
          expect(opts.header?.Authorization).toBe('Bearer iris-at');
          expect(opts.header?.['X-Challenge-Token']).toBe(
            'v4.public.bind-phone-token'
          );
          expect(opts.data).toBeUndefined();
          return {
            statusCode: 200,
            data: {
              id: 'u_001',
              nickname: '择味用户',
              phone: '13800138000',
            },
          };
        }
        throw new Error(`Unexpected call: ${opts.method} ${opts.url}`);
      }
    );

    const updated = await bindPhone('wxmp', 'wx-phone-code-123');
    expect(updated).toMatchObject({
      openid: 'u_001',
      phone: '13800138000',
    });
    expect(useAuthStore.getState().userInfo?.phone).toBe('13800138000');
    expect(calls).toHaveLength(2);
  });

  it('throws when challenge exchange omits challenge_token', async () => {
    useAuthStore.getState().setAudienceTokens('iris', {
      access_token: 'iris-at',
      refresh_token: 'iris-rt',
      token_type: 'Bearer',
      expires_in: 7200,
    });

    mockState.request.mockResolvedValueOnce({
      statusCode: 200,
      data: {},
    });

    await expect(bindPhone('wxmp', 'bad-code')).rejects.toThrow(
      '未获取到手机号验证凭证'
    );
  });

  it('unbinds phone via DELETE /phone', async () => {
    useAuthStore.getState().setAudienceTokens('iris', {
      access_token: 'iris-at',
      refresh_token: 'iris-rt',
      token_type: 'Bearer',
      expires_in: 7200,
    });
    useAuthStore.getState().setUserInfo({
      openid: 'u_001',
      nickname: '择味用户',
      phone: '13800138000',
    });

    mockState.request.mockImplementation(
      async (opts: {
        url: string;
        method?: string;
        header?: Record<string, string>;
      }) => {
        if (opts.method === 'DELETE' && opts.url.endsWith('/phone')) {
          expect(opts.header?.Authorization).toBe('Bearer iris-at');
          return {
            statusCode: 200,
            data: {
              id: 'u_001',
              nickname: '择味用户',
            },
          };
        }
        throw new Error(`Unexpected call: ${opts.method} ${opts.url}`);
      }
    );

    const updated = await unbindPhone();
    expect(updated).toMatchObject({ openid: 'u_001', phone: undefined });
    expect(useAuthStore.getState().userInfo?.phone).toBeUndefined();
  });
});
