const remoteConfig = require("./remote-config.js");

function listTemplates() {
  // Server-synced template IDs override local placeholders per key.
  return remoteConfig.getEffectiveTemplates();
}

function isConfigured(tpl) {
  return Boolean(tpl && typeof tpl.id === "string" && tpl.id.trim());
}

/** Request subscribe authorization for the given keys (or all configured when omitted). */
function requestSubscribe(keys) {
  return new Promise((resolve) => {
    const wanted = listTemplates().filter(
      (t) => !keys || !keys.length || keys.indexOf(t.key) !== -1
    );
    const configured = wanted.filter(isConfigured);
    if (wanted.length === 0) {
      resolve({ ok: false, reason: "NO_TEMPLATES", message: "暂未配置订阅消息模板" });
      return;
    }
    if (configured.length === 0) {
      resolve({
        ok: false,
        reason: "NOT_CONFIGURED",
        message: "暂未配置订阅消息模板 ID，请在 config.js 中填写",
      });
      return;
    }
    if (typeof wx.requestSubscribeMessage !== "function") {
      resolve({ ok: false, reason: "UNSUPPORTED", message: "当前微信版本不支持订阅消息" });
      return;
    }
    wx.requestSubscribeMessage({
      tmplIds: configured.map((t) => t.id.trim()),
      success: (res) => {
        const accepted = configured.filter((t) => res[t.id.trim()] === "accept").map((t) => t.key);
        const rejected = configured
          .filter((t) => res[t.id.trim()] !== "accept")
          .map((t) => t.key);
        resolve({
          ok: accepted.length > 0,
          accepted,
          rejected,
          message: accepted.length > 0 ? `已订阅 ${accepted.length} 项提醒` : "已取消订阅",
        });
      },
      fail: (err) => {
        const errMsg = (err && err.errMsg) || "";
        let message = "订阅请求失败，请稍后重试";
        if (errMsg.indexOf("privacy") !== -1) {
          message = "需先同意小程序隐私保护指引后再订阅";
        } else if (errMsg.indexOf("cancel") !== -1) {
          message = "已取消订阅";
        }
        resolve({ ok: false, reason: "REQUEST_FAILED", message });
      },
    });
  });
}

module.exports = { listTemplates, isConfigured, requestSubscribe };
