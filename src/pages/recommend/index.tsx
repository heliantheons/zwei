import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, Image } from '@tarojs/components';
import { ActionButton, BottomSheet, Icon, ToastMessage } from '@/components/ui';
import { showMessage, useCookingListStore } from '@/stores';
import Taro from '@tarojs/taro';
import {
  getFuzzyLocation,
  getContext,
  getMealTimeName,
  getSeasonName,
  getWeatherTheme,
  checkLocationAuth,
  PRESET_CITIES,
  getSavedManualCity,
  saveManualCity,
  clearManualCity,
  type ContextResponse,
  type RecommendFilters,
  type RecommendRecipeItem,
  type RecommendResponse,
  type LocationInfo,
  type LocationAuthStatus,
  type PresetCity,
} from '../../services/recommend';
import {
  fetchRecommendations,
  getRecommendCacheState,
  getCachedRecommendations,
  subscribeRecommendEvents,
  clearRecommendCache,
} from '../../services/recommendCache';
import { wxLogin, isLoggedIn, ensureValidToken } from '../../services/user';
import './index.scss';

type PageState = 'loading' | 'permission' | 'error' | 'success';

interface FilterPreset {
  key: string;
  label: string;
  filters: RecommendFilters;
}

const FILTER_PRESETS: FilterPreset[] = [
  { key: 'all', label: '全部', filters: {} },
  { key: 'quick', label: '⏱ 20分快手', filters: { max_minutes: 20 } },
  { key: 'easy', label: '🔥 新手友好', filters: { max_difficulty: 2 } },
  { key: 'meat', label: '🥩 肉菜', filters: { category: 'meat_dish' } },
  { key: 'veg', label: '🥬 素菜', filters: { category: 'vegetable_dish' } },
  { key: 'soup', label: '🍲 汤羹', filters: { category: 'soup' } },
  { key: 'aquatic', label: '🦐 水产', filters: { category: 'aquatic' } },
  { key: 'staple', label: '🍜 主食', filters: { category: 'staple' } },
];

function getLocalFallbackContext(): ContextResponse {
  const now = new Date();
  const hour = now.getHours();
  let mealTime = 'dinner';
  if (hour >= 5 && hour < 10) {
    mealTime = 'breakfast';
  } else if (hour >= 10 && hour < 14) {
    mealTime = 'lunch';
  } else if (hour >= 14 && hour < 17) {
    mealTime = 'afternoon';
  } else if (hour >= 21 || hour < 5) {
    mealTime = 'night';
  }

  const month = now.getMonth() + 1;
  let season = 'autumn';
  if (month >= 3 && month <= 5) {
    season = 'spring';
  } else if (month >= 6 && month <= 8) {
    season = 'summer';
  } else if (month === 12 || month <= 2) {
    season = 'winter';
  }

  return {
    location: null,
    weather: null,
    time: {
      timestamp: now.getTime(),
      meal_time: mealTime,
      season,
      day_of_week: now.getDay(),
      hour,
    },
  };
}

const ContextSkeleton = () => (
  <View className="recommend-container skeleton">
    <View className="skeleton-header" />
    <View className="skeleton-card" style={{ height: '200rpx' }} />
    <View className="skeleton-card" style={{ height: '150rpx' }} />
    <View className="skeleton-card" style={{ height: '150rpx' }} />
  </View>
);

