# WeChat Obsidian Clipper Helper

一款帮助 Obsidian Web Clipper 更完整保存微信公众号内容的 Chrome 扩展。

当前版本：`0.4.2`

> 本项目与 Obsidian、腾讯或微信没有隶属或合作关系。

## 它能解决什么

微信公众号里的图片经常采用延迟加载，直接使用 Obsidian Web Clipper 时，可能只保存到第一张图片，或混入水印图和轮播页码。

这款扩展会在你主动点击后，先整理当前页面，再交给 Obsidian Web Clipper 保存。它目前支持：

- 普通公众号图文；
- 纯文字分享；
- 贴图和图片轮播。

例如，一篇含有多张延迟加载图片的文章，整理后可以正常保存标题、作者、发布时间、正文和原图链接；纯文字分享也会获得一个适合做笔记文件名的短标题。

它不是独立的剪藏工具，也不会自动写入 Obsidian。使用时仍需要安装并点击 [Obsidian Web Clipper](https://obsidian.md/clipper)。

## 安装前准备

你需要：

- Windows、macOS 或 Linux 电脑；
- 桌面版 Google Chrome；
- 已经能够正常使用的 Obsidian Web Clipper。

目前本项目通过 GitHub 提供手动安装包，尚未发布到 Chrome 应用商店。因此第一次安装时需要开启 Chrome 的“开发者模式”。

## 下载与安装

### 1. 下载扩展

1. 打开 [最新正式版本](https://github.com/Derekfindshisway/wechat-obsidian-clipper-helper/releases/latest)。
2. 在页面下方的 **Assets** 中下载 `wechat-obsidian-clipper-helper-v0.4.2.zip`。
3. 解压 ZIP，并把解压后的文件夹保存在一个不会随手删除的位置。

### 2. 安装到 Chrome

1. 在 Chrome 地址栏输入 `chrome://extensions/`。
2. 打开右上角的 **Developer mode（开发者模式）**。
3. 点击 **Load unpacked（加载已解压的扩展程序）**。
4. 选择刚刚解压的文件夹。正确的文件夹里可以直接看到 `manifest.json`。
5. 建议在 Chrome 扩展菜单中把它固定到工具栏。

## 30 秒开始使用

1. 在 Chrome 中打开一篇微信公众号文章或分享页面。
2. 点击工具栏里的 **WeChat Obsidian Clipper Helper**。
3. 等待页面右上角提示整理完成，扩展图标会显示绿色 `OK`。
4. 打开 Obsidian Web Clipper，检查预览后点击 **Add to Obsidian**。

如果你没有修改过 Web Clipper 的保存设置，笔记会保存到 Obsidian 的 `Clippings` 文件夹。

保存结果通常包括：

- 标题、作者和发布时间；
- 正文文字；
- 公众号页面中的原图链接；
- 原始页面链接。

如果扩展显示黄色 `!`，说明页面还没有准备好。不要急着保存，可以先查看页面右上角的提示，再参考下面的常见问题。

## 可选：使用配套模板

大多数用户不需要导入额外模板。只要先用 Helper 整理页面，再打开 Obsidian Web Clipper 保存即可。

下载包中另外提供了一个名为 **WeChat Article** 的可选模板。它会固定正文提取范围，并增加来源、作者、发布时间等笔记属性。如果直接保存的预览已经符合需要，不必安装它。

如果你希望使用这套固定格式：

1. 打开 Obsidian Web Clipper，点击齿轮进入设置。
2. 进入模板列表，点击右上角的 **Import（导入）**；也可以把模板文件拖进模板列表。
3. 选择解压文件夹里的 `obsidian-web-clipper-template.json`。
4. 确认模板列表中出现 **WeChat Article**。

导入后仍可在 Web Clipper 中修改笔记属性和保存位置。

## 更新

1. 从 [最新正式版本](https://github.com/Derekfindshisway/wechat-obsidian-clipper-helper/releases/latest) 下载新的 ZIP 并解压。
2. 在 `chrome://extensions/` 中移除旧版扩展。
3. 按上面的安装步骤加载新文件夹。
4. 如果你使用了可选的 **WeChat Article** 模板，并且版本说明提到模板有变化，再重新导入 `obsidian-web-clipper-template.json`。

更新扩展不会修改已经保存在 Obsidian 中的笔记。

## 卸载

1. 打开 `chrome://extensions/`。
2. 找到本扩展并点击 **Remove（移除）**。
3. 删除之前解压的扩展文件夹。

如果你曾经导入过配套模板，也可以在 Obsidian Web Clipper 的模板设置中删除 **WeChat Article**。卸载不会删除已有笔记。

## 常见问题

### 点击后显示黄色 `!`

当前页面可能不是受支持的公众号正文，页面尚未加载完成，或者微信调整了页面结构。可以先刷新页面并等待内容完全显示，再点击一次扩展。

### Obsidian 里仍然只有第一张图片

请确认你先点击了 Helper，并等到扩展图标显示绿色 `OK`，再打开 Web Clipper 检查预览。如果仍然无法完整提取，可以尝试上面的可选 **WeChat Article** 模板。

### 剪藏结果出现水印图或 `1. 1`、`2. 2` 之类的页码

请确认页面整理完成后再打开 Web Clipper。如果预览仍包含这些内容，可以尝试上面的可选 **WeChat Article** 模板，以固定正文提取范围。

### 点击扩展后页面外观发生变化

在贴图或轮播页面中，扩展会暂时隐藏原来的轮播展示层，避免把水印预览图和页码一并保存。刷新页面即可恢复原始显示。

### Chrome 提示这是“开发者模式扩展”

这是因为当前版本通过 GitHub 手动安装，并非来自 Chrome 应用商店。请只从本仓库的正式 Release 下载。

## 隐私与权限

- 扩展只在你点击工具栏按钮后处理当前打开的微信公众号页面；
- 它不会在后台收集、保存或上传页面内容；
- 它不会读取或修改你的 Obsidian 知识库；
- 它不会下载图片，也不会自动调用 Obsidian Web Clipper；
- 浏览器权限保持为临时访问当前页面所需的 `activeTab` 和 `scripting`。

真正保存页面内容的是你单独安装的 Obsidian Web Clipper；它的行为和数据处理规则请参考 Obsidian 的说明。

## 技术资料

- [实现原理、测试与已知边界](docs/technical-details.md)
- [版本记录](CHANGELOG.md)
- [许可证](LICENSE)

欢迎通过 [GitHub Issues](https://github.com/Derekfindshisway/wechat-obsidian-clipper-helper/issues) 报告无法识别的页面类型。为保护隐私，请不要直接提交包含私人内容、登录信息或未公开链接的完整网页文件。
