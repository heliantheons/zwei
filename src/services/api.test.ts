import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  storage: new Map<string, unknown>(),
  request: vi.fn(),
}));

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: (key: string) => mockState.storage.get(key) ?? '',
    setStorageSync: (key: string, value: unknown) => {
      mockState.storage.set(key, value);
    },
    removeStorageSync: (key: string) => {
      mockState.storage.delete(key);
    },
    request: mockState.request,
  },
}));

import request, { ApiError } from './api';
import { useAuthStore } from '@/stores/authStore';

describe('services/api', () => {
  beforeEach(() => {
    mockState.storage.clear();
    mockState.request.mockReset();
    useAuthStore.getState().clearAuth();
  });

  it('routes aegis requests with iris audience token and ambrosia requests with ambrosia token', async () => {
    useAuthStore.getState().setAudienceTokens('ambrosia', {
      access_token: 'ambrosia-tok',
      refresh_token: 'ambrosia-ref',
      token_type: 'Bearer',
      expires_in: 7200,
    });
    useAuthStore.getState().setAudienceTokens('iris', {
      access_token: 'iris-tok',
      refresh_token: 'iris-ref',
      token_type: 'Bearer',
      expires_in: 7200,
    });

    mockState.request.mockImplementation(
      async (opts: { url: string; header?: Record<string, string> }) => ({
        statusCode: 200,
        data: { url: opts.url, auth: opts.header?.Authorization },
      })
    );

    const ambrosiaRes = await request<{ url: string; auth: string }>(
      '/recipes'
    );
    expect(ambrosiaRes.url).toContain('ambrosia.heliannuuthus.com/api/recipes');
    expect(ambrosiaRes.auth).toBe('Bearer ambrosia-tok');

    const aegisRes = await request<{ url: string; auth: string }>('/profile', {
      service: 'aegis',
    });
    expect(aegisRes.url).toContain('aegis.heliannuuthus.com/api/profile');
    expect(aegisRes.auth).toBe('Bearer iris-tok');
  });

  it('does not retry 4xx business errors', async () => {
    mockState.request.mockResolvedValue({
      statusCode: 400,
      data: { message: '参数无效' },
    });

    await expect(request('/recipes', { retries: 3 })).rejects.toThrow(
      '参数无效'
    );
    expect(mockState.request).toHaveBeenCalledTimes(1);
  });

  it('refreshes token once against Aegis /token with client_id for concurrent 401 requests', async () => {
    useAuthStore.getState().setAudienceTokens('ambrosia', {
      access_token: 'expired-token',
      refresh_token: 'valid-refresh',
      token_type: 'Bearer',
      expires_in: 7200,
    });

    let refreshCount = 0;
    let refreshBody = '';
    let refreshUrl = '';
    mockState.request.mockImplementation(
      async (opts: {
        url: string;
        data?: string;
        header?: Record<string, string>;
      }) => {
        if (opts.url.endsWith('/token')) {
          refreshCount += 1;
          refreshUrl = opts.url;
          refreshBody = String(opts.data || '');
          await new Promise(resolve => setTimeout(resolve, 20));
          return {
            statusCode: 200,
            data: {
              access_token: 'fresh-token',
              refresh_token: 'fresh-refresh',
              token_type: 'Bearer',
              expires_in: 7200,
            },
          };
        }

        if (opts.header?.Authorization === 'Bearer fresh-token') {
          return { statusCode: 200, data: { ok: true, url: opts.url } };
        }

        return { statusCode: 401, data: { error: 'invalid_token' } };
      }
    );

    const [resA, resB] = await Promise.all([
      request<{ ok: boolean }>('/user/favorites', { retries: 1 }),
      request<{ ok: boolean }>('/user/history', { retries: 1 }),
    ]);

    expect(resA.ok).toBe(true);
    expect(resB.ok).toBe(true);
    expect(refreshCount).toBe(1);
    expect(refreshUrl).toContain('aegis.heliannuuthus.com/api/token');
    expect(refreshBody).toContain('client_id=czwei');
    expect(refreshBody).toContain('grant_type=refresh_token');
    expect(useAuthStore.getState().accessToken).toBe('fresh-token');
  });

  it('rejects all concurrent 401 waiters when single-flight refresh fails', async () => {
    useAuthStore.getState().setAudienceTokens('ambrosia', {
      access_token: 'expired-token',
      refresh_token: 'invalid-refresh',
      token_type: 'Bearer',
      expires_in: 7200,
    });

    let refreshCount = 0;
    mockState.request.mockImplementation(async (opts: { url: string }) => {
      if (opts.url.endsWith('/token')) {
        refreshCount += 1;
        await new Promise(resolve => setTimeout(resolve, 20));
        return { statusCode: 401, data: { error: 'invalid_grant' } };
      }
      return { statusCode: 401, data: { error: 'invalid_token' } };
    });

    const results = await Promise.allSettled([
      request('/user/favorites', { retries: 1 }),
      request('/user/history', { retries: 1 }),
    ]);

    expect(refreshCount).toBe(1);
    expect(results[0].status).toBe('rejected');
    expect(results[1].status).toBe('rejected');
    if (results[0].status === 'rejected') {
      expect(results[0].reason).toBeInstanceOf(ApiError);
    }
    expect(useAuthStore.getState().accessToken).toBeNull();
  });
});
