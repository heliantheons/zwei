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
 * 上传头像（后端从认证 token 获取 openid 生成路径）
 */
export async function uploadAvatar(filePath: string): Promise<string> {
  try {
    const token = useAuthStore.getState().accessToken || '';
    const uploadRes = await Taro.uploadFile({
      url: `${apiConfig.API_BASE_URL.replace(/\/$/, '')}/upload/image`,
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

    throw new Error(`上传失败: ${uploadRes.statusCode}`);
  } catch (error: unknown) {
    console.error('[Upload] 上传头像失败:', error);
    const message = error instanceof Error ? error.message : '上传失败';
    throw new Error(message);
  }
}
