import type { ReactNode } from 'react';
import { View, Text } from '@tarojs/components';
import clsx from 'clsx';

export type TimelineColor = 'blue' | 'green' | 'red' | 'yellow';

export interface TimelineItemData {
  title?: string;
  content: ReactNode[];
  color?: TimelineColor;
}

export interface TimelineProps {
  items: TimelineItemData[];
  className?: string;
}

const DOT_COLORS: Record<TimelineColor, string> = {
  blue: '#4A90E2',
  green: '#52C41A',
  red: '#E8503A',
  yellow: '#FAAD14',
};

export const Timeline = ({ items, className }: TimelineProps) => {
  return (
    <View className={clsx('flex flex-col', className)}>
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        const dotColor = DOT_COLORS[item.color || 'blue'];

        return (
          <View
            key={index}
            className={clsx(
              'relative flex items-start',
              !isLast && 'pb-[40rpx]'
            )}
          >
            {/* 左侧时间轴节点与虚线 */}
            <View className="relative flex w-[44rpx] shrink-0 flex-col items-center">
              <View
                className="z-[1] flex h-[44rpx] w-[44rpx] items-center justify-center rounded-full shadow-card"
                style={{ backgroundColor: dotColor }}
              >
                <View className="h-[16rpx] w-[16rpx] rounded-full bg-white" />
              </View>
              {!isLast && (
                <View className="absolute top-[44rpx] bottom-[-40rpx] left-[21rpx] w-0 border-l-[3rpx] border-dashed border-line" />
              )}
            </View>

            {/* 右侧内容卡片 */}
            <View className="ml-[24rpx] flex-1 rounded-[16rpx] border border-solid border-line bg-white p-[24rpx] shadow-card">
              {item.title && (
                <Text className="mb-[8rpx] block text-[28rpx] font-semibold text-ink">
                  {item.title}
                </Text>
              )}
              {item.content.map((node, idx) => (
                <View key={idx}>{node}</View>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
};
