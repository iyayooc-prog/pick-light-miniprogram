const { ensureSessionToken, getStoredToken, clearSession } = require("../../utils/auth.js");
const { getRuntimeConfigSummary } = require("../../utils/config-check.js");
const diagnostics = require("../../utils/diagnostics.js");
const nav = require("../../utils/nav.js");

const ENV_LABELS = {
  develop: "开发版",
  trial: "体验版",
  release: "正式版",
};

Page({
  data: {
    loggedIn: false,
    loggingIn: false,
    loginError: "",
    envVersion: "release",
    envLabel: "正式版",
    configChecks: [],
    configReady: true,
    diagCount: 0,
    diagLast: "暂无记录",
  },

  onShow() {
    this.refreshStatus();
  },

  refreshStatus() {
    let envVersion = "release";
    let appId = "";
    try {
      const info = wx.getAccountInfoSync().miniProgram || {};
      envVersion = info.envVersion || "release";
      appId = info.appId || "";
    } catch (e) {
      // ignore
    }
    const summary = getRuntimeConfigSummary({ envVersion, appId });
    const diag = diagnostics.getSummary();
    this.setData({
      loggedIn: Boolean(getStoredToken()),
      envVersion,
      envLabel: ENV_LABELS[envVersion] || "正式版",
      configChecks: summary.checks.map((c) => ({
        key: c.key,
        label: c.label,
        value: c.value,
        ok: c.ok,
        required: c.required,
        statusText: c.ok ? "就绪" : c.required ? "待配置" : "可选未配",
      })),
      configReady: summary.ok,
      diagCount: diag.count,
      diagLast: diag.lastMessage,
    });
  },

  login() {
    if (this.data.loggingIn) return;
    this.setData({ loggingIn: true, loginError: "" });
    ensureSessionToken({ force: true })
      .then((token) => {
        if (token) {
          this.setData({ loggedIn: true });
          wx.showToast({ title: "登录成功", icon: "success" });
        } else {
          diagnostics.logEvent("mine", "login_unavailable");
          this.setData({
            loginError: "登录暂不可用：可能未配置小程序登录桥（WECHAT_MINI_APPID/SECRET）或网络异常，可稍后重试或继续匿名浏览。",
          });
          wx.showToast({
            title: "登录暂不可用，可继续匿名浏览",
            icon: "none",
            duration: 2200,
          });
        }
        this.refreshStatus();
      })
      .catch(() => {
        this.setData({ loginError: "登录请求异常，请稍后重试" });
      })
      .finally(() => {
        this.setData({ loggingIn: false });
      });
  },

  logout() {
    clearSession();
    this.setData({ loggedIn: false, loginError: "" });
    wx.showToast({ title: "已退出登录", icon: "none" });
  },

  openH5(event) {
    const path = event.currentTarget.dataset.path || "/";
    nav.safeNavigateTo(`/pages/webview/index?path=${encodeURIComponent(path)}`);
  },

  goMessages() {
    nav.safeSwitchTab("/pages/messages/index");
  },

  clearDiagnostics() {
    diagnostics.clear();
    this.refreshStatus();
    wx.showToast({ title: "诊断记录已清空", icon: "none" });
  },

  onShareAppMessage() {
    return {
      title: "拾光照相馆 · 先保证像你，再把你拍得更好看",
      path: "/pages/home/index",
    };
  },
});
