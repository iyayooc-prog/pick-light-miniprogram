# 拾光照相馆 · 微信小程序 WebView 壳

轻量原生小程序壳，用 `<web-view>` 承载拾光照相馆 H5 应用，使同一套业务逻辑可同时服务桌面 Web、移动 Web、微信 H5 与小程序入口。

- 本仓库**根目录即微信小程序工程根目录**（`project.config.json` 位于根目录，`miniprogramRoot: "./"`），可用微信开发者工具直接打开本仓库目录。
- 对应的 H5 / 服务端主仓为 `pick-light-studio`（同级目录 `../pick-light-studio`），本仓库只存放小程序壳，不包含 H5 构建产物。

## 目录

```
.
├── project.config.json      # 微信开发者工具项目配置（appid 需替换）
├── app.json / app.js / app.wxss
├── config.js                # H5_BASE_URL / DEV_H5_BASE_URL / ALLOWED_PATHS / SHARE_IMAGE_PATH / ENABLE_WECHAT_LOGIN_BRIDGE / SUBSCRIBE_TEMPLATES
├── sitemap.json
├── package.json             # 零依赖测试脚本（node --test tests/*.test.js）
├── tests/                   # 自动化测试（mock wx 运行时）：config / utils / pages
├── data/themes.js           # 首页主题灵感卡数据
├── utils/auth.js            # getBaseUrl / ensureSessionToken / clearSession
├── utils/subscribe.js       # 订阅消息模板校验与 wx.requestSubscribeMessage 封装
├── utils/config-check.js    # 运行环境配置自检（H5 地址 / AppID / 白名单 / 分享封面 / 订阅模板 / 登录桥）
├── utils/diagnostics.js     # 本地诊断环形日志（最近 30 条，脱敏 token/code/Bearer，不存隐私）
├── utils/nav.js             # 导航防连点（同目标 600ms 节流）+ 失败日志与 toast
├── utils/api.js             # GET /api/mini/overview 概览请求（Bearer，401 自动强刷重试一次）
├── pages/home/              # 原生 tab：首页
├── pages/messages/          # 原生 tab：消息与订阅
├── pages/mine/              # 原生 tab：我的（登录 / 入口 / 自检 / 诊断）
└── pages/webview/           # 非 tab 页：web-view 功能页容器
```

## 接入步骤

