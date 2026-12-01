import { View, Text } from '@tarojs/components';
import clsx from 'clsx';
import { useMessageStore, type MessageType } from '@/stores/messageStore';

const TYPE_BG: Record<MessageType, string> = {
  info: 'bg-[#3B82F6]',
  success: 'bg-[#10B981]',
  warning: 'bg-[#F59E0B]',
  error: 'bg-[#EF4444]',
};

export const ToastMessage = () => {
  const visible = useMessageStore(state => state.visible);
  const message = useMessageStore(state => state.message);
  const type = useMessageStore(state => state.type);
  const hide = useMessageStore(state => state.hide);

  if (!visible || !message) {
    return null;
  }

  return (
    <View
      className={clsx(
        'fixed left-0 right-0 top-0 z-[9999] flex items-center justify-center px-4 py-2.5 shadow-md',
        TYPE_BG[type]
      )}
      onClick={hide}
    >
      <Text className="text-[26rpx] font-medium text-white text-center">
        {message}
      </Text>
    </View>
  );
};
