# WeChat Obsidian Clipper Helper

## 项目定位

这是一个本地 Chrome Manifest V3 辅助插件，用来提高 Obsidian Web Clipper 对微信公众号页面的兼容性。

用户在微信页面上主动点击插件按钮后，插件整理当前页面的元数据和图片 DOM；随后用户再点击 Obsidian Web Clipper 保存。

项目只负责“让页面更容易被剪藏”，不负责：

- 自动调用 Obsidian Web Clipper；
- 下载图片或附件；
- 读写 Obsidian vault；
- 向外部服务发送页面内容；
- 在页面打开时自动运行。

## 当前版本

当前代码版本：`0.4.2`。

版本号的权威来源是 `manifest.json`；README 中的版本说明应与其同步。

## 目录结构

```text
wechat-obsidian-clipper-helper/
├── CLAUDE.md                         # AI 开发与维护说明
├── README.md                         # 用户安装、使用与验收说明
├── CHANGELOG.md                      # 版本更新记录
├── manifest.json                     # Chrome MV3 清单与版本号
├── background.js                     # 工具栏按钮、脚本注入、badge 反馈
├── content-script.js                 # 页面识别、元数据与图片整理的核心逻辑
├── obsidian-web-clipper-template.json# 配套 Web Clipper 模板
├── icons/                            # Chrome 插件图标
├── scripts/generate-icons.js         # 图标生成脚本
└── tests/
    ├── smoke-test.mjs                # 无第三方 JS 依赖的浏览器回归测试
    └── fixtures/
        ├── article-page.html          # 普通公众号图文主路径
        ├── text-page.html             # page_share_text 主路径
        ├── image-page.html            # page_share_img 主路径
        ├── *-warning.html             # 三类页面 warning 分支
        ├── date-*.html                # 日期来源、格式与缺年份边界
        ├── timestamp-*.html           # ct/create_time 正则边界
        ├── article-image-only.html    # 仅图片普通文章
        └── text-emoji.html            # Unicode 码点截断
```

## 运行链路

1. 用户点击 Chrome 工具栏按钮。
2. `background.js` 验证当前页面属于 `https://mp.weixin.qq.com/`。
3. `chrome.scripting.executeScript` 注入 `content-script.js`。
4. `content-script.js`：
   - 识别微信页面类型；
   - 确定 Web Clipper 应读取的正文根节点；
   - 提取并标准化元数据；
   - 整理普通懒加载图片或贴图轮播图片；
   - 贴图成功时隐藏微信原轮播展示层，避免整页提取混入水印图与页码；
   - 显示页面 toast，并把处理结果返回给 background。
5. `background.js` 用 badge 显示成功（绿色 `OK`）、warning（黄色 `!`）或错误状态。
6. 用户手动打开 Obsidian Web Clipper，配套模板读取整理后的 DOM。

## 三类页面

| 类型 | 识别信号 | 正文根节点 | 图片处理 |
|------|----------|------------|----------|
| 普通图文 | 默认分支 | `#js_content` 或 `.rich_media_content` | 读取正文中的 `data-src`、`data-original`、`data-backsrc`、`src` |
| 纯文字分享 | `body.page_share_text` 或 `#js_text_desc` | `#js_text_desc` | 通常无正文图片 |
| 贴图/轮播 | `body.page_share_img`、`.share_media_swiper` 或 `.img_swiper_area` | `#js_image_content` | 读取正文外 `.swiper_item[data-src]`，按轮播顺序插入正文 |

真实问题样本：

- 纯文字页：`https://mp.weixin.qq.com/s/CtH0wMeAnTR5har7CkaOvQ`
- 贴图页：`https://mp.weixin.qq.com/s/SMLmwZ8jUUoqdL-LHnx4QQ`

## Web Clipper 稳定接口

`content-script.js` 会给实际正文添加：

```text
.wechat-obsidian-clipper-content
```

并在页面外生成元数据容器：

```text
#wechat-obsidian-clipper-metadata
├── #wechat-clipper-title
├── #wechat-clipper-author
├── #wechat-clipper-published
└── #wechat-clipper-description
```

元数据容器另有 `data-clipper-status="ok|warning"`。返回值中的 `status` 与 `prepared` 必须保持一致：`prepared === (status === "ok")`。

`obsidian-web-clipper-template.json` 依赖这些 selector。修改 ID、class 或模板字段时，必须同步修改：

- `content-script.js`
- `obsidian-web-clipper-template.json`
- README 中的模板与验收说明
- smoke test 断言