1. 在 [微信公众平台](https://mp.weixin.qq.com/) 注册小程序，获取 `AppID`，替换 `project.config.json` 中的 `appid`。
2. 修改 `config.js` 中 `H5_BASE_URL` 为已备案的 HTTPS 域名（如 `https://studio.example.cn`）。
3. 小程序后台 → 开发管理 → 开发设置 → **业务域名**：添加并校验上述 H5 域名（需上传校验文件到 H5 站点根路径）；同时在 **request 合法域名** 中加入同一域名（登录桥 `POST /api/auth/wechat-mini/exchange` 需要）。
4. 用微信开发者工具打开**本仓库根目录**，`develop` 版自动走 `DEV_H5_BASE_URL`（联调时勾选「不校验合法域名」）。
   - 登录桥需在服务端（主仓 `.env`）配置 `WECHAT_MINI_APPID`、`WECHAT_MINI_SECRET`；未配置或请求失败时壳会在 6 秒内自动降级为匿名加载 H5，不阻塞页面。
5. 按需在 `pages/webview/index.js` 中扩展 `onWebViewMessage` 处理 H5 侧 `wx.miniProgram.postMessage` 发来的消息（当前 H5 侧在主仓 `client/src/utils/runtimeEnv.ts` 启动时发送 `picklight:ready`）。
6. 分享卡片封面取 `config.js` 的 `SHARE_IMAGE_PATH`（默认 `/images/share-cover.jpg`，主仓 `client/public/images/share-cover.jpg` 500×400 已提供），部署 H5 时确认可公开访问。

## H5 ↔ 小程序桥接协议

| 方向 | 载荷 | 说明 |
|---|---|---|
| H5 → 小程序 | `{ type: "picklight:ready", path }` | 页面启动完成，附带当前路径，供壳更新导航标题/埋点 |
| H5 → 小程序 | `{ type: "picklight:navigate", path }` | 保留扩展位，壳可按需同步导航状态 |

H5 侧通过 `postToMiniProgram(payload)` 发送（`window.wx.miniProgram.postMessage` 或 `window.parent.postMessage`），在普通浏览器中为安全空操作。运行环境通过 `<html data-runtime="miniprogram|wechat_h5|mobile_web|desktop_web">` 标记。

## tabBar 与原生页面结构

```
tabBar（原生）
├── 首页 pages/home/index       品牌头图 + 快捷入口（导演/画册/AI 写真/暗房）+ 主题灵感卡
│      └─ 点击任意入口 → navigateTo pages/webview/index?path=<白名单路由>
├── 消息 pages/messages/index   订阅消息授权中心（逐项/一键订阅、已授权状态、模板配置提示）
└── 我的 pages/mine/index       微信登录/退出、内容入口、订阅设置、原生客服、隐私政策/协议
```

- 原生页面不加载 H5，秒开；H5 能力统一由 `pages/webview` 承载并按 `ALLOWED_PATHS` 白名单限制可直达路由。
- 原生「我的」页在登录后调用主仓 `GET /api/mini/overview`（Bearer 会话，仅本人数据），展示进行中预约 / 处理中工单 / 已公开配方三格统计与最近预约、工单记录；失败显示内联错误并可重试，401 自动强制刷新 token 重试一次。
- **工单未读提醒**：概览 `counts` 包含 `unreadTickets` / `unreadReplies`（按消息自增 `seq` 对比用户已读游标，只统计官方消息）；存在未读回复时「我的」tab（索引 2）显示原生 `setTabBarBadge` 角标（上限 99），「预约单与售后工单」行显示「N 条新回复」红胶囊；进入 H5 `/archive` 展开工单对话后由 H5 调用 `support.markRead` 标已读，返回小程序时 `onShow` 重新拉取概览清除角标。
- **工单未读提醒**：概览 `counts` 包含 `unreadTickets` / `unreadReplies`（按消息自增 `seq` 对比用户已读游标，只统计官方消息）；存在未读回复时「我的」tab（索引 2）显示原生 `setTabBarBadge` 角标（上限 99），「预约单与售后工单」行显示「N 条新回复」红胶囊；进入 H5 `/archive` 展开工单对话后由 H5 调用 `support.markRead` 标已读，返回小程序时 `onShow` 重新拉取概览清除角标。
- 登录态由 `utils/auth.js` 统一维护（storage key `pl_session_token`）：原生页与 web-view 共用同一 token，web-view 打开时以 `#mp_token=` 注入 H5，避免重复 `wx.login`。

## 订阅消息（一次性订阅）

1. 在微信公众平台 → 功能 → 订阅消息 → 申请模板（5 个：预约进度、单张出片、售后回复、首镜「像我」确认、套组完成）。主仓 `.env` 填写 `WECHAT_MINI_TMPL_ORDER_STATUS`、`WECHAT_MINI_TMPL_AI_COMPLETE`、`WECHAT_MINI_TMPL_SUPPORT_REPLY`、`WECHAT_MINI_TMPL_IDENTITY_APPROVED`、`WECHAT_MINI_TMPL_SET_COMPLETE`（可选 `WECHAT_MINI_STATE=formal|trial|developer`），模板 ID 由 `GET /api/mini/config` 运行时同步，`config.js` 的 `SUBSCRIBE_TEMPLATES[].id` 仅作离线回退。
2. 用户在原生「消息」页点击订阅 → `wx.requestSubscribeMessage` 授权 → 对应业务节点触发时，主仓 `server/_core/wechatMiniNotify.ts` 调 `cgi-bin/message/subscribe/send` 下发：
   - 后台推进预约单状态 → 订单归属人（仅小程序来源用户）
   - 独立单张 AI 出片完成（任务不属于任何套组）→ 发起任务用户；套组内单张不再逐张发送
   - 后台回复/解决/关闭工单 → 工单归属人
   - 首镜确认「像我」→ 套组归属人（每个套组一次）
   - 完成套组（认可「像我」且保存/下载成片）→ 套组归属人（每个套组一次）
3. 模板字段默认按 `thing1 / phrase2 / time3`（套组完成为 `thing1 / thing2 / time3`）组装；若申请的模板字段不同，改 `wechatMiniNotify.ts` 中的 `build*TemplateData` 即可。未配置模板或用户非小程序来源时静默跳过，不影响主流程。
4. 一次性订阅每次授权接收 1 条对应模板通知；用户可在消息页重新订阅。

## 登录桥（wx.login → 第一方会话 token）

1. 壳在 `onLoad` 调 `wx.login` 拿 `code`，`wx.request` POST `${H5_BASE_URL}/api/auth/wechat-mini/exchange`，请求体 `{ code }`。
2. 服务端用 `WECHAT_MINI_APPID` / `WECHAT_MINI_SECRET` 调微信 `jscode2session` 换取 `openid`，以 `wxmini:<appid>:<openid>` 命名空间创建/复用用户，并签发与 H5 相同格式的 HS256 会话 token（要求 `MANUS_PROJECT_ID`、`MANUS_JWT_SECRET` 已配置）。
3. 壳把 token 以 URL hash（`#mp_token=<jwt>`，不进服务端日志/Referer）注入 H5；主仓 `client/src/utils/runtimeEnv.ts` 的 `initRuntimeEnv()` 会读取 hash 写入 `sessionStorage`（`manus-cookie`）并通过 `history.replaceState` 从地址栏抹掉，之后 tRPC 请求以 `Authorization: Bearer` 透传。
4. 失败/未配置时：服务端返回 503 并带明确中文原因，壳忽略错误并匿名加载 H5，H5 原有匿名能力与登录入口仍可用。

> 安全说明：`WECHAT_MINI_SECRET` 只存在服务端；`session_key` 不落库、不参与业务；不提供手机号/昵称静默获取，未绑定 Manus OAuth 账号体系（两套 openId 相互独立）。

## 导出图片与保存（小程序 WebView 限制）

- 微信 `<web-view>` 不支持浏览器下载（`<a download>` 不生效）与 `navigator.share`。
- 主仓 `client/src/utils/saveImage.ts` 检测到小程序环境时返回 `manual_required`，并在页面注入「长按图片保存到相册」浮层（`client/src/utils/miniProgramSave.ts`）：单张显示 1 图、批量导出追加为网格，用户长按图片选择「保存图片」即可入相册。
- 浮层中的图片仍是已打标的导出图：右下角「AI 生成」显式角标 + PNG iTXt / JPEG COM 隐式 `AIGC` 元数据，与 H5 下载文件一致。

## 工程验证与运行自检（对应主仓 B 系列加固）

小程序仓无数据库，按同一加固顺序落地等价能力：

| 主仓第二轮 | 小程序仓等价实现 |
|---|---|
| B-03 MySQL 迁移实库验证 | 新增零依赖自动化验证 `npm test`（`node --test tests/*.test.js`）共 **19 个用例**，mock `wx` 运行时实跑：配置占位检查、`project.config.json` 占位 AppID、`app.json` 页面/tabBar 与四件套文件完整性、`utils/{auth,subscribe,diagnostics,nav,config-check}`、4 个页面生命周期与分享/白名单/匿名降级、`app.js` 全局错误捕获；无需微信开发者工具或依赖安装 |
| B-01 管理员审计日志 | `utils/diagnostics.js` 本地环形诊断日志（最近 30 条）：记录登录成功/失败、订阅失败、webview 加载/失败、导航失败、未捕获异常；写入前脱敏 `token=` / `code=` / `Bearer`，不保存 openid 或消息内容；`app.js` 注册 `onError` / `onUnhandledRejection`；「我的」页显示条数、最近一条并可清空 |
| B-02 工单多条对话流 | 不适用：工单对话仍在 H5 工单页完成，原生页跳转 web-view 承载 |
| B-04 统一加载/错误态 | 首页主题封面 `binderror` 失败切换渐变占位；消息页订阅失败内联错误条 + 「重试 / 知道了」；我的页登录失败内联错误 + 「重试登录」；web-view 保留加载态与失败兜底 |
| B-05 健康检查与就绪探针 | `utils/config-check.js` 运行环境自检（「我的 → 运行环境自检」）：H5 站点地址（正式版 HTTPS 且非示例域名）、AppID（非占位）、路由白名单（7 业务 + 2 法务，不含 `/admin`）为必需项；分享封面、订阅模板配置数、登录桥为可选项，逐项显示就绪 / 待配置 / 可选未配 |
| B-06 细粒度接口限流 | `utils/nav.js` 导航防连点（同目标 600ms 内重复点击拦截，失败记录日志并 toast）；订阅与登录按钮沿用 busy 状态防重复提交 |
| C-01 CI 流水线 | `.github/workflows/ci.yml`：push/PR 自动执行 `node --test tests/*.test.js` |
| C-03 原生数据接口 | `utils/api.js` + 「我的 → 我的数据」调用主仓 `GET /api/mini/overview`（Bearer，401 重试一次），五格统计（含 AI 写真任务与北极星完成套组）与最近预约/工单 |
| 主题目录对齐 | `data/themes.js` 的主题 ID、标题与副标题对齐主仓 `client/src/data/studioData.ts`（含 `men-work` 与 `coverImage: theme-men.jpg` 映射），主题卡深链 `/discover?theme=<id>` 直达对应主题，首页快捷入口与 AI 写真套组流程文案同步新版 |
| 配置单一来源 | `utils/remote-config.js` 启动/打开 WebView 时请求主仓 `GET /api/mini/config`，自动对齐 `H5_BASE_URL`（主仓 `PUBLIC_SITE_URL`）与 `SUBSCRIBE_TEMPLATES[].id`（主仓 `WECHAT_MINI_TMPL_*`），缓存 6 小时；请求失败或字段为空时回退 `config.js` 本地占位 |

## 功能页能力对齐（微信 WebView 限制处理）

微信小程序 `<web-view>` 无法使用浏览器下载、`navigator.share`、`window.open/_blank`，剪贴板也可能受限。H5 各功能页已按小程序能力对齐：

| 能力 | 浏览器（桌面/移动/微信 H5） | 小程序 WebView |
|---|---|---|
| 图片导出（AI 成片/海报/参考帧/本命光影） | 系统分享或下载 | 长按图片保存到相册浮层（`miniProgramSave.ts`），图片仍含「AI 生成」角标 + 隐式元数据 |
| 文本导出（预约回执/预约单/拍摄方案/导演分镜脚本） | 下载 .txt / .md | 长按全选复制浮层（`platformCompat.ts` → `exportTextFile`） |
| 复制文本（分享口令/提示词/预约码等 15 处） | Clipboard API | Clipboard API → `execCommand("copy")` → 长按全选复制弹层三级降级 |
| 法务页链接 | 新窗口打开 | 同页打开（`target` 自适应），法务页有返回入口 |
| 导航标题 / 转发 | 浏览器标签 / 系统分享 | 壳按路由映射 `wx.setNavigationBarTitle`；`wx.showShareMenu` 开启转发与朋友圈，`onShareAppMessage` / `onShareTimeline` 携带当前路由与封面 |
| 登录 | OAuth Cookie 或会话镜像 | `wx.login` → `/api/auth/wechat-mini/exchange` → `#mp_token=` 注入（失败匿名降级） |
| 加载与失败 | SPA 内状态 | 壳加载态 + 6 秒超时降级 + 加载失败兜底与重试 |

仍属浏览器专属且仅在小程序外可用的行为：新窗口打开（已按上表收敛）、浏览器文件下载（已改为长按保存/复制）。

## 上线注意（国内合规）

- **域名与备案**：H5 域名必须完成 ICP 备案；小程序需完成小程序备案（2023-09 起强制）。
- **登录态**：`<web-view>` 内第三方 Cookie 可能被裁剪，已通过上述 `wx.login` 登录桥（hash 注入 + Bearer 透传）解决；若小程序侧不配置 `WECHAT_MINI_*`，则退回 H5 原有 Cookie/README 中的会话镜像方式。
- **类目与资质**：AI 生成合成类内容需按平台要求选择对应服务类目并提交资质；页面需保留《人工智能生成合成内容标识办法》要求的显式标识与隐式元数据（本项目导出链路已内置，见 `client/src/utils/contentLabeling.ts`）。
- **支付**：项目当前未接支付网关；若接入微信支付，需以小程序侧 `wx.requestPayment` 或 H5 内 JSAPI 支付实现，并补齐退款与对账闭环。
- **隐私协议**：需在小程序后台配置《用户隐私保护指引》，与 H5 `/legal/privacy` 内容保持一致。
