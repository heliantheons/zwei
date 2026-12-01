# Zwei

Zwei 是基于 Taro 4、React 18、TypeScript 和 Tailwind CSS 的多端菜品推荐小程序，**微信、支付宝、抖音三端小程序同等支持**，并保留 H5 兼容构建。

## 技术栈

- Taro 4.3.3（Webpack 5）
- React 18 + TypeScript（`strict: true`，路径别名 `@/*`）
- Tailwind CSS v3 + `weapp-tailwindcss` v4（自动转译 `.wxss` / `.acss` / `.ttss` 与 `rem -> rpx`）+ Sass
- Zustand（轻量全局状态管理 + Taro Storage 持久化）
- 自研三端轻量 UI 原语（`src/components/ui/`，零外部组件库依赖）
- ESLint 9 Flat Config + Prettier 3 + Vitest
- Node 24 + pnpm 11

## 目录结构与项目边界

- `src/pages/`：页面级业务模块。
- `src/components/ui/`：三端通用轻量基础组件（`Icon`、`Rate`、`Spinner`、`ToastMessage`、`BottomSheet`、`Timeline`、`SearchBar`、`Badge`、`ActionButton`）。
- `src/components/`：跨页面复用的业务组件（如 `RecipeCard`、`Typewriter`）。
- `src/platform/`：微信、支付宝、抖音三端平台适配层（能力矩阵、IdP 映射、登录凭证、用户资料、手机号授权、定位降级）。页面与服务不得直接散落 `Taro.getEnv()` 分支。
- `src/stores/`：Zustand 状态仓库（`authStore`、`cookingListStore`、`messageStore`）及 Taro Storage 适配器。
- `src/config/api.config.ts`：多服务配置入口，分离 Ambrosia 业务 API（`TARO_APP_API_AMBROSIA_URL`）与 Aegis 认证/资料 API（`TARO_APP_API_AEGIS_URL`），并支持通过 `TARO_APP_AEGIS_CLIENT_ID` 覆写客户端 ID。
- `src/services/`：API 请求与业务数据层，统一通过 `src/services/api.ts`（单飞 401 刷新 + 仅重试网络/5xx 错误）发起请求，不要在页面组件中散落底层请求。
- `src/utils/`：无业务状态的纯工具函数。
- `scripts/setup-env.js`：开发环境配置生成脚本，不提交密钥或平台私密配置。

## 常用命令

```bash
pnpm install
pnpm dev              # 默认启动抖音小程序开发构建
pnpm dev:weapp        # 微信小程序开发构建
pnpm dev:alipay       # 支付宝小程序开发构建
pnpm dev:tt           # 抖音小程序开发构建
pnpm dev:h5           # H5 开发构建

pnpm build            # 顺序构建微信 + 支付宝 + 抖音三端生产包（CI 门禁）
pnpm build:weapp
pnpm build:alipay
pnpm build:tt
pnpm build:h5

pnpm lint             # ESLint 检查（--max-warnings=0）
pnpm type:check       # TypeScript 严格类型检查
pnpm format:check     # Prettier 格式检查
pnpm test             # Vitest 单元测试
```

## 开发规则

- **三端同等门禁**：微信（`weapp`）、支付宝（`alipay`）、抖音（`tt`）均为一等公民，改动需保证三端都能通过生产构建。
- **平台差异收口**：所有平台专属 API、权限范围和交互差异必须收口在 `src/platform/`，并为其他平台提供明确降级行为。
- **样式规范**：优先使用 Tailwind CSS 工具类（配合 `clsx` 静态类名，避免动态拼接半截类名），禁用 `preflight` 以避免小程序选择器兼容问题。
- **数据与状态**：跨页面共享状态放 `src/stores/`，接口调用放 `src/services/`，保持加载、失败和空状态完整。
- **移动端体验**：UI 改动同时考虑小程序安全区、窄屏、触摸目标和弱网场景。

## 验证 Checklist

1. 运行 `pnpm lint`。
2. 运行 `pnpm type:check`。
3. 运行 `pnpm format:check`。
4. 运行 `pnpm test`。
5. 运行 `pnpm build`（验证微信、支付宝、抖音三端生产构建全部通过）。