配套模板要求用户先点击 Helper。已经导入 Obsidian Web Clipper 的模板不会随项目文件自动更新。

## 核心行为约束

### 幂等

用户可能连续点击插件。重复执行必须满足：

- 元数据容器只有一个；
- 贴图轮播容器只有一个；
- 同一原始图片只对应一个安全图片节点；
- 不重复追加正文 class；
- 不破坏微信原始轮播数据。

### 图片

- 普通文章继续兼容微信懒加载图片。
- 贴图页优先使用轮播项的 `data-src`，不要只读取当前 `<img src>`；后者通常只有当前和相邻图片，而且可能是水印版本。
- 贴图页成功提取原图后，把原轮播最外层展示容器标记为 `hidden`，供 Web Clipper/Defuddle 排除水印预加载图和轮播页码。
- 隐藏原轮播时不得删除原节点或 `data-src`；页面刷新后应恢复微信原始轮播。
- 生成的安全图片使用 `.wechat-obsidian-clipper-safe-image`。
- 不在插件内 fetch、下载或转存图片。

### 元数据

- 纯文字页没有独立标题时，用第一行正文生成最多 60 个字符的短标题。
- 纯文字页允许更新 `document.title` 和 `og:title`，避免 Web Clipper 把全文作为文件名。
- 作者优先读取 meta，再读取微信页面上的昵称节点。
- 发布时间统一输出为北京时间 `YYYY-MM-DDTHH:mm:ss+08:00`。
- 发布时间按全页来源优先级读取：Unix 秒级 `ct` → script 中的 `create_time` / `publish_time` → 标准 meta → 可见 DOM。
- `ct` 必须通过 2000–2100 年范围校验；可见日期缺少年份且没有更可靠来源时返回空，不猜测年份。
- 元数据 fallback 不应覆盖页面中已经存在且非空的标准值，纯文字标题修正除外。

### 权限与安全

- Manifest 保持最小权限：`activeTab`、`scripting`。
- 不增加常驻 content script、host permissions、网络权限或下载权限，除非用户明确批准功能扩张。
- 只处理当前活动的微信公众号页面。
- 不采集、保存或传输页面内容。

## 开发与验证

静态校验：

```bash
node --check content-script.js
node --check background.js
node --check tests/smoke-test.mjs
node -e "const fs=require('fs'); for (const f of ['manifest.json','obsidian-web-clipper-template.json']) JSON.parse(fs.readFileSync(f,'utf8')); console.log('JSON valid')"
git diff --check
```

页面类型与边界 smoke test：

```bash
node tests/smoke-test.mjs
```

测试通过时应输出：

```text
Smoke tests passed: page types, warning states, date normalization, regex boundaries, emoji truncation, and carousel cleanup.
```

测试使用本机 Google Chrome：

```text
/Applications/Google Chrome.app/Contents/MacOS/Google Chrome
```

当前桌面环境中，Chrome 有时在完成 `--dump-dom` 后不自行退出。测试脚本设置 4 秒 timeout；只有 stdout 去除尾部空白后以 `</html>` 结尾时才接受 `ETIMEDOUT`，之后仍必须通过全部 DOM 断言。不要把任意 Chrome timeout 都视为成功。

## 修改检查清单

修改页面处理逻辑时：

1. 保留普通图文文章原有能力。
2. 检查三类 fixture 是否都需要更新。
3. 至少连续执行两次内容脚本，验证幂等。
4. 运行静态校验和 smoke test。
5. 检查 Web Clipper 模板 selector 是否仍与生成 DOM 一致。
6. 如果用户可见行为变化，更新 README。

准备新版本时：

1. 更新 `manifest.json` 版本号。
2. 同步 README 中的当前版本。
3. 提醒用户在 `chrome://extensions/` 重新加载本地插件。
4. 如果模板变化，提醒用户重新导入或手动更新 Web Clipper 模板。
5. 未经用户要求不要自动 commit 或 push。

## 已知验证边界

- fixture 依据真实微信页面结构建立，但不能替代微信后续 DOM 变化后的真实页面复测。
- 自动测试验证生成 DOM，不直接操作 Obsidian Web Clipper 的扩展弹窗。
- 发布时间的 script 来源虽是当前最高优先级，但仍较脆弱：`\bct\b` 可能命中其他对象的 `.ct`。若微信改变变量或页面出现新的同名时间戳，应重新核对文章级信号并调整提取规则。
- 微信和 Obsidian Web Clipper 任一方更新后，应先用真实示例重新检查 selector，再调整代码。
