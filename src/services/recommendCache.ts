/**
 * 个性化推荐轻量内存缓存
 * 用于页面切换时复用当前场景与筛选条件下的推荐结果，并在偏好更新后主动失效
 */
import Taro from '@tarojs/taro';
import {
  buildFilterKey,
  getRecommendations,
  type LocationInfo,
  type RecommendFilters,
  type RecommendResponse,
} from './recommend';

interface CacheState {
  loading: boolean;
  result: RecommendResponse | null;
  error: string | null;
  cacheKey: string | null;
  promise: Promise<RecommendResponse> | null;
  timestamp: number;
}

const CACHE_TTL = 10 * 60 * 1000;

export const RECOMMEND_EVENTS = {
  START: 'recommend_start',
  SUCCESS: 'recommend_success',
  ERROR: 'recommend_error',
};

let cacheState: CacheState = {
  loading: false,
  result: null,
  error: null,
  cacheKey: null,
  promise: null,
  timestamp: 0,
};

function getCacheKey(
  location?: LocationInfo | null,
  filters?: RecommendFilters
): string {
  const locPart = location
    ? `${location.latitude.toFixed(2)}_${location.longitude.toFixed(2)}`
    : 'no_location';
  return `${locPart}::${buildFilterKey(filters)}`;
}

function isCacheValid(
  location?: LocationInfo | null,
  filters?: RecommendFilters
): boolean {
  if (!cacheState.result || !cacheState.cacheKey) return false;
  if (cacheState.cacheKey !== getCacheKey(location, filters)) return false;
  if (Date.now() - cacheState.timestamp > CACHE_TTL) return false;
  return true;
}

export function getRecommendCacheState(): {
  loading: boolean;
  result: RecommendResponse | null;
  error: string | null;
} {
  return {
    loading: cacheState.loading,
    result: cacheState.result,
    error: cacheState.error,
  };
}

export function getCachedRecommendations(
  location?: LocationInfo | null,
  filters?: RecommendFilters
): RecommendResponse | null {
  if (isCacheValid(location, filters)) {
    return cacheState.result;
  }
  return null;
}

export async function fetchRecommendations(
  location?: LocationInfo | null,
  limit: number = 6,
  excludeIds?: string[],
  filters?: RecommendFilters
): Promise<RecommendResponse> {
  const key = getCacheKey(location, filters);

  if (!excludeIds || excludeIds.length === 0) {
    if (isCacheValid(location, filters)) {
      return cacheState.result!;
    }
    if (
      cacheState.loading &&
      cacheState.promise &&
      cacheState.cacheKey === key
    ) {
      return cacheState.promise;
    }
  }

  cacheState = {
    loading: true,
    result: null,
    error: null,
    cacheKey: key,
    promise: null,
    timestamp: Date.now(),
  };

  Taro.eventCenter.trigger(RECOMMEND_EVENTS.START);

  const promise = getRecommendations(location, limit, excludeIds, filters)
    .then(result => {
      cacheState.loading = false;
      cacheState.result = result;
      cacheState.error = null;
      cacheState.timestamp = Date.now();
      Taro.eventCenter.trigger(RECOMMEND_EVENTS.SUCCESS, result);
      return result;
    })
    .catch(err => {
      cacheState.loading = false;
      cacheState.error = err instanceof Error ? err.message : '推荐加载失败';
      cacheState.promise = null;
      Taro.eventCenter.trigger(RECOMMEND_EVENTS.ERROR, cacheState.error);
      throw err;
    });

  cacheState.promise = promise;
  return promise;
}

export function clearRecommendCache(): void {
  cacheState = {
    loading: false,
    result: null,
    error: null,
    cacheKey: null,
    promise: null,
    timestamp: 0,
  };
}

export function subscribeRecommendEvents(handlers: {
  onStart?: () => void;
  onSuccess?: (result: RecommendResponse) => void;
  onError?: (error: string) => void;
}): () => void {
  const { onStart, onSuccess, onError } = handlers;

  if (onStart) {
    Taro.eventCenter.on(RECOMMEND_EVENTS.START, onStart);
  }
  if (onSuccess) {
    Taro.eventCenter.on(RECOMMEND_EVENTS.SUCCESS, onSuccess);
  }
  if (onError) {
    Taro.eventCenter.on(RECOMMEND_EVENTS.ERROR, onError);
  }

  return () => {
    if (onStart) {
      Taro.eventCenter.off(RECOMMEND_EVENTS.START, onStart);
    }
    if (onSuccess) {
      Taro.eventCenter.off(RECOMMEND_EVENTS.SUCCESS, onSuccess);
    }
    if (onError) {
      Taro.eventCenter.off(RECOMMEND_EVENTS.ERROR, onError);
    }
  };
}
