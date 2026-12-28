/**
 * Navigation helper with duplicate-tap throttling and error diagnostics.
 * Prevents stacking duplicate web-view pages when users double-tap entries.
 */
const diagnostics = require("./diagnostics.js");

const DUPLICATE_WINDOW_MS = 600;
const state = { lastUrl: "", lastAt: 0 };

function resetNavGuardForTests() {
  state.lastUrl = "";
  state.lastAt = 0;
}

function safeNavigateTo(url, now) {
  const ts = typeof now === "number" ? now : Date.now();
  if (url === state.lastUrl && ts - state.lastAt < DUPLICATE_WINDOW_MS) {
    return false;
  }
  state.lastUrl = url;
  state.lastAt = ts;
  wx.navigateTo({
    url,
    fail: (err) => {
      const msg = (err && err.errMsg) || "navigateTo failed";
      diagnostics.logEvent("nav_fail", msg);
      try {
        wx.showToast({ title: "页面打开失败，请稍后重试", icon: "none", duration: 2000 });
      } catch (e) {
        // ignore
      }
    },
  });
  return true;
}

function safeSwitchTab(url, now) {
  const ts = typeof now === "number" ? now : Date.now();
  if (url === state.lastUrl && ts - state.lastAt < DUPLICATE_WINDOW_MS) {
    return false;
  }
  state.lastUrl = url;
  state.lastAt = ts;
  wx.switchTab({ url });
  return true;
}

module.exports = { DUPLICATE_WINDOW_MS, resetNavGuardForTests, safeNavigateTo, safeSwitchTab };
