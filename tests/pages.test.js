const test = require("node:test");
const assert = require("node:assert/strict");
const {
  FAKE_JWT,
  createWxMock,
  freshRequire,
  getConfig,
  loadPage,
  loadApp,
  tick,
} = require("./helpers.js");

test("webview page: wx.login bridge injects hash token, whitelists paths, syncs title/share", async () => {
  const wx = createWxMock();
  const page = loadPage("pages/webview/index.js", wx);
  page.onLoad({ path: encodeURIComponent("/archive") });
  await tick();
  await tick();
  assert.equal(page.data.resolving, false);
  assert.ok(page.data.url.startsWith("http://127.0.0.1:3000/archive#mp_token="));
  assert.ok(page.data.url.includes(FAKE_JWT));
  assert.equal(page.data.loadError, false);
  assert.ok(wx.calls.some((c) => c.type === "title" && c.title === "我的暗房相册"));
  assert.ok(wx.calls.some((c) => c.type === "shareMenu"));

  // route title updates from H5 bridge message
  page.onWebViewMessage({ detail: { data: [{ type: "picklight:navigate", path: "/studio" }] } });
  assert.ok(wx.calls.some((c) => c.type === "title" && c.title === "暗房 · 光影精调"));

  // share payload carries current route + cover
  const share = page.onShareAppMessage();
  assert.ok(share.path.includes(encodeURIComponent("/studio")));
  assert.ok(share.title.includes("暗房 · 光影精调"));
  assert.equal(share.imageUrl, "http://127.0.0.1:3000/images/share-cover.jpg");
  const timeline = page.onShareTimeline();
  assert.ok(timeline.query.includes(encodeURIComponent("/studio")));

  // disallowed path falls back to "/"
  const page2 = loadPage("pages/webview/index.js", wx);
  page2.onLoad({ path: encodeURIComponent("/admin") });
  await tick();
  await tick();
  assert.ok(page2.data.url.startsWith("http://127.0.0.1:3000/#mp_token="));

  // ?theme= deep link keeps its query through the whitelist and maps the title
  const page3 = loadPage("pages/webview/index.js", wx);
  page3.onLoad({ path: encodeURIComponent("/discover?theme=night") });
  await tick();
  await tick();
  await tick();
  await tick();
  assert.ok(page3.data.url.startsWith("http://127.0.0.1:3000/discover?theme=night#mp_token="));
  assert.ok(wx.calls.some((c) => c.type === "title" && c.title === "发现光影"));

  // load error shows fallback and logs diagnostics
  page2.onWebViewError();
  assert.equal(page2.data.loadError, true);
  const diag = freshRequire("utils/diagnostics.js");
  assert.ok(diag.getLogs().some((e) => e.type === "webview" && e.detail.includes("load_error")));
});

test("webview page: anonymous fallback when login exchange is unavailable", async () => {
  const wx = createWxMock({
    request: ({ success }) => success({ statusCode: 503, data: {} }),
  });
  const page = loadPage("pages/webview/index.js", wx);
  page.onLoad({ path: encodeURIComponent("/legal/privacy") });
  await tick();
  await tick();
  assert.equal(page.data.resolving, false);
  assert.equal(page.data.url, "http://127.0.0.1:3000/legal/privacy");
  assert.ok(!page.data.url.includes("mp_token"));
});

test("home page: theme covers fallback on error, duplicate taps throttled", () => {
  const wx = createWxMock();
  const page = loadPage("pages/home/index.js", wx);
  page.onLoad();
  assert.equal(page.data.themes.length, 8);
  assert.equal(page.data.themes[0].cover, "http://127.0.0.1:3000/images/theme-french.jpg");
  assert.equal(page.data.themes[0].coverFailed, false);
  // Theme ids and cover filenames must match the H5 studio catalog.
  const expectedIds = ["french", "chinese", "men-work", "couple", "night", "coast", "garden", "work"];
  assert.deepEqual(page.data.themes.map((t) => t.id), expectedIds);
  const menWork = page.data.themes.find((t) => t.id === "men-work");
  assert.equal(menWork.cover, "http://127.0.0.1:3000/images/theme-men.jpg");
  const aiEntry = page.data.quickEntries.find((e) => e.key === "preview");
  assert.ok(aiEntry.desc.includes("先验像"));
  // Each theme card deep-links to its own theme on the H5 discover page.
  assert.equal(page.data.themes[0].path, "/discover?theme=french");
  assert.equal(menWork.path, "/discover?theme=men-work");

  page.onCoverError({ currentTarget: { dataset: { index: 0 } } });
  assert.equal(page.data.themes[0].coverFailed, true);

  page.openH5({ currentTarget: { dataset: { path: page.data.themes[0].path } } });
  const themeNavs = wx.calls.filter((c) => c.type === "navigateTo");
  assert.equal(themeNavs[0].url, "/pages/webview/index?path=%2Fdiscover%3Ftheme%3Dfrench");

  page.openH5({ currentTarget: { dataset: { path: "/director" } } });
  page.openH5({ currentTarget: { dataset: { path: "/director" } } });
  const navCalls = wx.calls.filter(
    (c) => c.type === "navigateTo" && c.url === "/pages/webview/index?path=%2Fdirector"
  );
  assert.equal(navCalls.length, 1);

  page.goMessages();
  assert.ok(wx.calls.some((c) => c.type === "switchTab" && c.url === "/pages/messages/index"));
});

