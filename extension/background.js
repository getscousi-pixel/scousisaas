// Background service worker for Scousi Auto-Poster

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "START_POSTING") {
    handleStartPosting(message, sender.tab?.id);
    sendResponse({ ok: true });
    return true;
  }

  if (message.action === "REDDIT_POST_DONE" || message.action === "POST_DONE") {
    handlePostDone(message);
    sendResponse({ ok: true });
    return true;
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.status === "complete") {
    const { scousiPendingJob: job } = await chrome.storage.local.get("scousiPendingJob");
    if (job && (job.posterTabId === tabId || job.redditTabId === tabId)) {
      setTimeout(() => {
        try {
          chrome.tabs.sendMessage(tabId, { action: "EXECUTE_POST", job });
        } catch (e) {
          console.warn("Could not send EXECUTE_POST to poster tab:", e);
        }
      }, 1000);
    }
  }
});

async function handleStartPosting(data, dashboardTabId) {
  const platform = data.platform || "reddit";
  let targetUrl = data.url;

  if (platform === "reddit") {
    targetUrl = data.url.replace(/^https?:\/\/(www\.)?reddit\.com/i, "https://old.reddit.com");
  }

  const job = {
    opportunityId: data.opportunityId,
    platform,
    originalUrl: data.url,
    url: targetUrl,
    text: data.text,
    dashboardTabId,
    startedAt: Date.now()
  };

  await chrome.storage.local.set({ scousiPendingJob: job });

  chrome.tabs.create({ url: targetUrl, active: true }, (newTab) => {
    job.posterTabId = newTab.id;
    job.redditTabId = newTab.id;
    chrome.storage.local.set({ scousiPendingJob: job });
  });
}

async function handlePostDone(result) {
  const { scousiPendingJob: job } = await chrome.storage.local.get("scousiPendingJob");
  if (!job) return;

  await chrome.storage.local.remove("scousiPendingJob");

  if (job.dashboardTabId) {
    try {
      chrome.tabs.sendMessage(job.dashboardTabId, {
        action: "POST_COMPLETED",
        opportunityId: job.opportunityId,
        success: result.success,
        commentUrl: result.commentUrl,
        error: result.error
      });
    } catch (e) {
      console.warn("Could not message dashboard tab:", e);
    }
  }

  if (result.success && job.dashboardTabId) {
    setTimeout(() => {
      try {
        chrome.tabs.update(job.dashboardTabId, { active: true });
        const targetTabId = job.posterTabId || job.redditTabId;
        if (targetTabId) {
          chrome.tabs.remove(targetTabId);
        }
      } catch (e) {}
    }, 3500);
  }
}
