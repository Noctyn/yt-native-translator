# yt-native-translator

用于 YouTube 网页端评论区的增强翻译用户脚本。直接复用官方评论区原生翻译接口，无需配置第三方 API Key 或自建代理。

架构沿用姊妹项目 [x-native-translator](https://github.com/Noctyn/x-native-translator)（X/Twitter 版）：基于同源 `fetch` 与当前登录会话，内置本地 LRU 缓存、悬停/自动双模式触发及三视图切换。

[![GitHub Repo stars](https://img.shields.io/github/stars/Noctyn/yt-native-translator?style=flat-square)](https://github.com/Noctyn/yt-native-translator) [![GitHub repo size](https://img.shields.io/github/repo-size/Noctyn/yt-native-translator?style=flat-square)](https://github.com/Noctyn/yt-native-translator) [![GitHub last commit](https://img.shields.io/github/last-commit/Noctyn/yt-native-translator?style=flat-square)](https://github.com/Noctyn/yt-native-translator) [![GitHub license](https://img.shields.io/github/license/Noctyn/yt-native-translator?style=flat-square)](https://github.com/Noctyn/yt-native-translator/blob/main/LICENSE) [![GitHub top language](https://img.shields.io/github/languages/top/Noctyn/yt-native-translator?style=flat-square)](https://github.com/Noctyn/yt-native-translator)

---

## 功能特性

- **免配置调用与全站 SPA 兼容**：直接调用 YouTube 网页端自带的评论翻译接口（底层由 Google 翻译提供支持），无需配置任何外部密钥；支持从首页/搜索页 SPA 跳转进入视频页，并兼容直播、Shorts 与社区帖子评论区，非评论页自动休眠。
- **双模式触发与原生接管**：
  - **悬停翻译**：鼠标悬停于评论时触发，延迟可调（`0–1000 ms`）；支持搭配 `Alt` / `Ctrl` / `Shift` 防误触修饰键（选定修饰键后仅按住该键悬停或悬停时按下才触发）。
  - **自动翻译**：基于 `IntersectionObserver` 与视口停留判定，滚动浏览时自动翻译可视区域内的主评论与楼中楼回复（全局切换为「原文」模式时自动暂停后台请求）。
  - **评论区工具栏 & 隐藏原生按钮**：评论标题旁内置轻量工具栏（自动翻译、翻译可视、三视图切换、暂停恢复状态与设置入口）；默认隐藏评论下方的官方「翻译成…」按钮以避免界面重复。
- **视图切换、长文折叠与主题适配**：
  - 译文框顶部提供单条评论独立的「译文 / 双语 / 原文」切换入口与一键复制，常态淡化降噪、悬停或聚焦时清晰浮现；全局默认视图可通过工具栏、设置面板或快捷键统一调整。
  - 内置**柔和卡片**（默认）、**细描边**、**无框**三款外观；直接绑定 YouTube `--yt-spec-*` 原生设计变量，自动跟随页面深浅色模式与系统「减少动态效果」。
  - 自动翻译场景下仅当原文处于折叠态且译文实际超出折叠高度时自动折叠，避免无效「展开」按钮；支持识别视频有效时长内的评论时间戳（如 `1:23`）并点击跳转播放。
- **文本处理策略**：
  - **Emoji 保留与智能分片**：提取评论正文时保留 `<img alt="...">` 系统与频道表情；超过 1200 字的长评论优先按换行、句末标点或空白断点切分并保护 UTF-16 代理对，规避超长文本截断与表情撕裂。
  - **同语言跳过**：基于 Unicode 书写系统（汉字、假名、谚文、西里尔字母等）与停用词表判定语种，与目标语言一致时直接跳过请求。
- **缓存、限流与容错自愈**：
  - **文本级缓存与并发调度**：内置基于文本双哈希的本地 LRU 缓存（跨评论/跨视频复用，上限 1000 条 / 有效期 3 天，支持 `requestIdleCallback` 空闲落盘与 `pagehide` 同步落盘）；请求队列限制最大并发为 2，按距视口中线距离优先调度。
  - **分级熔断与重试**：对 `429` / `401` 执行分级退避与静默重试；遇到 `400` / `404` / `405` 时先切换兜底 `clientVersion` 与兼容上下文自动重试一次；连续 3 条请求失败后暂停 2 分钟，并在工具栏与译文框展示暂停状态，点击工具栏恢复或任意「重试」即可立即解除。

---

## 界面预览

| 柔和卡片（默认） | 细描边 | 无框 |
| :---: | :---: | :---: |
| ![柔和卡片](assets/style-soft.png) | ![细描边](assets/style-outline.png) | ![无框](assets/style-plain.png) |

---

## 安装与配置

### 安装

请先在浏览器中安装用户脚本管理器：[Tampermonkey](https://www.tampermonkey.net/)（推荐）或 [Violentmonkey](https://violentmonkey.github.io/)，随后通过以下任一渠道安装：

- [Greasy Fork 安装地址](https://greasyfork.org/zh-CN/scripts/602312)（推荐）
- [GitHub Raw 直链安装](https://raw.githubusercontent.com/Noctyn/yt-native-translator/main/yt-native-translator.user.js)

> **权限与安全说明**：脚本仅申请 5 项基础 `GM_*` 权限（存储读写、样式注入、菜单注册、跨标签页同步）。所有网络请求均通过 `www.youtube.com` 同源 `fetch` 发起，无需声明 `@connect` 跨域权限，不向任何第三方发送数据。样式优先使用 `GM_addStyle` 或构造样式表（`adoptedStyleSheets`）注入，兼容 YouTube 的 CSP 策略。

### 配置入口与快捷键

可通过评论区标题旁的工具栏图标、脚本管理器扩展菜单中的「YouTube 评论翻译设置」打开配置面板，或使用以下快捷键（macOS 下将 `Alt` 替换为 `⌥ Option`）：

- `Alt + Shift + S`：打开 / 关闭设置面板
- `Alt + Shift + T`：切换全局显示模式（双语对照 / 仅译文 / 原文）
- `Alt + Shift + A`：立即翻译当前可视区域内的评论
- `Alt + Shift + P`：开启 / 关闭滚动自动翻译
- `Alt + Shift + C`：清空本地译文缓存

---

## 性能优化

评论区是 YouTube 页面中 DOM 变更最频繁的区域之一，脚本针对渲染与调度开销做了以下优化：

- **单例增量 `IntersectionObserver`**：仅在初始化、SPA 路由跳转或开关变更时重建观察器；新增评论仅增量扫描新增节点与容器子树，评论进入已处理状态后立即 `unobserve`，避免长评论区来回滚动的重复回调。
- **按目标节点过滤的变更监听**：`MutationObserver` 先按 `MutationRecord.target` 判断是否属于评论区，直接忽略播放器、直播聊天室、推荐流等高频无关变动，每批次最多执行一次轻量刷新。
- **零重排调度与排版指标缓存**：评论入队时记录一次距视口中线的距离，`pump` 出队不读布局；每页仅对首个评论正文采样一次字体排版指标，文本提取单次遍历节点避免 `cloneNode`，折叠检查放到 `requestAnimationFrame` 批量执行，避免 $O(n^2)$ 强制同步布局（Reflow）。
- **失败态标记隔离**：同一评论在相同目标语言下请求失败后将被标记，不再被滚动观察器反复触发重试，防止 `429` 限流时形成请求风暴。
- **空闲防抖落盘**：采用脏标记 + `15s` 防抖 + `requestIdleCallback` 空闲落盘，并在 `pagehide` / 页面隐藏时同步写入，避免写入存储打断滚动帧。
- **配置写入去重**：仅在用户主动切换显示模式时写入一次配置，挂载单条译文框时不触发存储操作。

仓库内置性能基准探针 `probe/perf.mjs`，用于在真实视频播放页模拟滚动评论区，采集长任务（Long Tasks）、掉帧率、观察器重建次数、布局读取与 CPU 采样热点：

```bash
node probe/perf.mjs dQw4w9WgXcQ --tag=after --scenario=auto-bilingual
node probe/perf.mjs dQw4w9WgXcQ --tag=before --script=probe/perf/before.user.js --scenario=auto-bilingual
```

支持场景：`baseline`、`auto-bilingual`、`auto-translation`、`visible-all`、`auto-long`、`baseline-long`。测试结果输出至 `probe/perf/<tag>-<scenario>.json` 并在终端打印摘要。

---

## 接口协议逆向说明

以下接口协议与边界结论均经 `cURL` 与 `patchright` 实测复核。

### 请求格式

接口复用当前域下 Cookie 鉴权，无需额外构造 `Authorization` 或 `SAPISIDHASH` 请求头：

```http
POST [https://www.youtube.com/youtubei/v1/comment/perform_comment_action?prettyPrint=false](https://www.youtube.com/youtubei/v1/comment/perform_comment_action?prettyPrint=false)
Content-Type: application/json

{
  "context": {
    "client": {
      "hl": "zh-CN",
      "gl": "US",
      "clientName": "WEB",
      "clientVersion": "2.20261023.01.00",
      "visitorData": "..."
    },
    "user": { "lockedSafetyMode": false },
    "request": { "useSsl": true, "consistencyTokenJars": [] }
  },
  "actions": [ "<base64url protobuf>" ]
}
```

### Action Token 结构（Protobuf）

`actions[0]` 为 Base64URL 编码的 Protobuf 消息，可直接由客户端构造而无需依赖抓包：

```text
f1  varint  22                 # 动作类型：22 代表翻译评论（0 / 1 / 3 均返回 400）
f31 message
    f2 bytes   commentId       # 评论 ID，例如 Ugw1tpIYg_PAwdPneep4AaABAg
    f3 message { f1 { f1 string 原文 } }
    f4 bytes   targetLanguage  # 目标语言代码：zh-CN / zh-TW / en / ja / ko / ru ...
    f5 varint  0
```

译文提取路径：`frameworkUpdates.entityBatchUpdate.mutations[].payload.commentEntityPayload.translatedContent.content`。

虽然网页端首屏评论响应的 `commentEntityPayload` 中通常带有 `isTranslationAvailable: true` 及预生成的 `translateData.translateComment`（内含上述 token），但本脚本不依赖该下发字段，而是直接提取 DOM 中的 `commentId`、评论原文与目标语言动态编码生成 token，从而不受首屏服务端下发状态限制。

其中 `commentId` 解析自评论时间戳链接 `span#published-time-text a[href*="&lc="]`。由于服务端**不校验** `commentId` 与评论正文的对应关系，当 DOM 解析失败时，脚本将自动退化为使用正文文本哈希作为占位 ID。

### 接口边界表现

| 测试条件 | 服务端响应结果 |
| :--- | :--- |
| 省略 `commentId` 或省略评论原文 | `400`（`invalid argument`） |
| 传入伪造的 `commentId` | `200`，正常返回译文 |
| 目标语言代码非法（如 `xx`） | `200`，但译文为空字符串（脚本按失败处理） |
| 目标语言字段留空 | `200`，回退按 `context.client.hl` 语种翻译 |
| 省略或留空 `context.client.clientVersion` | `404`（`Requested entity was not found`；脚本优先读 `ytcfg` 并内置兜底常量） |
| 省略 `context.client.clientName` | `400`（`invalid value`） |
| `clientName` 非 `WEB`（如 `WEB_MUSIC`） | `404` |
| `visitorData` 字段留空 | `200`，正常返回译文（脚本容错自愈机制依赖该特性） |
| 文本长度约 1300 字以内 | 完整返回译文 |
| 文本长度约 8000 字 | 译文出现分段丢字（故脚本设定按 1200 字分片） |
| `actions` 数组传入多个 token | 仅执行并返回第一条结果（不支持单请求批量） |
| 连续并发/串行连发 14 次请求 | 全部返回 `200`，未触发限流拦截 |

---

## 验证与回归探针（`probe/`）

`probe/` 目录包含用于复现接口契约与执行端到端回归测试的自动化脚本，运行需本机安装 `curl` 与 Node.js（执行 `npm i` 安装 `patchright`，可复用本地缓存的 Chromium）。

运行前需将会话 Cookie 写入 `probe/cookies.txt`（该文件及所有抓包产物均已配置在 `.gitignore` 中，不会被提交）：

```bash
node probe/capture3.mjs dQw4w9WgXcQ   # 打开视频页点击原生翻译按钮，抓取完整请求与响应报文
node probe/translate2.mjs             # 使用 cURL 复现 perform_comment_action 接口调用
node probe/limits.mjs                 # 测试语种、文本长度与请求字段边界矩阵
node probe/burst.mjs                  # 连续请求限流阈值测试
node probe/verify.mjs                 # 注入用户脚本执行端到端功能与视觉回归验证
node probe/interact.mjs               # 验证快捷键、错误态重试、缓存清理与 SPA 导航重置
node probe/longtest.mjs               # 验证超长评论分片请求与拼接完整性
node probe/themetest.mjs              # 验证深色 / 浅色主题自适应分支
node probe/perf.mjs                   # 滚动评论区性能探针（统计长任务、掉帧、观察器与布局读取）
node probe/repro-jp.mjs [vid]         # 日语视频端到端回归测试（捕获请求、译文与错误态）
node probe/self-heal.mjs              # 模拟上下文被拒，验证兼容上下文自愈逻辑
node probe/endpoint-fails.mjs         # 模拟接口 404，验证连续三次失败熔断与手动重试恢复
node probe/ui-check.mjs               # 检查无悬浮球、原生按钮隐藏、单条视图切换与快捷键
node probe/error-ui.mjs               # 验证「原文」视图下错误提示与重试按钮的可见性
node probe/inspect-native.mjs         # 提取网页原生「翻译成…」按钮的 DOM 结构
node probe/decode-action.mjs          # 解码 perform_comment_action 的 Protobuf 载荷
```

> **开发注意**：`patchright` 的 `addInitScript` 仅在页面实例的**首次**导航时生效，因此 `verify.mjs` 在每个测试步骤中均会创建新页面实例，而非在同一页面内重复调用 `goto`。

---

## 开发与构建

脚本源码拆分维护在 `src/` 目录（含 `styles.css` 与各功能 ES 模块），发布产物 `yt-native-translator.user.js` 由零依赖 Node 脚本拼装生成，保持未压缩、可读的单文件格式以兼容 Greasy Fork 与 GitHub Raw 直链：

```bash
npm run build        # 从 src/ 拼装生成 yt-native-translator.user.js 并校验语法
npm run build:check  # 校验产物是否与 src/ 同步（CI / 提交前检查）
npm test             # 运行 test/unit.test.mjs 单元测试（语言判定、分片、缓存等）
```

---

## 许可证

[MIT](LICENSE)
