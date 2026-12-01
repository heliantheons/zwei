import Taro from '@tarojs/taro';
import type { StateStorage } from 'zustand/middleware';

/**
 * 安全读取 Taro 本地存储
 */
export function getStorageItem<T>(key: string): T | null {
  try {
    const value = Taro.getStorageSync(key);
    if (value === '' || value === undefined || value === null) {
      return null;
    }
    return value as T;
  } catch {
    return null;
  }
}

/**
 * 安全写入 Taro 本地存储
 */
export function setStorageItem(key: string, value: unknown): void {
  try {
    Taro.setStorageSync(key, value);
  } catch (error) {
    console.error(`[Storage] 写入 ${key} 失败:`, error);
  }
}

/**
 * 安全删除 Taro 本地存储
 */
export function removeStorageItem(key: string): void {
  try {
    Taro.removeStorageSync(key);
  } catch (error) {
    console.error(`[Storage] 删除 ${key} 失败:`, error);
  }
}

/**
 * Zustand persist 中间件使用的 Taro 存储适配器
 */
export const taroStateStorage: StateStorage = {
  getItem: (name: string): string | null => {
    const raw = getStorageItem<unknown>(name);
    if (raw === null) return null;
    return typeof raw === 'string' ? raw : JSON.stringify(raw);
  },
  setItem: (name: string, value: string): void => {
    setStorageItem(name, value);
  },
  removeItem: (name: string): void => {
    removeStorageItem(name);
  },
};
