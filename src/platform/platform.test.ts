import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  env: 'WEAPP',
  getSetting: vi.fn(),
  authorize: vi.fn(),
  getFuzzyLocation: vi.fn(),
  getLocation: vi.fn(),
}));

vi.mock('@tarojs/taro', () => ({
  default: {
    ENV_TYPE: {
      WEAPP: 'WEAPP',
      ALIPAY: 'ALIPAY',
      TT: 'TT',
      WEB: 'WEB',
    },
    getEnv: () => mockState.env,
    getSetting: mockState.getSetting,
    authorize: mockState.authorize,
    getFuzzyLocation: mockState.getFuzzyLocation,
    getLocation: mockState.getLocation,
    canIUse: () => true,
  },
}));

import {
  getPlatform,
  getPlatformCapabilities,
  getPlatformIdP,
  getPlatformLocation,
} from './index';

describe('platform adapter', () => {
  beforeEach(() => {
    mockState.getSetting.mockReset();
    mockState.authorize.mockReset();
    mockState.getFuzzyLocation.mockReset();
    mockState.getLocation.mockReset();
  });

  it('maps weapp, alipay, and tt environments and capabilities accurately', () => {
    mockState.env = 'WEAPP';
    expect(getPlatform()).toBe('weapp');
    expect(getPlatformIdP()).toBe('wechat:mp');
    expect(getPlatformCapabilities()).toMatchObject({
      supportsChooseAvatar: true,
      supportsOpenData: true,
      supportsNicknameInput: true,
      phoneAuthMode: 'direct',
    });

    mockState.env = 'ALIPAY';
    expect(getPlatform()).toBe('alipay');
    expect(getPlatformIdP()).toBe('alipay:mp');
    expect(getPlatformCapabilities()).toMatchObject({
      supportsChooseAvatar: true,
      supportsOpenData: false,
      supportsNicknameInput: true,
      phoneAuthMode: 'alipay-two-step',
    });

    mockState.env = 'TT';
    expect(getPlatform()).toBe('tt');
    expect(getPlatformIdP()).toBe('tt:mp');
    expect(getPlatformCapabilities()).toMatchObject({
      supportsChooseAvatar: false,
      supportsOpenData: false,
      supportsUserProfileApi: true,
      phoneAuthMode: 'direct',
    });
  });

  it('uses standard getLocation on Alipay instead of WeChat-only getFuzzyLocation', async () => {
    mockState.env = 'ALIPAY';
    mockState.getLocation.mockResolvedValue({
      latitude: 30.2741,
      longitude: 120.1551,
    });

    const loc = await getPlatformLocation();
    expect(loc).toEqual({ latitude: 30.2741, longitude: 120.1551 });
    expect(mockState.getLocation).toHaveBeenCalledTimes(1);
    expect(mockState.getFuzzyLocation).not.toHaveBeenCalled();
  });

  it('uses getFuzzyLocation on WeChat and Douyin when authorized', async () => {
    mockState.env = 'TT';
    mockState.getSetting.mockResolvedValue({
      authSetting: { 'scope.userFuzzyLocation': true },
    });
    mockState.getFuzzyLocation.mockResolvedValue({
      latitude: 39.9042,
      longitude: 116.4074,
    });

    const loc = await getPlatformLocation();
    expect(loc).toEqual({ latitude: 39.9042, longitude: 116.4074 });
    expect(mockState.getFuzzyLocation).toHaveBeenCalledTimes(1);
  });
});
