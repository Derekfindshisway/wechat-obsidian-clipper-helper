import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { platform, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runInNewContext } from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const TESTS_DIR = dirname(fileURLToPath(import.meta.url));
const PROJECT_DIR = dirname(TESTS_DIR);
const METADATA_ID = "wechat-obsidian-clipper-metadata";
const TOAST_ID = "wechat-obsidian-clipper-helper-toast";
const CHROME_TIMEOUT_MS = Number(process.env.CHROME_TIMEOUT_MS || 8000);
const CHROME_RETRY_TIMEOUT_MS = Number(
  process.env.CHROME_RETRY_TIMEOUT_MS || Math.max(20000, CHROME_TIMEOUT_MS * 2)
);

if (!Number.isInteger(CHROME_TIMEOUT_MS) || CHROME_TIMEOUT_MS < 1000) {
  throw new Error("CHROME_TIMEOUT_MS 必须是大于或等于 1000 的整数。");
}

if (
  !Number.isInteger(CHROME_RETRY_TIMEOUT_MS) ||
  CHROME_RETRY_TIMEOUT_MS <= CHROME_TIMEOUT_MS
) {
  throw new Error("CHROME_RETRY_TIMEOUT_MS 必须是大于 CHROME_TIMEOUT_MS 的整数。");
}

function chromeCandidates() {
  const candidates = [];

  if (process.env.CHROME_PATH?.trim()) {
    candidates.push(process.env.CHROME_PATH.trim());
  }

  if (platform() === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      join(process.env.HOME || "", "Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    );
  } else if (platform() === "win32") {
    for (const root of [
      process.env.PROGRAMFILES,
      process.env["PROGRAMFILES(X86)"],
      process.env.LOCALAPPDATA
    ]) {
      if (root) {
        candidates.push(join(root, "Google", "Chrome", "Application", "chrome.exe"));
      }
    }
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser"
    );
  }

  return [...new Set(candidates.filter(Boolean))];
}

const CHROME_PATH = chromeCandidates().find(existsSync);

if (!CHROME_PATH) {
  throw new Error(
    `找不到 Google Chrome。已检查：${chromeCandidates().join(", ")}。` +
    "如果 Chrome 安装在其他位置，请设置 CHROME_PATH。"
  );
}

function dumpFixtureOnce(fileName, timeoutMs) {
  const profileDir = mkdtempSync(join(tmpdir(), "wechat-clipper-smoke-"));
  const fixtureUrl = pathToFileURL(join(TESTS_DIR, "fixtures", fileName)).href;

  try {
    const result = spawnSync(
      CHROME_PATH,
      [
        "--headless=new",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--disable-background-networking",
        "--disable-extensions",
        "--disable-sync",
        "--disable-component-update",
        "--no-first-run",
        "--no-default-browser-check",
        "--allow-file-access-from-files",
        "--virtual-time-budget=2000",
        `--user-data-dir=${profileDir}`,
        "--dump-dom",
        fixtureUrl
      ],
      {
        encoding: "utf8",
        timeout: timeoutMs,
        killSignal: "SIGKILL"
      }
    );

    const timedOutAfterDump = result.error?.code === "ETIMEDOUT" &&
      result.stdout.trimEnd().endsWith("</html>");

    if (result.error && !timedOutAfterDump) {
      throw result.error;
    }

    if (!timedOutAfterDump && result.status !== 0) {
      throw new Error(result.stderr || `Chrome 退出码：${result.status}`);
    }

    return result.stdout;
  } finally {
    rmSync(profileDir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200
    });
  }
}

function dumpFixture(fileName) {
  try {
    return dumpFixtureOnce(fileName, CHROME_TIMEOUT_MS);
  } catch (error) {
    if (error?.code !== "ETIMEDOUT") {
      throw error;
    }

    console.warn(
      `${fileName}: Chrome 首次启动超过 ${CHROME_TIMEOUT_MS}ms，` +
      `使用 ${CHROME_RETRY_TIMEOUT_MS}ms 重新尝试。`
    );
    return dumpFixtureOnce(fileName, CHROME_RETRY_TIMEOUT_MS);
  }
}

function countMatches(value, pattern) {
  return Array.from(value.matchAll(pattern)).length;
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&#(\d+);/g, (_, codePoint) => String.fromCodePoint(Number(codePoint)))
    .replace(/&#x([0-9a-f]+);/gi, (_, codePoint) => String.fromCodePoint(parseInt(codePoint, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function elementText(html, id, tagName = "[a-z]+") {
  const pattern = new RegExp(
    `<${tagName}\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)<\\/${tagName}>`,
    "i"
  );
  const match = html.match(pattern);

  assert.ok(match, `找不到 #${id}`);
  return decodeHtml(match[1].replace(/<[^>]+>/g, ""));
}

function metadataField(html, fieldName) {
  return elementText(html, `wechat-clipper-${fieldName}`, "span");
}

function metadataStatus(html) {
  const tag = html.match(
    new RegExp(`<aside\\b[^>]*\\bid="${METADATA_ID}"[^>]*>`, "i")
  );

  assert.ok(tag, `找不到 #${METADATA_ID}`);
  const status = tag[0].match(/\bdata-clipper-status="([^"]+)"/i);
  assert.ok(status, `#${METADATA_ID} 缺少 data-clipper-status`);
  return status[1];
}