const PermissionRequest = ({
  authStatus,
  onRetry,
  onSelectCity,
  onSkipLocation,
}: {
  authStatus: LocationAuthStatus;
  onRetry: () => void;
  onSelectCity: () => void;
  onSkipLocation: () => void;
}) => {
  const handleOpenSetting = async () => {
    try {
      await Taro.openSetting();
      onRetry();
    } catch (err) {
      console.error('[Permission] 打开设置失败:', err);
    }
  };

  const isDenied = authStatus === 'denied';

  return (
    <View className="permission-container">
      <View className="permission-header">
        <View className="permission-icon-wrapper">
          <View className="permission-icon">📍</View>
        </View>
        <Text className="permission-title">获取城市以结合天气推荐</Text>
        <Text className="permission-subtitle">
          也可以跳过定位，直接按口味偏好与时段推荐
        </Text>
      </View>

      <View className="permission-features">
        <View className="feature-item">
          <View className="feature-icon">🌤️</View>
          <View className="feature-content">
            <Text className="feature-title">结合天气温度</Text>
            <Text className="feature-desc">
              雨天冷天推暖胃汤煲，天热推清爽开胃
            </Text>
          </View>
        </View>
        <View className="feature-item">
          <View className="feature-icon">⏰</View>
          <View className="feature-content">
            <Text className="feature-title">匹配用餐时段</Text>
            <Text className="feature-desc">早中晚餐与夜宵自动切换合适菜式</Text>
          </View>
        </View>
        <View className="feature-item">
          <View className="feature-icon">🎯</View>
          <View className="feature-content">
            <Text className="feature-title">严格遵守偏好与忌口</Text>
            <Text className="feature-desc">自动避开过敏原和忌口食材</Text>
          </View>
        </View>
      </View>

      {isDenied ? (
        <ActionButton
          variant="primary"
          className="permission-btn"
          onClick={handleOpenSetting}
        >
          去设置开启定位
        </ActionButton>
      ) : (
        <ActionButton
          variant="primary"
          className="permission-btn"
          onClick={onRetry}
        >
          授权位置
        </ActionButton>
      )}
      <ActionButton
        variant="secondary"
        className="permission-btn mt-[20rpx]"
        onClick={onSelectCity}
      >
        手动选择城市
      </ActionButton>
      <View
        className="mt-[24rpx] py-[12rpx] text-center"
        onClick={onSkipLocation}
      >
        <Text className="text-[26rpx] text-[#8C8C8C] underline">
          暂不定位，直接按偏好推荐
        </Text>
      </View>

      <View className="permission-privacy">
        <Text className="privacy-icon">🔒</Text>
        <Text className="privacy-text">
          {isDenied
            ? '您之前拒绝了位置授权，可在设置中开启或直接选择城市'
            : '我们仅用于查询所在城市天气，不会保存您的精确位置'}
        </Text>
      </View>
    </View>
  );
};

