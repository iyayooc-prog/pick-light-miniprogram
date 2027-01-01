const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const FAKE_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJvcGVuSWQiOiJ4In0.signature-part";

function createWxMock(overrides) {
  const storage = {};
  const calls = [];
  const mock = {
    storage,
    calls,
    getAccountInfoSync: () => ({ miniProgram: { envVersion: "develop", appId: "wx1234567890abcdef" } }),
    getStorageSync: (k) =>
      Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : "",
    setStorageSync: (k, v) => {
      storage[k] = v;
    },
    removeStorageSync: (k) => {
      delete storage[k];
    },
    login: ({ success }) => success({ code: "mock-code-1234" }),
    request: ({ url, data, header, success }) => {
      if (String(url).endsWith("/api/mini/overview")) {
        if (header && String(header.Authorization || "").startsWith("Bearer ")) {
          success({
            statusCode: 200,
            data: {
              user: { name: "小程序测试用户", role: "user" },
              counts: {
                ordersTotal: 1,
                ordersActive: 1,
                ticketsTotal: 1,
                ticketsActive: 1,
                jobsTotal: 1,
                showcasesApproved: 1,
                unreadTickets: 1,
                unreadReplies: 2,
              },
              recentOrders: [
                { id: "o1", orderNo: "SG-20261228-ABCD", themeId: "french", tierTitle: "个人精选集", status: "confirmed", totalPrice: 58, createdAt: "2026-12-28T00:00:00.000Z" },
              ],
              recentTickets: [
                { id: "t1", ticketNo: "ST-20261228-AB12", subject: "档期调整", status: "in_progress", hasReply: true, updatedAt: "2026-12-28T00:00:00.000Z" },
              ],
              recentJobs: [
                { id: "j1", shotTitle: "封面", status: "completed", createdAt: "2026-12-28T00:00:00.000Z", setId: "set-1" },
              ],
            },
          });
        } else {
          success({ statusCode: 401, data: { error: "UNAUTHORIZED" } });
        }
        return;
      }
      if (String(url).endsWith("/api/auth/wechat-mini/exchange") && data && data.code === "mock-code-1234") {
        success({ statusCode: 200, data: { token: FAKE_JWT } });
      } else {
        success({ statusCode: 503, data: {} });
      }
    },
    requestSubscribeMessage: ({ tmplIds, success }) => {
      const res = {};
      tmplIds.forEach((id) => {
        res[id] = "accept";
      });
      success(res);
    },
    navigateTo: (o) => calls.push({ type: "navigateTo", url: o.url }),
    switchTab: (o) => calls.push({ type: "switchTab", url: o.url }),
    showToast: (o) => calls.push({ type: "toast", title: o.title, icon: o.icon }),
    setNavigationBarTitle: (o) => calls.push({ type: "title", title: o.title }),
    showShareMenu: (o) => calls.push({ type: "shareMenu", opts: o }),
    setTabBarBadge: (o) => calls.push({ type: "setTabBarBadge", index: o.index, text: o.text }),
    removeTabBarBadge: (o) => calls.push({ type: "removeTabBarBadge", index: o.index }),
  };
  return Object.assign(mock, overrides || {});
}

function setWx(mock) {
  global.wx = mock;
  return mock;
}

function freshRequire(rel) {
  const abs = path.join(ROOT, rel);
  delete require.cache[require.resolve(abs)];
  return require(abs);
}

function getConfig() {
  return freshRequire("config.js");
}

function loadPage(rel, mock) {
  setWx(mock);
  const abs = path.join(ROOT, rel);
  delete require.cache[require.resolve(abs)];
  let def;
  global.Page = (d) => {
    def = d;
  };
  require(abs);
  const page = Object.assign({}, def);
  page.data = JSON.parse(JSON.stringify(def.data || {}));
  page.setData = function setData(patch, cb) {
    Object.keys(patch).forEach((key) => {
      if (key.includes(".") || key.includes("[")) {
        const parts = key.replace(/\[(\d+)\]/g, ".$1").split(".");
        let obj = this.data;
        for (let i = 0; i < parts.length - 1; i += 1) obj = obj[parts[i]];
        obj[parts[parts.length - 1]] = patch[key];
      } else {
        this.data[key] = patch[key];
      }
    });
    if (typeof cb === "function") cb();
  };
  return page;
}

function loadApp(mock) {
  setWx(mock);
  const abs = path.join(ROOT, "app.js");
  delete require.cache[require.resolve(abs)];
  let def;
  global.App = (d) => {
    def = d;
  };
  require(abs);
  return def;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

module.exports = {
  ROOT,
  FAKE_JWT,
  createWxMock,
  setWx,
  freshRequire,
  getConfig,
  loadPage,
  loadApp,
  tick,
};
