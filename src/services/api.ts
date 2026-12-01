import Taro from '@tarojs/taro';
import apiConfigFile from '../config/api.config';
import { useAuthStore, type TokenPayload } from '../stores/authStore';

export interface ApiConfig {
  baseURL: string;
  timeout: number;
  retries: number;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';
  headers?: Record<string, string>;
  body?: string;
  data?: unknown;
  timeout?: number;
  retries?: number;
  skipAuth?: boolean;
}

export class ApiError extends Error {
  statusCode?: number;
  code?: string;

  constructor(message: string, statusCode?: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const apiConfig: ApiConfig = {
  baseURL: apiConfigFile.API_BASE_URL,
  timeout: apiConfigFile.API_TIMEOUT,
  retries: apiConfigFile.API_RETRIES,
};

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

// 单飞 token 刷新 Promise，确保并发 401 请求拿到真实的刷新结果
let refreshPromise: Promise<boolean> | null = null;

function buildUrl(path: string): string {
  const normalizedBase = apiConfig.baseURL.replace(/\/$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}

function parseRequestData(options: RequestOptions): unknown {
  if (options.data !== undefined) {
    return options.data;
  }
  if (typeof options.body === 'string' && options.body.length > 0) {
    try {
      return JSON.parse(options.body) as unknown;
    } catch {
      return options.body;
    }
  }
  return undefined;
}

function extractErrorMessage(
  data: unknown,
  statusCode: number
): {
  message: string;
  code?: string;
} {
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    const message =
      (typeof record.error_description === 'string' &&
        record.error_description) ||
      (typeof record.message === 'string' && record.message) ||
      (typeof record.detail === 'string' && record.detail) ||
      (typeof record.error === 'string' && record.error) ||
      `请求失败: ${statusCode}`;
    const code = typeof record.error === 'string' ? record.error : undefined;
    return { message, code };
  }
  return { message: `请求失败: ${statusCode}` };
}

/**
 * 执行一次 token 刷新（OAuth 2.1 form-urlencoded）
 */
async function performTokenRefresh(): Promise<boolean> {
  const refreshToken = useAuthStore.getState().refreshToken;
  if (!refreshToken) {
    return false;
  }

  try {
    const response = await Taro.request({
      url: buildUrl('/token'),
      method: 'POST',
      header: { 'Content-Type': 'application/x-www-form-urlencoded' },
      data: `grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
      timeout: apiConfig.timeout,
    });

    if (response.statusCode === 200 && response.data) {
      const payload = response.data as TokenPayload;
      if (payload.access_token && payload.refresh_token) {
        useAuthStore.getState().setTokens(payload);
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * 并发安全的 token 刷新入口：所有并发等待者都会收到真实刷新结果
 */
export function refreshAccessTokenSingleFlight(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = performTokenRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/**
 * 统一 HTTP 请求封装
 * - 自动注入 Bearer token
 * - 401 自动触发单飞刷新并重试一次
 * - 仅对网络异常和可重试状态码（408/429/5xx）重试，4xx 业务错误直接返回
 */
async function request<T>(
  url: string,
  options: RequestOptions = {}
): Promise<T> {
  const servicePath = url.startsWith('/') ? url : `/${url}`;
  const fullUrl = buildUrl(servicePath);
  const timeout = options.timeout ?? apiConfig.timeout;
  const maxAttempts = Math.max(options.retries ?? apiConfig.retries, 1);
  const method = options.method || 'GET';
  const requestData = parseRequestData(options);

  let hasRefreshed = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const token =
        options.skipAuth || servicePath === '/token'
          ? null
          : useAuthStore.getState().accessToken;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...options.headers,
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await Taro.request({
        url: fullUrl,
        method,
        header: headers,
        data: requestData,
        timeout,
      });

      if (response.statusCode >= 200 && response.statusCode < 300) {
        return response.data as T;
      }

      // 401 尝试刷新 token（每个请求最多刷新重试一次）
      if (
        response.statusCode === 401 &&
        servicePath !== '/token' &&
        !options.skipAuth &&
        !hasRefreshed
      ) {
        hasRefreshed = true;
        const refreshed = await refreshAccessTokenSingleFlight();
        if (refreshed) {
          attempt -= 1;
          continue;
        }
        useAuthStore.getState().clearAuth();
        throw new ApiError('登录已过期，请重新登录', 401, 'token_expired');
      }

      const { message, code } = extractErrorMessage(
        response.data,
        response.statusCode
      );
      const apiError = new ApiError(message, response.statusCode, code);

      const isRetryable = RETRYABLE_STATUS_CODES.has(response.statusCode);
      if (!isRetryable || attempt >= maxAttempts) {
        throw apiError;
      }

      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }

      if (attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        continue;
      }

      throw error instanceof Error ? error : new Error('网络请求失败');
    }
  }

  throw new Error('请求失败');
}

export const getApiConfig = () => ({
  baseURL: apiConfig.baseURL,
  timeout: apiConfig.timeout,
  retries: apiConfig.retries,
});

export default request;
