import { useState, useEffect, useCallback } from 'react';
import { View, Text, OpenData, Image } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Icon } from '@/components/ui';
import { getPlatformCapabilities } from '@/platform';
import { useAuthStore, useCookingListStore } from '@/stores';
import {
  wxLogin,
  logout,
  isLoggedIn,
  fetchProfile,
  fetchStats,
} from '../../services/user';
import footprintIcon from '../../assets/icons/footprint.svg';
import cartIcon from '../../assets/icons/cart.svg';
import starIcon from '../../assets/icons/star-outline.svg';
import './index.scss';

interface Stats {
  favorites: number;
  history: number;
  cookingList: number;
}

const Profile = () => {
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const userInfo = useAuthStore(state => state.userInfo);
  const setUserInfo = useAuthStore(state => state.setUserInfo);
  const cookingListCount = useCookingListStore(state => state.items.length);
  const hydrateCookingList = useCookingListStore(state => state.hydrate);
  const platformCaps = getPlatformCapabilities();
  const [stats, setStats] = useState<Omit<Stats, 'cookingList'>>({
    favorites: 0,
    history: 0,
  });

  // 自动静默登录
  const autoSilentLogin = useCallback(async () => {
    if (isLoggedIn()) {
      const profile = await fetchProfile();
      if (profile) {
        setUserInfo(profile);
        return;
      }
      logout();
    }

    setIsLoggingIn(true);
    try {
      await wxLogin();
      const profile = await fetchProfile();
      if (profile) {
        setUserInfo(profile);
      }
    } catch (err) {
      console.error('静默登录失败:', err);
    } finally {
      setIsLoggingIn(false);
    }
  }, [setUserInfo]);

  useEffect(() => {
    autoSilentLogin();
  }, [autoSilentLogin]);

  // 加载统计数据
  const loadStats = useCallback(async () => {
    hydrateCookingList();
    if (!isLoggedIn()) {
      setStats({ favorites: 0, history: 0 });
      return;
    }

    const backendStats = await fetchStats();
    if (backendStats) {
      setStats({
        favorites: backendStats.favorites,
        history: backendStats.history,
      });
    }
  }, [hydrateCookingList]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // 当页面显示时刷新数据
  Taro.useDidShow(async () => {
    hydrateCookingList();
    if (isLoggedIn()) {
      const profile = await fetchProfile();
      if (profile) {
        setUserInfo(profile);
      }
      loadStats();
    } else {
      setStats({ favorites: 0, history: 0 });
    }
  });

  const handleLogin = useCallback(async () => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    try {
      await wxLogin();
      const profile = await fetchProfile();
      if (profile) {
        setUserInfo(profile);
      }
    } catch (err) {
      console.error('登录失败:', err);
    } finally {
      setIsLoggingIn(false);
    }
  }, [isLoggingIn, setUserInfo]);

  const navigateToSettings = () => {
    Taro.navigateTo({ url: '/pages/profile/settings' });
  };

  const handleLogout = useCallback(() => {
    Taro.showModal({
      title: '确认退出',
      content: '确定要退出登录吗？',
      success: res => {
        if (res.confirm) {
          logout();
          setUserInfo(null);
          setStats({ favorites: 0, history: 0 });
        }
      },
    });
  }, [setUserInfo]);

  // 预览头像
  const handlePreviewAvatar = useCallback(
    (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      if (userInfo?.avatar) {
        Taro.previewImage({
          urls: [userInfo.avatar],
          current: userInfo.avatar,
        });
      }
    },
    [userInfo?.avatar]
  );

  return (
    <View className="profile-page">
      <View className="user-section">
        <View className="user-bg-pattern" />
        <View className="user-content">
          {isLoggedIn() ? (
            <View className="user-card" onClick={navigateToSettings}>
              <View className="user-info-row">
                <View className="user-avatar" onClick={handlePreviewAvatar}>
                  {userInfo?.avatar ? (
                    <Image
                      src={userInfo.avatar}
                      mode="aspectFill"
                      className="avatar-img"
                    />
                  ) : platformCaps.supportsOpenData ? (
                    <OpenData type="userAvatarUrl" />
                  ) : (
                    <View className="avatar-placeholder-inner">
                      <Icon name="user" size={48} color="#ccc" />
                    </View>
                  )}
                </View>
                <View className="user-info-detail">
                  <View className="user-name-row">
                    <Text className="nickname-text">
                      {userInfo?.nickname || 'Hi, 美食家'}
                    </Text>
                  </View>
                  <Text className="user-greeting">点击查看并编辑个人资料</Text>
                </View>
                <Icon
                  name="chevron-right"
                  size={20}
                  color="rgba(255,255,255,0.6)"
                />
              </View>
            </View>
          ) : (
            <View className="user-login-row" onClick={handleLogin}>
              <View className="user-avatar-placeholder">
                <Icon name="user" size={36} color="#ccc" />
              </View>
              <View className="login-info">
                <Text className="login-title">点击登录账户</Text>
                <Text className="login-subtitle">开启你的私人定制美食之旅</Text>
              </View>
            </View>
          )}
        </View>
      </View>

      <View className="stats-container">
        <View className="stats-card">
          <View
            className="stat-item"
            onClick={() => Taro.navigateTo({ url: '/pages/profile/favorites' })}
          >
            <View className="stat-icon-wrapper">
              <Image src={starIcon} className="stat-icon" />
              {stats.favorites > 0 && (
                <View className="stat-badge">
                  {stats.favorites > 99 ? '99+' : stats.favorites}
                </View>
              )}
            </View>
            <Text className="stat-label">收藏</Text>
          </View>
          <View className="stat-line" />
          <View
            className="stat-item"
            onClick={() => Taro.navigateTo({ url: '/pages/profile/history' })}
          >
            <View className="stat-icon-wrapper">
              <Image src={footprintIcon} className="stat-icon" />
              {stats.history > 0 && (
                <View className="stat-badge">
                  {stats.history > 99 ? '99+' : stats.history}
                </View>
              )}
            </View>
            <Text className="stat-label">足迹</Text>
          </View>
          <View className="stat-line" />
          <View
            className="stat-item"
            onClick={() => Taro.navigateTo({ url: '/pages/recipe/shopping' })}
          >
            <View className="stat-icon-wrapper">
              <Image src={cartIcon} className="stat-icon" />
              {cookingListCount > 0 && (
                <View className="stat-badge">
                  {cookingListCount > 99 ? '99+' : cookingListCount}
                </View>
              )}
            </View>
            <Text className="stat-label">清单</Text>
          </View>
        </View>
      </View>

      <View className="menu-section">
        <View className="menu-group">
          <View
            className="menu-item"
            onClick={() => Taro.navigateTo({ url: '/pages/profile/help' })}
          >
            <View className="menu-item-left">
              <View className="menu-icon-wrapper">
                <Icon name="help" size={20} color="#E8503A" />
              </View>
              <Text className="menu-title">帮助与反馈</Text>
            </View>
            <Icon name="chevron-right" size={16} color="#ccc" />
          </View>
          <View
            className="menu-item"
            onClick={() => {
              Taro.showModal({
                title: 'Zwei',
                content: '让每一餐都值得期待 ✨\n\n版本：1.0.0',
                showCancel: false,
                confirmText: '知道了',
              });
            }}
          >
            <View className="menu-item-left">
              <View className="menu-icon-wrapper">
                <Icon name="alert-circle" size={20} color="#E8503A" />
              </View>
              <Text className="menu-title">关于我们</Text>
            </View>
            <Icon name="chevron-right" size={16} color="#ccc" />
          </View>
        </View>
      </View>

      {isLoggedIn() && (
        <View className="logout-container">
          <View className="logout-btn" onClick={handleLogout}>
            <Text className="logout-text">退出当前账号</Text>
          </View>
        </View>
      )}

      <View className="footer">
        <Text className="footer-text">Zwei · 懂你的美食助手</Text>
        <Text className="footer-version">v1.0.0</Text>
      </View>
    </View>
  );
};

export default Profile;
