import { View } from '@tarojs/components';
import clsx from 'clsx';
import { Icon } from './Icon';

export interface RateProps {
  value: number;
  max?: number;
  size?: number;
  activeColor?: string;
  inactiveColor?: string;
  className?: string;
}

export const Rate = ({
  value,
  max = 5,
  size = 12,
  activeColor = '#FFCA3E',
  inactiveColor = '#E0E0E0',
  className,
}: RateProps) => {
  const safeValue = Math.max(0, Math.min(max, Math.round(value)));

  return (
    <View className={clsx('inline-flex items-center gap-[2px]', className)}>
      {Array.from({ length: max }, (_, idx) => {
        const filled = idx < safeValue;
        return (
          <Icon
            key={idx}
            name={filled ? 'star-filled' : 'star-outline'}
            size={size}
            color={filled ? activeColor : inactiveColor}
          />
        );
      })}
    </View>
  );
};