test("messages page: shows inline error before templates configured, then persists subscription", async () => {
  const wx = createWxMock();
  const config = getConfig();
  try {
    const page = loadPage("pages/messages/index.js", wx);
    page.onLoad();
    assert.equal(page.data.configuredCount, 0);

    page.subscribeOne({ currentTarget: { dataset: { key: "order_status" } } });
    await tick();
    await tick();
    assert.ok(page.data.subscribeError.includes("模板"));
    assert.equal(page.data.busyKey, "");

    // configure a template and subscribe again
    config.SUBSCRIBE_TEMPLATES[0].id = "tpl-order-001";
    page.onShow();
    assert.equal(page.data.configuredCount, 1);
    page.subscribeOne({ currentTarget: { dataset: { key: "order_status" } } });
    await tick();
    await tick();
    assert.equal(page.data.subscribeError, "");
    assert.equal(page.data.templates[0].subscribed, true);
    assert.ok(wx.storage["pl_subscribe_accepted"].order_status);

    // dismiss works
    page.dismissSubscribeError();
    assert.equal(page.data.subscribeError, "");
  } finally {
    config.SUBSCRIBE_TEMPLATES[0].id = "";
  }
});

test("mine page: login success/failure states, config self-check and diagnostics panel", async () => {
  const wx = createWxMock();
  const page = loadPage("pages/mine/index.js", wx);
  page.onShow();
  assert.equal(page.data.loggedIn, false);
  assert.equal(page.data.envLabel, "开发版");
  assert.equal(page.data.configChecks.length, 6);
  assert.ok(page.data.configChecks.some((c) => c.key === "h5_base_url" && c.ok === true));

  page.login();
  await tick();
  await tick();
  await tick();
  await tick();
  assert.equal(page.data.loggedIn, true);
  assert.equal(page.data.loginError, "");
  assert.ok(wx.calls.some((c) => c.type === "toast" && c.title === "登录成功"));
  assert.ok(page.data.diagCount >= 1);
  // native overview loaded with decorated status labels
  assert.ok(page.data.overview, "overview should be loaded after login");
  assert.equal(page.data.overview.counts.ordersActive, 1);
  assert.equal(page.data.overview.recentOrders[0].statusText, "已确认");
  assert.equal(page.data.overview.recentTickets[0].statusText, "处理中");
  assert.equal(page.data.overview.recentJobs[0].statusText, "已完成");
  assert.equal(page.data.overview.recentJobs[0].createdDate, "2026-12-28");
  assert.equal(page.data.overviewError, "");
  assert.equal(page.data.unreadReplyCount, 2);
  assert.ok(wx.calls.some((c) => c.type === "setTabBarBadge" && c.index === 2 && c.text === "2"));

  page.clearDiagnostics();
  assert.equal(page.data.diagCount, 0);

  page.logout();
  assert.equal(page.data.loggedIn, false);
  assert.equal(page.data.overview, null);
  assert.ok(wx.calls.some((c) => c.type === "removeTabBarBadge" && c.index === 2));

  // failing exchange surfaces inline error + retry button state
  const wxFail = createWxMock({
    request: ({ success }) => success({ statusCode: 503, data: {} }),
  });
  const pageFail = loadPage("pages/mine/index.js", wxFail);
  pageFail.onShow();
  pageFail.login();
  await tick();
  await tick();
  assert.equal(pageFail.data.loggedIn, false);
  assert.ok(pageFail.data.loginError.includes("登录暂不可用"));

  // navigation guard on mine page
  pageFail.openH5({ currentTarget: { dataset: { path: "/archive" } } });
  pageFail.openH5({ currentTarget: { dataset: { path: "/archive" } } });
  assert.equal(wxFail.calls.filter((c) => c.type === "navigateTo").length, 1);

  // overview failure surfaces inline error with retry
  const wxPartial = createWxMock({
    request: ({ url, data, success }) => {
      if (String(url).endsWith("/api/auth/wechat-mini/exchange") && data && data.code === "mock-code-1234") {
        success({ statusCode: 200, data: { token: FAKE_JWT } });
      } else {
        success({ statusCode: 500, data: {} });
      }
    },
  });
  const pagePartial = loadPage("pages/mine/index.js", wxPartial);
  pagePartial.onShow();
  pagePartial.login();
  await tick();
  await tick();
  await tick();
  assert.equal(pagePartial.data.loggedIn, true);
  assert.ok(pagePartial.data.overviewError.includes("同步失败"));
  assert.equal(pagePartial.data.overview, null);
});

test("app captures runtime errors into diagnostics without storing secrets", () => {
  const wx = createWxMock();
  const app = loadApp(wx);
  app.onError(new Error(`boom token=secret-token Bearer ${FAKE_JWT}`));
  app.onUnhandledRejection({ reason: { message: "rejected token=abc" } });
  const diag = freshRequire("utils/diagnostics.js");
  const logs = diag.getLogs();
  const errors = logs.filter((e) => e.type === "app_error");
  const rejections = logs.filter((e) => e.type === "unhandled_rejection");
  assert.equal(errors.length, 1);
  assert.equal(rejections.length, 1);
  assert.ok(!errors[0].detail.includes("secret-token"));
  assert.ok(!errors[0].detail.includes(FAKE_JWT));
  assert.ok(!rejections[0].detail.includes("abc"));
});
