import { View, Text } from '@tarojs/components';
import clsx from 'clsx';

export interface SpinnerProps {
  size?: number;
  content?: string;
  mode?: 'normal' | 'center';
  color?: string;
  className?: string;
}

export const Spinner = ({
  size = 24,
  content,
  mode = 'normal',
  color = '#E8503A',
  className,
}: SpinnerProps) => {
  const dimension = `${size}px`;

  return (
    <View
      className={clsx(
        'flex items-center justify-center gap-2',
        mode === 'center' && 'w-full py-6 flex-col',
        className
      )}
    >
      <View
        className="zwei-spin rounded-full border-2 border-solid"
        style={{
          width: dimension,
          height: dimension,
          borderColor: 'rgba(232, 80, 58, 0.2)',
          borderTopColor: color,
        }}
      />
      {content && <Text className="text-[26rpx] text-ink-hint">{content}</Text>}
    </View>
  );
};
