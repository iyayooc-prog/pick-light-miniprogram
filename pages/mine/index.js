const { ensureSessionToken, getStoredToken, clearSession } = require("../../utils/auth.js");
const { getRuntimeConfigSummary } = require("../../utils/config-check.js");
const diagnostics = require("../../utils/diagnostics.js");
const nav = require("../../utils/nav.js");
const api = require("../../utils/api.js");

const ENV_LABELS = {
  develop: "开发版",
  trial: "体验版",
  release: "正式版",
};

const ORDER_STATUS_TEXT = {
  pending_intent: "待确认",
  confirmed: "已确认",
  shooting: "拍摄中",
  retouching: "精修中",
  delivered: "已交付",
  canceled: "已取消",
};

const TICKET_STATUS_TEXT = {
  open: "待受理",
  in_progress: "处理中",
  waiting_user: "待补充",
  resolved: "已解决",
  closed: "已关闭",
};

const JOB_STATUS_TEXT = {
  created: "排队中",
  generating_cover: "生成中",
  completed: "已完成",
  failed: "失败",
  canceled: "已取消",
};

function decorateOverview(data) {
  const out = Object.assign({}, data);
  out.recentOrders = (data.recentOrders || []).map((o) =>
    Object.assign({}, o, { statusText: ORDER_STATUS_TEXT[o.status] || o.status })
  );
  out.recentTickets = (data.recentTickets || []).map((t) =>
    Object.assign({}, t, { statusText: TICKET_STATUS_TEXT[t.status] || t.status })
  );
  out.recentJobs = (data.recentJobs || []).map((j) =>
    Object.assign({}, j, {
      statusText: JOB_STATUS_TEXT[j.status] || j.status,
      createdDate: typeof j.createdAt === "string" ? j.createdAt.slice(0, 10) : "",
    })
  );
  return out;
}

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
    overview: null,
    overviewLoading: false,
    overviewError: "",
    unreadReplyCount: 0,
  },

  onShow() {
    this.refreshStatus();
  },

  syncTabBarBadge(count) {
    try {
      const n = Number(count) || 0;
      if (n > 0 && typeof wx.setTabBarBadge === "function") {
        wx.setTabBarBadge({ index: 2, text: String(Math.min(99, n)) });
      } else if (typeof wx.removeTabBarBadge === "function") {
        wx.removeTabBarBadge({ index: 2 });
      }
    } catch (e) {
      // tabBar badge 不可用时忽略，不影响页面功能
    }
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
    const loggedIn = Boolean(getStoredToken());
    this.setData({
      loggedIn,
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
    if (loggedIn) {
      this.loadOverview();
    } else {
      this.setData({ overview: null, overviewError: "", overviewLoading: false, unreadReplyCount: 0 });
      this.syncTabBarBadge(0);
    }
  },

  loadOverview() {
    if (this._overviewLoading) return;
    this._overviewLoading = true;
    this.setData({ overviewLoading: true, overviewError: "" });
    api
      .fetchMiniOverview()
      .then((res) => {
        if (res.ok && res.data) {
          const unread = Number(res.data.counts.unreadReplies || res.data.counts.unreadTickets || 0);
          this.setData({ overview: decorateOverview(res.data), overviewError: "", unreadReplyCount: unread });
          this.syncTabBarBadge(unread);
        } else {
          const message =
            res.reason === "not_logged_in"
              ? "登录状态已失效，请重新登录后查看我的数据"
              : "我的数据同步失败，请稍后重试";
          diagnostics.logEvent("overview", res.reason || "failed");
          this.setData({ overviewError: message });
        }
      })
      .catch(() => {
        diagnostics.logEvent("overview", "unexpected_error");
        this.setData({ overviewError: "我的数据同步异常，请稍后重试" });
      })
      .finally(() => {
        this._overviewLoading = false;
        this.setData({ overviewLoading: false });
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
    this.syncTabBarBadge(0);
    this.setData({ loggedIn: false, loginError: "", overview: null, overviewError: "", overviewLoading: false, unreadReplyCount: 0 });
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
