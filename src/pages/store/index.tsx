import { useState, useEffect, useCallback } from 'react';
import { View, Text, Input, Textarea, ScrollView } from '@tarojs/components';
import Taro from '@tarojs/taro';
import clsx from 'clsx';
import {
  ActionButton,
  BottomSheet,
  Icon,
  Spinner,
  ToastMessage,
} from '@/components/ui';
import {
  clipboardShowsNativeToast,
  getPlatformLocation,
  readPlatformClipboard,
} from '@/platform';
import { showMessage, useCookingListStore } from '@/stores';
import {
  createUserRecipe,
  formatDistance,
  listUserStores,
  removeUserStore,
  saveUserStore,
  suggestStores,
  updateUserStore,
  upsertStoreDish,
  type StoreCandidate,
  type StoreDish,
  type StoreInfo,
  type StoreStatus,
  type SuggestStoresResponse,
  type UserStoreItem,
} from '../../services/store';
import { ensureValidToken, isLoggedIn, wxLogin } from '../../services/user';

const STATUS_TABS: Array<{ key: 'all' | StoreStatus; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'want', label: '想吃' },
  { key: 'cooked', label: '已做过' },
];

const RECIPE_CATEGORY_OPTIONS = [
  { key: 'meat_dish', label: '肉类' },
  { key: 'vegetable_dish', label: '素菜' },
  { key: 'aquatic', label: '水产' },
  { key: 'soup', label: '汤类' },
  { key: 'staple', label: '主食' },
];

