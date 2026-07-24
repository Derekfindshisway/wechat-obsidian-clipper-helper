(() => {
  const ARTICLE_SELECTORS = ["#js_content", ".rich_media_content"];
  const CONTENT_ROOT_CLASS = "wechat-obsidian-clipper-content";
  const METADATA_CONTAINER_ID = "wechat-obsidian-clipper-metadata";
  const CAROUSEL_CONTAINER_ID = "wechat-obsidian-clipper-carousel-images";
  const ORIGINAL_CAROUSEL_NOISE_SELECTOR = [
    ".img_swiper_area",
    ".share_media_swiper_placeholder",
    ".share_media_swiper_wrp",
    ".share_media_swiper",
    ".swiper_indicator_wrp",
    ".swiper_indicator_wrp_pc"
  ].join(", ");
  const SAFE_WRAPPER_CLASS = "wechat-obsidian-clipper-safe-image";
  const FALLBACK_TITLES = new Set(["微信纯文字分享", "微信公众号内容"]);
  const BEIJING_OFFSET_HOURS = 8;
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
      prepared: false,
      status: "warning",
      total: 0,
      updated: 0,
      skipped: 0,
      message
    };
  }

  const pageType = detectPageType();
  const contentRoot = prepareContentRoot(pageType, article);
  const metadata = prepareMetadata(pageType, contentRoot);
  const carousel = prepareCarouselImages(pageType, contentRoot);
  const candidates = collectImageCandidates(contentRoot);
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

  const imageCount = contentRoot.querySelectorAll(`.${SAFE_WRAPPER_CLASS} img[src]`).length;
  const status = determineStatus(pageType, metadata.hasRealMetadata, imageCount > 0, carousel.total);
  const prepared = status === "ok";
  const metadataContainer = document.getElementById(METADATA_CONTAINER_ID);
  if (metadataContainer) {
    metadataContainer.setAttribute("data-clipper-status", status);
  }
  const message = buildResultMessage(pageType, imageCount, status);

  showToast(message, prepared ? "success" : "neutral");

  return {
    prepared,
    status,
    pageType,
    metadataReady: metadata.hasRealMetadata,
    metadata,
    total: candidates.length + carousel.total,
    imageCount,
    carouselImages: carousel.total,
    hiddenCarouselRoots: carousel.hiddenOriginals,
    updated,
    created: created + carousel.created,
    skipped,
    message
  };

  function detectPageType() {
    if (
      document.body.classList.contains("page_share_img") ||
      document.querySelector(".share_media_swiper, .img_swiper_area")
    ) {
      return "image";
    }

    if (
      document.body.classList.contains("page_share_text") ||
      document.querySelector("#js_text_desc")
    ) {
      return "text";
    }

    return "article";
  }

  function prepareContentRoot(type, fallbackRoot) {
    document.querySelectorAll(`.${CONTENT_ROOT_CLASS}`).forEach((element) => {
      element.classList.remove(CONTENT_ROOT_CLASS);
    });

    let root = fallbackRoot;

    if (type === "text") {
      root = document.querySelector("#js_text_desc") || fallbackRoot;
    } else if (type === "image") {
      root = document.querySelector("#js_image_content") || fallbackRoot;
    }

    root.classList.add(CONTENT_ROOT_CLASS);
    root.setAttribute("data-clipper-page-type", type);
    return root;
  }

  function prepareMetadata(type, root) {
    const sourceText = getTextWithBreaks(
      type === "text"
        ? document.querySelector("#js_text_desc") || root
        : document.querySelector("#js_image_desc") || root
    );
    const title = extractTitle(type, sourceText);
    const author = extractAuthor();
    const published = extractPublished();
    const description = extractDescription(sourceText);
    const container = ensureMetadataContainer();
    const fields = {
      title,
      author,
      published,
      description
    };

    container.setAttribute("data-clipper-page-type", type);
    container.replaceChildren();

    Object.entries(fields).forEach(([name, value]) => {
      const field = document.createElement("span");
      field.id = `wechat-clipper-${name}`;
      field.setAttribute("data-clipper-field", name);
      field.textContent = value;
      container.appendChild(field);
    });

    updateStandardMetadata(type, fields);

    return {
      ...fields,
      hasRealMetadata: Boolean(
        (title && !FALLBACK_TITLES.has(title)) ||
        author ||
        published ||
        description
      )
    };
  }

  function extractTitle(type, sourceText) {
    if (type === "text") {
      return deriveShortTitle(sourceText) || "微信纯文字分享";
    }

    const visibleTitle = firstText([
      ".rich_media_title",
      "#activity-name",
      "#js_image_content h1"
    ]);

    if (visibleTitle) {
      return visibleTitle;
    }

    const metadataTitle = firstMetaContent([
      'meta[property="og:title"]',
      'meta[name="twitter:title"]'
    ]);

    return deriveShortTitle(metadataTitle || document.title || sourceText) || "微信公众号内容";
  }

  function deriveShortTitle(value) {
    const lines = normalizeLineBreaks(value)
      .split("\n")
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const firstLine = lines[0] || "";
    const shortened = truncateCodePoints(firstLine, 60);

    return shortened.replace(/[：:]\s*$/, "").trim();
  }

  function extractAuthor() {
    return firstMetaContent([
      'meta[name="author"]',
      'meta[property="article:author"]'
    ]) || firstText([
      ".rich_media_meta_nickname",
      "#js_name",
      "#js_wx_follow_nickname .nickNameSpan",
      "#js_wx_follow_nickname",
      ".nickNameSpan"
    ]);
  }

  function extractPublished() {
    const scriptDate = extractPublishedFromScripts();
    if (scriptDate) {
      return scriptDate;
    }

    const metadataDate = firstMetaContent([
      'meta[property="article:published_time"]',
      'meta[name="publication_date"]',
      'meta[name="publish_time"]'
    ]);

    if (metadataDate) {
      const normalizedMetadataDate = normalizePublishedDate(metadataDate);
      if (normalizedMetadataDate) {
        return normalizedMetadataDate;
      }
    }

    const visibleDate = firstText([
      "#publish_time",
      "time[datetime]"
    ]);

    return normalizePublishedDate(visibleDate);
  }

  function extractPublishedFromScripts() {
    const scriptSources = Array.from(document.scripts, (script) => script.textContent || "");
    const timestampPattern = /\bct\b\s*=\s*["']?(\d{10})["']?/gi;
    const namedDatePattern = /\b(?:publish_time|create_time)\b\s*[:=]\s*["']([^"']{4,48})["']/gi;

    for (const source of scriptSources) {
      for (const match of source.matchAll(timestampPattern)) {
        const normalizedTimestamp = normalizeUnixSeconds(match[1]);
        if (normalizedTimestamp) {
          return normalizedTimestamp;
        }
      }
    }

    for (const source of scriptSources) {
      for (const match of source.matchAll(namedDatePattern)) {
        if (!looksLikeDate(match[1])) {
          continue;
        }

        const normalizedNamedDate = normalizePublishedDate(match[1]);
        if (normalizedNamedDate) {
          return normalizedNamedDate;
        }
      }
    }

    return "";
  }

  function looksLikeDate(value) {
    return /^(?:19|20)\d{2}(?:[-/.年]\d{1,2})/.test(String(value).trim());
  }

  function normalizeUnixSeconds(value) {
    const milliseconds = Number(value) * 1000;
    const date = new Date(milliseconds);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    const beijingDate = new Date(milliseconds + BEIJING_OFFSET_HOURS * 60 * 60 * 1000);
    const year = beijingDate.getUTCFullYear();

    if (year < 2000 || year > 2100) {
      return "";
    }

    return formatBeijingParts({
      year,
      month: beijingDate.getUTCMonth() + 1,
      day: beijingDate.getUTCDate(),
      hour: beijingDate.getUTCHours(),
      minute: beijingDate.getUTCMinutes(),
      second: beijingDate.getUTCSeconds()
    });
  }

  function normalizePublishedDate(value) {
    const normalized = normalizeMetadataText(value);
    if (!normalized) {
      return "";
    }

    const timezoneMatch = normalized.match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})T(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/i
    );

    if (timezoneMatch) {
      const parsed = new Date(normalized);
      if (Number.isNaN(parsed.getTime())) {
        return "";
      }

      return normalizeUnixSeconds(Math.floor(parsed.getTime() / 1000));
    }

    const localMatch = normalized.match(
      /^(\d{4})(?:[-/.]|年)(\d{1,2})(?:[-/.]|月)(\d{1,2})日?(?:(?:T|\s+)(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
    );

    if (!localMatch) {
      return "";
    }

    const parts = {
      year: Number(localMatch[1]),
      month: Number(localMatch[2]),
      day: Number(localMatch[3]),
      hour: Number(localMatch[4] || 0),
      minute: Number(localMatch[5] || 0),
      second: Number(localMatch[6] || 0)
    };

    if (!isValidDateParts(parts)) {
      return "";
    }

    return formatBeijingParts(parts);
  }

  function isValidDateParts({ year, month, day, hour, minute, second }) {
    if (
      year < 2000 ||
      year > 2100 ||
      month < 1 ||
      month > 12 ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59 ||
      second < 0 ||
      second > 59
    ) {
      return false;
    }

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return day >= 1 && day <= daysInMonth;
  }

  function formatBeijingParts({ year, month, day, hour, minute, second }) {
    return [
      String(year).padStart(4, "0"),
      String(month).padStart(2, "0"),
      String(day).padStart(2, "0")
    ].join("-") + "T" + [
      String(hour).padStart(2, "0"),
      String(minute).padStart(2, "0"),
      String(second).padStart(2, "0")
    ].join(":") + "+08:00";
  }

  function extractDescription(sourceText) {
    const metadataDescription = firstMetaContent([
      'meta[name="description"]',
      'meta[property="og:description"]'
    ]);
    const normalized = normalizeMetadataText(metadataDescription || sourceText);

    return truncateCodePoints(normalized, 180);
  }

  function truncateCodePoints(value, maximumLength) {
    const codePoints = Array.from(String(value || ""));

    if (codePoints.length <= maximumLength) {
      return codePoints.join("");
    }

    return `${codePoints.slice(0, maximumLength - 1).join("")}…`;
  }

  function firstText(selectors) {
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      const value = normalizeMetadataText(
        element && element.hasAttribute("datetime")
          ? element.getAttribute("datetime")
          : element ? element.textContent : ""
      );

      if (value) {
        return value;
      }
    }

    return "";
  }

  function firstMetaContent(selectors) {
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      const value = normalizeMetadataText(element ? element.getAttribute("content") : "");

      if (value) {
        return value;
      }
    }

    return "";
  }

  function getTextWithBreaks(element) {
    if (!element) {
      return "";
    }

    if (typeof element.innerText === "string" && element.innerText.trim()) {
      return normalizeLineBreaks(element.innerText);
    }

    const clone = element.cloneNode(true);
    clone.querySelectorAll("br").forEach((lineBreak) => {
      lineBreak.replaceWith("\n");
    });

    return normalizeLineBreaks(clone.textContent || "");
  }

  function normalizeLineBreaks(value) {
    return String(value || "")
      .replace(/\\x0a/gi, "\n")
      .replace(/\r\n?/g, "\n");
  }

  function normalizeMetadataText(value) {
    return normalizeLineBreaks(value)
      .replace(/\s+/g, " ")
      .trim();
  }

  function ensureMetadataContainer() {
    let container = document.getElementById(METADATA_CONTAINER_ID);

    if (!container) {
      container = document.createElement("aside");
      container.id = METADATA_CONTAINER_ID;
      container.setAttribute("aria-hidden", "true");
      container.setAttribute("data-clipper-generated", "true");
      container.style.cssText = [
        "position:fixed",
        "left:-100000px",
        "top:0",
        "width:1px",
        "height:1px",
        "overflow:hidden",
        "clip-path:inset(50%)",
        "white-space:nowrap",
        "pointer-events:none"
      ].join(";");
      document.body.appendChild(container);
    }

    return container;
  }

  function updateStandardMetadata(type, fields) {
    document.documentElement.setAttribute("data-wechat-clipper-page-type", type);

    if (type === "text" && fields.title) {
      if (!document.documentElement.hasAttribute("data-clipper-original-title")) {
        document.documentElement.setAttribute("data-clipper-original-title", document.title);
      }

      document.title = fields.title;
      setMetaContent(
        'meta[property="og:title"]',
        { property: "og:title" },
        fields.title,
        true
      );
    }

    setMetaContent('meta[name="author"]', { name: "author" }, fields.author, false);
    setMetaContent('meta[name="description"]', { name: "description" }, fields.description, false);

    if (fields.published) {
      setMetaContent(
        'meta[property="article:published_time"]',
        { property: "article:published_time" },
        fields.published,
        false
      );
    }
  }

  function setMetaContent(selector, attributes, value, overwrite) {
    if (!value) {
      return;
    }

    let meta = document.querySelector(selector);

    if (!meta) {
      meta = document.createElement("meta");
      Object.entries(attributes).forEach(([name, attributeValue]) => {
        meta.setAttribute(name, attributeValue);
      });
      meta.setAttribute("data-clipper-generated", "true");
      document.head.appendChild(meta);
    }

    const currentValue = meta.getAttribute("content") || "";
    if (overwrite || !currentValue.trim()) {
      if (!meta.hasAttribute("data-clipper-original-content")) {
        meta.setAttribute("data-clipper-original-content", currentValue);
      }
      meta.setAttribute("content", value);
    }
  }

  function prepareCarouselImages(type, root) {
    if (type !== "image") {
      return {
        total: 0,
        created: 0,
        hiddenOriginals: 0
      };
    }

    const urls = collectCarouselUrls();
    if (urls.length === 0) {
      return {
        total: 0,
        created: 0,
        hiddenOriginals: 0
      };
    }

    let container = root.querySelector(`#${CAROUSEL_CONTAINER_ID}`);
    const wasCreated = !container;

    if (!container) {
      container = document.createElement("section");
      container.id = CAROUSEL_CONTAINER_ID;
      container.setAttribute("aria-label", "贴图轮播图片");
      container.setAttribute("data-clipper-generated", "true");
      container.style.cssText = [
        "display:block",
        "margin:16px 0",
        "padding:0",
        "max-width:100%"
      ].join(";");

      const title = root.querySelector(".rich_media_title, h1");
      if (title) {
        title.insertAdjacentElement("afterend", container);
      } else {
        root.insertBefore(container, root.firstChild);
      }
    }

    container.replaceChildren();

    urls.forEach((imageUrl, index) => {
      const figure = document.createElement("figure");
      figure.className = SAFE_WRAPPER_CLASS;
      figure.setAttribute("data-clipper-generated", "true");
      figure.setAttribute("data-clipper-carousel-index", String(index + 1));
      figure.style.cssText = [
        "display:block",
        "margin:16px 0",
        "padding:0",
        "max-width:100%"
      ].join(";");

      const image = document.createElement("img");
      image.setAttribute("src", imageUrl);
      image.setAttribute("alt", `插图 ${index + 1}`);
      image.setAttribute("loading", "eager");
      image.setAttribute("decoding", "sync");
      image.setAttribute("data-clipper-safe", "true");
      image.style.cssText = [
        "display:block",
        "max-width:100%",
        "height:auto",
        "margin:0 auto"
      ].join(";");

      figure.appendChild(image);
      container.appendChild(figure);
    });

    const hiddenOriginals = hideOriginalCarouselNoise(root, container);

    return {
      total: urls.length,
      created: wasCreated ? urls.length : 0,
      hiddenOriginals
    };
  }

  function hideOriginalCarouselNoise(contentRoot, generatedContainer) {
    const candidates = Array.from(
      document.querySelectorAll(ORIGINAL_CAROUSEL_NOISE_SELECTOR)
    ).filter((element) => (
      !element.contains(contentRoot) &&
      !element.contains(generatedContainer)
    ));
    const topLevelCandidates = candidates.filter((element) => (
      !candidates.some((other) => other !== element && other.contains(element))
    ));

    topLevelCandidates.forEach((element) => {
      element.setAttribute("data-clipper-carousel-noise", "true");
      element.setAttribute("aria-hidden", "true");
      element.hidden = true;
      element.style.setProperty("display", "none", "important");
    });

    return topLevelCandidates.length;
  }

  function collectCarouselUrls() {
    const seen = new Set();
    const urls = [];
    const items = document.querySelectorAll(
      ".share_media_swiper .swiper_item[data-src], .img_swiper_area .swiper_item[data-src]"
    );

    items.forEach((item) => {
      const imageUrl = normalizeUrl(item.getAttribute("data-src") || "");

      if (!isUsefulImageUrl(imageUrl) || seen.has(imageUrl)) {
        return;
      }

      seen.add(imageUrl);
      urls.push(imageUrl);
    });

    return urls;
  }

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

    let figure = contentRoot.querySelector(
      `.${SAFE_WRAPPER_CLASS}[data-clipper-safe-id="${cssEscape(safeId)}"]`
    );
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
      target.parentElement !== contentRoot &&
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

  function determineStatus(type, hasRealMetadata, hasImages, carouselCount) {
    if (type === "image") {
      return carouselCount > 0 ? "ok" : "warning";
    }

    if (type === "text") {
      return hasRealMetadata ? "ok" : "warning";
    }

    return hasRealMetadata || hasImages ? "ok" : "warning";
  }

  function buildResultMessage(type, imageCount, status) {
    const pageLabel = type === "text"
      ? "纯文字页"
      : type === "image" ? "贴图页" : "文章";

    if (status === "warning") {
      if (type === "image") {
        return "未找到轮播图片，可能微信已改版；页面尚未准备好，不建议继续剪藏";
      }

      return `未从${pageLabel}提取到有效内容；页面尚未准备好，不建议继续剪藏`;
    }

    if (imageCount > 0) {
      return `已整理${pageLabel}元数据和 ${imageCount} 张图片，现在可以点击 Obsidian Web Clipper 保存`;
    }

    return `已整理${pageLabel}元数据（此页无正文图片），现在可以点击 Obsidian Web Clipper 保存`;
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
