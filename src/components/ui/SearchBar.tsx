import { View, Input, Text } from '@tarojs/components';
import clsx from 'clsx';
import { Icon } from './Icon';

export interface SearchBarProps {
  value: string;
  placeholder?: string;
  actionName?: string;
  onChange: (value: string) => void;
  onConfirm?: () => void;
  onActionClick?: () => void;
  className?: string;
}

export const SearchBar = ({
  value,
  placeholder = '搜索...',
  actionName = '搜索',
  onChange,
  onConfirm,
  onActionClick,
  className,
}: SearchBarProps) => {
  return (
    <View className={clsx('flex items-center gap-[16rpx]', className)}>
      <View className="flex flex-1 items-center rounded-[40rpx] bg-surface px-[24rpx] py-[14rpx]">
        <Icon name="search" size={16} color="#999999" className="mr-[12rpx]" />
        <Input
          className="flex-1 text-[28rpx] text-ink"
          value={value}
          placeholder={placeholder}
          placeholderStyle="color: #999999;"
          confirmType="search"
          onInput={e => onChange(e.detail.value)}
          onConfirm={() => onConfirm?.()}
        />
        {value.length > 0 && (
          <View
            className="ml-[8rpx] flex h-[36rpx] w-[36rpx] items-center justify-center rounded-full bg-black/15"
            onClick={() => onChange('')}
          >
            <Icon name="close" size={11} color="#FFFFFF" />
          </View>
        )}
      </View>
      <View
        className="shrink-0 px-[12rpx] py-[10rpx]"
        onClick={() => onActionClick?.()}
      >
        <Text className="text-[28rpx] font-medium text-primary">
          {actionName}
        </Text>
      </View>
    </View>
  );
};
