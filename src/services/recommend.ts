import request from './api';
import {
  checkPlatformLocationAuth,
  getPlatformLocation,
  type LocationAuthStatus,
  type PlatformLocation,
} from '../platform';
import {
  getStorageItem,
  removeStorageItem,
  setStorageItem,
} from '../stores/storage';

export type LocationInfo = PlatformLocation;
export type { LocationAuthStatus };

/**
 * 检查三端位置授权状态
 */
export function checkLocationAuth(): Promise<LocationAuthStatus> {
  return checkPlatformLocationAuth();
}

/**
 * 获取当前平台位置信息（微信/抖音模糊定位 + 支付宝/H5 标准定位）
 */
export function getFuzzyLocation(): Promise<LocationInfo | null> {
  return getPlatformLocation();
}

export interface PresetCity {
  name: string;
  province: string;
  latitude: number;
  longitude: number;
}

export const MANUAL_CITY_KEY = 'recommend_manual_city';

/**
 * 常用城市预设坐标（用于定位权限被拒或平台未开放 GPS 时的兜底）
 */
export const PRESET_CITIES: PresetCity[] = [
  { name: '北京', province: '北京市', latitude: 39.9042, longitude: 116.4074 },
  { name: '上海', province: '上海市', latitude: 31.2304, longitude: 121.4737 },
  { name: '广州', province: '广东省', latitude: 23.1291, longitude: 113.2644 },
  { name: '深圳', province: '广东省', latitude: 22.5431, longitude: 114.0579 },
  { name: '杭州', province: '浙江省', latitude: 30.2741, longitude: 120.1551 },
  { name: '成都', province: '四川省', latitude: 30.5728, longitude: 104.0668 },
  { name: '武汉', province: '湖北省', latitude: 30.5928, longitude: 114.3055 },
  { name: '南京', province: '江苏省', latitude: 32.0603, longitude: 118.7969 },
  { name: '西安', province: '陕西省', latitude: 34.3416, longitude: 108.9398 },
  { name: '重庆', province: '重庆市', latitude: 29.563, longitude: 106.5516 },
  { name: '苏州', province: '江苏省', latitude: 31.2989, longitude: 120.5853 },
  { name: '天津', province: '天津市', latitude: 39.0842, longitude: 117.2009 },
  { name: '长沙', province: '湖南省', latitude: 28.2282, longitude: 112.9388 },
  { name: '郑州', province: '河南省', latitude: 34.7466, longitude: 113.6253 },
  { name: '厦门', province: '福建省', latitude: 24.4798, longitude: 118.0894 },
  { name: '青岛', province: '山东省', latitude: 36.0671, longitude: 120.3826 },
];

export function getSavedManualCity(): PresetCity | null {
  const saved = getStorageItem<PresetCity>(MANUAL_CITY_KEY);
  if (
    saved &&
    typeof saved.name === 'string' &&
    typeof saved.latitude === 'number' &&
    typeof saved.longitude === 'number'
  ) {
    return saved;
  }
  return null;
}

export function saveManualCity(city: PresetCity): void {
  setStorageItem(MANUAL_CITY_KEY, city);
}

export function clearManualCity(): void {
  removeStorageItem(MANUAL_CITY_KEY);
}

export interface ContextResponse {
  location: {
    province: string;
    city: string;
    district: string;
  } | null;
  weather: {
    temperature: number;
    humidity: number;
    weather: string;
    icon: string;
  } | null;
  time: {
    timestamp: number;
    meal_time: string;
    season: string;
    day_of_week: number;
    hour: number;
  } | null;
}

export async function getContext(
  location: LocationInfo
): Promise<ContextResponse> {
  return request<ContextResponse>('/recommend/context', {
    method: 'POST',
    data: {
      latitude: location.latitude,
      longitude: location.longitude,
    },
  });
}

export function getMealTimeName(mealTime: string): string {
  const names: Record<string, string> = {
    breakfast: '早餐',
    lunch: '午餐',
    afternoon: '下午茶',
    dinner: '晚餐',
    night: '夜宵',
  };
  return names[mealTime] || '美食';
}

export function getSeasonName(season: string): string {
  const names: Record<string, string> = {
    spring: '春季',
    summer: '夏季',
    autumn: '秋季',
    winter: '冬季',
  };
  return names[season] || '';
}

export interface WeatherTheme {
  icon: string;
  gradient: string;
  textColor: string;
}

