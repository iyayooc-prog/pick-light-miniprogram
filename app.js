const diagnostics = require("./utils/diagnostics.js");
const remoteConfig = require("./utils/remote-config.js");

App({
  globalData: {
    h5BaseUrl: "",
  },
  onLaunch() {
    // Prefetch server-synced public config (H5 base URL + subscribe template IDs)
    // so native pages and web-view open with values aligned to the server env.
    remoteConfig.refreshRemoteConfig();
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
