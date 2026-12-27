const subscribe = require("../../utils/subscribe.js");

Page({
  data: {
    templates: [],
    acceptedMap: {},
    configuredCount: 0,
    busyKey: "",
  },

  onLoad() {
    this.refreshTemplates();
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
    this.setData({ busyKey });
    subscribe
      .requestSubscribe(keys)
      .then((res) => {
        if (res.accepted && res.accepted.length > 0) {
          this.persistAccepted(res.accepted);
        }
        this.refreshTemplates();
        wx.showToast({
          title: res.message || (res.ok ? "订阅成功" : "订阅未完成"),
          icon: res.ok ? "success" : "none",
          duration: 2000,
        });
      })
      .finally(() => {
        this.setData({ busyKey: "" });
      });
  },

  openH5(event) {
    const path = event.currentTarget.dataset.path || "/archive";
    wx.navigateTo({
      url: `/pages/webview/index?path=${encodeURIComponent(path)}`,
    });
  },
});
