const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, freshRequire } = require("./helpers.js");

test("config.js exposes placeholder-only operator settings", () => {
  const config = freshRequire("config.js");
  assert.ok(config.ALLOWED_PATHS.includes("/archive"));
  assert.ok(config.ALLOWED_PATHS.includes("/legal/privacy"));
  assert.ok(!config.ALLOWED_PATHS.includes("/admin"), "admin must never be a mini-program entry");
  assert.equal(config.SHARE_IMAGE_PATH, "/images/share-cover.jpg");
  assert.equal(config.SUBSCRIBE_TEMPLATES.length, 3);
  for (const tpl of config.SUBSCRIBE_TEMPLATES) {
    assert.equal(tpl.id, "", "template ids must stay placeholders in repo");
    assert.ok(tpl.key && tpl.title && tpl.desc);
  }
});

test("project.config.json keeps placeholder AppID and root project layout", () => {
  const project = JSON.parse(fs.readFileSync(path.join(ROOT, "project.config.json"), "utf8"));
  assert.match(project.appid, /^wx0+$/);
  assert.equal(project.miniprogramRoot, "./");
  assert.equal(project.setting.urlCheck, true);
});

test("app.json pages, tabBar and page files are complete and consistent", () => {
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, "app.json"), "utf8"));
  assert.deepEqual(app.pages, [
    "pages/home/index",
    "pages/messages/index",
    "pages/mine/index",
    "pages/webview/index",
  ]);
  assert.equal(app.style, "v2");
  assert.equal(app.lazyCodeLoading, "requiredComponents");
  assert.deepEqual(
    app.tabBar.list.map((i) => i.text),
    ["首页", "消息", "我的"]
  );
  for (const item of app.tabBar.list) {
    assert.ok(app.pages.includes(item.pagePath), `${item.pagePath} must be registered`);
  }
  for (const page of app.pages) {
    for (const ext of [".js", ".json", ".wxml", ".wxss"]) {
      assert.ok(fs.existsSync(path.join(ROOT, page + ext)), `missing ${page}${ext}`);
    }
  }
});

test("checkConfig reports configuration readiness without leaking secrets", () => {
  const { checkConfig } = freshRequire("utils/config-check.js");
  const config = freshRequire("config.js");

  const dev = checkConfig({
    envVersion: "develop",
    baseUrl: config.DEV_H5_BASE_URL,
    appId: "wx1234567890abcdef",
    templates: config.SUBSCRIBE_TEMPLATES,
    allowedPaths: config.ALLOWED_PATHS,
    shareImagePath: config.SHARE_IMAGE_PATH,
  });
  assert.equal(dev.ok, true);
  assert.equal(dev.templateCount, 0);
  assert.equal(dev.checks.find((c) => c.key === "h5_base_url").ok, true);
  const subscribe = dev.checks.find((c) => c.key === "subscribe");
  assert.equal(subscribe.ok, false);
  assert.equal(subscribe.required, false);

  const releasePlaceholder = checkConfig({
    envVersion: "release",
    baseUrl: config.H5_BASE_URL,
    appId: "wx0000000000000000",
    templates: [],
    allowedPaths: ["/"],
    shareImagePath: "",
  });
  assert.equal(releasePlaceholder.ok, false);
  assert.equal(releasePlaceholder.checks.find((c) => c.key === "h5_base_url").ok, false);
  assert.equal(releasePlaceholder.checks.find((c) => c.key === "appid").ok, false);
  assert.equal(releasePlaceholder.checks.find((c) => c.key === "allowed_paths").ok, false);

  const configured = checkConfig({
    envVersion: "release",
    baseUrl: "https://studio.real-domain.cn",
    appId: "wx1234567890abcdef",
    templates: [{ key: "order_status", id: "tpl-1" }],
    allowedPaths: config.ALLOWED_PATHS,
    shareImagePath: "/images/share-cover.jpg",
  });
  assert.equal(configured.ok, true);
  assert.equal(configured.templateCount, 1);
  assert.equal(configured.checks.find((c) => c.key === "subscribe").ok, true);
});
