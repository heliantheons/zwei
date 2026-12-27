import Taro from '@tarojs/taro';

export type PlatformType = 'weapp' | 'alipay' | 'tt' | 'h5' | 'unknown';
export type PlatformIdP = 'wxmp' | 'almp' | 'ttmp';
export type PhoneAuthMode = 'direct' | 'alipay-two-step' | 'unsupported';
export type LocationAuthStatus = 'authorized' | 'denied' | 'not_determined';

export interface PlatformLocation {
  latitude: number;
  longitude: number;
}

export interface PlatformUserProfile {
  nickname: string;
  avatar: string;
  gender?: 0 | 1 | 2;
}

export interface PlatformCapabilities {
  platform: PlatformType;
  idp: PlatformIdP;
  /** 支持通过 Button openType="chooseAvatar" 选择头像 */
  supportsChooseAvatar: boolean;
  /** 支持微信 <OpenData> 展示头像昵称 */
  supportsOpenData: boolean;
  /** 支持 Input type="nickname" 快速填入昵称 */
  supportsNicknameInput: boolean;
  /** 支持通过主动 API 拉取头像昵称（抖音 getUserProfile） */
  supportsUserProfileApi: boolean;
  /** 手机号绑定模式 */
  phoneAuthMode: PhoneAuthMode;
  /** 昵称编辑弹窗提示文案 */
  nicknameHint: string;
}

interface TaroExtendedApi {
  getUserProfile?: (options: {
    desc: string;
    success: (res: {
      userInfo?: {
        nickName?: string;
        avatarUrl?: string;
        gender?: number;
      };
    }) => void;
    fail: (err: unknown) => void;
  }) => void;
  getOpenUserInfo?: (options: {
    success: (res: { response?: string }) => void;
    fail: (err: unknown) => void;
  }) => void;
  getPhoneNumber?: (options: {
    success: (res: { response?: string }) => void;
    fail: (err: unknown) => void;
  }) => void;
}

/**
 * 获取当前运行平台
 */
export function getPlatform(): PlatformType {
  const env = Taro.getEnv();
  switch (env) {
    case Taro.ENV_TYPE.WEAPP:
      return 'weapp';
    case Taro.ENV_TYPE.ALIPAY:
      return 'alipay';
    case Taro.ENV_TYPE.TT:
      return 'tt';
    case Taro.ENV_TYPE.WEB:
      return 'h5';
    default:
      return 'unknown';
  }
}

/**
 * 获取当前平台对应的后端 IdP 标识
 */
export function getPlatformIdP(
  platform: PlatformType = getPlatform()
): PlatformIdP {
  switch (platform) {
    case 'weapp':
      return 'wxmp';
    case 'alipay':
      return 'almp';
    case 'tt':
      return 'ttmp';
    default:
      return 'wxmp';
  }
}

/**
 * 获取当前平台能力矩阵（收口三端 UI 与交互差异）
 */
export function getPlatformCapabilities(
  platform: PlatformType = getPlatform()
): PlatformCapabilities {
  const idp = getPlatformIdP(platform);

  if (platform === 'weapp') {
    return {
      platform,
      idp,
      supportsChooseAvatar: true,
      supportsOpenData: true,
      supportsNicknameInput: true,
      supportsUserProfileApi: false,
      phoneAuthMode: 'direct',
      nicknameHint: '💡 点击输入框后选择「使用微信昵称」可快速填入',
    };
  }

  if (platform === 'alipay') {
    return {
      platform,
      idp,
      supportsChooseAvatar: true,
      supportsOpenData: false,
      supportsNicknameInput: true,
      supportsUserProfileApi: false,
      phoneAuthMode: 'alipay-two-step',
      nicknameHint: '💡 点击输入框后键盘上方会展示支付宝昵称，可直接选择',
    };
  }

  if (platform === 'tt') {
    return {
      platform,
      idp,
      supportsChooseAvatar: false,
      supportsOpenData: false,
      supportsNicknameInput: false,
      supportsUserProfileApi: true,
      phoneAuthMode: 'direct',
      nicknameHint: '💡 请输入您的昵称',
    };
  }

  return {
    platform,
    idp,
    supportsChooseAvatar: false,
    supportsOpenData: false,
    supportsNicknameInput: true,
    supportsUserProfileApi: false,
    phoneAuthMode: 'unsupported',
    nicknameHint: '💡 请输入您的昵称',
  };
}

/**
 * 获取当前平台登录凭证 code
 */
export async function getPlatformLoginCode(): Promise<string> {
  const loginRes = await Taro.login();
  if (!loginRes.code) {
    throw new Error('获取登录凭证失败');
  }
  return loginRes.code;
}

/**
 * 抖音小程序获取用户资料（getUserProfile）
 */
export async function getTTUserProfile(): Promise<PlatformUserProfile | null> {
  if (getPlatform() !== 'tt' || !Taro.canIUse('getUserProfile')) {
    return null;
  }

  const extendedTaro = Taro as unknown as TaroExtendedApi;
  if (!extendedTaro.getUserProfile) {
    return null;
  }

  try {
    const res = await new Promise<{
      userInfo?: { nickName?: string; avatarUrl?: string; gender?: number };
    }>((resolve, reject) => {
      extendedTaro.getUserProfile?.({
        desc: '用于完善用户资料',
        success: resolve,
        fail: reject,
      });
    });

    if (!res.userInfo) {
      return null;
    }

    const rawGender = res.userInfo.gender;
    const gender: 0 | 1 | 2 | undefined =
      rawGender === 0 || rawGender === 1 || rawGender === 2
        ? rawGender
        : undefined;

    return {
      nickname: res.userInfo.nickName || '',
      avatar: res.userInfo.avatarUrl || '',
      gender,
    };
  } catch (error) {
    console.log('[Platform] 抖音获取用户信息失败:', error);
    return null;
  }
}

