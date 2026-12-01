import { beforeEach, describe, expect, it, vi } from 'vitest';

const storageMap = vi.hoisted(() => new Map<string, unknown>());

vi.mock('@tarojs/taro', () => ({
  default: {
    getStorageSync: (key: string) => storageMap.get(key) ?? '',
    setStorageSync: (key: string, value: unknown) => {
      storageMap.set(key, value);
    },
    removeStorageSync: (key: string) => {
      storageMap.delete(key);
    },
  },
}));

import {
  useAuthStore,
  useCookingListStore,
  showMessage,
  useMessageStore,
} from './index';

describe('Zustand stores', () => {
  beforeEach(() => {
    storageMap.clear();
    useAuthStore.getState().clearAuth();
    useCookingListStore.getState().clearList();
    useMessageStore.getState().hide();
  });

  it('persists and clears cooking list items cleanly', () => {
    const store = useCookingListStore.getState();
    store.addItem({ id: 'r1', name: '番茄炒蛋', category: 'vegetable' }, 2);
    store.addItem({ id: 'r1', name: '番茄炒蛋', category: 'vegetable' }, 1);
    expect(useCookingListStore.getState().items).toHaveLength(1);
    expect(useCookingListStore.getState().items[0].servings).toBe(3);

    store.updateServings('r1', -2);
    expect(useCookingListStore.getState().items[0].servings).toBe(1);

    store.removeItem('r1');
    expect(useCookingListStore.getState().items).toHaveLength(0);
  });

  it('manages auth tokens and user profile across store and storage', () => {
    const auth = useAuthStore.getState();
    auth.setAudienceTokens('ambrosia', {
      access_token: 'abc',
      refresh_token: 'def',
      token_type: 'Bearer',
      expires_in: 7200,
    });
    auth.setAudienceTokens('iris', {
      access_token: 'iris-abc',
      refresh_token: 'iris-def',
      token_type: 'Bearer',
      expires_in: 7200,
    });
    expect(useAuthStore.getState().isAuthenticated()).toBe(true);
    expect(useAuthStore.getState().isTokenExpiringSoon('ambrosia')).toBe(false);
    expect(useAuthStore.getState().isTokenExpiringSoon('iris')).toBe(false);
    expect(useAuthStore.getState().getAccessTokenFor('iris')).toBe('iris-abc');

    auth.setUserInfo({ openid: 'u1', nickname: 'Zwei' });
    expect(storageMap.get('user_info')).toEqual({
      openid: 'u1',
      nickname: 'Zwei',
    });

    auth.clearAuth();
    expect(useAuthStore.getState().isAuthenticated()).toBe(false);
    expect(useAuthStore.getState().getAccessTokenFor('iris')).toBeNull();
    expect(useAuthStore.getState().userInfo).toBeNull();
  });

  it('shows and auto-hides toast messages', () => {
    vi.useFakeTimers();
    showMessage({ message: '推荐已更新', type: 'success', duration: 1000 });
    expect(useMessageStore.getState()).toMatchObject({
      visible: true,
      message: '推荐已更新',
      type: 'success',
    });
    vi.advanceTimersByTime(1000);
    expect(useMessageStore.getState().visible).toBe(false);
    vi.useRealTimers();
  });
});
