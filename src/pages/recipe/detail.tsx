import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, ScrollView, Image, RichText } from '@tarojs/components';
import Taro from '@tarojs/taro';
import {
  BottomSheet,
  Rate,
  Timeline,
  ToastMessage,
  type TimelineColor,
} from '@/components/ui';
import { showMessage, useCookingListStore } from '@/stores';
import { getRecipeDetail, RecipeDetail } from '../../services/recipe';
import { checkFavorite, toggleFavorite } from '../../services/favorite';
import { addViewHistory } from '../../services/history';
import { isLoggedIn } from '../../services/user';
import { getCategoryColor, getCategoryLabel } from '../../utils/category';
import { getIngredientCategory } from '../../utils/ingredient';
import starFilledIcon from '../../assets/icons/star-filled.svg';
import starOutlineIcon from '../../assets/icons/star-outline.svg';
import './detail.scss';

// 步骤颜色配置
const STEP_COLORS: TimelineColor[] = ['blue', 'green', 'red', 'yellow'];

// 骨架屏组件
const DetailSkeleton = () => (
  <View className="recipe-detail-page skeleton">
    <View className="skeleton-image" />
    <View className="skeleton-content">
      <View className="skeleton-title" />
      <View className="skeleton-desc" />
      <View className="skeleton-tags">
        <View className="skeleton-tag" />
        <View className="skeleton-tag" />
      </View>
      <View className="skeleton-section">
        <View className="skeleton-section-title" />
        <View className="skeleton-grid">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <View key={i} className="skeleton-card" />
          ))}
        </View>
      </View>
      <View className="skeleton-section">
        <View className="skeleton-section-title" />
        {[1, 2, 3].map(i => (
          <View key={i} className="skeleton-step" />
        ))}
      </View>
    </View>
  </View>
);

// 解析步骤描述，分离主要内容和提示
const parseStepDescription = (description: string) => {
  const tipIndex = description.indexOf('\n\n💡');
  if (tipIndex !== -1) {
    const content = description.substring(0, tipIndex).trim();
    const tipPart = description.substring(tipIndex + 2).trim();
    // 移除 "💡 提示：" 或 "💡提示:" 前缀
    const tip = tipPart.replace(/^💡\s*提示[：:]\s*/, '').trim();
    return { content, tip };
  }
  return { content: description, tip: null };
};

