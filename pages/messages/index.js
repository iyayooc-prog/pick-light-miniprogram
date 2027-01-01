const subscribe = require("../../utils/subscribe.js");
const diagnostics = require("../../utils/diagnostics.js");
const nav = require("../../utils/nav.js");
const remoteConfig = require("../../utils/remote-config.js");

Page({
  data: {
    templates: [],
    acceptedMap: {},
    configuredCount: 0,
    busyKey: "",
    subscribeError: "",
  },

  onLoad() {
    this.refreshTemplates();
    // Align template IDs / H5 base URL with the server env (best-effort, silent fallback).
    remoteConfig.refreshRemoteConfig().then(() => this.refreshTemplates());
  },

  onShow() {
    this.refreshTemplates();
  },

  refreshTemplates() {
    let acceptedMap = {};
    try {
      acceptedMap = wx.getStorageSync("pl_subscribe_accepted") || {};
    } catch (e) {
      acceptedMap = {};
    }
    const templates = subscribe.listTemplates().map((t) => ({
      key: t.key,
      title: t.title || "订阅提醒",
      desc: t.desc || "",
      configured: subscribe.isConfigured(t),
      subscribed: Boolean(acceptedMap[t.key]),
    }));
    this.setData({
      templates,
      configuredCount: templates.filter((t) => t.configured).length,
    });
  },

  persistAccepted(accepted) {
    if (!accepted || accepted.length === 0) return;
    try {
      const prev = wx.getStorageSync("pl_subscribe_accepted") || {};
      accepted.forEach((key) => {
        prev[key] = Date.now();
      });
      wx.setStorageSync("pl_subscribe_accepted", prev);
    } catch (e) {
      // ignore storage errors
    }
  },

  subscribeOne(event) {
    const key = event.currentTarget.dataset.key;
    this.runSubscribe([key], key);
  },

  subscribeAll() {
    this.runSubscribe(null, "all");
  },

  runSubscribe(keys, busyKey) {
    if (this.data.busyKey) return;
    this._lastSubscribeKeys = keys;
    this.setData({ busyKey, subscribeError: "" });
    subscribe
      .requestSubscribe(keys)
      .then((res) => {
        if (res.accepted && res.accepted.length > 0) {
          this.persistAccepted(res.accepted);
        }
        this.refreshTemplates();
        const message = res.message || (res.ok ? "订阅成功" : "订阅未完成");
        if (!res.ok) {
          diagnostics.logEvent("subscribe", `${res.reason || "failed"} ${message}`);
          this.setData({ subscribeError: message });
        }
        wx.showToast({
          title: message,
          icon: res.ok ? "success" : "none",
          duration: 2000,
        });
      })
      .catch(() => {
        const message = "订阅请求异常，请稍后重试";
        diagnostics.logEvent("subscribe", "unexpected_error");
        this.setData({ subscribeError: message });
        wx.showToast({ title: message, icon: "none", duration: 2000 });
      })
      .finally(() => {
        this.setData({ busyKey: "" });
      });
  },

  retryLastSubscribe() {
    this.runSubscribe(this._lastSubscribeKeys || null, "retry");
  },

  dismissSubscribeError() {
    this.setData({ subscribeError: "" });
  },

  openH5(event) {
    const path = event.currentTarget.dataset.path || "/archive";
    nav.safeNavigateTo(`/pages/webview/index?path=${encodeURIComponent(path)}`);
  },
});
