/**
 * 图片上传服务
 */
import Taro from '@tarojs/taro';
import apiConfig from '../config/api.config';
import { useAuthStore } from '../stores/authStore';

export interface UploadImageResponse {
  url: string;
}

/**
 * 上传头像（可通过 TARO_APP_UPLOAD_URL 指定上传网关地址）
 */
export async function uploadAvatar(filePath: string): Promise<string> {
  try {
    const token = useAuthStore.getState().getAccessTokenFor('ambrosia') || '';
    const uploadRes = await Taro.uploadFile({
      url: apiConfig.UPLOAD_API_URL,
      filePath,
      name: 'file',
      formData: {
        prefix: 'avatars',
      },
      header: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (uploadRes.statusCode >= 200 && uploadRes.statusCode < 300) {
      const data = JSON.parse(uploadRes.data) as UploadImageResponse;
      return data.url;
    }

    if (uploadRes.statusCode === 404) {
      throw new Error('头像上传服务尚未开放，请稍后再试');
    }

    throw new Error(`上传失败: ${uploadRes.statusCode}`);
  } catch (error: unknown) {
    console.error('[Upload] 上传头像失败:', error);
    const message = error instanceof Error ? error.message : '上传失败';
    throw new Error(message);
  }
}
