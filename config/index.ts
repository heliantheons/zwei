import path from 'node:path';
import { defineConfig, type UserConfigExport } from '@tarojs/cli';
import { UnifiedWebpackPluginV5 } from 'weapp-tailwindcss/webpack';
import devConfig from './dev';
import prodConfig from './prod';

// 抖音小程序 AppID（与后端 config.toml 中的 idps.tt.appid 保持一致）
const ttAppId = process.env.TARO_APP_TT_APPID || 'ttae6ed8d3300d352501';
// 微信小程序 AppID（与后端 config.toml 中的 idps.wechat.appid 保持一致）
const weappAppId = process.env.TARO_APP_WEAPP_APPID || '';
// 支付宝小程序 AppID（与后端 config.toml 中的 idps.alipay.appid 保持一致）
const alipayAppId = process.env.TARO_APP_ALIPAY_APPID || '';

const ciPluginConfig: Record<string, unknown> = {};

if (ttAppId && process.env.TT_EMAIL && process.env.TT_PASSWORD) {
  ciPluginConfig.tt = {
    email: process.env.TT_EMAIL,
    password: process.env.TT_PASSWORD,
    appid: ttAppId,
  };
}

if (weappAppId && process.env.WEAPP_PRIVATE_KEY) {
  ciPluginConfig.weapp = {
    appid: weappAppId,
    privateKeyPath: `key/private.${weappAppId}.key`,
    setting: {
      developer: process.env.WEAPP_DEVELOPER || 'heliannuuthus',
    },
  };
}

if (alipayAppId && process.env.ALIPAY_TOOL_ID) {
  ciPluginConfig.alipay = {
    appid: alipayAppId,
    toolId: process.env.ALIPAY_TOOL_ID,
    privateKeyPath: `key/private.${alipayAppId}.key`,
  };
}

// https://taro-docs.jd.com/docs/next/config#defineconfig-辅助函数
export default defineConfig<'webpack5'>(async merge => {
  const baseConfig: UserConfigExport<'webpack5'> = {
    projectName: 'zwei',
    date: '2025-11-14',
    designWidth: 750,
    deviceRatio: {
      640: 2.34 / 2,
      750: 1,
      375: 2,
      828: 1.81 / 2,
    },
    sourceRoot: 'src',
    outputRoot: `dist/${process.env.TARO_ENV}`,
    alias: {
      '@': path.resolve(__dirname, '..', 'src'),
    },
    plugins: [['@tarojs/plugin-mini-ci', ciPluginConfig]],
    defineConstants: {},
    copy: {
      patterns: [],
      options: {},
    },
    framework: 'react',
    compiler: {
      type: 'webpack5',
      prebundle: {
        enable: true,
      },
    },
    mini: {
      postcss: {
        pxtransform: {
          enable: true,
          config: {},
        },
        cssModules: {
          enable: false,
          config: {
            namingPattern: 'module',
            generateScopedName: '[name]__[local]___[hash:base64:5]',
          },
        },
      },
      webpackChain(chain) {
        chain.merge({
          plugin: {
            install: {
              plugin: UnifiedWebpackPluginV5,
              args: [
                {
                  appType: 'taro',
                  rem2rpx: true,
                },
              ],
            },
          },
        });
      },
    },
    h5: {
      publicPath: '/',
      staticDirectory: 'static',
      miniCssExtractPluginOption: {
        ignoreOrder: true,
        filename: 'css/[name].[hash].css',
        chunkFilename: 'css/[name].[chunkhash].css',
      },
      postcss: {
        autoprefixer: {
          enable: true,
          config: {},
        },
        cssModules: {
          enable: false,
          config: {
            namingPattern: 'module',
            generateScopedName: '[name]__[local]___[hash:base64:5]',
          },
        },
      },
    },
    rn: {
      appName: 'zwei',
      postcss: {
        cssModules: {
          enable: false,
        },
      },
    },
  };

  if (process.env.NODE_ENV === 'development') {
    return merge({}, baseConfig, devConfig);
  }
  return merge({}, baseConfig, prodConfig);
});
