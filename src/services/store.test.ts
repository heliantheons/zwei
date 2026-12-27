import { describe, expect, it, vi } from 'vitest';

vi.mock('@tarojs/taro', () => ({
  default: {
    request: vi.fn(),
    getStorageSync: vi.fn(() => ''),
    setStorageSync: vi.fn(),
    removeStorageSync: vi.fn(),
  },
}));

import { formatDistance } from './store';

describe('services/store', () => {
  it('formats meter and kilometer distances cleanly', () => {
    expect(formatDistance(undefined)).toBe('');
    expect(formatDistance(45)).toBe('45m');
    expect(formatDistance(999)).toBe('999m');
    expect(formatDistance(1250)).toBe('1.3km');
  });
});
