const { getBaseUrl, getStoredToken, ensureSessionToken } = require("./auth.js");

const SAMPLE_OVERVIEW_COUNTS = {
  ordersTotal: 0,
  ordersActive: 0,
  ticketsTotal: 0,
  ticketsActive: 0,
  jobsTotal: 0,
  setsTotal: 0,
  completedSets: 0,
  showcasesApproved: 0,
};

function requestOverview(token) {
  return new Promise((resolve) => {
    if (typeof wx.request !== "function") {
      resolve({ ok: false, reason: "unsupported" });
      return;
    }
    wx.request({
      url: `${getBaseUrl()}/api/mini/overview`,
      method: "GET",
      timeout: 6000,
      header: { Authorization: `Bearer ${token}` },
      success: (res) => {
        if (res && res.statusCode === 200 && res.data && res.data.counts) {
          resolve({ ok: true, data: res.data });
        } else {
          resolve({ ok: false, reason: `http_${(res && res.statusCode) || 0}` });
        }
      },
      fail: (err) => resolve({ ok: false, reason: (err && err.errMsg) || "request_failed" }),
    });
  });
}

/**
 * Fetch the native "我的数据" overview with the stored session token.
 * On 401 the token is refreshed once via wx.login before giving up.
 */
async function fetchMiniOverview() {
  let token = getStoredToken();
  if (!token) {
    token = await ensureSessionToken();
  }
  if (!token) return { ok: false, reason: "not_logged_in" };
  const first = await requestOverview(token);
  if (first.ok) return first;
  if (first.reason !== "http_401") return first;
  const refreshed = await ensureSessionToken({ force: true });
  if (!refreshed) return { ok: false, reason: "unauthorized" };
  return requestOverview(refreshed);
}

module.exports = { SAMPLE_OVERVIEW_COUNTS, requestOverview, fetchMiniOverview };
