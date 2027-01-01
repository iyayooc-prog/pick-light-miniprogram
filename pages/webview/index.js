const config = require("../../config.js");
const { getBaseUrl, ensureSessionToken } = require("../../utils/auth.js");
const diagnostics = require("../../utils/diagnostics.js");
const remoteConfig = require("../../utils/remote-config.js");

const ROUTE_TITLES = {
  "/": "拾光照相馆",
  "/discover": "主题发现",
  "/gallery": "灵感成片",
  "/director": "拍摄导演助手",
  "/studio": "试光影工作台",
  "/preview": "影调与 AI 写真",
  "/archive": "我的暗房相册",
  "/legal/privacy": "隐私政策",
  "/legal/terms": "用户协议",
};

function titleForPath(path) {
  const clean = String(path || "/").split("?")[0];
  return ROUTE_TITLES[clean] || "拾光照相馆";
}

function applyNavigationTitle(path) {
  try {
    wx.setNavigationBarTitle({ title: titleForPath(path) });
  } catch (e) {
    // ignore
  }
}

function stripTrailingSlash(url) {
  return String(url || "").replace(/\/$/, "");
}


function resolveEntryPath(options) {
  const raw = decodeURIComponent((options && options.path) || "/");
  if (raw.startsWith("/") && config.ALLOWED_PATHS.indexOf(raw.split("?")[0]) !== -1) {
    return raw;
  }
  return "/";
}

/** Token goes through the URL hash so it never reaches server access logs or Referer. */
function buildH5Url(base, entryPath, token) {
  const baseUrl = `${stripTrailingSlash(base)}${entryPath}`;
  return token ? `${baseUrl}#mp_token=${encodeURIComponent(token)}` : baseUrl;
}

Page({
  data: {
    url: "",
    resolving: true,
    loadError: false,
  },

  onLoad(options) {
    this.entryPath = resolveEntryPath(options || {});
    this.baseUrl = getBaseUrl();
    applyNavigationTitle(this.entryPath);
    try {
      // 打开右上角「转发给朋友 / 分享到朋友圈」菜单
      wx.showShareMenu({
        withShareTicket: false,
        menus: ["shareAppMessage", "shareTimeline"],
      });
    } catch (e) {
      // ignore
    }
    this.startLoad();
  },
  onShow() {
    applyNavigationTitle(this.currentH5Path || this.entryPath);
  },

  onUnload() {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  },

  startLoad() {
    this.setData({ url: "", resolving: true, loadError: false });
    this._settled = false;
    const startBridge = () => {
      // Re-read the base URL after remote config sync (server env is the source of truth).
      this.baseUrl = getBaseUrl();
      const finish = (token) => {
        if (this._settled) return;
        this._settled = true;
        if (this._timer) {
          clearTimeout(this._timer);
          this._timer = null;
        }
        this.setData({
          url: buildH5Url(this.baseUrl, this.entryPath, token),
          resolving: false,
          loadError: false,
        });
      };
      // 登录桥整体 6 秒兜底：复用本地会话或 wx.login 换 token；失败时匿名加载 H5
      if (config.ENABLE_WECHAT_LOGIN_BRIDGE === false) {
        this._timer = setTimeout(() => finish(null), 0);
        return;
      }
      ensureSessionToken({ timeoutMs: 6000 })
        .then((token) => finish(token || null))
        .catch(() => finish(null));
    };
    // Sync H5 base URL / template IDs from the server first; fall back locally on
    // timeout or failure so first paint is never blocked for long.
    Promise.race([
      remoteConfig.refreshRemoteConfig(),
      new Promise((resolve) => setTimeout(() => resolve(null), 2500)),
    ]).then(startBridge, startBridge);
  },

  onWebViewLoad() {
    diagnostics.logEvent("webview", `load_ok ${this.entryPath}`);
    this.setData({ loadError: false });
  },

  onWebViewError() {
    diagnostics.logEvent("webview", `load_error ${this.entryPath}`);
    this.setData({ loadError: true, resolving: false });
  },

  onWebViewMessage(e) {
    const list = (e.detail && e.detail.data) || [];
    const last = list[list.length - 1];
    if (!last || !last.type) return;
    // H5 桥接消息协议（见主仓 client/src/utils/runtimeEnv.ts）
    if (last.type === "picklight:ready" || last.type === "picklight:navigate") {
      if (typeof last.path === "string") {
        this.currentH5Path = last.path;
        applyNavigationTitle(last.path);
      }
      return;
    }
  },

  onRetry() {
    this.startLoad();
  },

  sharePayload() {
    const path = this.currentH5Path || this.entryPath || "/";
    return {
      title: `${titleForPath(path)} · 拾光照相馆`,
      query: `path=${encodeURIComponent(path)}`,
      imageUrl: `${getBaseUrl()}${config.SHARE_IMAGE_PATH || "/images/share-cover.jpg"}`,
    };
  },

  onShareAppMessage() {
    return {
      title: this.sharePayload().title,
      path: `/pages/webview/index?path=${encodeURIComponent(this.currentH5Path || this.entryPath || "/")}`,
      imageUrl: this.sharePayload().imageUrl,
    };
  },

  onShareTimeline() {
    const payload = this.sharePayload();
    return {
      title: payload.title,
      query: payload.query,
      imageUrl: payload.imageUrl,
    };
  },
});
