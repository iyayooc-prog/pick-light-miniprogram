const test = require("node:test");
const assert = require("node:assert/strict");
const { FAKE_JWT, createWxMock, freshRequire, getConfig } = require("./helpers.js");

test("diagnostics masks secrets and keeps a bounded ring buffer", () => {
  const wx = createWxMock();
  global.wx = wx;
  const diag = freshRequire("utils/diagnostics.js");
  diag.logEvent("auth", `login code=secret123 token=abc123 Bearer ${FAKE_JWT}`);
  const logs = diag.getLogs();
  assert.equal(logs.length, 1);
  assert.ok(!logs[0].detail.includes("secret123"));
  assert.ok(!logs[0].detail.includes("abc123"));
  assert.ok(!logs[0].detail.includes(FAKE_JWT));
  assert.ok(logs[0].detail.includes("token=***"));
  for (let i = 0; i < 40; i += 1) diag.logEvent("tick", `event-${i}`);
  assert.equal(diag.getLogs().length, diag.MAX_ENTRIES);
  assert.equal(diag.getSummary().count, diag.MAX_ENTRIES);
  assert.ok(diag.getSummary().lastMessage.includes("event-39"));
  diag.clear();
  assert.equal(diag.getSummary().count, 0);
});

test("auth ensureSessionToken reuses stored token, supports force relogin and graceful failure", async () => {
  const wx = createWxMock();
  global.wx = wx;
  let loginCalls = 0;
  wx.login = ({ success }) => {
    loginCalls += 1;
    success({ code: "mock-code-1234" });
  };
  const auth = freshRequire("utils/auth.js");

  const first = await auth.ensureSessionToken();
  assert.equal(first, FAKE_JWT);
  assert.equal(loginCalls, 1);
  assert.equal(auth.getStoredToken(), FAKE_JWT);

  // cached: no extra wx.login call
  const second = await auth.ensureSessionToken();
  assert.equal(second, FAKE_JWT);
  assert.equal(loginCalls, 1);

  // force re-login calls wx.login again
  const forced = await auth.ensureSessionToken({ force: true });
  assert.equal(forced, FAKE_JWT);
  assert.equal(loginCalls, 2);

  auth.clearSession();
  assert.equal(auth.getStoredToken(), "");

  // exchange failure (503) resolves null instead of throwing
  wx.request = ({ success }) => success({ statusCode: 503, data: {} });
  const failed = await auth.ensureSessionToken();
  assert.equal(failed, null);

  // wx.login failure also falls back gracefully
  wx.login = ({ fail }) => fail({ errMsg: "login:fail" });
  const loginFailed = await auth.ensureSessionToken();
  assert.equal(loginFailed, null);
});

test("subscribe helper validates configuration and reports accept/reject results", async () => {
  const wx = createWxMock();
  global.wx = wx;
  const config = getConfig();
  const subscribe = freshRequire("utils/subscribe.js");

  const unconfigured = await subscribe.requestSubscribe(["order_status"]);
  assert.equal(unconfigured.ok, false);
  assert.equal(unconfigured.reason, "NOT_CONFIGURED");

  config.SUBSCRIBE_TEMPLATES[0].id = "tpl-order-001";
  try {
    const accepted = await subscribe.requestSubscribe(["order_status"]);
    assert.equal(accepted.ok, true);
    assert.deepEqual(accepted.accepted, ["order_status"]);

    // rejection path
    wx.requestSubscribeMessage = ({ tmplIds, success }) => {
      const res = {};
      tmplIds.forEach((id) => {
        res[id] = "reject";
      });
      success(res);
    };
    const rejected = await subscribe.requestSubscribe(["order_status"]);
    assert.equal(rejected.ok, false);
    assert.deepEqual(rejected.rejected, ["order_status"]);

    // privacy-related failure message mapping
    wx.requestSubscribeMessage = ({ fail }) => fail({ errMsg: "requestSubscribeMessage:fail privacy permission is not authorized" });
    const privacy = await subscribe.requestSubscribe(["order_status"]);
    assert.equal(privacy.ok, false);
    assert.equal(privacy.reason, "REQUEST_FAILED");
    assert.ok(privacy.message.includes("隐私"));
  } finally {
    config.SUBSCRIBE_TEMPLATES[0].id = "";
  }
});

test("nav helper throttles duplicate taps on the same target", () => {
  const wx = createWxMock();
  global.wx = wx;
  const nav = freshRequire("utils/nav.js");
  nav.resetNavGuardForTests();

  const url = "/pages/webview/index?path=%2Farchive";
  assert.equal(nav.safeNavigateTo(url, 1000), true);
  assert.equal(nav.safeNavigateTo(url, 1100), false, "duplicate within 600ms is blocked");
  assert.equal(wx.calls.filter((c) => c.type === "navigateTo").length, 1);

  assert.equal(nav.safeNavigateTo("/pages/webview/index?path=%2Fdirector", 1200), true);
  assert.equal(nav.safeNavigateTo(url, 1800), true, "allowed again after window");

  // failed navigation is logged + toasted
  wx.navigateTo = (o) => o.fail && o.fail({ errMsg: "navigateTo:fail webview count limit exceed" });
  nav.resetNavGuardForTests();
  nav.safeNavigateTo("/pages/webview/index?path=%2Fpreview", 5000);
  const diag = freshRequire("utils/diagnostics.js");
  assert.ok(diag.getLogs().some((e) => e.type === "nav_fail"));
  assert.ok(wx.calls.some((c) => c.type === "toast"));
});


test("api.fetchMiniOverview loads overview with bearer token and retries once on 401", async () => {
  const wx = createWxMock();
  global.wx = wx;
  const auth = freshRequire("utils/auth.js");
  const api = freshRequire("utils/api.js");
  await auth.ensureSessionToken();

  let overviewCalls = 0;
  const originalRequest = wx.request;
  wx.request = (opts) => {
    if (String(opts.url).endsWith("/api/mini/overview")) {
      overviewCalls += 1;
      assert.ok(String(opts.header.Authorization).startsWith("Bearer "));
      if (overviewCalls === 1) {
        opts.success({ statusCode: 401, data: { error: "UNAUTHORIZED" } });
      } else {
        opts.success({ statusCode: 200, data: { counts: { ordersActive: 2 }, recentOrders: [], recentTickets: [] } });
      }
      return;
    }
    originalRequest(opts);
  };
  const res = await api.fetchMiniOverview();
  assert.equal(res.ok, true);
  assert.equal(res.data.counts.ordersActive, 2);
  assert.equal(overviewCalls, 2, "401 triggers one token refresh + retry");

  // not logged in and exchange unavailable -> not_logged_in
  const wxOffline = createWxMock({
    request: ({ success }) => success({ statusCode: 503, data: {} }),
  });
  wxOffline.storage = {};
  global.wx = wxOffline;
  freshRequire("utils/auth.js").clearSession();
  wxOffline.removeStorageSync("pl_session_token");
  delete require.cache[require.resolve(require("path").join(require("./helpers.js").ROOT, "utils/auth.js"))];
  const api2 = freshRequire("utils/api.js");
  const res2 = await api2.fetchMiniOverview();
  assert.equal(res2.ok, false);
  assert.equal(res2.reason, "not_logged_in");
});

test("sample overview counts align with the North Star portrait set fields", () => {
  const api = require("../utils/api.js");
  assert.equal(api.SAMPLE_OVERVIEW_COUNTS.setsTotal, 0);
  assert.equal(api.SAMPLE_OVERVIEW_COUNTS.completedSets, 0);
  assert.equal(api.SAMPLE_OVERVIEW_COUNTS.jobsTotal, 0);
});
