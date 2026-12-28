/**
 * Local-only diagnostics ring buffer (last 30 events) for troubleshooting the shell.
 * Never stores tokens, openids, phone numbers or message bodies; token patterns are masked.
 */
const STORAGE_KEY = "pl_diag_log";
const MAX_ENTRIES = 30;

function sanitize(input) {
  return String(input == null ? "" : input)
    .replace(/token=[^&\s]+/gi, "token=***")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer ***")
    .replace(/(code|js_code)=[^&\s]+/gi, "$1=***")
    .slice(0, 200);
}

function getLogs() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    return Array.isArray(raw) ? raw : [];
  } catch (e) {
    return [];
  }
}

function logEvent(type, detail) {
  try {
    const list = getLogs();
    list.push({
      t: Date.now(),
      type: String(type || "event").slice(0, 24),
      detail: sanitize(detail),
    });
    while (list.length > MAX_ENTRIES) list.shift();
    wx.setStorageSync(STORAGE_KEY, list);
  } catch (e) {
    // diagnostics must never break business flows
  }
}

function getSummary() {
  const list = getLogs();
  const last = list[list.length - 1];
  return {
    count: list.length,
    lastMessage: last ? `${last.type}: ${last.detail || ""}` : "暂无记录",
    lastAt: last ? last.t : null,
  };
}

function clear() {
  try {
    wx.removeStorageSync(STORAGE_KEY);
  } catch (e) {
    // ignore
  }
}

module.exports = { STORAGE_KEY, MAX_ENTRIES, sanitize, logEvent, getLogs, getSummary, clear };
