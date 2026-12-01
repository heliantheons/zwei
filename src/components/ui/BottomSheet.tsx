import type { ReactNode } from 'react';
import { View, Text } from '@tarojs/components';
import clsx from 'clsx';
import { Icon } from './Icon';

export interface BottomSheetProps {
  open: boolean;
  title?: string;
  onClose: () => void;
  children?: ReactNode;
  className?: string;
}

export const BottomSheet = ({
  open,
  title,
  onClose,
  children,
  className,
}: BottomSheetProps) => {
  if (!open) {
    return null;
  }

  return (
    <View
      className="fixed inset-0 z-[1000] flex flex-col justify-end bg-black/50"
      onClick={onClose}
    >
      <View
        className={clsx(
          'w-full max-h-[80vh] overflow-hidden rounded-t-[28rpx] bg-white pb-[env(safe-area-inset-bottom)]',
          className
        )}
        onClick={e => e.stopPropagation()}
      >
        {title && (
          <View className="flex items-center justify-between border-b border-solid border-line px-[32rpx] py-[24rpx]">
            <Text className="text-[32rpx] font-semibold text-ink">{title}</Text>
            <View
              className="flex h-[56rpx] w-[56rpx] items-center justify-center rounded-full"
              onClick={onClose}
            >
              <Icon name="close" size={18} color="#999999" />
            </View>
          </View>
        )}
        <View className="max-h-[70vh] overflow-y-auto px-[24rpx] py-[20rpx]">
          {children}
        </View>
      </View>
    </View>
  );
};