const StorePage = () => {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [suggestRes, setSuggestRes] = useState<SuggestStoresResponse | null>(
    null
  );
  const [savingCandidateKey, setSavingCandidateKey] = useState<string | null>(
    null
  );

  // 我的想吃门店列表
  const [statusFilter, setStatusFilter] = useState<'all' | StoreStatus>('all');
  const [userStores, setUserStores] = useState<UserStoreItem[]>([]);
  const [loadingStores, setLoadingStores] = useState(true);

  // 手动录入门店弹窗
  const [manualOpen, setManualOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualCity, setManualCity] = useState('');
  const [manualCuisine, setManualCuisine] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [manualDishesText, setManualDishesText] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  // 给已有门店追加菜品弹窗
  const [addDishStore, setAddDishStore] = useState<StoreInfo | null>(null);
  const [newDishName, setNewDishName] = useState('');
  const [addingDish, setAddingDish] = useState(false);

  // 补充做法（结构化自填菜谱）弹窗
  const [recipeTarget, setRecipeTarget] = useState<{
    store: StoreInfo;
    dishName: string;
  } | null>(null);
  const [recipeCategory, setRecipeCategory] = useState('meat_dish');
  const [recipeIngredientsText, setRecipeIngredientsText] = useState('');
  const [recipeStepsText, setRecipeStepsText] = useState('');
  const [savingRecipe, setSavingRecipe] = useState(false);

  const addCookingItem = useCookingListStore(state => state.addItem);

  const ensureAuth = useCallback(async (): Promise<boolean> => {
    if (isLoggedIn()) {
      const token = await ensureValidToken();
      if (token) return true;
    }
    try {
      await wxLogin();
      return true;
    } catch {
      showMessage({ message: '请先登录后收藏门店', type: 'error' });
      return false;
    }
  }, []);

  const loadUserStores = useCallback(async () => {
    setLoadingStores(true);
    try {
      const authed = await ensureAuth();
      if (!authed) {
        setUserStores([]);
        return;
      }
      const list = await listUserStores();
      setUserStores(list);
    } catch (err) {
      console.error('[Store] 加载收藏门店失败:', err);
    } finally {
      setLoadingStores(false);
    }
  }, [ensureAuth]);

  useEffect(() => {
    useCookingListStore.getState().hydrate();
    loadUserStores();
  }, [loadUserStores]);

  // 搜索店名 / 地址 / 剪贴板口令
  const runSearch = useCallback(async (inputText: string) => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      Taro.showToast({ title: '请输入店名或地址', icon: 'none' });
      return;
    }
    setSearching(true);
    try {
      const res = await suggestStores({ q: trimmed });
      setSuggestRes(res);
      if (res.input_kind === 'rejected' && res.hint) {
        showMessage({ message: res.hint, type: 'info' });
      }
    } catch (err) {
      showMessage({
        message: err instanceof Error ? err.message : '搜索失败，请稍后重试',
        type: 'error',
      });
    } finally {
      setSearching(false);
    }
  }, []);

  // 人在店里：一键获取位置 (GCJ-02) 搜当前/附近餐厅
  const handleLocateNearby = useCallback(async () => {
    setLocating(true);
    try {
      const loc = await getPlatformLocation('gcj02');
      if (!loc) {
        Taro.showToast({
          title: '未开启定位权限，可直接输入店名搜索',
          icon: 'none',
        });
        return;
      }
      const res = await suggestStores({
        lat: loc.latitude,
        lng: loc.longitude,
      });
      setSuggestRes(res);
      if (res.items.length > 0) {
        showMessage({
          message: `已定位附近 ${res.items.length} 家餐厅`,
          type: 'success',
        });
      }
    } catch (err) {
      showMessage({
        message: err instanceof Error ? err.message : '附近门店获取失败',
        type: 'error',
      });
    } finally {
      setLocating(false);
    }
  }, []);

  // 用户主动点按钮读剪贴板并触发地址/门店识别
  const handlePasteAndSearch = useCallback(async () => {
    const text = await readPlatformClipboard();
    if (!text) {
      if (!clipboardShowsNativeToast()) {
        Taro.showToast({ title: '剪贴板里还没有内容', icon: 'none' });
      }
      return;
    }
    setQuery(text);
    await runSearch(text);
  }, [runSearch]);

  const handleSaveCandidate = useCallback(
    async (candidate: StoreCandidate) => {
      const authed = await ensureAuth();
      if (!authed) return;

      const key = candidate.amap_poi_id || candidate.name;
      setSavingCandidateKey(key);
      try {
        const saved = await saveUserStore({
          amap_poi_id: candidate.amap_poi_id,
          name: candidate.name,
          city: candidate.city,
          address: candidate.address,
          cuisine: candidate.cuisine,
          rating: candidate.rating,
          cost: candidate.cost,
          latitude: candidate.latitude,
          longitude: candidate.longitude,
          dishes: candidate.dishes,
        });
        setUserStores(prev => [
          saved,
          ...prev.filter(item => item.store_id !== saved.store_id),
        ]);
        showMessage({
          message: `已收藏「${candidate.name}」`,
          type: 'success',
        });
      } catch (err) {
        showMessage({
          message: err instanceof Error ? err.message : '收藏失败',
          type: 'error',
        });
      } finally {
        setSavingCandidateKey(null);
      }
    },
    [ensureAuth]
  );

  const openManualSheet = useCallback(() => {
    setManualName(query.trim());
    setManualCity('');
    setManualCuisine('');
    setManualAddress('');
    setManualDishesText('');
    setManualOpen(true);
  }, [query]);

  const handleSaveManualStore = useCallback(async () => {
    const name = manualName.trim();
    if (!name) {
      Taro.showToast({ title: '请填写门店名称', icon: 'none' });
      return;
    }
    const authed = await ensureAuth();
    if (!authed) return;

    const dishes: StoreDish[] = manualDishesText
      .split(/[,，、\n]/)
      .map(s => s.trim())
      .filter(Boolean)
      .map(dishName => ({ name: dishName }));

    setSavingManual(true);
    try {
      const saved = await saveUserStore({
        name,
        city: manualCity.trim(),
        cuisine: manualCuisine.trim(),
        address: manualAddress.trim(),
        dishes,
      });
      setUserStores(prev => [saved, ...prev]);
      setManualOpen(false);
      showMessage({ message: `已收录「${name}」`, type: 'success' });
    } catch (err) {
      showMessage({
        message: err instanceof Error ? err.message : '保存失败',
        type: 'error',
      });
    } finally {
      setSavingManual(false);
    }
  }, [
    manualName,
    manualCity,
    manualCuisine,
    manualAddress,
    manualDishesText,
    ensureAuth,
  ]);

  const handleToggleStatus = useCallback(async (item: UserStoreItem) => {
    const nextStatus: StoreStatus =
      item.status === 'cooked' ? 'want' : 'cooked';
    try {
      const updated = await updateUserStore(item.store_id, {
        status: nextStatus,
      });
      setUserStores(prev =>
        prev.map(s => (s.store_id === item.store_id ? updated : s))
      );
    } catch {
      showMessage({ message: '状态更新失败', type: 'error' });
    }
  }, []);

  const handleRemoveStore = useCallback((item: UserStoreItem) => {
    const name = item.store?.name || '该门店';
    Taro.showModal({
      title: '移除门店',
      content: `确定将「${name}」从收藏中移除吗？`,
      success: async res => {
        if (!res.confirm) return;
        try {
          await removeUserStore(item.store_id);
          setUserStores(prev => prev.filter(s => s.store_id !== item.store_id));
          showMessage({ message: '已移除', type: 'success' });
        } catch {
          showMessage({ message: '移除失败', type: 'error' });
        }
      },
    });
  }, []);

  const handleConfirmAddDish = useCallback(async () => {
    if (!addDishStore) return;
    const dishName = newDishName.trim();
    if (!dishName) {
      Taro.showToast({ title: '请输入菜品名称', icon: 'none' });
      return;
    }
    setAddingDish(true);
    try {
      const updatedStore = await upsertStoreDish(addDishStore.id, {
        name: dishName,
      });
      setUserStores(prev =>
        prev.map(item =>
          item.store_id === updatedStore.id
            ? { ...item, store: updatedStore }
            : item
        )
      );
      setNewDishName('');
      setAddDishStore(null);
      showMessage({ message: `已添加「${dishName}」`, type: 'success' });
    } catch {
      showMessage({ message: '添加菜品失败', type: 'error' });
    } finally {
      setAddingDish(false);
    }
  }, [addDishStore, newDishName]);

  const handleSaveManualRecipe = useCallback(async () => {
    if (!recipeTarget) return;
    const ingLines = recipeIngredientsText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);
    const stepLines = recipeStepsText
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);

    if (ingLines.length === 0 || stepLines.length === 0) {
      Taro.showToast({
        title: '请至少填写 1 条食材和 1 条步骤',
        icon: 'none',
      });
      return;
    }

    setSavingRecipe(true);
    try {
      const ingredients = ingLines.map(line => {
        const parts = line.split(/\s+/);
        const name = parts[0] || line;
        const qty = parts.slice(1).join(' ') || '适量';
        return { name, text_quantity: qty };
      });
      const steps = stepLines.map((desc, idx) => ({
        step: idx + 1,
        description: desc,
      }));

      const created = await createUserRecipe({
        name: `${recipeTarget.dishName}（${recipeTarget.store.name}）`,
        description: `来自门店「${recipeTarget.store.name}」的家庭制作记录`,
        category: recipeCategory,
        difficulty: 2,
        servings: 2,
        ingredients,
        steps,
      });

      const updatedStore = await upsertStoreDish(recipeTarget.store.id, {
        name: recipeTarget.dishName,
        recipe_id: created.id,
      });

      setUserStores(prev =>
        prev.map(item =>
          item.store_id === updatedStore.id
            ? { ...item, store: updatedStore }
            : item
        )
      );
      setRecipeTarget(null);
      setRecipeIngredientsText('');
      setRecipeStepsText('');
      showMessage({ message: '做法已保存并绑定到门店', type: 'success' });
    } catch (err) {
      showMessage({
        message: err instanceof Error ? err.message : '保存做法失败',
        type: 'error',
      });
    } finally {
      setSavingRecipe(false);
    }
  }, [recipeTarget, recipeCategory, recipeIngredientsText, recipeStepsText]);

  const handleAddDishToCookingList = useCallback(
    (storeName: string, dish: StoreDish) => {
      if (!dish.recipe_id) return;
      addCookingItem(
        {
          id: dish.recipe_id,
          name: `${dish.name}（${storeName}）`,
          category: 'meat_dish',
        },
        1
      );
      showMessage({
        message: `「${dish.name}」已加入今日菜单`,
        type: 'success',
      });
    },
    [addCookingItem]
  );

  const visibleStores = userStores.filter(item =>
    statusFilter === 'all' ? true : item.status === statusFilter
  );

  const savedPoiSet = new Set(
    userStores.map(u => u.store?.amap_poi_id).filter(Boolean)
  );

  return (
    <View className="min-h-screen bg-surface-warm">
      <ToastMessage />
      <ScrollView scrollY className="h-screen">
        <View className="px-[28rpx] pt-[24rpx] pb-[80rpx]">
          {/* 顶部搜店与定位卡片 */}
          <View className="rounded-[24rpx] bg-surface-card p-[26rpx] shadow-card">
            <Text className="block text-[34rpx] font-bold text-ink">
              搜门店，记下想做的招牌菜
            </Text>
            <Text className="mt-[6rpx] block text-[23rpx] text-ink-hint">
              支持直接搜店名、定位当前所在门店，或粘贴地址/分享文本识别
            </Text>

            {/* 统一搜索栏 */}
            <View className="mt-[20rpx] flex items-center gap-[12rpx]">
              <View className="flex flex-1 items-center gap-[10rpx] rounded-[16rpx] bg-surface px-[18rpx] py-[14rpx]">
                <Icon name="search" size={16} color="#999999" />
                <Input
                  value={query}
                  onInput={e => setQuery(e.detail.value)}
                  onConfirm={() => runSearch(query)}
                  placeholder="输店名、门牌地址或粘贴分享内容"
                  className="flex-1 text-[26rpx] text-ink"
                />
                {query && (
                  <View
                    onClick={() => {
                      setQuery('');
                      setSuggestRes(null);
                    }}
                  >
                    <Icon name="close" size={14} color="#999999" />
                  </View>
                )}
              </View>
              <View
                className="shrink-0 rounded-[16rpx] bg-primary px-[26rpx] py-[16rpx]"
                onClick={() => !searching && runSearch(query)}
              >
                <Text className="text-[26rpx] font-semibold text-white">
                  {searching ? '搜索中' : '搜索'}
                </Text>
              </View>
            </View>

            {/* 三大快捷触发按钮 */}
            <View className="mt-[18rpx] grid grid-cols-3 gap-[12rpx]">
              <View
                className={clsx(
                  'flex items-center justify-center gap-[6rpx] rounded-[14rpx] bg-primary-light py-[14rpx]',
                  locating && 'opacity-60'
                )}
                onClick={() => !locating && handleLocateNearby()}
              >
                <Text className="text-[23rpx] font-semibold text-primary">
                  {locating ? '定位中...' : '📍 当前门店'}
                </Text>
              </View>
              <View
                className="flex items-center justify-center gap-[6rpx] rounded-[14rpx] bg-surface py-[14rpx]"
                onClick={() => !searching && handlePasteAndSearch()}
              >
                <Icon name="copy" size={13} color="#1A1A1A" />
                <Text className="text-[23rpx] font-medium text-ink">
                  粘贴识别
                </Text>
              </View>
              <View
                className="flex items-center justify-center gap-[6rpx] rounded-[14rpx] bg-surface py-[14rpx]"
                onClick={openManualSheet}
              >
                <Icon name="plus" size={13} color="#1A1A1A" />
                <Text className="text-[23rpx] font-medium text-ink">
                  手动填店
                </Text>
              </View>
            </View>
          </View>

          {/* 搜索 / 附近定位结果 */}
          {suggestRes && (
            <View className="mt-[22rpx] rounded-[24rpx] bg-surface-card p-[24rpx] shadow-card">
              <View className="mb-[14rpx] flex items-center justify-between">
                <Text className="text-[28rpx] font-bold text-ink">
                  {suggestRes.input_kind === 'nearby'
                    ? '📍 附近餐厅（按距离）'
                    : suggestRes.input_kind === 'address'
                      ? '🗺️ 该地址周边餐厅'
                      : '🔍 搜索结果'}
                </Text>
                <View onClick={() => setSuggestRes(null)}>
                  <Icon name="close" size={16} color="#999999" />
                </View>
              </View>

              {suggestRes.hint && (
                <View className="mb-[14rpx] rounded-[12rpx] bg-surface-warm px-[18rpx] py-[12rpx]">
                  <Text className="text-[23rpx] text-ink-secondary">
                    {suggestRes.hint}
                  </Text>
                </View>
              )}

              <View className="flex flex-col gap-[14rpx]">
                {suggestRes.items.map((candidate, idx) => {
                  const key =
                    candidate.amap_poi_id || `${candidate.name}-${idx}`;
                  const alreadySaved = Boolean(
                    candidate.amap_poi_id &&
                    savedPoiSet.has(candidate.amap_poi_id)
                  );
                  const isSaving = savingCandidateKey === key;
                  const distText = formatDistance(candidate.distance);

                  return (
                    <View
                      key={key}
                      className="rounded-[18rpx] border border-solid border-line bg-surface-warm/60 p-[20rpx]"
                    >
                      <View className="flex items-start justify-between gap-[12rpx]">
                        <View className="min-w-0 flex-1">
                          <View className="flex flex-wrap items-center gap-[8rpx]">
                            <Text className="text-[28rpx] font-bold text-ink">
                              {candidate.name}
                            </Text>
                            {distText && (
                              <Text className="rounded-full bg-primary-light px-[12rpx] py-[2rpx] text-[20rpx] font-medium text-primary">
                                {distText}
                              </Text>
                            )}
                          </View>
                          <Text className="mt-[6rpx] block text-[22rpx] text-ink-secondary">
                            {[
                              candidate.cuisine,
                              candidate.rating ? `★ ${candidate.rating}` : '',
                              candidate.cost ? `¥${candidate.cost}/人` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || '餐饮门店'}
                          </Text>
                          {candidate.address && (
                            <Text className="mt-[4rpx] block truncate text-[21rpx] text-ink-hint">
                              {candidate.city ? `${candidate.city} · ` : ''}
                              {candidate.address}
                            </Text>
                          )}
                        </View>

                        <View
                          className={clsx(
                            'shrink-0 rounded-full px-[20rpx] py-[10rpx]',
                            alreadySaved ? 'bg-surface' : 'bg-primary'
                          )}
                          onClick={() =>
                            !isSaving && handleSaveCandidate(candidate)
                          }
                        >
                          <Text
                            className={clsx(
                              'text-[22rpx] font-semibold',
                              alreadySaved ? 'text-ink-secondary' : 'text-white'
                            )}
                          >
                            {isSaving
                              ? '收藏中'
                              : alreadySaved
                                ? '已收藏'
                                : '+ 收藏'}
                          </Text>
                        </View>
                      </View>

                      {candidate.dishes.length > 0 && (
                        <View className="mt-[12rpx] flex flex-wrap gap-[8rpx]">
                          {candidate.dishes.map(dish => (
                            <View
                              key={dish.name}
                              className={clsx(
                                'rounded-[10rpx] px-[14rpx] py-[4rpx]',
                                dish.recipe_id
                                  ? 'bg-primary-light'
                                  : 'bg-white border border-solid border-line'
                              )}
                              onClick={() => {
                                if (dish.recipe_id) {
                                  Taro.navigateTo({
                                    url: `/pages/recipe/detail?id=${dish.recipe_id}`,
                                  });
                                }
                              }}
                            >
                              <Text
                                className={clsx(
                                  'text-[21rpx]',
                                  dish.recipe_id
                                    ? 'font-medium text-primary'
                                    : 'text-ink-secondary'
                                )}
                              >
                                {dish.recipe_id ? `📖 ${dish.name}` : dish.name}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>

              {/* 搜不到永远提供手动录入兜底 */}
              <View
                className="mt-[16rpx] flex items-center justify-center gap-[8rpx] rounded-[14rpx] border border-dashed border-line py-[16rpx]"
                onClick={openManualSheet}
              >
                <Icon name="plus" size={14} color="#E8503A" />
                <Text className="text-[24rpx] font-medium text-primary">
                  没找到这家店？手动录入门店与菜名
                </Text>
              </View>
            </View>
          )}

          {/* 我的想吃门店列表 */}
          <View className="mt-[28rpx]">
            <View className="mb-[16rpx] flex items-center justify-between px-[4rpx]">
              <Text className="text-[32rpx] font-bold text-ink">
                我的想吃门店 ({userStores.length})
              </Text>
              <View className="flex gap-[8rpx]">
                {STATUS_TABS.map(tab => (
                  <View
                    key={tab.key}
                    className={clsx(
                      'rounded-full px-[18rpx] py-[6rpx]',
                      statusFilter === tab.key
                        ? 'bg-primary'
                        : 'bg-surface-card'
                    )}
                    onClick={() => setStatusFilter(tab.key)}
                  >
                    <Text
                      className={clsx(
                        'text-[21rpx] font-medium',
                        statusFilter === tab.key
                          ? 'text-white'
                          : 'text-ink-secondary'
                      )}
                    >
                      {tab.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {loadingStores ? (
              <View className="py-[80rpx]">
                <Spinner mode="center" content="加载门店中..." />
              </View>
            ) : visibleStores.length === 0 ? (
              <View className="flex flex-col items-center rounded-[24rpx] bg-surface-card px-[40rpx] py-[64rpx] shadow-card">
                <Text className="text-[72rpx]">🏪</Text>
                <Text className="mt-[16rpx] text-[28rpx] font-semibold text-ink">
                  还没有收藏想吃的门店
                </Text>
                <Text className="mt-[8rpx] text-center text-[24rpx] leading-[1.6] text-ink-hint">
                  在店里吃饭时点一下「当前门店」，或者直接搜店名/粘地址，把爱吃的招牌菜存下来在家做。
                </Text>
              </View>
            ) : (
              <View className="flex flex-col gap-[18rpx]">
                {visibleStores.map(item => {
                  const st = item.store;
                  if (!st) return null;
                  const isCooked = item.status === 'cooked';

                  return (
                    <View
                      key={item.store_id}
                      className="rounded-[24rpx] bg-surface-card p-[24rpx] shadow-card"
                    >
                      <View className="flex items-start justify-between gap-[12rpx]">
                        <View className="min-w-0 flex-1">
                          <View className="flex flex-wrap items-center gap-[10rpx]">
                            <Text className="text-[31rpx] font-bold text-ink">
                              {st.name}
                            </Text>
                            <View
                              className={clsx(
                                'rounded-full px-[14rpx] py-[4rpx]',
                                isCooked ? 'bg-[#DCFCE7]' : 'bg-primary-light'
                              )}
                              onClick={() => handleToggleStatus(item)}
                            >
                              <Text
                                className={clsx(
                                  'text-[20rpx] font-medium',
                                  isCooked ? 'text-[#15803D]' : 'text-primary'
                                )}
                              >
                                {isCooked ? '✓ 已做过' : '想吃'}
                              </Text>
                            </View>
                          </View>
                          <Text className="mt-[6rpx] block text-[22rpx] text-ink-secondary">
                            {[
                              st.city,
                              st.cuisine,
                              st.rating ? `★ ${st.rating}` : '',
                              st.cost ? `¥${st.cost}/人` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || '私藏门店'}
                          </Text>
                          {st.address && (
                            <Text className="mt-[4rpx] block text-[21rpx] text-ink-hint">
                              📍 {st.address}
                            </Text>
                          )}
                        </View>
                        <View
                          className="p-[6rpx]"
                          onClick={() => handleRemoveStore(item)}
                        >
                          <Icon name="trash" size={16} color="#999999" />
                        </View>
                      </View>

                      {/* 门店下的菜品列表 */}
                      <View className="mt-[16rpx] flex flex-col gap-[10rpx]">
                        {st.dishes.length === 0 ? (
                          <Text className="py-[8rpx] text-[22rpx] text-ink-hint">
                            暂未记录招牌菜，点击下方添加你想做的菜
                          </Text>
                        ) : (
                          st.dishes.map(dish => (
                            <View
                              key={dish.name}
                              className="flex items-center justify-between gap-[12rpx] rounded-[16rpx] bg-surface px-[18rpx] py-[16rpx]"
                            >
                              <View className="min-w-0 flex-1">
                                <Text className="block truncate text-[27rpx] font-semibold text-ink">
                                  {dish.name}
                                </Text>
                                <Text className="mt-[2rpx] block text-[21rpx] text-ink-hint">
                                  {dish.recipe_id
                                    ? '已匹配制作做法'
                                    : '暂无对应做法，可手动或通过 API 补充'}
                                </Text>
                              </View>

                              {dish.recipe_id ? (
                                <View className="flex shrink-0 items-center gap-[10rpx]">
                                  <View
                                    className="rounded-full border border-solid border-primary bg-white px-[18rpx] py-[8rpx]"
                                    onClick={() =>
                                      Taro.navigateTo({
                                        url: `/pages/recipe/detail?id=${dish.recipe_id}`,
                                      })
                                    }
                                  >
                                    <Text className="text-[22rpx] font-medium text-primary">
                                      看做法
                                    </Text>
                                  </View>
                                  <View
                                    className="flex h-[50rpx] w-[50rpx] items-center justify-center rounded-full bg-primary-light"
                                    onClick={() =>
                                      handleAddDishToCookingList(st.name, dish)
                                    }
                                  >
                                    <Icon
                                      name="plus"
                                      size={15}
                                      color="#E8503A"
                                    />
                                  </View>
                                </View>
                              ) : (
                                <View
                                  className="shrink-0 rounded-full bg-ink px-[20rpx] py-[10rpx]"
                                  onClick={() => {
                                    setRecipeTarget({
                                      store: st,
                                      dishName: dish.name,
                                    });
                                    setRecipeCategory('meat_dish');
                                    setRecipeIngredientsText('');
                                    setRecipeStepsText('');
                                  }}
                                >
                                  <Text className="text-[22rpx] font-medium text-white">
                                    补做法
                                  </Text>
                                </View>
                              )}
                            </View>
                          ))
                        )}
                      </View>

                      <View
                        className="mt-[14rpx] flex items-center justify-center gap-[6rpx] rounded-[12rpx] border border-dashed border-line py-[12rpx]"
                        onClick={() => {
                          setAddDishStore(st);
                          setNewDishName('');
                        }}
                      >
                        <Icon name="plus" size={14} color="#666666" />
                        <Text className="text-[22rpx] text-ink-secondary">
                          给这家店添一道想做的菜
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* 手动录入门店弹窗 */}
      <BottomSheet
        open={manualOpen}
        title="手动录入门店"
        onClose={() => setManualOpen(false)}
      >
        <View className="flex flex-col gap-[16rpx] pb-[16rpx]">
          <Input
            value={manualName}
            onInput={e => setManualName(e.detail.value)}
            placeholder="门店名称（必填），如：老街砂锅馆"
            className="rounded-[14rpx] bg-surface px-[18rpx] py-[16rpx] text-[26rpx] text-ink"
          />
          <View className="flex gap-[12rpx]">
            <Input
              value={manualCity}
              onInput={e => setManualCity(e.detail.value)}
              placeholder="城市（选填）"
              className="flex-1 rounded-[14rpx] bg-surface px-[18rpx] py-[14rpx] text-[24rpx] text-ink"
            />
            <Input
              value={manualCuisine}
              onInput={e => setManualCuisine(e.detail.value)}
              placeholder="菜系（选填）"
              className="flex-1 rounded-[14rpx] bg-surface px-[18rpx] py-[14rpx] text-[24rpx] text-ink"
            />
          </View>
          <Input
            value={manualAddress}
            onInput={e => setManualAddress(e.detail.value)}
            placeholder="地址（选填）"
            className="rounded-[14rpx] bg-surface px-[18rpx] py-[14rpx] text-[24rpx] text-ink"
          />
          <Input
            value={manualDishesText}
            onInput={e => setManualDishesText(e.detail.value)}
            placeholder="想做的招牌菜（逗号分隔），如：蒜蓉虾仁, 干锅花菜"
            className="rounded-[14rpx] bg-surface px-[18rpx] py-[14rpx] text-[24rpx] text-ink"
          />
          <ActionButton
            variant="primary"
            loading={savingManual}
            disabled={savingManual}
            onClick={handleSaveManualStore}
          >
            保存门店
          </ActionButton>
        </View>
      </BottomSheet>

      {/* 追加菜品弹窗 */}
      <BottomSheet
        open={Boolean(addDishStore)}
        title={`给「${addDishStore?.name || ''}」添一道菜`}
        onClose={() => setAddDishStore(null)}
      >
        <View className="flex flex-col gap-[18rpx] pb-[16rpx]">
          <Input
            value={newDishName}
            onInput={e => setNewDishName(e.detail.value)}
            placeholder="输入菜名（保存时自动匹配菜谱库）"
            className="rounded-[14rpx] bg-surface px-[18rpx] py-[16rpx] text-[26rpx] text-ink"
          />
          <ActionButton
            variant="primary"
            loading={addingDish}
            disabled={addingDish}
            onClick={handleConfirmAddDish}
          >
            确认添加
          </ActionButton>
        </View>
      </BottomSheet>

      {/* 补充菜谱做法弹窗 */}
      <BottomSheet
        open={Boolean(recipeTarget)}
        title={`补充「${recipeTarget?.dishName || ''}」做法`}
        onClose={() => setRecipeTarget(null)}
      >
        <View className="flex flex-col gap-[16rpx] pb-[16rpx]">
          <View className="flex flex-wrap gap-[10rpx]">
            {RECIPE_CATEGORY_OPTIONS.map(opt => (
              <View
                key={opt.key}
                className={clsx(
                  'rounded-full px-[20rpx] py-[8rpx]',
                  recipeCategory === opt.key ? 'bg-primary' : 'bg-surface'
                )}
                onClick={() => setRecipeCategory(opt.key)}
              >
                <Text
                  className={clsx(
                    'text-[22rpx] font-medium',
                    recipeCategory === opt.key
                      ? 'text-white'
                      : 'text-ink-secondary'
                  )}
                >
                  {opt.label}
                </Text>
              </View>
            ))}
          </View>
          <View className="rounded-[14rpx] bg-surface p-[16rpx]">
            <Textarea
              value={recipeIngredientsText}
              onInput={e => setRecipeIngredientsText(e.detail.value)}
              placeholder={
                '食材（每行一项，名称与用量空格隔开）\n五花肉 300克\n青椒 2个'
              }
              autoHeight
              className="min-h-[120rpx] w-full text-[24rpx] leading-[1.6] text-ink"
            />
          </View>
          <View className="rounded-[14rpx] bg-surface p-[16rpx]">
            <Textarea
              value={recipeStepsText}
              onInput={e => setRecipeStepsText(e.detail.value)}
              placeholder={
                '步骤（每行一步）\n五花肉切片，青椒切斜段\n中小火煸出猪油后下青椒大火翻炒'
              }
              autoHeight
              className="min-h-[140rpx] w-full text-[24rpx] leading-[1.6] text-ink"
            />
          </View>
          <ActionButton
            variant="primary"
            loading={savingRecipe}
            disabled={savingRecipe}
            onClick={handleSaveManualRecipe}
          >
            保存做法并关联门店
          </ActionButton>
        </View>
      </BottomSheet>
    </View>
  );
};

export default StorePage;
