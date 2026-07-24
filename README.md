# WeChat Obsidian Clipper Helper

本地 Chrome MV3 辅助插件。在微信公众号页面点击插件按钮后，它会把标题、作者、发布时间等元数据和懒加载图片整理成 Obsidian Web Clipper 更容易识别的标准 DOM。

当前版本：`0.4.2`。

支持三类微信公众号页面：

- 普通图文文章；
- `page_share_text` 纯文字分享；
- `page_share_img` 贴图/图片轮播。

声明：This project is not affiliated with Obsidian, Tencent, or WeChat.

## 安装

1. 打开 Chrome 的 `chrome://extensions/`。
2. 打开右上角 `Developer mode`。
3. 点击 `Load unpacked`。
4. 选择解压后的 `wechat-obsidian-clipper-helper` 文件夹。

如果之前已经安装过旧版，修改代码后需要在 `chrome://extensions/` 里点击这个插件卡片上的 reload 图标。

## 使用

1. 打开微信公众号文章，例如 `https://mp.weixin.qq.com/s/kV9aRU5_bjhv4pUjFG78_w`，或 `https://mp.weixin.qq.com/s?__biz=...` 这类链接。
2. 点击 Chrome 工具栏里的 `WeChat Obsidian Clipper Helper`。
3. 页面右上角出现“已整理……现在可以点击 Obsidian Web Clipper 保存”后，再点击 Obsidian Web Clipper 保存。
4. 如需把远程图片下载到本地，在 Obsidian 里对当前文件运行 `Download attachments for current file`。

如果插件显示黄色 `!` badge，或 toast 提示“页面尚未准备好”，说明没有识别到贴图轮播或有效内容，可能是微信页面结构已变化；此时不建议继续剪藏。

每次更新本项目代码后，需要在 `chrome://extensions/` 中重新加载插件。`obsidian-web-clipper-template.json` 也不会自动覆盖已经导入 Web Clipper 的旧模板，需要重新导入或手动同步其中的字段。

## Obsidian Web Clipper 模板

`obsidian-web-clipper-template.json` 是配套模板。导入后，模板从插件生成的稳定节点读取：

```text
标题：{{selector:#wechat-clipper-title|trim}}
作者：{{selector:#wechat-clipper-author|trim}}
时间：{{selector:#wechat-clipper-published|trim}}
正文：{{selectorHtml:.wechat-obsidian-clipper-content|first|markdown|trim}}
```

这个模板不负责下载图片，只负责让 Web Clipper 从整理后的正文 HTML 中生成 Markdown。使用配套模板前必须先点击 Helper，否则这些稳定节点尚未生成。

纯文字分享没有独立标题时，插件会用第一行正文生成不超过 60 个字符的标题，并同步修正网页的 `<title>`，避免 Web Clipper 把整篇正文当作文件名。

贴图页会读取所有 `.swiper_item[data-src]`，按轮播顺序把原图地址插入正文。微信只为当前和相邻图片创建 `<img src>`，因此不能只扫描页面上现成的 `<img>`。

成功提取贴图原图后，插件会隐藏微信原轮播的展示容器，避免 Web Clipper 的整页提取额外保存当前/相邻页的水印预加载图和 `1. 1`、`2. 2` 一类轮播页码。原轮播节点及 `data-src` 数据不会被删除，刷新网页即可恢复原始显示。

如果剪藏结果仍出现 `watermark=1` 图片或成组的 `1. 1` 至 `11. 11`，请确认 Web Clipper 中选中的是本项目的 `WeChat Article` 模板；这通常说明仍在使用整页提取模板。必要时重新导入 `obsidian-web-clipper-template.json`。

发布时间会统一输出为北京时间 ISO 8601：

```text
YYYY-MM-DDTHH:mm:ss+08:00
```

插件优先读取微信页面 script 中精确到秒的 `ct`，其次读取 `create_time` / `publish_time`，再回退到标准 meta 和可见日期。无法确定年份时宁可留空，不会根据当前年份猜测。

描述优先读取标准 `description` / `og:description` meta；这些字段为空时再从当前正文提取。纯文字页从正文生成的标题、以及各类页面的描述，都按 Unicode 码点截断；描述最多保留 180 个码点，超出时在末尾添加省略号。

## 行为边界

- 插件按钮允许在 `https://mp.weixin.qq.com/` 域名下运行，但只有找到 `#js_content` / `.rich_media_content` 这类文章正文区域时才会处理。
- 普通文章处理正文中的懒加载图片；贴图页额外读取正文外的轮播数据，再把安全图片节点插入正文。
- 贴图页成功提取原图后，会隐藏原轮播展示层，过滤水印预加载图和轮播页码；不会删除其节点或 `data-src`。
- 不调用 Obsidian Web Clipper，不写入 Obsidian vault，不下载图片。
- 对每张图片优先读取 `data-src`、`data-original`、`data-backsrc`、`src`。
- 会把原始 `src` 保存到 `data-clipper-original-src`。
- 会在原微信图片旁边生成普通的 `<figure><img src="..."></figure>`，并标记为 `wechat-obsidian-clipper-safe-image`，让 Web Clipper 更容易抓取。
- 会生成页面外的隐藏元数据容器 `#wechat-obsidian-clipper-metadata`，供配套模板稳定读取。
- 会把整理后的作者、描述和发布时间补入相应的标准 meta；页面已有且非空的标准值不会被覆盖。纯文字页的标题修正是例外。
- 元数据容器会用 `data-clipper-status="ok|warning"` 暴露准备状态；warning 时 background 使用黄色 `!` badge。
- 会给实际正文节点添加 `.wechat-obsidian-clipper-content`：纯文字页指向 `#js_text_desc`，贴图页指向 `#js_image_content`，普通文章指向原正文。
- 重复点击是幂等的，不会重复生成同一张图片的安全节点。

## 快速验收

运行不依赖第三方包的本地 smoke test：

```bash
node tests/smoke-test.mjs
```

当前 smoke test 固定使用 macOS 上 Google Chrome 的通用安装路径 `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`。如果 Chrome 不在这个位置，测试会直接报错。

也可以打开微信文章，点击插件后在 DevTools Console 执行：

```js
Array.from(document.querySelectorAll("#js_content img")).filter((img) => img.src).length
```

这个数字应接近正文实际图片数量。之后用 Obsidian Web Clipper 保存，Markdown 中应不再只有第一张图片链接。

也可以检查安全图片节点数量：

```js
document.querySelectorAll(".wechat-obsidian-clipper-content .wechat-obsidian-clipper-safe-image img[src]").length
```

元数据检查：

```js
({
  title: document.querySelector("#wechat-clipper-title")?.textContent,
  author: document.querySelector("#wechat-clipper-author")?.textContent,
  published: document.querySelector("#wechat-clipper-published")?.textContent,
  pageType: document.documentElement.dataset.wechatClipperPageType,
  status: document.querySelector("#wechat-obsidian-clipper-metadata")?.dataset.clipperStatus
})
```

## License

MIT License. See `LICENSE` for details.
