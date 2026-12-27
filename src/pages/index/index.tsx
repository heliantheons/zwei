import { useState, useEffect, useCallback } from 'react';
import { View, Text, Image, Swiper, SwiperItem } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Icon } from '@/components/ui';
import {
  getBanners,
  getHotRecipes,
  type BannerItem,
} from '../../services/home';
import type { RecipeListItem } from '../../services/recipe';
import { listUserStores, type UserStoreItem } from '../../services/store';
import { isLoggedIn } from '../../services/user';
import RecipeCard from '../../components/RecipeCard/index';
import zweiMark from '../../assets/brand/zwei.svg';
import './index.scss';

const HomeSkeleton = () => (
  <View className="home-container skeleton">
    <View className="skeleton-banner" />
    <View className="skeleton-actions">
      {[1, 2, 3].map(i => (
        <View key={i} className="skeleton-action-item" />
      ))}
    </View>
    <View className="skeleton-section">
      <View className="skeleton-section-title" />
      <View className="skeleton-grid">
        {[1, 2, 3, 4].map(i => (
          <View key={i} className="skeleton-grid-item" />
        ))}
      </View>
    </View>
  </View>
);

const Index = () => {
  const [loading, setLoading] = useState(true);
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [hotRecipes, setHotRecipes] = useState<RecipeListItem[]>([]);
  const [savedStores, setSavedStores] = useState<UserStoreItem[]>([]);

  const loadHomeData = useCallback(async () => {
    setLoading(true);
    try {
      const [bannersData, hotData, storesData] = await Promise.all([
        getBanners().catch(() => []),
        getHotRecipes(6).catch(() => []),
        isLoggedIn() ? listUserStores().catch(() => []) : Promise.resolve([]),
      ]);
      setBanners(bannersData || []);
      setHotRecipes(hotData || []);
      setSavedStores((storesData || []).slice(0, 3));
    } catch (error) {
      console.error('加载首页数据失败:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  const navigateToRecommend = useCallback(() => {
    Taro.switchTab({
      url: '/pages/recommend/index',
    });
  }, []);

  const navigateToRecipeDetail = useCallback((recipeId: string) => {
    Taro.navigateTo({
      url: `/pages/recipe/detail?id=${recipeId}`,
    });
  }, []);

  const handleBannerClick = useCallback(
    (banner: BannerItem) => {
      if (banner.link_type === 'recipe' && banner.link) {
        navigateToRecipeDetail(banner.link);
      } else if (banner.link_type === 'url' && banner.link) {
        Taro.setClipboardData({ data: banner.link });
      }
    },
    [navigateToRecipeDetail]
  );

  useEffect(() => {
    loadHomeData();
  }, [loadHomeData]);

  Taro.useDidShow(() => {
    if (isLoggedIn()) {
      listUserStores()
        .then(list => setSavedStores((list || []).slice(0, 3)))
        .catch(() => {});
    }
  });

  useEffect(() => {
    Taro.eventCenter.on('pullDownRefresh', () => {
      loadHomeData().then(() => {
        Taro.stopPullDownRefresh();
      });
    });
    return () => {
      Taro.eventCenter.off('pullDownRefresh');
    };
  }, [loadHomeData]);

  if (loading) {
    return <HomeSkeleton />;
  }

  return (
    <View className="home-container">
      {/* 顶部 Banner 轮播 */}
      {banners.length > 0 ? (
        <Swiper
          className="banner-swiper"
          indicatorDots
          indicatorColor="rgba(255,255,255,0.4)"
          indicatorActiveColor="#fff"
          autoplay
          circular
          interval={4000}
        >
          {banners.map(banner => (
            <SwiperItem
              key={banner.id}
              onClick={() => handleBannerClick(banner)}
            >
              <View className="banner-item">
                <Image
                  src={banner.image_url}
                  className="banner-image"
                  mode="aspectFill"
                />
                {banner.title && (
                  <View className="banner-overlay">
                    <Text className="banner-title">{banner.title}</Text>
                  </View>
                )}
              </View>
            </SwiperItem>
          ))}
        </Swiper>
      ) : (
        <View className="banner-section">
          <View className="banner-content">
            <Image src={zweiMark} className="brand-mark" mode="aspectFit" />
            <Text className="brand-name">Zwei</Text>
            <Text className="banner-main-title">今天吃什么？</Text>
            <Text className="banner-subtitle">
              搜想吃的门店，在家轻松做出来
            </Text>
            <View
              className="banner-button"
              onClick={() => Taro.navigateTo({ url: '/pages/store/index' })}
            >
              <Icon name="search" size={16} color="#fff" />
              <Text className="banner-button-text">搜门店 · 找做法</Text>
            </View>
          </View>
        </View>
      )}

      {/* 快捷入口 */}
      <View className="quick-actions">
        <View
          className="action-item"
          onClick={() => Taro.navigateTo({ url: '/pages/store/index' })}
        >
          <View className="action-icon">🏪</View>
          <Text className="action-text">想吃的店</Text>
        </View>
        <View className="action-item" onClick={navigateToRecommend}>
          <View className="action-icon recommend-icon">✨</View>
          <Text className="action-text">今日推荐</Text>
        </View>
        <View
          className="action-item"
          onClick={() => Taro.switchTab({ url: '/pages/recipe/index' })}
        >
          <View className="action-icon recipe-icon">📖</View>
          <Text className="action-text">菜谱</Text>
        </View>
      </View>

      {/* 我的想吃门店快览 */}
      {savedStores.length > 0 && (
        <View className="section">
          <View className="section-header">
            <Text className="section-title">🏪 想吃的门店</Text>
            <Text
              className="section-more"
              onClick={() => Taro.navigateTo({ url: '/pages/store/index' })}
            >
              全部 <Icon name="chevron-right" size={14} color="#999" />
            </Text>
          </View>
          <View className="flex flex-col gap-[14rpx] px-[20rpx]">
            {savedStores.map(item => {
              const st = item.store;
              if (!st) return null;
              return (
                <View
                  key={item.store_id}
                  className="flex items-center justify-between rounded-[20rpx] bg-white px-[24rpx] py-[20rpx] shadow-card"
                  onClick={() => Taro.navigateTo({ url: '/pages/store/index' })}
                >
                  <View className="min-w-0 flex-1 pr-[12rpx]">
                    <Text className="block truncate text-[28rpx] font-bold text-ink">
                      {st.name}
                    </Text>
                    <Text className="mt-[6rpx] block truncate text-[22rpx] text-ink-hint">
                      {st.dishes.length > 0
                        ? st.dishes.map(d => d.name).join(' · ')
                        : [st.city, st.cuisine].filter(Boolean).join(' · ') ||
                          '点击添加招牌菜'}
                    </Text>
                  </View>
                  <Text className="shrink-0 text-[22rpx] font-medium text-primary">
                    去看看 ›
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* 热门菜谱 */}
      {hotRecipes.length > 0 && (
        <View className="section">
          <View className="section-header">
            <Text className="section-title">🔥 热门菜谱</Text>
            <Text
              className="section-more"
              onClick={() => Taro.switchTab({ url: '/pages/recipe/index' })}
            >
              更多 <Icon name="chevron-right" size={14} color="#999" />
            </Text>
          </View>
          <View className="recipe-grid">
            {hotRecipes.map(recipe => (
              <RecipeCard key={recipe.id} recipe={recipe} layout="grid" />
            ))}
          </View>
        </View>
      )}

      {hotRecipes.length === 0 && (
        <View className="empty-state">
          <View className="empty-icon">🍳</View>
          <Text className="empty-text">暂无菜谱数据</Text>
          <View
            className="empty-action"
            onClick={() => Taro.switchTab({ url: '/pages/recipe/index' })}
          >
            <Text>去看看菜谱</Text>
          </View>
        </View>
      )}

      <View className="bottom-spacer" />
    </View>
  );
};

export default Index;
