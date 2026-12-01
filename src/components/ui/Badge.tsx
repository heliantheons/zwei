import type { ReactNode } from 'react';
import { View, Text } from '@tarojs/components';
import clsx from 'clsx';

export interface BadgeProps {
  value?: number | string;
  maxValue?: number;
  children?: ReactNode;
  className?: string;
}

export const Badge = ({
  value,
  maxValue = 99,
  children,
  className,
}: BadgeProps) => {
  const displayValue =
    typeof value === 'number' && value > maxValue ? `${maxValue}+` : value;
  const shouldShow =
    value !== undefined && value !== '' && value !== 0 && value !== '0';

  return (
    <View className={clsx('relative inline-flex', className)}>
      {children}
      {shouldShow && (
        <View className="absolute -top-[10rpx] -right-[10rpx] flex h-[36rpx] min-w-[36rpx] items-center justify-center rounded-[18rpx] border-[3rpx] border-solid border-white bg-[#FF4757] px-[10rpx] box-border shadow-[0_4rpx_12rpx_rgba(255,71,87,0.4)]">
          <Text className="text-[22rpx] font-semibold leading-none text-white">
            {displayValue}
          </Text>
        </View>
      )}
    </View>
  );
};
