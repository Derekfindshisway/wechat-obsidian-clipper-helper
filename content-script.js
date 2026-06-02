(() => {
  const ARTICLE_SELECTORS = ["#js_content", ".rich_media_content"];
  const SAFE_WRAPPER_CLASS = "wechat-obsidian-clipper-safe-image";
  const IMAGE_URL_ATTRIBUTES = [
    "data-src",
    "data-original",
    "data-backsrc",
    "src"
  ];
  const LAZYLOAD_ATTRIBUTES = [
    "data-src",
    "data-original",
    "data-backsrc",
    "data-ratio",
    "data-w",
    "data-type",
    "data-imgfileid",
    "data-cropselx1",
    "data-cropselx2",
    "data-cropsely1",
    "data-cropsely2"
  ];
  const PLACEHOLDER_RE = /^(?:about:blank|data:image\/(?:gif|png|svg\+xml)|\/\/res\.wx\.qq\.com\/)/i;
  const TOAST_ID = "wechat-obsidian-clipper-helper-toast";

  const article = ARTICLE_SELECTORS
    .map((selector) => document.querySelector(selector))
    .find(Boolean);

  if (!article) {
    const message = "未找到微信公众号正文区域";
    showToast(message, "error");
    return {
      total: 0,
      updated: 0,
      skipped: 0,
      message
    };
  }

  const candidates = collectImageCandidates(article);
  let updated = 0;
  let created = 0;
  let skipped = 0;

  candidates.forEach((candidate, index) => {
    const { element, imageUrl } = candidate;
    const originalSrc = element.getAttribute("data-clipper-original-src") || element.getAttribute("src") || "";

    if (!imageUrl) {
      skipped += 1;
      return;
    }

    if (!element.hasAttribute("data-clipper-original-src")) {
      element.setAttribute("data-clipper-original-src", originalSrc);
    }

    const normalizedUrl = normalizeUrl(imageUrl);
    normalizeOriginalElement(element, normalizedUrl);

    const safeImage = ensureSafeImage(element, normalizedUrl, index);
    created += safeImage.wasCreated ? 1 : 0;

    updated += 1;
  });

  const message = updated > 0
    ? `已整理 ${updated} 张图片，现在可以点击 Obsidian Web Clipper 保存`
    : `找到 ${candidates.length} 个图片候选，但没有需要整理的图片`;

  showToast(message, updated > 0 ? "success" : "neutral");

  return {
    total: candidates.length,
    updated,
    created,
    skipped,
    message
  };

  function collectImageCandidates(root) {
    const seen = new Set();
    const elements = Array.from(root.querySelectorAll("img, [data-src], [data-original], [data-backsrc]"))
      .filter((element) => !element.closest(`.${SAFE_WRAPPER_CLASS}`));

    return elements
      .map((element) => ({
        element,
        imageUrl: pickImageUrl(element)
      }))
      .filter(({ element, imageUrl }) => {
        if (!imageUrl) {
          return false;
        }

        const key = `${element.tagName}:${imageUrl}:${getElementIndex(element)}`;
        if (seen.has(key)) {
          return false;
        }

        seen.add(key);
        return true;
      });
  }

  function pickImageUrl(image) {
    for (const attribute of IMAGE_URL_ATTRIBUTES) {
      const value = image.getAttribute(attribute);
      if (isUsefulImageUrl(value)) {
        return value.trim();
      }
    }

    return "";
  }

  function isUsefulImageUrl(value) {
    if (!value || typeof value !== "string") {
      return false;
    }

    const trimmed = value.trim();
    return Boolean(trimmed) && !PLACEHOLDER_RE.test(trimmed);
  }

  function normalizeUrl(value) {
    if (value.startsWith("//")) {
      return `https:${value}`;
    }

    return value;
  }

  function normalizeOriginalElement(element, imageUrl) {
    if (element.tagName === "IMG") {
      element.setAttribute("src", imageUrl);
      element.setAttribute("loading", "eager");
      element.setAttribute("decoding", "sync");
      element.removeAttribute("srcset");
      element.setAttribute("aria-hidden", "true");
      element.style.setProperty("display", "none", "important");
    }

    for (const attribute of LAZYLOAD_ATTRIBUTES) {
      element.removeAttribute(attribute);
    }
  }

  function ensureSafeImage(sourceElement, imageUrl, index) {
    let safeId = sourceElement.getAttribute("data-clipper-safe-id");
    if (!safeId) {
      safeId = `wechat-obsidian-clipper-safe-${Date.now()}-${index}`;
      sourceElement.setAttribute("data-clipper-safe-id", safeId);
    }

    let figure = article.querySelector(`.${SAFE_WRAPPER_CLASS}[data-clipper-safe-id="${cssEscape(safeId)}"]`);
    const wasCreated = !figure;

    if (!figure) {
      figure = document.createElement("figure");
      figure.className = SAFE_WRAPPER_CLASS;
      figure.setAttribute("data-clipper-safe-id", safeId);
      figure.setAttribute("data-clipper-generated", "true");
      figure.style.cssText = [
        "display:block",
        "margin:16px 0",
        "padding:0",
        "max-width:100%"
      ].join(";");

      findInsertionTarget(sourceElement).insertAdjacentElement("afterend", figure);
    }

    let image = figure.querySelector("img");
    if (!image) {
      image = document.createElement("img");
      figure.appendChild(image);
    }

    image.setAttribute("src", imageUrl);
    image.setAttribute("alt", sourceElement.getAttribute("alt") || "图片");
    image.setAttribute("loading", "eager");
    image.setAttribute("decoding", "sync");
    image.setAttribute("data-clipper-safe", "true");
    image.style.cssText = [
      "display:block",
      "max-width:100%",
      "height:auto",
      "margin:0 auto"
    ].join(";");

    return {
      wasCreated
    };
  }

  function findInsertionTarget(element) {
    let target = element;

    while (
      target.parentElement &&
      target.parentElement !== article &&
      ["A", "PICTURE"].includes(target.parentElement.tagName)
    ) {
      target = target.parentElement;
    }

    return target;
  }

  function getElementIndex(element) {
    const siblings = Array.from(element.parentElement ? element.parentElement.children : []);
    return siblings.indexOf(element);
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === "function") {
      return window.CSS.escape(value);
    }

    return String(value).replace(/"/g, '\\"');
  }

  function showToast(message, tone) {
    const previousToast = document.getElementById(TOAST_ID);
    if (previousToast) {
      previousToast.remove();
    }

    const toast = document.createElement("div");
    toast.id = TOAST_ID;
    toast.setAttribute("role", "status");
    toast.textContent = message;
    toast.style.cssText = [
      "position:fixed",
      "top:20px",
      "right:20px",
      "z-index:2147483647",
      "max-width:min(360px,calc(100vw - 40px))",
      "box-sizing:border-box",
      "padding:12px 14px",
      "border-radius:8px",
      "font:14px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
      "color:#fff",
      `background:${tone === "error" ? "#8b1e1e" : tone === "success" ? "#1f7a3f" : "#4b5563"}`,
      "box-shadow:0 8px 24px rgba(0,0,0,.18)",
      "letter-spacing:0"
    ].join(";");

    document.documentElement.appendChild(toast);

    window.setTimeout(() => {
      toast.remove();
    }, 3200);
  }
})();
