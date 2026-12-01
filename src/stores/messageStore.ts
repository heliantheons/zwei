import { create } from 'zustand';

export type MessageType = 'info' | 'success' | 'error' | 'warning';

export interface MessagePayload {
  message: string;
  type?: MessageType;
  duration?: number;
}

interface MessageState {
  visible: boolean;
  message: string;
  type: MessageType;
  show: (payload: MessagePayload) => void;
  hide: () => void;
}

let hideTimer: ReturnType<typeof setTimeout> | null = null;

export const useMessageStore = create<MessageState>(set => ({
  visible: false,
  message: '',
  type: 'info',

  show: ({ message, type = 'info', duration = 2500 }: MessagePayload) => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }

    set({ visible: true, message, type });

    if (duration > 0) {
      hideTimer = setTimeout(() => {
        set({ visible: false });
        hideTimer = null;
      }, duration);
    }
  },

  hide: () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    set({ visible: false });
  },
}));

/**
 * 触发全局顶部提示消息（替代 Taro.atMessage）
 */
export function showMessage(payload: MessagePayload): void {
  useMessageStore.getState().show(payload);
}
