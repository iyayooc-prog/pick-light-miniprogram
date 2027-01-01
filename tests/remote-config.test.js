const test = require("node:test");
const assert = require("node:assert/strict");
const { createWxMock, setWx, freshRequire } = require("./helpers.js");

function configWx(remotePayload, opts) {
  const options = opts || {};
  return createWxMock({
    request: ({ url, success, fail }) => {
      if (String(url).endsWith("/api/mini/config")) {
        if (options.fail) {
          fail({ errMsg: "request:fail" });
          return;
        }
        success({ statusCode: 200, data: remotePayload });
        return;
      }
      success({ statusCode: 503, data: {} });
    },
  });
}

test("remote config syncs H5 base URL and subscribe template IDs from the server", async () => {
  const wx = setWx(
    configWx({
      h5BaseUrl: "https://studio.picklight.cn/",
      subscribeTemplates: {
        order_status: "tpl-order",
        ai_complete: "tpl-ai",
        support_reply: "",
        identity_approved: "tpl-identity",
        set_complete: "tpl-set",
      },
    })
  );
  const remoteConfig = freshRequire("utils/remote-config.js");
  const synced = await remoteConfig.refreshRemoteConfig();
  assert.deepEqual(synced, {
    h5BaseUrl: "https://studio.picklight.cn",
    subscribeTemplates: {
      order_status: "tpl-order",
      ai_complete: "tpl-ai",
      identity_approved: "tpl-identity",
      set_complete: "tpl-set",
    },
  });

  // Remote H5 URL wins over the local develop fallback (127.0.0.1:3000).
  assert.equal(remoteConfig.getEffectiveH5BaseUrl(), "https://studio.picklight.cn");
  const templates = remoteConfig.getEffectiveTemplates();
  assert.equal(templates.length, 5);
  assert.equal(templates.find((t) => t.key === "order_status").id, "tpl-order");
  assert.equal(templates.find((t) => t.key === "ai_complete").id, "tpl-ai");
  assert.equal(templates.find((t) => t.key === "support_reply").id, "");
  assert.equal(templates.find((t) => t.key === "identity_approved").id, "tpl-identity");
  assert.equal(templates.find((t) => t.key === "set_complete").id, "tpl-set");

  // auth.getBaseUrl() and subscribe.listTemplates() consume the synced values.
  const auth = freshRequire("utils/auth.js");
  assert.equal(auth.getBaseUrl(), "https://studio.picklight.cn");
  const subscribe = freshRequire("utils/subscribe.js");
  let capturedIds = [];
  wx.requestSubscribeMessage = ({ tmplIds, success }) => {
    capturedIds = tmplIds;
    const res = {};
    tmplIds.forEach((id) => {
      res[id] = "accept";
    });
    success(res);
  };
  const subscribed = await subscribe.requestSubscribe(["order_status"]);
  assert.equal(subscribed.ok, true);
  assert.deepEqual(subscribed.accepted, ["order_status"]);
  assert.ok(capturedIds.includes("tpl-order"), "remote template id must be used for subscribe");
});

test("remote config falls back to local config.js when the sync fails", async () => {
  setWx(configWx(null, { fail: true }));
  const remoteConfig = freshRequire("utils/remote-config.js");
  const synced = await remoteConfig.refreshRemoteConfig();
  assert.equal(synced, null);
  // develop env local fallback
  assert.equal(remoteConfig.getEffectiveH5BaseUrl(), "http://127.0.0.1:3000");
  const templates = remoteConfig.getEffectiveTemplates();
  for (const tpl of templates) {
    assert.equal(tpl.id, "", "placeholders stay untouched without a synced config");
  }
});

test("remote config ignores non-200 responses and empty payloads", async () => {
  setWx(configWx({ h5BaseUrl: "", subscribeTemplates: { order_status: "" } }));
  const remoteConfig = freshRequire("utils/remote-config.js");
  assert.equal(await remoteConfig.refreshRemoteConfig(), null);
  assert.equal(remoteConfig.getEffectiveH5BaseUrl(), "http://127.0.0.1:3000");
});
