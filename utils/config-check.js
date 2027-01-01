/**
 * Runtime configuration self-check (mini-program side "readiness probe").
 * Reports which operator settings are placeholders or missing without exposing secrets.
 */
const config = require("../config.js");
const remoteConfig = require("./remote-config.js");

const PLACEHOLDER_HOST = "studio.example.cn";
const PLACEHOLDER_APPID = /^wx0+$/;

function checkConfig(env) {
  const input = env || {};
  const envVersion = input.envVersion || "release";
  const isDevelop = envVersion === "develop";
  const base = String(input.baseUrl || "");
  const appId = String(input.appId || "");
  const templates = Array.isArray(input.templates) ? input.templates : [];
  const allowed = Array.isArray(input.allowedPaths) ? input.allowedPaths : [];
  const share = String(input.shareImagePath || "");
  const loginBridgeEnabled = input.loginBridgeEnabled !== false;
  const baseOk = isDevelop
    ? /^https?:\/\//.test(base)
    : /^https:\/\//.test(base) && !base.includes(PLACEHOLDER_HOST);
  const configuredTemplates = templates.filter((t) => t && typeof t.id === "string" && t.id.trim());

  const checks = [
    {
      key: "h5_base_url",
      label: "H5 站点地址",
      ok: baseOk,
      required: true,
      value: base || "未配置",
      hint: isDevelop
        ? "开发版使用 DEV_H5_BASE_URL（联调时请在开发者工具勾选不校验合法域名）"
        : "正式版 H5_BASE_URL 必须为已备案的 HTTPS 域名（推荐在主仓配置 PUBLIC_SITE_URL，运行时会自动同步；config.js 仅作回退）",
    },
    {
      key: "appid",
      label: "小程序 AppID",
      ok: Boolean(appId) && !PLACEHOLDER_APPID.test(appId),
      required: true,
      value: appId || "未知",
      hint: "在微信公众平台获取 AppID 并替换 project.config.json 的 appid",
    },
    {
      key: "allowed_paths",
      label: "路由白名单",
      ok: allowed.includes("/archive") && allowed.includes("/legal/privacy") && allowed.length >= 7,
      required: true,
      value: `${allowed.length} 条`,
      hint: "ALLOWED_PATHS 需覆盖 7 个业务路径与 2 个法务页，且不包含 /admin",
    },
    {
      key: "share_image",
      label: "分享封面",
      ok: Boolean(share),
      required: false,
      value: share || "未配置",
      hint: "SHARE_IMAGE_PATH 指向已部署的分享封面（如 /images/share-cover.jpg）",
    },
    {
      key: "subscribe",
      label: "订阅消息模板",
      ok: configuredTemplates.length > 0,
      required: false,
      value: `${configuredTemplates.length}/${templates.length} 已配置`,
      hint: "在主仓 .env / render.yaml 配置 WECHAT_MINI_TMPL_*（运行时自动同步），或填 config.js 的 SUBSCRIBE_TEMPLATES 作为回退",
    },
    {
      key: "login_bridge",
      label: "登录桥",
      ok: true,
      required: false,
      value: loginBridgeEnabled ? "已启用（服务端需配置 WECHAT_MINI_APPID/SECRET）" : "已关闭（匿名加载 H5）",
      hint: "关闭后不调用 wx.login，H5 仍可匿名使用",
    },
  ];

  return {
    ok: checks.filter((c) => c.required).every((c) => c.ok),
    checks,
    templateCount: configuredTemplates.length,
  };
}

function getRuntimeConfigSummary(runtimeInfo) {
  const info = runtimeInfo || {};
  const envVersion = info.envVersion || "release";
  const baseUrl = info.baseUrl || remoteConfig.getEffectiveH5BaseUrl();
  return checkConfig({
    envVersion,
    baseUrl,
    appId: info.appId || "",
    templates: remoteConfig.getEffectiveTemplates(),
    allowedPaths: config.ALLOWED_PATHS,
    shareImagePath: config.SHARE_IMAGE_PATH,
    loginBridgeEnabled: config.ENABLE_WECHAT_LOGIN_BRIDGE !== false,
  });
}

module.exports = { checkConfig, getRuntimeConfigSummary };
