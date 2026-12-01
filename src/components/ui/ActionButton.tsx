import type { ReactNode } from 'react';
import { Button, type ButtonProps } from '@tarojs/components';
import clsx from 'clsx';

export interface ActionButtonProps {
  variant?: 'primary' | 'secondary';
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  onClick?: ButtonProps['onClick'];
  children?: ReactNode;
}

export const ActionButton = ({
  variant = 'primary',
  loading = false,
  disabled = false,
  className,
  onClick,
  children,
}: ActionButtonProps) => {
  return (
    <Button
      loading={loading}
      disabled={disabled || loading}
      onClick={onClick}
      className={clsx(
        'flex items-center justify-center rounded-full px-[40rpx] py-[20rpx] text-[30rpx] font-semibold leading-normal border-0',
        variant === 'primary' ? 'bg-primary text-white' : 'bg-surface text-ink',
        (disabled || loading) && 'opacity-60',
        className
      )}
    >
      {children}
    </Button>
  );
};