/**
 * 支付宝小程序获取用户资料（getOpenUserInfo）
 */
export async function getAlipayUserProfile(): Promise<PlatformUserProfile | null> {
  if (getPlatform() !== 'alipay') {
    return null;
  }

  const extendedTaro = Taro as unknown as TaroExtendedApi;
  if (!extendedTaro.getOpenUserInfo) {
    return null;
  }

  try {
    const res = await new Promise<{ response?: string }>((resolve, reject) => {
      extendedTaro.getOpenUserInfo?.({
        success: resolve,
        fail: reject,
      });
    });

    if (!res.response) {
      return null;
    }

    const parsed = JSON.parse(res.response) as {
      response?: { nickName?: string; avatar?: string; gender?: string };
      nickName?: string;
      avatar?: string;
      gender?: string;
    };
    const info = parsed.response || parsed;

    let gender: 0 | 1 | 2 | undefined;
    if (info.gender === 'm') {
      gender = 1;
    } else if (info.gender === 'f') {
      gender = 2;
    }

    return {
      nickname: info.nickName || '',
      avatar: info.avatar || '',
      gender,
    };
  } catch (error) {
    console.log('[Platform] 支付宝获取用户信息失败:', error);
    return null;
  }
}

/**
 * 支付宝小程序第二步：获取加密手机号 response
 */
export async function getAlipayPhoneResponse(): Promise<string | null> {
  if (getPlatform() !== 'alipay') {
    return null;
  }

  const extendedTaro = Taro as unknown as TaroExtendedApi;
  if (!extendedTaro.getPhoneNumber) {
    return null;
  }

  const res = await new Promise<{ response?: string }>((resolve, reject) => {
    extendedTaro.getPhoneNumber?.({
      success: resolve,
      fail: reject,
    });
  });

  return res.response || null;
}

/**
 * 检查三端位置授权状态
 */
export async function checkPlatformLocationAuth(): Promise<LocationAuthStatus> {
  const platform = getPlatform();
  try {
    const setting = await Taro.getSetting();
    const authSetting = setting.authSetting as Record<
      string,
      boolean | undefined
    >;

    if (platform === 'alipay') {
      const alipayAuth =
        authSetting['location'] ?? authSetting['scope.userLocation'];
      if (alipayAuth === true) return 'authorized';
      if (alipayAuth === false) return 'denied';
      return 'not_determined';
    }

    const auth =
      authSetting['scope.userFuzzyLocation'] ??
      authSetting['scope.userLocation'];
    if (auth === true) return 'authorized';
    if (auth === false) return 'denied';
    return 'not_determined';
  } catch {
    return 'not_determined';
  }
}

/**
 * 获取当前平台位置信息
 * - 微信 / 抖音：优先使用模糊定位 getFuzzyLocation，失败时降级 getLocation
 * - 支付宝 / H5：使用标准 getLocation（支付宝无 getFuzzyLocation API）
 * - coordType 默认 wgs84；高德周边搜店建议传 gcj02 避免偏移
 */
export async function getPlatformLocation(
  coordType: 'wgs84' | 'gcj02' = 'wgs84'
): Promise<PlatformLocation | null> {
  const platform = getPlatform();

  if (platform === 'alipay' || platform === 'h5') {
    try {
      const res = await Taro.getLocation({ type: coordType });
      return {
        latitude: res.latitude,
        longitude: res.longitude,
      };
    } catch (error) {
      console.error(`[Platform:${platform}] 获取位置失败:`, error);
      return null;
    }
  }

  try {
    const authStatus = await checkPlatformLocationAuth();
    if (authStatus === 'denied') {
      return null;
    }

    if (authStatus === 'not_determined') {
      try {
        await Taro.authorize({ scope: 'scope.userFuzzyLocation' });
      } catch {
        return null;
      }
    }

    const res = await Taro.getFuzzyLocation({ type: coordType });
    return {
      latitude: res.latitude,
      longitude: res.longitude,
    };
  } catch (error) {
    console.error(`[Platform:${platform}] 获取模糊位置失败，尝试降级:`, error);
    try {
      const setting = await Taro.getSetting();
      if (setting.authSetting['scope.userLocation']) {
        const res = await Taro.getLocation({ type: coordType });
        return {
          latitude: res.latitude,
          longitude: res.longitude,
        };
      }
    } catch (fallbackError) {
      console.error('[Platform] 降级定位也失败:', fallbackError);
    }
    return null;
  }
}

/**
 * 抖音基础库调用 getClipboardData 时会自动弹系统 Toast，避免业务重复弹窗
 */
export function clipboardShowsNativeToast(): boolean {
  return getPlatform() === 'tt';
}

/**
 * 读取剪贴板文本（三端统一收口：用于一键识别点评/小红书/抖音/美团/高德分享口令）
 */
export async function readPlatformClipboard(): Promise<string> {
  if (getPlatform() === 'h5') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        return (await navigator.clipboard.readText()).trim();
      }
    } catch {
      return '';
    }
    return '';
  }

  try {
    const res = await Taro.getClipboardData();
    return (res.data || '').trim();
  } catch {
    return '';
  }
}

/**
 * 复制文本到剪贴板（三端统一收口）
 */
export async function copyPlatformText(data: string): Promise<boolean> {
  try {
    await Taro.setClipboardData({ data });
    return true;
  } catch {
    return false;
  }
}