const ErrorState = ({
  message,
  onRetry,
  errorType = 'general',
}: {
  message: string;
  onRetry: () => void;
  errorType?: 'network' | 'auth' | 'general';
}) => {
  const errorConfig = {
    network: {
      illustration: '🍳',
      title: '网络似乎开小差了',
      subtitle: '请检查您的网络连接',
      color: '#3498db',
    },
    auth: {
      illustration: '🍳',
      title: '登录状态已失效',
      subtitle: '重新加载将自动恢复',
      color: '#9b59b6',
    },
    general: {
      illustration: '🍳',
      title: '出了点小问题',
      subtitle: message || '请稍后再试',
      color: '#e67e22',
    },
  };

  const config = errorConfig[errorType];

  return (
    <View className="error-page">
      <View className="error-bg-decoration">
        <View className="bg-circle bg-circle-1" />
        <View className="bg-circle bg-circle-2" />
        <View className="bg-circle bg-circle-3" />
      </View>

      <View className="error-content">
        <View className="error-illustration">
          <View
            className="illustration-glow"
            style={{ background: config.color }}
          />
          <View className="illustration-icon">{config.illustration}</View>
          <View className="illustration-ring" />
          <View className="illustration-ring illustration-ring-2" />
        </View>

        <View className="error-text">
          <Text className="error-title">{config.title}</Text>
          <Text className="error-subtitle">{config.subtitle}</Text>
        </View>

        <View className="error-actions">
          <View className="retry-btn" onClick={onRetry}>
            <View className="retry-btn-bg" />
            <View className="retry-btn-content">
              <Text className="retry-icon">↻</Text>
              <Text className="retry-text">重新加载</Text>
            </View>
          </View>

          <View
            className="home-link"
            onClick={() => Taro.switchTab({ url: '/pages/index/index' })}
          >
            <Text className="home-text">返回首页</Text>
          </View>
        </View>
      </View>

      <View className="error-footer">
        <View className="footer-tips">
          <View className="tip-row">
            <Text className="tip-icon">🍳</Text>
            <Text className="tip-label">检查网络连接</Text>
          </View>
          <View className="tip-divider" />
          <View className="tip-row">
            <Text className="tip-icon">🍳</Text>
            <Text className="tip-label">开启位置权限</Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const Recommend = () => {
  const [state, setState] = useState<PageState>('loading');
  const [location, setLocation] = useState<LocationInfo | null>(null);
  const [context, setContext] = useState<ContextResponse | null>(null);
  const [error, setError] = useState<string>('');
  const [errorType, setErrorType] = useState<'network' | 'auth' | 'general'>(
    'general'
  );
  const [refreshing, setRefreshing] = useState(false);
  const [locationAuthStatus, setLocationAuthStatus] =
    useState<LocationAuthStatus>('not_determined');
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [selectedCity, setSelectedCity] = useState<PresetCity | null>(() =>
    getSavedManualCity()
  );

  // 推荐结果与筛选状态
  const [activePresetKey, setActivePresetKey] = useState<string>('all');
  const [recommendations, setRecommendations] =
    useState<RecommendResponse | null>(null);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string>('');
  const [isUserLoggedIn, setIsUserLoggedIn] = useState(false);
  const [keepRecipeIds, setKeepRecipeIds] = useState<Set<string>>(new Set());
  const [newRecipeIds, setNewRecipeIds] = useState<Set<string>>(new Set());

  const cookingItems = useCookingListStore(s => s.items);
  const addCookingItem = useCookingListStore(s => s.addItem);

  const cookingIdSet = useMemo(
    () => new Set(cookingItems.map(item => item.id)),
    [cookingItems]
  );

  const activeFilters = useMemo<RecommendFilters>(() => {
    const preset = FILTER_PRESETS.find(p => p.key === activePresetKey);
    return preset ? preset.filters : {};
  }, [activePresetKey]);

  const ensureLogin = useCallback(async (): Promise<boolean> => {
    if (isLoggedIn()) {
      const token = await ensureValidToken();
      if (token) return true;
    }
    try {
      await wxLogin();
      return true;
    } catch (err) {
      console.error('[Recommend] 静默登录失败:', err);
      return false;
    }
  }, []);

  const fetchLocation = useCallback(async () => {
    setState('loading');
    const loc = await getFuzzyLocation();
    if (loc) {
      setLocation(loc);
      return loc;
    }
    const authStatus = await checkLocationAuth();
    setLocationAuthStatus(authStatus);
    setState('permission');
    return null;
  }, []);

  const loadRecommendations = useCallback(
    async (options?: {
      isRefresh?: boolean;
      overrideLocation?: LocationInfo | null;
      overrideFilters?: RecommendFilters;
      silent?: boolean;
    }) => {
      const isRefresh = options?.isRefresh ?? false;
      const targetLocation =
        options && 'overrideLocation' in options
          ? options.overrideLocation
          : location;
      const targetFilters = options?.overrideFilters ?? activeFilters;

      try {
        setRecLoading(true);
        setRecError('');

        try {
          await ensureLogin();
          setIsUserLoggedIn(isLoggedIn());
        } catch {
          // 未登录仍可按天气、时段与筛选条件推荐
        }

        let excludeIds: string[] | undefined;
        let keepRecipes: RecommendRecipeItem[] = [];
        const targetCount = 6;

        if (isRefresh && recommendations) {
          excludeIds = recommendations.recipes.map(r => r.id);
          keepRecipes = recommendations.recipes.filter(r =>
            keepRecipeIds.has(r.id)
          );
        }

        const needCount = targetCount - keepRecipes.length;
        if (needCount <= 0) {
          setRecLoading(false);
          Taro.showToast({ title: '您已保留全部菜品', icon: 'none' });
          return;
        }

        const result = await fetchRecommendations(
          targetLocation,
          needCount,
          excludeIds,
          targetFilters
        );

        const newIds = new Set(result.recipes.map(r => r.id));
        setNewRecipeIds(newIds);

        const mergedRecipes = [...keepRecipes, ...result.recipes];
        setRecommendations({
          recipes: mergedRecipes,
          summary: result.summary,
          remaining: result.remaining,
          applied_preferences: result.applied_preferences,
          filtered_count: result.filtered_count,
        });

        setRecLoading(false);
        if (isRefresh && !options?.silent) {
          showMessage({ message: '已为你换一批好菜', type: 'success' });
        }
      } catch (err: unknown) {
        console.error('[Recommend] 加载推荐失败:', err);
        setRecLoading(false);
        const errorMessage =
          err instanceof Error && err.message
            ? err.message
            : '推荐加载失败，请重试';
        setRecError(errorMessage);
        if (!options?.silent) {
          showMessage({ message: errorMessage, type: 'error' });
        }
      }
    },
    [location, activeFilters, ensureLogin, recommendations, keepRecipeIds]
  );

  const fetchContextAndRecommend = useCallback(
    async (loc: LocationInfo) => {
      try {
        setState('loading');
        const result = await getContext(loc);
        setContext(result);
        setState('success');
        setError('');
        setErrorType('general');
        void loadRecommendations({
          overrideLocation: loc,
          silent: true,
        });
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : '';
        console.error('[Context] 获取失败:', err);

        if (errorMsg.includes('登录') || errorMsg.includes('401')) {
          try {
            await wxLogin();
            const result = await getContext(loc);
            setContext(result);
            setState('success');
            setError('');
            void loadRecommendations({
              overrideLocation: loc,
              silent: true,
            });
            return;
          } catch (retryErr: unknown) {
            console.error('[Context] 重试失败:', retryErr);
            setError('登录失败，请重试');
            setErrorType('auth');
            setState('error');
          }
        } else if (
          errorMsg.includes('网络') ||
          errorMsg.includes('timeout') ||
          errorMsg.includes('请求失败')
        ) {
          setError('网络连接失败，请检查网络后重试');
          setErrorType('network');
          setState('error');
        } else {
          setError(errorMsg || '获取信息失败，请稍后重试');
          setErrorType('general');
          setState('error');
        }
      }
    },
    [loadRecommendations]
  );

  const init = useCallback(async () => {
    setState('loading');
    const loggedIn = await ensureLogin();
    setIsUserLoggedIn(loggedIn && isLoggedIn());
    if (!loggedIn) {
      setError('登录失败，请稍后重试');
      setState('error');
      return;
    }

    const savedCity = getSavedManualCity();
    if (savedCity) {
      const manualLoc: LocationInfo = {
        latitude: savedCity.latitude,
        longitude: savedCity.longitude,
      };
      setSelectedCity(savedCity);
      setLocation(manualLoc);
      await fetchContextAndRecommend(manualLoc);
      return;
    }

    const loc = await fetchLocation();
    if (loc) {
      await fetchContextAndRecommend(loc);
    }
  }, [ensureLogin, fetchLocation, fetchContextAndRecommend]);

  const handleSelectManualCity = useCallback(
    async (city: PresetCity) => {
      setCityPickerVisible(false);
      saveManualCity(city);
      setSelectedCity(city);
      clearRecommendCache();
      setRecommendations(null);
      setKeepRecipeIds(new Set());
      setNewRecipeIds(new Set());

      const manualLoc: LocationInfo = {
        latitude: city.latitude,
        longitude: city.longitude,
      };
      setLocation(manualLoc);

      const loggedIn = await ensureLogin();
      setIsUserLoggedIn(loggedIn && isLoggedIn());
      if (!loggedIn) {
        setError('登录失败，请稍后重试');
        setErrorType('auth');
        setState('error');
        return;
      }
      await fetchContextAndRecommend(manualLoc);
    },
    [ensureLogin, fetchContextAndRecommend]
  );

  const handleUseCurrentLocation = useCallback(async () => {
    setCityPickerVisible(false);
    clearManualCity();
    setSelectedCity(null);
    clearRecommendCache();
    setRecommendations(null);
    setKeepRecipeIds(new Set());
    setNewRecipeIds(new Set());
    await init();
  }, [init]);

  const handleSkipLocation = useCallback(() => {
    setLocation(null);
    setSelectedCity(null);
    setContext(getLocalFallbackContext());
    setState('success');
    clearRecommendCache();
    void loadRecommendations({
      overrideLocation: null,
      silent: true,
    });
  }, [loadRecommendations]);

  const handleSelectPreset = useCallback(
    (preset: FilterPreset) => {
      if (preset.key === activePresetKey || recLoading) return;
      setActivePresetKey(preset.key);
      setKeepRecipeIds(new Set());
      void loadRecommendations({
        overrideFilters: preset.filters,
        silent: true,
      });
    },
    [activePresetKey, recLoading, loadRecommendations]
  );

  const handleAddToCookingList = useCallback(
    (recipe: RecommendRecipeItem) => {
      addCookingItem({
        id: recipe.id,
        name: recipe.name,
        description: recipe.description,
        image_path: recipe.image_path,
        category: recipe.category,
        tags: recipe.tags,
      });
      showMessage({
        message: `已将「${recipe.name}」加入今日菜单`,
        type: 'success',
      });
    },
    [addCookingItem]
  );

  const handleOpenPreferences = useCallback(async () => {
    if (!isLoggedIn()) {
      const ok = await ensureLogin();
      if (!ok) {
        Taro.showToast({ title: '请先登录', icon: 'none' });
        return;
      }
      setIsUserLoggedIn(true);
    }
    Taro.navigateTo({ url: '/pages/profile/preference' });
  }, [ensureLogin]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await ensureLogin();
      clearRecommendCache();
      if (location) {
        const result = await getContext(location);
        setContext(result);
      } else {
        setContext(getLocalFallbackContext());
      }
      await loadRecommendations({ silent: true });
      Taro.showToast({ title: '已刷新推荐', icon: 'success' });
    } catch {
      Taro.showToast({ title: '刷新失败', icon: 'none' });
    } finally {
      setRefreshing(false);
    }
  }, [ensureLogin, location, loadRecommendations]);

  const onRefresh = useCallback(async () => {
    await refresh();
  }, [refresh]);

  const checkLoginStatus = useCallback(() => {
    setIsUserLoggedIn(isLoggedIn());
  }, []);

  const locationRef = React.useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  const filtersRef = React.useRef(activeFilters);
  useEffect(() => {
    filtersRef.current = activeFilters;
  }, [activeFilters]);

  const stateRef = React.useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const restoreOrRefreshCache = useCallback(() => {
    const cached = getCachedRecommendations(
      locationRef.current,
      filtersRef.current
    );
    if (cached) {
      setRecommendations(cached);
      setRecLoading(false);
      setRecError('');
      return;
    }

    const cacheSnapshot = getRecommendCacheState();
    if (cacheSnapshot.loading) {
      setRecLoading(true);
      setRecError('');
      return;
    }

    // 偏好设置保存后会清空缓存，回到推荐页时自动按最新偏好重算
    if (stateRef.current === 'success' && !cacheSnapshot.result) {
      void loadRecommendations({
        overrideLocation: locationRef.current,
        overrideFilters: filtersRef.current,
        silent: true,
      });
    }
  }, [loadRecommendations]);

  useEffect(() => {
    init();
    checkLoginStatus();
  }, [init, checkLoginStatus]);

  useEffect(() => {
    const unsubscribe = subscribeRecommendEvents({
      onSuccess: result => {
        setRecommendations(result);
        setRecLoading(false);
        setRecError('');
      },
      onError: errMsg => {
        setRecError(errMsg);
        setRecLoading(false);
      },
    });
    return unsubscribe;
  }, []);

  Taro.useDidShow(() => {
    checkLoginStatus();
    restoreOrRefreshCache();
  });

  const getDayOfWeekName = (day: number) => {
    const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return names[day] || '';
  };

  if (state === 'loading') {
    return <ContextSkeleton />;
  }

  const cityPickerSheet = (
    <BottomSheet
      open={cityPickerVisible}
      title="选择所在城市"
      onClose={() => setCityPickerVisible(false)}
    >
      <View className="flex flex-col gap-[24rpx] pb-[16rpx]">
        <View
          className="flex items-center justify-between rounded-[16rpx] bg-surface px-[24rpx] py-[20rpx]"
          onClick={handleUseCurrentLocation}
        >
          <View className="flex items-center gap-[12rpx]">
            <Text className="text-[28rpx]">📍</Text>
            <Text className="text-[28rpx] font-medium text-ink">
              重新获取当前定位
            </Text>
          </View>
          <Icon name="chevron-right" size={16} color="#999999" />
        </View>
        <View className="grid grid-cols-3 gap-[16rpx]">
          {PRESET_CITIES.map(city => {
            const isActive = selectedCity?.name === city.name;
            return (
              <View
                key={city.name}
                className={`flex items-center justify-center rounded-[16rpx] border border-solid py-[18rpx] text-[26rpx] ${
                  isActive
                    ? 'border-primary bg-primary/10 font-semibold text-primary'
                    : 'border-line bg-white text-ink'
                }`}
                onClick={() => handleSelectManualCity(city)}
              >
                <Text>{city.name}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </BottomSheet>
  );

  if (state === 'permission') {
    return (
      <>
        <PermissionRequest
          authStatus={locationAuthStatus}
          onRetry={handleUseCurrentLocation}
          onSelectCity={() => setCityPickerVisible(true)}
          onSkipLocation={handleSkipLocation}
        />
        {cityPickerSheet}
      </>
    );
  }

  if (state === 'error') {
    return <ErrorState message={error} onRetry={init} errorType={errorType} />;
  }

  const appliedPrefs = recommendations?.applied_preferences;
  const restrictionLabels = [
    ...(appliedPrefs?.allergies ?? []),
    ...(appliedPrefs?.taboos ?? []),
  ];
  const hasAnyPrefs =
    (appliedPrefs?.flavors?.length ?? 0) > 0 || restrictionLabels.length > 0;

  return (
    <View className="recommend-page">
      <ToastMessage />
      <ScrollView
        className="recommend-container"
        scrollY
        enhanced
        showScrollbar={false}
        refresherEnabled
        refresherTriggered={refreshing}
        onRefresherRefresh={onRefresh}
        refresherBackground="#FFF9F5"
      >
        {/* 场景与天气卡片 */}
        {context && (
          <View className="weather-card">
            <View className="card-header">
              <View
                className="location flex items-center gap-[8rpx]"
                onClick={() => setCityPickerVisible(true)}
              >
                <Text>
                  📍{' '}
                  {context.location?.city || selectedCity?.name || '选择城市'}
                  {context.location?.district &&
                    ` · ${context.location.district}`}
                </Text>
                <Icon name="chevron-down" size={14} color="#666666" />
              </View>
              {context.time && (
                <Text className="datetime">
                  {getDayOfWeekName(context.time.day_of_week)}{' '}
                  {String(context.time.hour).padStart(2, '0')}:
                  {String(new Date().getMinutes()).padStart(2, '0')}
                </Text>
              )}
            </View>

            <View className="weather-main">
              <Text className="weather-icon">
                {getWeatherTheme(context.weather?.weather || '').icon}
              </Text>
              <View className="data-row">
                <View className="data-item">
                  <View className="data-value-row">
                    <Text className="data-value">
                      {context.weather?.temperature ?? '--'}
                    </Text>
                    <Text className="data-unit">°C</Text>
                  </View>
                  <Text className="data-label">温度</Text>
                </View>
                {context.weather?.humidity != null && (
                  <View className="data-item">
                    <View className="data-value-row">
                      <Text className="data-value">
                        {context.weather.humidity}
                      </Text>
                      <Text className="data-unit">%</Text>
                    </View>
                    <Text className="data-label">湿度</Text>
                  </View>
                )}
              </View>
              <Text className="weather-desc">
                {context.weather?.weather || '未定位'}
              </Text>
            </View>

            {context.time && (
              <View className="card-footer">
                <View className="info-item">
                  <Text className="info-label">用餐</Text>
                  <Text className="info-value">
                    {getMealTimeName(context.time.meal_time)}
                  </Text>
                </View>
                <View className="info-item">
                  <Text className="info-label">时节</Text>
                  <Text className="info-value">
                    {getSeasonName(context.time.season)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* 偏好驱动推荐区 */}
        <View className="ai-recommend-section">
          <View className="section-header">
            <View className="header-badge">
              <Text className="badge-icon">🍽️</Text>
              <Text className="badge-text">口味与场景匹配</Text>
            </View>
            <Text className="section-title">今日推荐</Text>
            <Text className="section-desc">
              结合你的口味偏好、忌口过滤、天气与用餐时段实时匹配
            </Text>
          </View>

          {/* 饮食偏好生效条 */}
          <View className="pref-banner" onClick={handleOpenPreferences}>
            <View className="pref-banner-main">
              {hasAnyPrefs ? (
                <>
                  <Text className="pref-banner-title">已启用个人饮食偏好</Text>
                  <View className="pref-tags">
                    {appliedPrefs?.flavors?.slice(0, 3).map(item => (
                      <Text key={`f-${item}`} className="pref-pill flavor">
                        喜 {item}
                      </Text>
                    ))}
                    {restrictionLabels.slice(0, 3).map(item => (
                      <Text key={`r-${item}`} className="pref-pill restrict">
                        避 {item}
                      </Text>
                    ))}
                  </View>
                </>
              ) : (
                <>
                  <Text className="pref-banner-title">
                    {isUserLoggedIn
                      ? '设置口味、忌口与过敏信息'
                      : '登录后按你的口味与忌口自动过滤'}
                  </Text>
                  <Text className="pref-banner-sub">
                    选好后推荐将自动避开忌口与过敏菜谱
                  </Text>
                </>
              )}
            </View>
            <View className="pref-banner-action">
              <Text className="pref-action-text">
                {hasAnyPrefs ? '调整' : '去设置'}
              </Text>
              <Icon name="chevron-right" size={14} color="#E8503A" />
            </View>
          </View>

          {/* 快捷场景筛选 */}
          <ScrollView
            className="filter-scroll"
            scrollX
            enhanced
            showScrollbar={false}
          >
            <View className="filter-chips">
              {FILTER_PRESETS.map(preset => {
                const isActive = activePresetKey === preset.key;
                return (
                  <View
                    key={preset.key}
                    className={`filter-chip ${isActive ? 'active' : ''}`}
                    onClick={() => handleSelectPreset(preset)}
                  >
                    <Text className="filter-chip-text">{preset.label}</Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          {/* 错误提示 */}
          {recError && (
            <View className="generate-container">
              <View className="error-tip-card">
                <View className="error-tip-content">
                  <Text className="error-tip-icon">⚠️</Text>
                  <View className="error-tip-text">
                    <Text className="error-tip-title">加载失败</Text>
                    <Text className="error-tip-message">{recError}</Text>
                  </View>
                </View>
                <View
                  className="error-tip-close"
                  onClick={() => setRecError('')}
                >
                  <Text>✕</Text>
                </View>
              </View>
            </View>
          )}

          {/* 加载中初始占位 */}
          {recLoading && !recommendations ? (
            <View className="recommend-loading-box">
              <View className="refresh-spinner-lg" />
              <Text className="recommend-loading-text">
                正在按你的偏好与天气匹配菜品...
              </Text>
            </View>
          ) : recommendations ? (
            <View className="ai-results">
              {recommendations.recipes.length > 0 ? (
                <>
                  <View className="ai-results-header">
                    <View className="header-left">
                      <Text className="results-summary">
                        {recommendations.summary ||
                          `为您精选 ${recommendations.recipes.length} 道好菜`}
                      </Text>
                      {keepRecipeIds.size > 0 && (
                        <Text className="remaining-count">
                          已保留 {keepRecipeIds.size} 道，换一批将保留它们
                        </Text>
                      )}
                    </View>
                    <View
                      className={`refresh-btn ${recLoading ? 'loading' : ''}`}
                      onClick={() => {
                        if (recLoading) return;
                        void loadRecommendations({ isRefresh: true });
                      }}
                    >
                      {recLoading ? (
                        <>
                          <View className="refresh-spinner" />
                          <Text className="refresh-text">匹配中</Text>
                        </>
                      ) : (
                        <>
                          <Text className="refresh-icon">↻</Text>
                          <Text className="refresh-text">换一批</Text>
                        </>
                      )}
                    </View>
                  </View>

                  <View className="recipes-list">
                    {recommendations.recipes.map((recipe, index) => {
                      const isKept = keepRecipeIds.has(recipe.id);
                      const isNew = newRecipeIds.has(recipe.id);
                      const inMenu = cookingIdSet.has(recipe.id);
                      const previewTags = [
                        ...(recipe.tags?.cuisines ?? []),
                        ...(recipe.tags?.flavors ?? []),
                      ].slice(0, 2);

                      return (
                        <View
                          key={recipe.id}
                          className={`recipe-card-wrapper ${isKept ? 'kept' : ''} ${isNew ? 'animate-in' : ''}`}
                          style={
                            isNew
                              ? { animationDelay: `${index * 0.06}s` }
                              : undefined
                          }
                        >
                          {/* 换一批保留按钮 */}
                          <View
                            className={`keep-btn ${isKept ? 'active' : ''}`}
                            onClick={e => {
                              e.stopPropagation();
                              setKeepRecipeIds(prev => {
                                const next = new Set(prev);
                                if (next.has(recipe.id)) {
                                  next.delete(recipe.id);
                                } else {
                                  next.add(recipe.id);
                                }
                                return next;
                              });
                            }}
                          >
                            <Text className="keep-icon">
                              {isKept ? '🔖' : '🏷️'}
                            </Text>
                          </View>

                          {/* 菜品封面 */}
                          <View
                            className="recipe-cover"
                            onClick={() =>
                              Taro.navigateTo({
                                url: `/pages/recipe/detail?id=${recipe.id}`,
                              })
                            }
                          >
                            <Image
                              className="cover-image"
                              src={
                                recipe.image_path ||
                                'https://via.placeholder.com/400x300'
                              }
                              mode="aspectFill"
                            />
                            <View className="cover-overlay">
                              <Text className="recipe-name">{recipe.name}</Text>
                              <View className="recipe-meta">
                                {recipe.total_time_minutes != null &&
                                  recipe.total_time_minutes > 0 && (
                                    <Text className="meta-item">
                                      ⏱ {recipe.total_time_minutes}分钟
                                    </Text>
                                  )}
                                <Text className="meta-item">
                                  🔥{' '}
                                  {['简单', '较易', '中等', '较难', '困难'][
                                    recipe.difficulty - 1
                                  ] || '家常'}
                                </Text>
                              </View>
                            </View>
                          </View>

                          {/* 推荐理由 + 一键加入菜单 */}
                          <View className="reason-section">
                            <View className="reason-accent" />
                            <View className="reason-content">
                              <Text className="reason-badge">💡 匹配依据</Text>
                              <Text className="reason-text">
                                {recipe.reason}
                              </Text>
                              <View className="recipe-card-footer">
                                <View className="recipe-mini-tags">
                                  {previewTags.map(tagLabel => (
                                    <Text
                                      key={tagLabel}
                                      className="recipe-mini-tag"
                                    >
                                      {tagLabel}
                                    </Text>
                                  ))}
                                </View>
                                <View
                                  className={`menu-add-btn ${inMenu ? 'added' : ''}`}
                                  onClick={e => {
                                    e.stopPropagation();
                                    handleAddToCookingList(recipe);
                                  }}
                                >
                                  <Text className="menu-add-text">
                                    {inMenu ? '✓ 已在菜单' : '+ 加入菜单'}
                                  </Text>
                                </View>
                              </View>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </>
              ) : (
                <View className="ai-empty-state">
                  <Text className="empty-icon">🍽️</Text>
                  <Text className="empty-title">暂无匹配的菜品</Text>
                  <Text className="empty-desc">
                    {recommendations.summary || '可放宽筛选条件或换个分类试试'}
                  </Text>
                  <View
                    className={`retry-btn ${recLoading ? 'loading' : ''}`}
                    onClick={() => {
                      if (recLoading) return;
                      if (activePresetKey !== 'all') {
                        setActivePresetKey('all');
                        void loadRecommendations({
                          overrideFilters: {},
                          silent: true,
                        });
                      } else {
                        void loadRecommendations({ isRefresh: false });
                      }
                    }}
                  >
                    <Text>
                      {activePresetKey !== 'all' ? '清空筛选再试' : '重新匹配'}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          ) : (
            <View className="generate-container">
              <View
                className={`smart-generate-btn ${recLoading ? 'loading' : ''}`}
                onClick={
                  recLoading
                    ? undefined
                    : () => void loadRecommendations({ isRefresh: false })
                }
              >
                <View className="btn-content">
                  <Text className="btn-icon">🍽️</Text>
                  <Text className="btn-main-text">重新获取今日推荐</Text>
                </View>
              </View>
            </View>
          )}
        </View>

        <View className="bottom-spacer" />
      </ScrollView>
      {cityPickerSheet}
    </View>
  );
};

export default Recommend;
