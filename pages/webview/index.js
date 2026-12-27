const config = require("../../config.js");

function resolveBaseUrl() {
  let envVersion = "release";
  try {
    envVersion = wx.getAccountInfoSync().miniProgram.envVersion || "release";
  } catch (e) {
    envVersion = "release";
  }
  return envVersion === "develop" ? config.DEV_H5_BASE_URL : config.H5_BASE_URL;
}

function resolveEntryPath(options) {
  const raw = decodeURIComponent(options.path || "/");
  if (raw.startsWith("/") && config.ALLOWED_PATHS.indexOf(raw.split("?")[0]) !== -1) {
    return raw;
  }
  return "/";
}

Page({
  data: {
    url: "",
    loadError: false,
  },

  onLoad(options) {
    this.entryPath = resolveEntryPath(options || {});
    const base = resolveBaseUrl();
    const url = `${base.replace(/\/$/, "")}${this.entryPath}`;
    this.setData({ url, loadError: false });
  },

  onWebViewLoad() {
    this.setData({ loadError: false });
  },

  onWebViewError() {
    this.setData({ loadError: true });
  },

  onWebViewMessage(e) {
    const list = (e.detail && e.detail.data) || [];
    const last = list[list.length - 1];
    if (!last || !last.type) return;
    // H5 桥接消息协议（见 client/src/utils/runtimeEnv.ts）
    if (last.type === "picklight:ready") {
      // 可按需动态更新导航标题或记录埋点
      return;
    }
    if (last.type === "picklight:navigate" && typeof last.path === "string") {
      // 如需从小程序侧同步路由状态，可在此调用 setNavigationBarTitle 等
      return;
    }
  },

  onRetry() {
    this.setData({ url: "" }, () => {
      const base = resolveBaseUrl();
      this.setData({ url: `${base.replace(/\/$/, "")}${this.entryPath || "/"}`, loadError: false });
    });
  },

  onShareAppMessage() {
    const base = resolveBaseUrl();
    return {
      title: "拾光照相馆 · 先保证像你，再把你拍得更好看",
      path: `/pages/webview/index?path=${encodeURIComponent(this.entryPath || "/")}`,
      imageUrl: `${base}/pick-light-studio-logo.png`,
    };
  },
});
