# codex paper1

> 面向小白的 Codex Desktop 本地换肤工程剖析：从 Electron、CDP、DOM/CSS 注入，到安全回滚与真实排错。

本仓库不是换肤安装包，也不会修改 Codex。它是一份独立的中文学习笔记，研究对象是开源项目 [Fei-Away/Codex-Dream-Skin](https://github.com/Fei-Away/Codex-Dream-Skin)。目标不是教你“复制几条命令”，而是让你理解作者为什么会选择这种方案、每层代码解决什么问题，以及一个能演示的原型如何逐渐变成可靠工具。

研究基线：原仓库 `main` 分支提交 [`5fd8af5`](https://github.com/Fei-Away/Codex-Dream-Skin/commit/5fd8af532efbaa87d2d0092297fd2d45cd56574e)，读取日期为 2026-07-17。项目会继续变化，本文中的文件链接固定到该提交，避免以后代码变动导致讲解对不上。

## 一句话看懂

Codex Desktop 的界面运行在 Electron 的 Chromium renderer 中，所以界面本质上仍然是 DOM、CSS 和 JavaScript。这个项目没有拆包修改 `app.asar`，而是：

1. 用受限参数启动官方 Codex，开启仅供本机访问的 Chrome DevTools Protocol（CDP）端口；
2. 从 CDP target 列表中筛选真正的 `app://` Codex 主界面；
3. 通过 `Runtime.evaluate` 把 CSS、壁纸数据和少量装饰 DOM 注入正在运行的 renderer；
4. 用 watcher 处理页面跳转、reload 和主题热更新；
5. 用 verify、状态记录和 restore 保证可检查、可回滚。

可以把它想象成：**不拆房子，只通过调试门临时更换墙纸、灯光和软装；原来的门、按钮和家具仍然能用。**

```mermaid
flowchart LR
  A["PowerShell 启动器"] --> B["官方 Store Codex"]
  A --> C["127.0.0.1 上的 CDP"]
  D["Node 注入器"] --> C
  E["CSS + theme.json + 壁纸"] --> D
  C --> F["app:// renderer"]
  F --> G["原生 DOM 控件继续可点击"]
  D --> H["验证 / watcher / restore"]
```

## 最值得学的不是“换颜色”

真正有含金量的部分包括：

- 从产品限制反推技术方案，而不是一上来就改官方文件；
- 如何确认连接的是正确进程、正确端口和正确 renderer；
- 如何让装饰层不挡住真实按钮；
- 如何应对 React 路由变化、DOM 重建和 Codex 自动更新；
- 如何避免把中文 `config.toml` 写坏；
- 如何识别 PID 复用、端口复用、路径穿越和 junction；
- 如何设计“失败即回滚”的启动流程；
- 如何把视觉效果变成可以自动验证的工程指标。

## 阅读路线

| 顺序 | 文档 | 读完能回答什么 |
|---:|---|---|
| 1 | [想法从哪里来](docs/01-idea-and-product-thinking.md) | 为什么 Electron 应用能换肤？为什么选择 CDP？ |
| 2 | [Electron 与 CDP 入门](docs/02-electron-and-cdp.md) | main、renderer、target、WebSocket 和 `Runtime.evaluate` 是什么？ |
| 3 | [Windows 运行链路](docs/03-windows-runtime-walkthrough.md) | install、start、injector、verify、restore 如何串起来？ |
| 4 | [DOM 与 CSS 设计](docs/04-renderer-css-dom.md) | 背景图为什么会被遮住？怎样保留原生交互和语义色？ |
| 5 | [安全与可靠性](docs/05-security-and-reliability.md) | 仅绑定回环地址为什么还不等于绝对安全？ |
| 6 | [初音主题排错案例](docs/06-miku-case-study.md) | 我们遇到的路径、背景、Chrome 弹窗、图标问题说明了什么？ |
| 7 | [小白学习路线](docs/07-beginner-roadmap.md) | 应该按什么顺序补基础、做练习？ |
| 8 | [源码阅读地图](docs/08-source-reading-map.md) | 第一次看原仓库应该先打开哪些文件？ |
| 附录 | [术语表](docs/glossary.md) | 碰到陌生缩写时快速查询 |

## 安全小实验

[`examples/mini-skin-lab`](examples/mini-skin-lab/) 是一个完全独立的静态网页实验，不连接 Codex、不开放调试端口，也不需要安装依赖。双击其中的 `index.html`，就能观察：

- 给根节点增加作用域 class 后，整套主题如何生效；
- `MutationObserver` 如何在“路由内容”被替换后重新标记元素；
- 为什么装饰层必须设置 `pointer-events: none`；
- 为什么新增绿、删除红等语义色应该独立于主题主色。

## 项目演进：从 Demo 到工程

根据公开提交历史，原仓库在 2026-07-15 首次公开，初版已经包含 macOS、Windows、注入器、CSS、安装与恢复脚本。随后两天出现了两个非常典型的工程阶段：

1. **先证明可行**：CDP 能找到 renderer，CSS/DOM 能进入界面，原生控件仍可使用。
2. **再补可靠性**：Windows 提交 `d80a3bc` 大幅增加配置事务、进程身份、端口校验、状态文件和自动测试。
3. **最后产品化**：提交 `0437e18` 增加自适应整窗壁纸、主题元数据、图片分析、主题仓库、托盘和更多回归测试。

这条路线很值得初学者模仿：**先做最小闭环，再围绕真实故障补边界，最后才扩展体验。**

## 事实、推断与原创边界

文中使用三种标签：

- **代码事实**：可以在固定提交的源文件或提交记录中直接验证；
- **工程推断**：根据代码结构和演进顺序推断设计动机，不代表作者接受过采访或亲口确认；
- **本地案例**：来自一次 Windows Codex 初音主题兼容实践，不是原仓库的官方实现。

本仓库不复制原项目的壁纸、截图或大段源码，只做原创解释、少量必要伪代码和安全实验。原项目的许可与素材权利以其仓库说明为准。

## 重要提醒

- CDP 是强大的调试接口。绑定 `127.0.0.1` 能阻止局域网直接访问，但同一 Windows 用户下的不可信本机程序仍可能尝试连接。
- 不要为了“永久换肤”去替换 `WindowsApps`、`app.asar` 或签名文件。
- 不要把带有侧栏、文字、输入框的效果预览图当成纯壁纸导入。
- 不要上传 API Key、`auth.json`、用户对话、运行日志或带隐私的实机截图。
- 公开使用人物、动漫 IP 或真人素材前，应自行确认版权、肖像和商标权利。

## 参考资料

- [原项目：Fei-Away/Codex-Dream-Skin](https://github.com/Fei-Away/Codex-Dream-Skin)
- [Electron 官方进程模型](https://www.electronjs.org/docs/latest/tutorial/process-model)
- [Chrome DevTools Protocol](https://chromedevtools.github.io/devtools-protocol/)
- [CDP Runtime domain](https://chromedevtools.github.io/devtools-protocol/tot/Runtime/)
- [CDP Page domain](https://chromedevtools.github.io/devtools-protocol/tot/Page/)
- [Microsoft Appx PowerShell 模块](https://learn.microsoft.com/powershell/module/appx/)
- [Chrome 官方：远程调试开关的安全变化](https://developer.chrome.com/blog/remote-debugging-port?hl=zh-CN)

## 许可与声明

本学习仓库采用 [MIT License](LICENSE)。详见 [NOTICE](NOTICE.md)。

本项目不是 OpenAI、Codex、Electron、Google Chrome 或原项目作者的官方产品，也不代表相关主体背书。
