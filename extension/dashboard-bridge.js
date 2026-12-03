// Content script running on the Scousi web application
(() => {
  const VERSION = "2.0.0";

  document.documentElement.dataset.scousiExtensionLoaded = "true";
  window.dispatchEvent(new CustomEvent("scousi-extension-ready", { detail: { version: VERSION } }));

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || typeof event.data !== "object") return;

    if (event.data.type === "SCOUSI_PING_EXTENSION") {
      window.postMessage({ type: "SCOUSI_PONG_EXTENSION", version: VERSION }, "*");
      return;
    }

    if (event.data.type === "SCOUSI_TRIGGER_POST") {
      const { opportunityId, url, text, platform } = event.data;
      if (!url || !text) {
        window.postMessage({
          type: "SCOUSI_POST_RESULT",
          opportunityId,
          success: false,
          error: "Missing URL or reply text"
        }, "*");
        return;
      }

      try {
        if (!chrome.runtime || !chrome.runtime.id) {
          throw new Error("Extension was reloaded. Please refresh this page (press F5).");
        }

        chrome.runtime.sendMessage(
          {
            action: "START_POSTING",
            platform: platform || "reddit",
            opportunityId,
            url,
            text
          },
          () => {
            if (chrome.runtime.lastError) {
              window.postMessage({
                type: "SCOUSI_POST_RESULT",
                opportunityId,
                success: false,
                error: chrome.runtime.lastError.message
              }, "*");
            }
          }
        );
      } catch (err) {
        window.postMessage({
          type: "SCOUSI_POST_RESULT",
          opportunityId,
          success: false,
          error: "Extension context refreshed. Please reload this page (press F5) and try again."
        }, "*");
      }
    }
  });

  try {
    if (chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((message) => {
        if (message && message.action === "POST_COMPLETED") {
          window.postMessage({
            type: "SCOUSI_POST_RESULT",
            opportunityId: message.opportunityId,
            success: message.success,
            commentUrl: message.commentUrl,
            error: message.error
          }, "*");
        }
      });
    }
  } catch (e) {}
})();