function toastText(html) {
  return elementText(html, TOAST_ID, "div");
}

function assertWarning(html, expectedMessagePart) {
  assert.equal(metadataStatus(html), "warning");
  const message = toastText(html);
  assert.match(message, new RegExp(expectedMessagePart));
  assert.doesNotMatch(message, /现在可以点击 Obsidian Web Clipper 保存/);
}

async function assertBackgroundBadge(result, expectedText, expectedColor) {
  let clickListener;
  const calls = [];
  const backgroundSource = readFileSync(join(PROJECT_DIR, "background.js"), "utf8");
  const chrome = {
    action: {
      onClicked: {
        addListener(listener) {
          clickListener = listener;
        }
      },
      async setBadgeText(value) {
        calls.push(["text", value]);
      },
      async setBadgeBackgroundColor(value) {
        calls.push(["color", value]);
      },
      async setTitle(value) {
        calls.push(["title", value]);
      }
    },
    scripting: {
      async executeScript() {
        return [{ result }];
      }
    }
  };

  runInNewContext(backgroundSource, {
    chrome,
    setTimeout(callback) {
      callback();
    }
  });

  assert.equal(typeof clickListener, "function");
  await clickListener({
    id: 42,
    url: "https://mp.weixin.qq.com/s/test"
  });

  assert.equal(calls[0][0], "text");
  assert.equal(calls[0][1].tabId, 42);
  assert.equal(calls[0][1].text, expectedText);
  assert.equal(calls[1][0], "color");
  assert.equal(calls[1][1].tabId, 42);
  assert.equal(calls[1][1].color, expectedColor);
}

const textPage = dumpFixture("text-page.html");

assert.match(
  textPage,
  /id="wechat-clipper-title"[^>]*>这是一份用于验证长标题截断功能的纯文字分享示例，正文还会继续展开，确保保存时不会把整篇内容都当成文件名，后面还有更多说…<\/span>/
);
assert.equal(metadataField(textPage, "author"), "示例公众号");
assert.equal(metadataField(textPage, "published"), "2026-07-23T10:14:26+08:00");
assert.match(textPage, /id="js_text_desc"[^>]*class="wechat-obsidian-clipper-content"/);
assert.match(textPage, /<title>这是一份用于验证长标题截断功能的纯文字分享示例，正文还会继续展开，确保保存时不会把整篇内容都当成文件名，后面还有更多说…<\/title>/);
assert.equal(countMatches(textPage, /id="wechat-obsidian-clipper-metadata"/g), 1);
assert.equal(countMatches(textPage, /data-clipper-carousel-index=/g), 0);
assert.equal(metadataStatus(textPage), "ok");

const imagePage = dumpFixture("image-page.html");

assert.equal(metadataField(imagePage, "title"), "图片轮播页面剪藏测试");
assert.equal(metadataField(imagePage, "author"), "示例公众号");
assert.equal(metadataField(imagePage, "published"), "2026-07-08T17:18:00+08:00");
assert.match(imagePage, /id="js_image_content"[^>]*class="wechat-obsidian-clipper-content"/);
assert.equal(countMatches(imagePage, /id="wechat-obsidian-clipper-carousel-images"/g), 1);
assert.equal(countMatches(imagePage, /data-clipper-carousel-index=/g), 3);
assert.match(imagePage, /src="https:\/\/mmbiz\.qpic\.cn\/test\/original-1\/0\?wx_fmt=png"/);
assert.match(imagePage, /src="https:\/\/mmbiz\.qpic\.cn\/test\/original-2\/0\?wx_fmt=png"/);
assert.match(imagePage, /src="https:\/\/mmbiz\.qpic\.cn\/test\/original-3\/0\?wx_fmt=png"/);
const originalCarouselTag = imagePage.match(/<div class="img_swiper_area"[^>]*>/i);
assert.ok(originalCarouselTag, "找不到原始贴图轮播容器");
assert.match(originalCarouselTag[0], /\bdata-clipper-carousel-noise="true"/);
assert.match(originalCarouselTag[0], /\baria-hidden="true"/);
assert.match(originalCarouselTag[0], /\bhidden=""/);
assert.match(originalCarouselTag[0], /\bstyle="[^"]*display: none !important;/);
assert.equal(countMatches(imagePage, /watermarked-[12]\/0\?wx_fmt=png&amp;watermark=1/g), 2);
assert.equal(countMatches(imagePage, /class="swiper_indicator_wrp"/g), 1);
assert.equal(countMatches(imagePage, /data-clipper-carousel-noise="true"/g), 1);
assert.equal(metadataStatus(imagePage), "ok");

