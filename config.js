/**
 * 小程序 WebView 壳配置（上线前按实际环境修改）
 *
 * H5_BASE_URL 必须为已在小程序后台「开发管理 → 业务域名」中配置并校验通过的 HTTPS 域名，
 * 且该域名已完成 ICP 备案（国内上线强制要求）。
 */
module.exports = {
  // 生产环境 H5 地址（示例：https://studio.example.cn）
  H5_BASE_URL: "https://studio.example.cn",
  // 开发联调地址（微信开发者工具需勾选「不校验合法域名」）
  DEV_H5_BASE_URL: "http://127.0.0.1:3000",
  // 允许通过 query 透传的路由白名单（避免任意路径注入）
  ALLOWED_PATHS: ["/", "/discover", "/gallery", "/director", "/studio", "/preview", "/archive", "/legal/privacy", "/legal/terms"],
};