const RecipeDetailPage = () => {
  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [showTips, setShowTips] = useState<boolean>(false);
  const [isFavorite, setIsFavorite] = useState<boolean>(false);
  const [favoriteLoading, setFavoriteLoading] = useState<boolean>(false);

  const cookingList = useCookingListStore(state => state.items);
  const addCookingItem = useCookingListStore(state => state.addItem);
  const updateCookingServings = useCookingListStore(
    state => state.updateServings
  );
  const removeCookingItem = useCookingListStore(state => state.removeItem);

  const currentMenuItem = useMemo(
    () => (recipe ? cookingList.find(i => i.id === recipe.id) : undefined),
    [cookingList, recipe]
  );

  const handleAddToTodayMenu = useCallback(() => {
    if (!recipe) return;
    const cleanName = recipe.name.replace(/的做法$/, '');
    addCookingItem(
      {
        id: recipe.id,
        name: cleanName,
        description: recipe.description,
        image_path: recipe.image_path,
        category: recipe.category,
        tags: recipe.tags,
      },
      1
    );
    showMessage({
      message: '已加入今日菜单',
      type: 'success',
    });
  }, [recipe, addCookingItem]);

  // 将步骤转换为 Timeline 格式
  const timelineItems = useMemo(() => {
    if (!recipe) return [];

    return recipe.steps.map((step, index) => {
      const { content, tip } = parseStepDescription(step.description);
      const color = STEP_COLORS[index % STEP_COLORS.length];

      // content 需要是 ReactNode[] 数组，提示以行内标签形式展示
      const contentNodes = [
        <View key="content" className="timeline-step-content">
          <Text className="step-main-text">{content}</Text>
          {tip && <Text className="step-inline-tip">💡 {tip}</Text>}
        </View>,
      ];

      return {
        title: '', // 移除标题
        content: contentNodes,
        color,
      };
    });
  }, [recipe]);

  // 加载菜谱详情（并行请求详情和收藏状态）
  const loadRecipeDetail = useCallback(async (recipeId: string) => {
    setLoading(true);

    // 并行发起请求
    const recipePromise = getRecipeDetail(recipeId);
    const favoritePromise = isLoggedIn()
      ? checkFavorite(recipeId).catch(() => false)
      : Promise.resolve(false);

    try {
      const [recipeData, favorited] = await Promise.all([
        recipePromise,
        favoritePromise,
      ]);

      setRecipe(recipeData);
      setIsFavorite(favorited);
      setLoading(false);

      // 设置页面标题
      Taro.setNavigationBarTitle({
        title: recipeData.name,
      });

      // 异步添加浏览记录（静默失败，不阻塞渲染）
      if (isLoggedIn()) {
        addViewHistory(recipeId).catch(err => {
          console.warn('添加浏览记录失败:', err);
        });
      }
    } catch (error) {
      console.error('加载菜谱详情失败:', error);
      setLoading(false);
      showMessage({
        message: '加载菜谱详情失败',
        type: 'error',
      });
      setTimeout(() => {
        Taro.navigateBack();
      }, 1500);
    }
  }, []);

  // 处理收藏
  const handleToggleFavorite = useCallback(async () => {
    if (!recipe) return;

    if (!isLoggedIn()) {
      Taro.showToast({
        title: '请先登录',
        icon: 'none',
      });
      return;
    }

    if (favoriteLoading) return;

    setFavoriteLoading(true);
    try {
      const newStatus = await toggleFavorite(recipe.id, isFavorite);
      setIsFavorite(newStatus);
      Taro.showToast({
        title: newStatus ? '已收藏' : '已取消收藏',
        icon: 'none',
        duration: 1500,
      });
    } catch (error) {
      console.error('收藏操作失败:', error);
      Taro.showToast({
        title: '操作失败',
        icon: 'none',
      });
    } finally {
      setFavoriteLoading(false);
    }
  }, [recipe, isFavorite, favoriteLoading]);

  useEffect(() => {
    useCookingListStore.getState().hydrate();
    const { id } = Taro.getCurrentInstance().router?.params || {};
    if (id) {
      loadRecipeDetail(id);
    } else {
      Taro.showToast({
        title: '菜谱ID不存在',
        icon: 'none',
      });
      setTimeout(() => {
        Taro.navigateBack();
      }, 1500);
    }
  }, [loadRecipeDetail]);

  if (loading) {
    return <DetailSkeleton />;
  }

  if (!recipe) {
    return (
      <View className="recipe-detail-page">
        <View className="empty-state">
          <Text className="empty-text">菜谱不存在</Text>
        </View>
      </View>
    );
  }

  return (
    <View className="recipe-detail-page">
      <ToastMessage />
      <ScrollView className="detail-scroll" scrollY>
        {/* 菜谱图片 */}
        {recipe.image_path ? (
          <Image
            src={recipe.image_path}
            className="recipe-header-image"
            mode="aspectFill"
          />
        ) : (
          <View className="recipe-image-placeholder">
            <Text className="placeholder-icon">📷</Text>
            <Text className="placeholder-text">暂无图片</Text>
          </View>
        )}

        {/* 基本信息 */}
        <View className="recipe-header">
          {/* 标题行：标题 + 分类 | 难度 + 份数 */}
          <View className="title-row">
            <View className="title-left">
              <Text className="recipe-title">{recipe.name}</Text>
              <View
                className="title-category"
                style={{ backgroundColor: getCategoryColor(recipe.category) }}
              >
                {getCategoryLabel(recipe.category)}
              </View>
            </View>
            <View className="title-right">
              <View className="meta-item">
                <Text className="meta-label">难度：</Text>
                <Rate value={recipe.difficulty} max={5} size={12} />
              </View>
              <View className="meta-item">
                <Text className="meta-label">分量：</Text>
                <Text className="meta-value">{recipe.servings}人份</Text>
              </View>
            </View>
          </View>

          {/* Tags 标签 */}
          {recipe.tags && (
            <ScrollView
              className="recipe-detail-tags"
              scrollX
              enhanced
              showScrollbar={false}
            >
              <View className="tags-inner">
                {recipe.tags.cuisines?.map((tag, idx) => (
                  <Text key={`c-${idx}`} className="tag tag-cuisine">
                    {tag}
                  </Text>
                ))}
                {recipe.tags.flavors?.map((tag, idx) => (
                  <Text key={`f-${idx}`} className="tag tag-flavor">
                    {tag}
                  </Text>
                ))}
                {recipe.tags.scenes?.map((tag, idx) => (
                  <Text key={`s-${idx}`} className="tag tag-scene">
                    {tag}
                  </Text>
                ))}
              </View>
            </ScrollView>
          )}

          {recipe.description && (
            <RichText
              className="recipe-description"
              nodes={recipe.description}
            />
          )}
        </View>

        {/* 食材清单 */}
        <View className="section ingredients-section">
          <View className="section-header">
            <Text className="section-title">📋 食材清单</Text>
            <Text className="section-subtitle">
              {recipe.ingredients.length} 种食材 · {recipe.servings}人份
            </Text>
          </View>
          <View className="ingredients-grid">
            {recipe.ingredients.map((ingredient, index) => {
              // 格式化数量显示：优先使用 quantity + unit，否则使用 text_quantity
              const formatQuantity = () => {
                if (ingredient.quantity != null && ingredient.unit) {
                  const qty = ingredient.quantity;
                  const formattedQty =
                    qty % 1 === 0 ? qty.toString() : qty.toFixed(1);
                  return `${formattedQty}${ingredient.unit}`;
                }
                if (ingredient.text_quantity) {
                  return ingredient.text_quantity;
                }
                return '';
              };

              const quantityText = formatQuantity();
              // 内容过长时单独占一行
              const isWide =
                ingredient.name.length + quantityText.length > 12 ||
                (ingredient.notes && ingredient.notes.length > 10);
              const category = getIngredientCategory(ingredient.category);
              return (
                <View
                  key={index}
                  className={`ingredient-card ${isWide ? 'wide' : ''}`}
                  style={{ borderLeftColor: category.color }}
                >
                  <View className="ingredient-header">
                    <View className="ingredient-name-row">
                      <Text className="ingredient-icon">{category.icon}</Text>
                      <Text className="ingredient-name">{ingredient.name}</Text>
                    </View>
                    {quantityText && (
                      <Text className="ingredient-quantity">
                        {quantityText}
                      </Text>
                    )}
                  </View>
                  {ingredient.notes && (
                    <Text className="ingredient-notes">{ingredient.notes}</Text>
                  )}
                </View>
              );
            })}
          </View>
        </View>

        {/* 制作步骤 */}
        <View className="section steps-section">
          <View className="section-header">
            <View className="section-title-row">
              <Text className="section-title">👨‍🍳 制作步骤</Text>
              <Text className="section-subtitle">
                共 {recipe.steps.length} 步
              </Text>
            </View>
            {recipe.additional_notes && recipe.additional_notes.length > 0 && (
              <View className="tips-btn" onClick={() => setShowTips(true)}>
                <Text className="tips-btn-icon">💡</Text>
                <Text className="tips-btn-text">小贴士</Text>
              </View>
            )}
          </View>
          <View className="steps-timeline">
            <Timeline items={timelineItems} />
          </View>
        </View>

        {/* 小贴士浮层 */}
        <BottomSheet
          open={showTips}
          title="📝 烹饪小贴士"
          onClose={() => setShowTips(false)}
        >
          <View className="tips-float-content">
            {recipe.additional_notes?.map((note, index) => (
              <View key={index} className="tips-float-item">
                <View className="tips-float-number">{index + 1}</View>
                <Text className="tips-float-text">{note}</Text>
              </View>
            ))}
          </View>
        </BottomSheet>

        {/* 底部间距 */}
        <View className="bottom-spacer" />
      </ScrollView>

      {/* 底部操作栏：收藏 + 加入今日菜单 + 去买菜清单 */}
      <View
        className="fixed right-0 bottom-0 left-0 z-20 flex items-center gap-[16rpx] border-t border-solid border-line bg-white px-[28rpx] pt-[16rpx]"
        style={{
          paddingBottom: 'calc(16rpx + env(safe-area-inset-bottom))',
        }}
      >
        <View
          className="flex flex-col items-center justify-center px-[16rpx]"
          onClick={handleToggleFavorite}
        >
          <Image
            src={isFavorite ? starFilledIcon : starOutlineIcon}
            className="h-[44rpx] w-[44rpx]"
          />
          <Text className="mt-[4rpx] text-[20rpx] text-ink-secondary">
            {isFavorite ? '已收藏' : '收藏'}
          </Text>
        </View>

        {currentMenuItem ? (
          <View className="flex flex-1 items-center justify-between rounded-full border border-solid border-primary bg-primary-light px-[20rpx] py-[12rpx]">
            <View
              className="flex h-[52rpx] w-[52rpx] items-center justify-center rounded-full bg-white"
              onClick={() =>
                currentMenuItem.servings <= 1
                  ? removeCookingItem(recipe.id)
                  : updateCookingServings(recipe.id, -1)
              }
            >
              <Text className="text-[28rpx] font-bold text-primary">
                {currentMenuItem.servings <= 1 ? '×' : '−'}
              </Text>
            </View>
            <Text className="text-[26rpx] font-semibold text-primary">
              今日菜单 · {currentMenuItem.servings}份
            </Text>
            <View
              className="flex h-[52rpx] w-[52rpx] items-center justify-center rounded-full bg-primary"
              onClick={() => updateCookingServings(recipe.id, 1)}
            >
              <Text className="text-[28rpx] font-bold text-white">+</Text>
            </View>
          </View>
        ) : (
          <View
            className="flex-1 rounded-full bg-primary py-[22rpx] text-center"
            onClick={handleAddToTodayMenu}
          >
            <Text className="text-[28rpx] font-semibold text-white">
              + 加入今日菜单
            </Text>
          </View>
        )}

        {cookingList.length > 0 && (
          <View
            className="rounded-full bg-ink px-[26rpx] py-[22rpx]"
            onClick={() => Taro.navigateTo({ url: '/pages/recipe/shopping' })}
          >
            <Text className="text-[24rpx] font-semibold text-white">
              🛒 清单({cookingList.length})
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

export default RecipeDetailPage;
