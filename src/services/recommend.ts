import request from './api';
import {
  checkPlatformLocationAuth,
  getPlatformLocation,
  type LocationAuthStatus,
  type PlatformLocation,
} from '../platform';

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

export interface RecommendRequest {
  latitude: number;
  longitude: number;
  timestamp?: number;
}

export interface RecommendRecipeItem {
  id: string;
  name: string;
  description?: string;
  category: string;
  difficulty: number;
  tags: Record<string, string[]>;
  image_path?: string;
  total_time_minutes?: number;
  reason: string;
}

export interface RecommendResponse {
  recipes: RecommendRecipeItem[];
  summary: string;
  remaining: number;
}

export async function getRecommendations(
  location: LocationInfo,
  limit = 6,
  excludeIds?: string[]
): Promise<RecommendResponse> {
  return request<RecommendResponse>(`/recommend?limit=${limit}`, {
    method: 'POST',
    data: {
      latitude: location.latitude,
      longitude: location.longitude,
      timestamp: Date.now(),
      exclude_ids: excludeIds,
    },
    timeout: 30000,
  });
}
