const WECHAT_PAGE_RE = /^https:\/\/mp\.weixin\.qq\.com(?:\/|[?#]|$)/;
const BADGE_RESET_DELAY_MS = 2400;

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) {
    return;
  }

  if (!tab.url || !WECHAT_PAGE_RE.test(tab.url)) {
    await showBadge(tab.id, "NO", "#8b1e1e", "仅支持 mp.weixin.qq.com 页面");
    return;
  }

  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content-script.js"]
    });

    const normalized = normalizeResult(result && result.result);
    const badge = normalized.status === "ok"
      ? {
          text: "OK",
          color: "#1f7a3f"
        }
      : {
          text: "!",
          color: "#b7791f"
        };
    await showBadge(
      tab.id,
      badge.text,
      badge.color,
      normalized.message
    );
  } catch (error) {
    await showBadge(tab.id, "ERR", "#8b1e1e", error.message || "整理失败");
  }
});

function normalizeResult(result) {
  if (!result || typeof result !== "object") {
    return {
      prepared: false,
      status: "warning",
      updated: 0,
      message: "整理完成，但没有返回统计信息"
    };
  }

  const status = result.status === "ok" ? "ok" : "warning";
  const prepared = status === "ok";
  const updated = Number(result.updated || 0);
  const total = Number(result.total || 0);

  return {
    prepared,
    status,
    updated,
    message: result.message || `已整理 ${updated}/${total} 项内容`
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
    chrome.action.setTitle({ tabId, title: "整理微信公众号内容" })
  ]);
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
