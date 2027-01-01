/**
 * Runtime config sync with the H5 backend (GET /api/mini/config).
 *
 * The server environment is the single source of truth for the H5 base URL and
 * the subscribe template IDs (PUBLIC_SITE_URL / WECHAT_MINI_TMPL_*). The shell
 * fetches this at runtime and caches it; config.js stays as the offline fallback
 * so the app still works when the request fails or the fields are unset.
 */
// Read config lazily so callers that refresh the module (and tests) share one instance.
function getConfig() {
  return require("../config.js");
}

const CACHE_KEY = "pl_remote_config";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const TEMPLATE_KEYS = [
  "order_status",
  "ai_complete",
  "support_reply",
  "identity_approved",
  "set_complete",
];

function stripTrailingSlash(url) {
  return String(url || "").replace(/\/$/, "");
}

/** Local fallback base URL resolved from config.js + mini-program envVersion. */
function localBaseUrl() {
  let envVersion = "release";
  try {
    envVersion = wx.getAccountInfoSync().miniProgram.envVersion || "release";
  } catch (e) {
    envVersion = "release";
  }
  const config = getConfig();
  return stripTrailingSlash(envVersion === "develop" ? config.DEV_H5_BASE_URL : config.H5_BASE_URL);
}

function readCache() {
  try {
    const raw = wx.getStorageSync(CACHE_KEY);
    if (!raw || typeof raw !== "object") return null;
    if (!raw.fetchedAt || Date.now() - raw.fetchedAt > CACHE_TTL_MS) return null;
    return raw;
  } catch (e) {
    return null;
  }
}

function writeCache(data) {
  try {
    wx.setStorageSync(CACHE_KEY, {
      h5BaseUrl: data.h5BaseUrl || "",
      subscribeTemplates: data.subscribeTemplates || {},
      fetchedAt: Date.now(),
    });
  } catch (e) {
    // storage unavailable: keep in-memory behavior via callers' fallback
  }
}

function normalizeRemoteConfig(data) {
  if (!data || typeof data !== "object") return null;
  const h5BaseUrl =
    typeof data.h5BaseUrl === "string" ? stripTrailingSlash(data.h5BaseUrl.trim()) : "";
  const remote = data.subscribeTemplates && typeof data.subscribeTemplates === "object"
    ? data.subscribeTemplates
    : {};
  const subscribeTemplates = {};
  TEMPLATE_KEYS.forEach((key) => {
    const value = remote[key];
    if (typeof value === "string" && value.trim()) subscribeTemplates[key] = value.trim();
  });
  if (!h5BaseUrl && Object.keys(subscribeTemplates).length === 0) return null;
  return { h5BaseUrl, subscribeTemplates };
}

/** Fetch /api/mini/config using the local base URL; resolves null on any failure. */
function refreshRemoteConfig() {
  return new Promise((resolve) => {
    if (typeof wx.request !== "function") {
      resolve(null);
      return;
    }
    wx.request({
      url: `${localBaseUrl()}/api/mini/config`,
      method: "GET",
      timeout: 5000,
      success: (res) => {
        if (res && res.statusCode === 200) {
          const normalized = normalizeRemoteConfig(res.data);
          if (normalized) {
            writeCache(normalized);
            resolve(normalized);
            return;
          }
        }
        resolve(null);
      },
      fail: () => resolve(null),
    });
  });
}

/** Effective H5 base URL: remote value when present, otherwise local config.js. */
function getEffectiveH5BaseUrl() {
  const cached = readCache();
  if (cached && cached.h5BaseUrl) return stripTrailingSlash(cached.h5BaseUrl);
  return localBaseUrl();
}

/** Effective template list: remote IDs override local placeholders per key. */
function getEffectiveTemplates() {
  const cached = readCache();
  const remote = (cached && cached.subscribeTemplates) || {};
  const entries = getConfig().SUBSCRIBE_TEMPLATES;
  const local = Array.isArray(entries) ? entries : [];
  return local.map((tpl) => {
    const remoteId = remote[tpl.key];
    const id = typeof remoteId === "string" && remoteId.trim() ? remoteId.trim() : tpl.id;
    return Object.assign({}, tpl, { id: typeof id === "string" ? id.trim() : "" });
  });
}

function clearRemoteConfigForTests() {
  try {
    wx.removeStorageSync(CACHE_KEY);
  } catch (e) {
    // ignore
  }
}

module.exports = {
  CACHE_KEY,
  refreshRemoteConfig,
  getEffectiveH5BaseUrl,
  getEffectiveTemplates,
  normalizeRemoteConfig,
  clearRemoteConfigForTests,
};
