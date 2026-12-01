import Taro from '@tarojs/taro';
import apiConfigFile from '../config/api.config';
import {
  useAuthStore,
  type TokenAudience,
  type TokenPayload,
} from '../stores/authStore';

export type ApiServiceTarget = 'ambrosia' | 'aegis' | 'chaos';

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';
  headers?: Record<string, string>;
  data?: unknown;
  timeout?: number;
  retries?: number;
  skipAuth?: boolean;
  /** 目标后端服务：默认 ambrosia，认证/用户资料走 aegis，文件服务走 chaos */
  service?: ApiServiceTarget;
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

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

// 按 audience 维度单飞刷新，确保并发 401 请求拿到真实的刷新结果
const refreshPromises = new Map<TokenAudience, Promise<boolean>>();

function resolveServiceBaseUrl(service: ApiServiceTarget): string {
  switch (service) {
    case 'aegis':
      return apiConfigFile.AEGIS_API_URL;
    case 'chaos':
      return apiConfigFile.CHAOS_API_URL;
    case 'ambrosia':
    default:
      return apiConfigFile.AMBROSIA_API_URL;
  }
}

function resolveAudience(service: ApiServiceTarget): TokenAudience {
  return service === 'aegis' ? 'iris' : 'ambrosia';
}

function buildUrl(
  path: string,
  service: ApiServiceTarget = 'ambrosia'
): string {
  const normalizedBase = resolveServiceBaseUrl(service).replace(/\/$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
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
 * 执行一次 token 刷新（Aegis OAuth 2.1 form-urlencoded，附带 client_id）
 */
async function performTokenRefresh(audience: TokenAudience): Promise<boolean> {
  const refreshToken = useAuthStore.getState().getRefreshTokenFor(audience);
  if (!refreshToken) {
    return false;
  }

  try {
    const formParts = [
      'grant_type=refresh_token',
      `refresh_token=${encodeURIComponent(refreshToken)}`,
      `client_id=${encodeURIComponent(apiConfigFile.AEGIS_CLIENT_ID)}`,
    ];

    const response = await Taro.request({
      url: buildUrl('/token', 'aegis'),
      method: 'POST',
      header: { 'Content-Type': 'application/x-www-form-urlencoded' },
      data: formParts.join('&'),
      timeout: apiConfigFile.API_TIMEOUT,
    });

    if (response.statusCode === 200 && response.data) {
      const payload = response.data as TokenPayload;
      if (payload.access_token) {
        useAuthStore.getState().setAudienceTokens(audience, payload);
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
export function refreshAccessTokenSingleFlight(
  audience: TokenAudience = 'ambrosia'
): Promise<boolean> {
  const existing = refreshPromises.get(audience);
  if (existing) {
    return existing;
  }

  const next = performTokenRefresh(audience).finally(() => {
    refreshPromises.delete(audience);
  });
  refreshPromises.set(audience, next);
  return next;
}

/**
 * 统一 HTTP 请求封装
 * - 按 service 自动路由到 Ambrosia / Aegis / Chaos 并匹配对应 audience Bearer token
 * - 401 自动触发单飞刷新并重试一次
 * - 仅对网络异常和可重试状态码（408/429/5xx）重试，4xx 业务错误直接返回
 */
async function request<T>(
  url: string,
  options: RequestOptions = {}
): Promise<T> {
  const service = options.service ?? 'ambrosia';
  const audience = resolveAudience(service);
  const servicePath = url.startsWith('/') ? url : `/${url}`;
  const fullUrl = buildUrl(servicePath, service);
  const timeout = options.timeout ?? apiConfigFile.API_TIMEOUT;
  const maxAttempts = Math.max(options.retries ?? apiConfigFile.API_RETRIES, 1);
  const method = options.method || 'GET';

  let hasRefreshed = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const token =
        options.skipAuth || servicePath === '/token'
          ? null
          : useAuthStore.getState().getAccessTokenFor(audience);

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
        data: options.data,
        timeout,
      });

      if (response.statusCode >= 200 && response.statusCode < 300) {
        return response.data as T;
      }

      // 401 尝试刷新对应 audience 的 token（每个请求最多刷新重试一次）
      if (
        response.statusCode === 401 &&
        servicePath !== '/token' &&
        !options.skipAuth &&
        !hasRefreshed
      ) {
        hasRefreshed = true;
        const refreshed = await refreshAccessTokenSingleFlight(audience);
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

export default request;
