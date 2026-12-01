import type { UserConfigExport } from '@tarojs/cli';

export default {
  mini: {},
  h5: {
    devServer: {
      proxy: {
        // Ambrosia 菜谱与推荐业务服务
        '/ambrosia': {
          target: 'https://ambrosia.heliannuuthus.com/api',
          changeOrigin: true,
          pathRewrite: { '^/ambrosia': '' },
        },
        // Aegis 认证与用户资料服务
        '/auth': {
          target: 'https://aegis.heliannuuthus.com/api',
          changeOrigin: true,
          pathRewrite: { '^/auth': '' },
        },
      },
    },
  },
} satisfies UserConfigExport<'webpack5'>;
