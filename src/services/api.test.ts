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

  it('refreshes token once for concurrent 401 requests and retries both on success', async () => {
    useAuthStore.getState().setTokens({
      access_token: 'expired-token',
      refresh_token: 'valid-refresh',
      token_type: 'Bearer',
      expires_in: 7200,
    });

    let refreshCount = 0;
    mockState.request.mockImplementation(
      async (opts: { url: string; header?: Record<string, string> }) => {
        if (opts.url.endsWith('/token')) {
          refreshCount += 1;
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
      request<{ ok: boolean }>('/stats', { retries: 1 }),
      request<{ ok: boolean }>('/user/profile', { retries: 1 }),
    ]);

    expect(resA.ok).toBe(true);
    expect(resB.ok).toBe(true);
    expect(refreshCount).toBe(1);
    expect(useAuthStore.getState().accessToken).toBe('fresh-token');
  });

  it('rejects all concurrent 401 waiters when single-flight refresh fails', async () => {
    useAuthStore.getState().setTokens({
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
      request('/stats', { retries: 1 }),
      request('/user/profile', { retries: 1 }),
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
