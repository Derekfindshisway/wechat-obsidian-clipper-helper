# WeChat Obsidian Clipper Helper

本地 Chrome MV3 辅助插件。它只做一件事：在微信公众号文章页点击插件按钮，把正文懒加载图片整理成 Obsidian Web Clipper 更容易识别的标准 `<img src="...">`。

当前版本：`0.3.0`。

声明：This project is not affiliated with Obsidian, Tencent, or WeChat.

## 安装

1. 打开 Chrome 的 `chrome://extensions/`。
2. 打开右上角 `Developer mode`。
3. 点击 `Load unpacked`。
4. 选择解压后的 `wechat-obsidian-clipper-helper` 文件夹。

如果之前已经安装过旧版，修改代码后需要在 `chrome://extensions/` 里点击这个插件卡片上的 reload 图标。

## 使用

1. 打开微信公众号文章，例如 `https://mp.weixin.qq.com/s/kV9aRU5_bjhv4pUjFG78_w`。
2. 点击 Chrome 工具栏里的 `WeChat Obsidian Clipper Helper`。
3. 页面右上角出现“已整理 N 张图片，现在可以点击 Obsidian Web Clipper 保存”后，再点击 Obsidian Web Clipper 保存。
4. 如需把远程图片下载到本地，在 Obsidian 里对当前文件运行 `Download attachments for current file`。

## Obsidian Web Clipper 模板

`obsidian-web-clipper-template.json` 是配套模板。导入后，微信公众号文章正文优先使用：

```text
{{selectorHtml:#js_content|markdown}}
```

这个模板不负责下载图片，只负责让 Web Clipper 从整理后的正文 HTML 中生成 Markdown。

## 行为边界

- 仅处理 `https://mp.weixin.qq.com/s/` 页面。
- 只处理正文区域 `#js_content` / `.rich_media_content` 中的 `img`。
- 不调用 Obsidian Web Clipper，不写入 Obsidian vault，不下载图片。
- 对每张图片优先读取 `data-src`、`data-original`、`data-backsrc`、`src`。
- 会把原始 `src` 保存到 `data-clipper-original-src`。
- 会在原微信图片旁边生成普通的 `<figure><img src="..."></figure>`，并标记为 `wechat-obsidian-clipper-safe-image`，让 Web Clipper 更容易抓取。
- 重复点击是幂等的，不会重复生成同一张图片的安全节点。

## 快速验收

打开微信文章，点击插件后在 DevTools Console 执行：

```js
Array.from(document.querySelectorAll("#js_content img")).filter((img) => img.src).length
```

这个数字应接近正文实际图片数量。之后用 Obsidian Web Clipper 保存，Markdown 中应不再只有第一张图片链接。

也可以检查安全图片节点数量：

```js
document.querySelectorAll("#js_content .wechat-obsidian-clipper-safe-image img[src]").length
```

## License

MIT License. See `LICENSE` for details.
