const diagnostics = require("./utils/diagnostics.js");

App({
  globalData: {
    h5BaseUrl: "",
  },
  onLaunch() {
    // 实际环境区分在 page 内读取 config.js（开发/生产），此处仅保留全局容器。
  },
  onError(error) {
    diagnostics.logEvent("app_error", error);
  },
  onUnhandledRejection(res) {
    const reason = res && res.reason;
    const text = reason && reason.message ? reason.message : String(reason || "unhandled rejection");
    diagnostics.logEvent("unhandled_rejection", text);
  },
});
