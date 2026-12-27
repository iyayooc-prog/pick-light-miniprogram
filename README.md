# 拾光照相馆 · 微信小程序 WebView 壳

轻量原生小程序壳，用 `<web-view>` 承载拾光照相馆 H5 应用，使同一套业务逻辑可同时服务桌面 Web、移动 Web、微信 H5 与小程序入口。

- 本仓库**根目录即微信小程序工程根目录**（`project.config.json` 位于根目录，`miniprogramRoot: "./"`），可用微信开发者工具直接打开本仓库目录。
- 对应的 H5 / 服务端主仓为 `pick-light-studio`（同级目录 `../pick-light-studio`），本仓库只存放小程序壳，不包含 H5 构建产物。

## 目录

```
.
├── project.config.json      # 微信开发者工具项目配置（appid 需替换）
├── app.json / app.js / app.wxss
├── config.js                # H5_BASE_URL / DEV_H5_BASE_URL / ALLOWED_PATHS
├── sitemap.json
└── pages/webview/           # 唯一页面：web-view 容器 + 失败兜底 + 消息桥
```

## 接入步骤

1. 在 [微信公众平台](https://mp.weixin.qq.com/) 注册小程序，获取 `AppID`，替换 `project.config.json` 中的 `appid`。
2. 修改 `config.js` 中 `H5_BASE_URL` 为已备案的 HTTPS 域名（如 `https://studio.example.cn`）。
3. 小程序后台 → 开发管理 → 开发设置 → **业务域名**：添加并校验上述 H5 域名（需上传校验文件到 H5 站点根路径）。
4. 用微信开发者工具打开**本仓库根目录**，`develop` 版自动走 `DEV_H5_BASE_URL`（联调时勾选「不校验合法域名」）。
5. 按需在 `pages/webview/index.js` 中扩展 `onWebViewMessage` 处理 H5 侧 `wx.miniProgram.postMessage` 发来的消息（当前 H5 侧在主仓 `client/src/utils/runtimeEnv.ts` 启动时发送 `picklight:ready`）。

## H5 ↔ 小程序桥接协议

| 方向 | 载荷 | 说明 |
|---|---|---|
| H5 → 小程序 | `{ type: "picklight:ready", path }` | 页面启动完成，附带当前路径，供壳更新导航标题/埋点 |
| H5 → 小程序 | `{ type: "picklight:navigate", path }` | 保留扩展位，壳可按需同步导航状态 |

H5 侧通过 `postToMiniProgram(payload)` 发送（`window.wx.miniProgram.postMessage` 或 `window.parent.postMessage`），在普通浏览器中为安全空操作。运行环境通过 `<html data-runtime="miniprogram|wechat_h5|mobile_web|desktop_web">` 标记。

## 上线注意（国内合规）

- **域名与备案**：H5 域名必须完成 ICP 备案；小程序需完成小程序备案（2023-09 起强制）。
- **登录态**：`<web-view>` 内为受限 WebView，第三方 Cookie 可能被裁剪。当前 H5 在主仓 `client/src/main.tsx` 中于 OAuth 回调后把会话镜像到 `sessionStorage` 并以 `Authorization: Bearer` 透传，如仍受限建议在小程序侧用 `wx.login` 换业务 token 后通过 URL/消息桥注入。
- **类目与资质**：AI 生成合成类内容需按平台要求选择对应服务类目并提交资质；页面需保留《人工智能生成合成内容标识办法》要求的显式标识与隐式元数据（本项目导出链路已内置，见 `client/src/utils/contentLabeling.ts`）。
- **支付**：项目当前未接支付网关；若接入微信支付，需以小程序侧 `wx.requestPayment` 或 H5 内 JSAPI 支付实现，并补齐退款与对账闭环。
- **隐私协议**：需在小程序后台配置《用户隐私保护指引》，与 H5 `/legal/privacy` 内容保持一致。
