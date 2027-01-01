/**
 * 小程序 WebView 壳配置
 *
 * 主仓环境变量为单一来源：运行时壳会请求 `${H5_BASE_URL}/api/mini/config`
 * 并自动覆盖 H5_BASE_URL 与 SUBSCRIBE_TEMPLATES[].id（主仓 PUBLIC_SITE_URL /
 * WECHAT_MINI_TMPL_*）。这里的值仅作为离线回退与本地开发默认。
 *
 * H5_BASE_URL 必须为已在小程序后台「开发管理 → 业务域名」中配置并校验通过的 HTTPS 域名，
 * 且该域名已完成 ICP 备案（国内上线强制要求）。
 */
module.exports = {
  // 生产环境 H5 地址回退值（主仓未配置 PUBLIC_SITE_URL 或离线时使用）
  H5_BASE_URL: "https://studio.example.cn",
  // 开发联调地址（微信开发者工具需勾选「不校验合法域名」）
  DEV_H5_BASE_URL: "http://127.0.0.1:3000",
  // 允许通过 query 透传的路由白名单（避免任意路径注入）
  ALLOWED_PATHS: ["/", "/discover", "/gallery", "/director", "/studio", "/preview", "/archive", "/legal/privacy", "/legal/terms"],
  // 分享卡片封面（相对 H5 站点的路径；需真实存在且可公开访问）
  SHARE_IMAGE_PATH: "/images/share-cover.jpg",
  // 是否启用 wx.login → 服务端换会话 token 的登录桥（需在小程序后台配置 request 合法域名，
  // 并在服务端 .env 配置 WECHAT_MINI_APPID / WECHAT_MINI_SECRET；未配置时自动降级为匿名加载）
  ENABLE_WECHAT_LOGIN_BRIDGE: true,
  // 订阅消息模板：主仓 WECHAT_MINI_TMPL_* 为单一来源，运行时自动同步；
  // 这里仅在离线/主仓未配置时作为本地回退（留空时页面如实显示「待配置」）。
  SUBSCRIBE_TEMPLATES: [
    { key: "order_status", id: "", title: "预约进度提醒", desc: "预约确认、开始拍摄、交付等状态变更时提醒你" },
    { key: "ai_complete", id: "", title: "AI 写真出片提醒", desc: "独立单张写真生成完成后提醒你回小程序查看与保存" },
    { key: "support_reply", id: "", title: "售后回复提醒", desc: "客服回复或工单状态更新时提醒你" },
    { key: "identity_approved", id: "", title: "首镜「像我」确认提醒", desc: "确认封面像你后，提醒你继续扩拍整套" },
    { key: "set_complete", id: "", title: "套组完成提醒", desc: "认可「像我」并保存成片后，提醒你查看完成套组" },
  ],
};
