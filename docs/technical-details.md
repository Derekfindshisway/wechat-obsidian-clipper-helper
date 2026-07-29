# 技术细节与开发验证

这份文档面向希望了解实现原理、调试页面兼容性或参与维护的技术用户。普通使用者只需要阅读项目首页的安装与使用说明。

## 运行链路

1. 用户点击 Chrome 工具栏按钮。
2. `background.js` 确认当前页面位于 `https://mp.weixin.qq.com/`。
3. 扩展通过 `chrome.scripting.executeScript` 注入 `content-script.js`。
4. 内容脚本识别页面类型，整理正文、图片和元数据。
5. 扩展以绿色 `OK`、黄色 `!` 或错误状态反馈处理结果。
6. 用户手动打开 Obsidian Web Clipper，配套模板读取整理后的页面。

扩展不会自动调用 Web Clipper、下载附件、读写 Obsidian vault 或向外部服务发送页面内容。

## 支持的页面类型

| 类型 | 识别信号 | 正文根节点 | 图片处理 |
|---|---|---|---|
| 普通图文 | 默认分支 | `#js_content` 或 `.rich_media_content` | 读取正文中的懒加载图片地址 |
| 纯文字分享 | `body.page_share_text` 或 `#js_text_desc` | `#js_text_desc` | 生成适合文件名的短标题 |
| 贴图或轮播 | `body.page_share_img`、`.share_media_swiper` 或 `.img_swiper_area` | `#js_image_content` | 读取轮播项的原图地址并按顺序插入正文 |

## 提供给 Web Clipper 的稳定接口

内容脚本会给实际正文添加：

```text
.wechat-obsidian-clipper-content
```

并在页面中生成元数据容器：

```text
#wechat-obsidian-clipper-metadata
├── #wechat-clipper-title
├── #wechat-clipper-author
├── #wechat-clipper-published
└── #wechat-clipper-description
```

元数据容器使用 `data-clipper-status="ok|warning"` 表示页面是否已经准备好。`obsidian-web-clipper-template.json` 依赖这些 ID 和 class；修改接口时必须同步更新内容脚本、模板和自动测试。

## 关键行为

### 图片

- 普通图文依次尝试 `data-src`、`data-original`、`data-backsrc` 和 `src`。
- 贴图页读取 `.swiper_item[data-src]`，避免只得到当前图片和相邻预览图。
- 整理后的图片使用普通 `<figure><img></figure>` 节点，并标记为 `.wechat-obsidian-clipper-safe-image`。
- 成功整理贴图轮播后，原轮播展示层会被隐藏，避免 Web Clipper 收入水印预览图和轮播页码；原节点和 `data-src` 不会被删除。
- 扩展本身不 fetch、下载或转存图片。

### 元数据

- 纯文字分享没有独立标题时，使用正文第一行生成最多 60 个 Unicode 码点的标题。
- 描述最多保留 180 个 Unicode 码点。
- 发布时间统一为北京时间 `YYYY-MM-DDTHH:mm:ss+08:00`。
- 时间来源依次为有效 Unix 秒级 `ct`、script 中的 `create_time` / `publish_time`、标准 meta 和可见日期。
- 可见日期缺少年份且没有更可靠来源时留空，不根据当前年份猜测。
- 除纯文字标题修正外，不覆盖页面中已经存在且非空的标准元数据。

### 幂等

内容脚本可以重复执行。多次点击不得重复生成元数据容器、轮播正文或安全图片，也不得删除微信原始轮播数据。

## 权限和数据流

Manifest V3 清单只申请：

- `activeTab`：用户点击扩展后，临时访问当前标签页；
- `scripting`：把整理脚本注入当前页面。

项目没有常驻 content script、host permissions、下载权限或网络请求。增加权限或数据流属于用户可见的功能变化，需要同步更新 README、测试和版本说明。

## 本地验证

需要 Node.js 和桌面版 Google Chrome。测试脚本会依次检查：

1. `CHROME_PATH` 环境变量；
2. 当前操作系统上的常见 Chrome 安装位置。

如果 Chrome 安装在其他位置，可以显式指定：

```bash
CHROME_PATH="/path/to/Google Chrome" node tests/smoke-test.mjs
```

静态检查：

```bash
node --check content-script.js
node --check background.js
node --check tests/smoke-test.mjs
node -e "const fs=require('fs'); for (const f of ['manifest.json','obsidian-web-clipper-template.json']) JSON.parse(fs.readFileSync(f,'utf8')); console.log('JSON valid')"
git diff --check
```

浏览器 smoke test：

```bash
node tests/smoke-test.mjs
```

测试覆盖三类页面、warning 分支、时间来源与格式、正则边界、emoji 截断、轮播清理、重复执行和 badge 状态。fixtures 使用合成内容，不应放入真实账号、品牌、私人文章或未公开 URL。

## 手工检查

自动测试验证生成后的 DOM，但不会操作 Obsidian Web Clipper 的扩展弹窗。准备发布时仍需用自己有权访问的公众号页面完成一次真实流程：

1. 加载待发布的解压文件夹；
2. 分别检查普通图文、纯文字分享和贴图或轮播页面；
3. 确认绿色 `OK` 与黄色 `!` 的提示符合实际状态；
4. 使用 **WeChat Article** 模板保存；
5. 检查标题、作者、时间、正文、图片顺序和原始链接。

调试生成结果时，可以在页面 DevTools Console 中检查：

```js
({
  title: document.querySelector("#wechat-clipper-title")?.textContent,
  author: document.querySelector("#wechat-clipper-author")?.textContent,
  published: document.querySelector("#wechat-clipper-published")?.textContent,
  pageType: document.documentElement.dataset.wechatClipperPageType,
  status: document.querySelector("#wechat-obsidian-clipper-metadata")?.dataset.clipperStatus
})
```

## 已知边界

- fixtures 只能模拟已经观察到的微信页面结构，不能保证兼容微信未来的 DOM 调整。
- 自动测试不直接验证 Obsidian Web Clipper 的弹窗和写入过程。
- 微信或 Obsidian Web Clipper 更新后，应先用真实页面重新核对，再修改选择器。
- 当前正式分发方式是 GitHub Release 中的解压安装包，不是 Chrome 应用商店。
