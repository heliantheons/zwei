/**
 * API 与认证配置
 *
 * 环境变量说明（仅 TARO_APP_ 前缀会被注入客户端）：
 * - TARO_APP_API_AMBROSIA_URL: Ambrosia 业务 API 根地址
 * - TARO_APP_API_AEGIS_URL:    Aegis 认证与用户资料 API 根地址
 * - TARO_APP_API_CHAOS_URL:    Chaos 文件与聚合服务 API 根地址
 * - TARO_APP_UPLOAD_URL:       头像上传接口地址
 * - TARO_APP_AEGIS_CLIENT_ID:  Aegis OAuth 2.1 客户端 ID
 */

export interface ApiConfigExport {
  AMBROSIA_API_URL: string;
  AEGIS_API_URL: string;
  CHAOS_API_URL: string;
  UPLOAD_API_URL: string;
  AEGIS_CLIENT_ID: string;
  AEGIS_REDIRECT_URI: string;
  AEGIS_AMBROSIA_AUDIENCE: string;
  AEGIS_IRIS_AUDIENCE: string;
  API_TIMEOUT: number;
  API_RETRIES: number;
}

export const AMBROSIA_API_ENDPOINT =
  process.env.TARO_APP_API_AMBROSIA_URL ||
  'https://ambrosia.heliannuuthus.com/api';

export const AEGIS_API_ENDPOINT =
  process.env.TARO_APP_API_AEGIS_URL || 'https://aegis.heliannuuthus.com/api';

export const CHAOS_API_ENDPOINT =
  process.env.TARO_APP_API_CHAOS_URL || 'https://chaos.heliannuuthus.com/api';

const apiConfigExport: ApiConfigExport = {
  AMBROSIA_API_URL: AMBROSIA_API_ENDPOINT,
  AEGIS_API_URL: AEGIS_API_ENDPOINT,
  CHAOS_API_URL: CHAOS_API_ENDPOINT,
  UPLOAD_API_URL:
    process.env.TARO_APP_UPLOAD_URL ||
    `${AMBROSIA_API_ENDPOINT.replace(/\/$/, '')}/upload/image`,
  AEGIS_CLIENT_ID: process.env.TARO_APP_AEGIS_CLIENT_ID || 'czwei',
  AEGIS_REDIRECT_URI:
    process.env.TARO_APP_AEGIS_REDIRECT_URI ||
    'https://zwei.heliannuuthus.com/auth/callback',
  AEGIS_AMBROSIA_AUDIENCE:
    process.env.TARO_APP_AEGIS_AMBROSIA_AUDIENCE || 'ambrosia',
  AEGIS_IRIS_AUDIENCE: process.env.TARO_APP_AEGIS_IRIS_AUDIENCE || 'iris',
  API_TIMEOUT: 10000,
  API_RETRIES: 3,
};

export default apiConfigExport;
