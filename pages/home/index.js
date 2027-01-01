const themes = require("../../data/themes.js");
const { getBaseUrl } = require("../../utils/auth.js");
const nav = require("../../utils/nav.js");

const QUICK_ENTRIES = [
  { key: "director", title: "拍摄导演", desc: "聊几句就出方案", path: "/director", badge: "AI" },
  { key: "discover", title: "光影画册", desc: "挑一组主题与灯位", path: "/discover" },
  { key: "preview", title: "AI 写真", desc: "先验像再扩套组 · 1/4/9 张", path: "/preview", badge: "AI" },
  { key: "archive", title: "我的暗房", desc: "相册 · 回执 · 售后", path: "/archive" },
];

Page({
  data: {
    quickEntries: QUICK_ENTRIES,
    themes: [],
  },

  onLoad() {
    this.refreshThemes();
  },

  onShow() {
    this.refreshThemes();
  },

  refreshThemes() {
    const base = getBaseUrl();
    this.setData({
      themes: themes.map((t) => ({
        ...t,
        path: `/discover?theme=${encodeURIComponent(t.id)}`,
        cover: `${base}/images/${t.coverImage || `theme-${t.id}.jpg`}`,
        coverFailed: false,
      })),
    });
  },

  openH5(event) {
    const path = event.currentTarget.dataset.path || "/discover";
    nav.safeNavigateTo(`/pages/webview/index?path=${encodeURIComponent(path)}`);
  },

  onCoverError(event) {
    const index = event.currentTarget.dataset.index;
    if (typeof index === "number") {
      this.setData({ [`themes[${index}].coverFailed`]: true });
    }
  },

  goMessages() {
    nav.safeSwitchTab("/pages/messages/index");
  },

  onShareAppMessage() {
    return {
      title: "拾光照相馆 · 先保证像你，再把你拍得更好看",
      path: "/pages/home/index",
    };
  },
});