const articlePage = dumpFixture("article-page.html");

assert.equal(metadataField(articlePage, "title"), "普通公众号图文测试");
assert.equal(metadataField(articlePage, "author"), "示例公众号");
assert.equal(metadataField(articlePage, "published"), "2026-07-22T08:30:00+08:00");
assert.match(
  articlePage,
  /id="js_content" class="rich_media_content wechat-obsidian-clipper-content"/
);
assert.equal(countMatches(articlePage, /data-clipper-safe-id="wechat-obsidian-clipper-safe-/g), 2);
assert.equal(countMatches(articlePage, /class="wechat-obsidian-clipper-safe-image"/g), 1);
assert.match(
  articlePage,
  /<img src="https:\/\/mmbiz\.qpic\.cn\/test\/article-original\/0\?wx_fmt=jpeg"[^>]*data-clipper-safe="true"/
);
assert.equal(metadataStatus(articlePage), "ok");

const datePriority = dumpFixture("date-priority.html");
assert.equal(metadataField(datePriority, "published"), "2026-07-23T10:14:26+08:00");

const dateMetaLocal = dumpFixture("date-meta-local.html");
assert.equal(metadataField(dateMetaLocal, "published"), "2026-07-23T10:14:00+08:00");

const dateMetaOnly = dumpFixture("date-meta-only.html");
assert.equal(metadataField(dateMetaOnly, "published"), "2026-07-23T00:00:00+08:00");

const dateMissingYear = dumpFixture("date-missing-year.html");
assert.equal(metadataField(dateMissingYear, "published"), "");

const timestampInterference = dumpFixture("timestamp-interference.html");
assert.equal(metadataField(timestampInterference, "published"), "");

const timestampInvalidFallback = dumpFixture("timestamp-invalid-fallback.html");
assert.equal(
  metadataField(timestampInvalidFallback, "published"),
  "2026-07-23T10:14:00+08:00"
);

const timestampValidWithInterference = dumpFixture("timestamp-valid-with-interference.html");
assert.equal(
  metadataField(timestampValidWithInterference, "published"),
  "2026-07-23T10:14:26+08:00"
);

const imageWarning = dumpFixture("image-warning.html");
assertWarning(imageWarning, "未找到轮播图片，可能微信已改版");

const textWarning = dumpFixture("text-warning.html");
assert.equal(metadataField(textWarning, "title"), "微信纯文字分享");
assertWarning(textWarning, "未从纯文字页提取到有效内容");

const articleImageOnly = dumpFixture("article-image-only.html");
assert.equal(metadataField(articleImageOnly, "title"), "微信公众号内容");
assert.equal(metadataField(articleImageOnly, "author"), "");
assert.equal(metadataField(articleImageOnly, "published"), "");
assert.equal(metadataField(articleImageOnly, "description"), "");
assert.equal(metadataStatus(articleImageOnly), "ok");
assert.equal(countMatches(articleImageOnly, /class="wechat-obsidian-clipper-safe-image"/g), 1);

const articleWarning = dumpFixture("article-warning.html");
assert.equal(metadataField(articleWarning, "title"), "微信公众号内容");
assertWarning(articleWarning, "未从文章提取到有效内容");

const textEmoji = dumpFixture("text-emoji.html");
const emojiTitle = metadataField(textEmoji, "title");
const emojiDescription = metadataField(textEmoji, "description");
const emojiTitlePoints = Array.from(emojiTitle);
const emojiDescriptionPoints = Array.from(emojiDescription);

assert.equal(emojiTitlePoints.length, 60);
assert.equal(emojiDescriptionPoints.length, 180);
assert.equal(emojiTitlePoints.at(-1), "…");
assert.equal(emojiDescriptionPoints.at(-1), "…");
assert.equal(emojiTitlePoints.at(-2), "🌱");
assert.equal(emojiDescriptionPoints.at(-2), "🌱");
assert.doesNotMatch(emojiTitle, /�/);
assert.doesNotMatch(emojiDescription, /�/);
assert.equal(metadataStatus(textEmoji), "ok");

await assertBackgroundBadge(
  {
    prepared: true,
    status: "ok",
    message: "页面已准备"
  },
  "OK",
  "#1f7a3f"
);
await assertBackgroundBadge(
  {
    prepared: false,
    status: "warning",
    message: "页面未准备"
  },
  "!",
  "#b7791f"
);

console.log(
  "Smoke tests passed: page types, warning states, date normalization, regex boundaries, emoji truncation, and carousel cleanup."
);
