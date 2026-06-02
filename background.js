const WECHAT_ARTICLE_RE = /^https:\/\/mp\.weixin\.qq\.com\/s\//;
const BADGE_RESET_DELAY_MS = 2400;

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) {
    return;
  }

  if (!tab.url || !WECHAT_ARTICLE_RE.test(tab.url)) {
    await showBadge(tab.id, "NO", "#8b1e1e", "仅支持微信公众号文章页");
    return;
  }

  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content-script.js"]
    });

    const normalized = normalizeResult(result && result.result);
    await showBadge(
      tab.id,
      normalized.updated > 0 ? "OK" : "0",
      normalized.updated > 0 ? "#1f7a3f" : "#6b7280",
      normalized.message
    );
  } catch (error) {
    await showBadge(tab.id, "ERR", "#8b1e1e", error.message || "整理失败");
  }
});

function normalizeResult(result) {
  if (!result || typeof result !== "object") {
    return {
      updated: 0,
      message: "整理完成，但没有返回统计信息"
    };
  }

  const updated = Number(result.updated || 0);
  const total = Number(result.total || 0);

  return {
    updated,
    message: result.message || `已整理 ${updated}/${total} 张图片`
  };
}

async function showBadge(tabId, text, color, title) {
  await Promise.all([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color }),
    chrome.action.setTitle({ tabId, title: title || "整理微信公众号图片" })
  ]);

  await sleep(BADGE_RESET_DELAY_MS);

  await Promise.all([
    chrome.action.setBadgeText({ tabId, text: "" }),
    chrome.action.setTitle({ tabId, title: "整理微信公众号图片" })
  ]);
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
