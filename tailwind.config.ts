import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{html,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#E8503A',
          light: '#FFF5F0',
          dark: '#D4422D',
        },
        surface: {
          DEFAULT: '#F5F5F5',
          warm: '#FFF9F5',
          card: '#FFFFFF',
        },
        ink: {
          DEFAULT: '#1A1A1A',
          secondary: '#666666',
          hint: '#999999',
        },
        line: '#F0F0F0',
      },
      boxShadow: {
        card: '0 4rpx 16rpx rgba(0, 0, 0, 0.06)',
      },
    },
  },
  corePlugins: {
    // 小程序环境禁用 preflight，避免 * 选择器在微信/支付宝/抖音端报错
    preflight: false,
  },
};

export default config;
