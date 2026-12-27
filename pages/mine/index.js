const { ensureSessionToken, getStoredToken, clearSession } = require("../../utils/auth.js");

Page({
  data: {
    loggedIn: false,
    loggingIn: false,
  },

  onShow() {
    this.setData({ loggedIn: Boolean(getStoredToken()) });
  },

  login() {
    if (this.data.loggingIn) return;
    this.setData({ loggingIn: true });
    ensureSessionToken({ force: true })
      .then((token) => {
        if (token) {
          this.setData({ loggedIn: true });
          wx.showToast({ title: "登录成功", icon: "success" });
        } else {
          wx.showToast({
            title: "登录暂不可用，可继续匿名浏览",
            icon: "none",
            duration: 2200,
          });
        }
      })
      .finally(() => {
        this.setData({ loggingIn: false });
      });
  },

  logout() {
    clearSession();
    this.setData({ loggedIn: false });
    wx.showToast({ title: "已退出登录", icon: "none" });
  },

  openH5(event) {
    const path = event.currentTarget.dataset.path || "/";
    wx.navigateTo({
      url: `/pages/webview/index?path=${encodeURIComponent(path)}`,
    });
  },

  goMessages() {
    wx.switchTab({ url: "/pages/messages/index" });
  },

  onShareAppMessage() {
    return {
      title: "拾光照相馆 · 先保证像你，再把你拍得更好看",
      path: "/pages/home/index",
    };
  },
});
