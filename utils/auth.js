const config = require("../config.js");
const diagnostics = require("./diagnostics.js");

const TOKEN_KEY = "pl_session_token";

function stripTrailingSlash(url) {
  return String(url || "").replace(/\/$/, "");
}

/** Resolve H5 base URL by mini program envVersion + config.js. */
function getBaseUrl() {
  let envVersion = "release";
  try {
    envVersion = wx.getAccountInfoSync().miniProgram.envVersion || "release";
  } catch (e) {
    envVersion = "release";
  }
  return stripTrailingSlash(envVersion === "develop" ? config.DEV_H5_BASE_URL : config.H5_BASE_URL);
}

function decodeTokenExpMs(token) {
  try {
    const parts = String(token).split(".");
    if (parts.length !== 3) return 0;
    if (typeof atob !== "function") return 0;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload.exp === "number" ? payload.exp * 1000 : 0;
  } catch (e) {
    return 0;
  }
}

function getStoredToken() {
  try {
    const token = wx.getStorageSync(TOKEN_KEY);
    if (!token || typeof token !== "string") return "";
    const exp = decodeTokenExpMs(token);
    if (exp && exp <= Date.now() + 30 * 1000) return "";
    return token;
  } catch (e) {
    return "";
  }
}

function clearSession() {
  try {
    wx.removeStorageSync(TOKEN_KEY);
  } catch (e) {
    // ignore
  }
}

/**
 * Ensure a first-party session token:
 * 1) reuse stored token (checked against JWT exp when decodable);
 * 2) wx.login -> POST /api/auth/wechat-mini/exchange -> store token;
 * 3) any failure/timeout resolves null (callers fall back to anonymous H5).
 */
function ensureSessionToken(options) {
  const opts = options || {};
  const force = opts.force === true;
  const timeoutMs = typeof opts.timeoutMs === "number" ? opts.timeoutMs : 6000;
  return new Promise((resolve) => {
    if (!force) {
      const cached = getStoredToken();
      if (cached) {
        resolve(cached);
        return;
      }
    }
    let settled = false;
    const finish = (token) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(token || null);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    if (typeof wx.login !== "function" || typeof wx.request !== "function") {
      finish(null);
      return;
    }
    wx.login({
      success: (loginRes) => {
        const code = loginRes && loginRes.code;
        if (!code) {
          diagnostics.logEvent("auth", "wx_login_missing_code");
          finish(null);
          return;
        }
        wx.request({
          url: `${getBaseUrl()}/api/auth/wechat-mini/exchange`,
          method: "POST",
          timeout: timeoutMs,
          header: { "content-type": "application/json" },
          data: { code },
          success: (res) => {
            const token =
              res && res.statusCode === 200 && res.data && typeof res.data.token === "string"
                ? res.data.token
                : "";
            if (token) {
              try {
                wx.setStorageSync(TOKEN_KEY, token);
              } catch (e) {
                // storage unavailable: token still returned for this session
              }
              diagnostics.logEvent("auth", "login_ok");
              finish(token);
            } else {
              diagnostics.logEvent("auth", `exchange_failed_http_${(res && res.statusCode) || 0}`);
              finish(null);
            }
          },
          fail: (err) => {
            diagnostics.logEvent("auth", `exchange_request_failed ${(err && err.errMsg) || ""}`);
            finish(null);
          },
        });
      },
      fail: (err) => {
        diagnostics.logEvent("auth", `wx_login_failed ${(err && err.errMsg) || ""}`);
        finish(null);
      },
    });
  });
}

module.exports = {
  TOKEN_KEY,
  getBaseUrl,
  getStoredToken,
  clearSession,
  ensureSessionToken,
  decodeTokenExpMs,
};