export function getWeatherTheme(weather: string): WeatherTheme {
  if (weather.includes('晴')) {
    return {
      icon: '☀️',
      gradient: 'linear-gradient(180deg, #56CCF2 0%, #2F80ED 100%)',
      textColor: '#fff',
    };
  }
  if (weather.includes('多云')) {
    return {
      icon: '⛅',
      gradient: 'linear-gradient(180deg, #a1c4fd 0%, #c2e9fb 100%)',
      textColor: '#333',
    };
  }
  if (weather.includes('阴') || weather.includes('云')) {
    return {
      icon: '☁️',
      gradient: 'linear-gradient(180deg, #bdc3c7 0%, #2c3e50 100%)',
      textColor: '#fff',
    };
  }
  if (weather.includes('小雨') || weather.includes('阵雨')) {
    return {
      icon: '🌦️',
      gradient:
        'linear-gradient(180deg, #667db6 0%, #0082c8 50%, #667db6 100%)',
      textColor: '#fff',
    };
  }
  if (weather.includes('雨')) {
    return {
      icon: '🌧️',
      gradient: 'linear-gradient(180deg, #373B44 0%, #4286f4 100%)',
      textColor: '#fff',
    };
  }
  if (weather.includes('雷')) {
    return {
      icon: '⛈️',
      gradient: 'linear-gradient(180deg, #232526 0%, #414345 100%)',
      textColor: '#fff',
    };
  }
  if (weather.includes('雪')) {
    return {
      icon: '❄️',
      gradient: 'linear-gradient(180deg, #e6dada 0%, #274046 100%)',
      textColor: '#fff',
    };
  }
  if (weather.includes('雾') || weather.includes('霾')) {
    return {
      icon: '🌫️',
      gradient: 'linear-gradient(180deg, #606c88 0%, #3f4c6b 100%)',
      textColor: '#fff',
    };
  }
  if (weather.includes('风')) {
    return {
      icon: '💨',
      gradient: 'linear-gradient(180deg, #83a4d4 0%, #b6fbff 100%)',
      textColor: '#333',
    };
  }
  return {
    icon: '🌤️',
    gradient: 'linear-gradient(180deg, #89f7fe 0%, #66a6ff 100%)',
    textColor: '#fff',
  };
}

export function getWeatherIcon(weather: string): string {
  return getWeatherTheme(weather).icon;
}

export interface RecommendFilters {
  category?: string;
  max_minutes?: number;
  max_difficulty?: number;
}

export interface RecommendRequest extends RecommendFilters {
  latitude?: number;
  longitude?: number;
  timestamp?: number;
  exclude_ids?: string[];
}

export interface AppliedPreferences {
  flavors: string[];
  taboos: string[];
  allergies: string[];
}

export interface RecommendRecipeItem {
  id: string;
  name: string;
  description?: string;
  category: string;
  difficulty: number;
  tags: {
    cuisines: string[];
    flavors: string[];
    scenes: string[];
  };
  image_path?: string;
  total_time_minutes?: number;
  reason: string;
}

export interface RecommendResponse {
  recipes: RecommendRecipeItem[];
  summary: string;
  remaining: number;
  applied_preferences?: AppliedPreferences;
  filtered_count?: number;
}

export function buildFilterKey(filters?: RecommendFilters): string {
  if (!filters) return 'all';
  const parts: string[] = [];
  if (filters.category) parts.push(`cat:${filters.category}`);
  if (filters.max_minutes) parts.push(`min:${filters.max_minutes}`);
  if (filters.max_difficulty) parts.push(`diff:${filters.max_difficulty}`);
  return parts.length > 0 ? parts.join('|') : 'all';
}

export async function getRecommendations(
  location?: LocationInfo | null,
  limit = 6,
  excludeIds?: string[],
  filters?: RecommendFilters
): Promise<RecommendResponse> {
  const payload: RecommendRequest = {
    timestamp: Date.now(),
  };
  if (location) {
    payload.latitude = location.latitude;
    payload.longitude = location.longitude;
  }
  if (excludeIds && excludeIds.length > 0) {
    payload.exclude_ids = excludeIds;
  }
  if (filters?.category) {
    payload.category = filters.category;
  }
  if (filters?.max_minutes) {
    payload.max_minutes = filters.max_minutes;
  }
  if (filters?.max_difficulty) {
    payload.max_difficulty = filters.max_difficulty;
  }

  return request<RecommendResponse>(`/recommend?limit=${limit}`, {
    method: 'POST',
    data: payload,
    timeout: 10000,
  });
}
