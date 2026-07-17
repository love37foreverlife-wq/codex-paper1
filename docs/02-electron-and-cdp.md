# 02｜Electron 与 CDP 入门

## 1. Electron 不是“一个网页进程”

Electron 继承 Chromium 的多进程模型。为理解本项目，只要先认识两类进程：

- **main process**：应用入口，管理窗口、菜单和生命周期；
- **renderer process**：负责绘制某个窗口中的网页界面，使用 DOM、CSS 和 JavaScript。

Codex Desktop 的真实实现细节会更新，但从本项目实际探测到的 `app://` target、DOM 和 Chromium 调试接口可以确认：换肤作用对象是 renderer，不是把 Windows 桌面窗口截图重新绘制一遍。

```mermaid
flowchart TB
  M["Electron main process"] --> W1["BrowserWindow"]
  M --> W2["辅助窗口"]
  W1 --> R1["主 renderer：Codex UI"]
  W2 --> R2["宠物/辅助 renderer"]
  C["CDP 客户端"] --> R1
  C -. "必须拒绝错误 target" .-> R2
```

为什么不能看到 `app://` 就全部注入？因为一个 Electron 应用可能有多个窗口。原仓库曾专门修复“宠物透明窗被皮肤背景遮住”的问题。正确做法是继续检查主界面结构。

## 2. CDP 是什么

Chrome DevTools Protocol 是 Chromium 调试前端与浏览器之间使用的协议。DevTools 的 Elements、Console、Network、Screenshot 等能力，背后都可以由 CDP domain 和 method 表达。

本项目常用的 domain 包括：

| Domain | 用途 |
|---|---|
| `Runtime` | 在 renderer 的 JavaScript 上下文中求值 |
| `Page` | 监听页面加载、reload、截图、注册新文档脚本 |
| `DOM` / `Overlay` | DevTools 元素选择器和高亮 |
| `Input` | 验证或准备截图时发送按键/鼠标事件 |

CDP WebSocket 消息可以简化理解为 JSON-RPC 风格：

```json
{
  "id": 1,
  "method": "Runtime.evaluate",
  "params": {
    "expression": "document.title",
    "returnByValue": true
  }
}
```

浏览器返回同一个 `id` 的结果；没有 `id` 的消息通常是事件，如 `Page.loadEventFired`。

## 3. 调试端口暴露了什么

应用用类似参数启动后：

```text
--remote-debugging-address=127.0.0.1
--remote-debugging-port=9335
```

本机可以访问两个关键 HTTP 端点：

- `/json/version`：当前 browser 调试会话及 browser WebSocket；
- `/json/list`：当前 page targets 及每个 target 的 WebSocket。

示意数据：

```json
{
  "id": "PAGE_TARGET_ID",
  "type": "page",
  "url": "app://codex/...",
  "webSocketDebuggerUrl": "ws://127.0.0.1:9335/devtools/page/PAGE_TARGET_ID"
}
```

项目不能盲信服务返回的 URL。原仓库同时校验：

- 协议必须是 `ws:`；
- host 必须是回环地址；
- 端口必须与预期相同；
- 路径必须符合 `/devtools/page/<id>` 或 `/devtools/browser/<id>`；
- URL 不能带用户名、密码、query 或 fragment；
- path 中的 id 必须与 target id 相等。

这是一种重要习惯：**来自调试接口的结构化数据也要按不可信输入处理。**

## 4. 怎样确认是 Codex 主 renderer

原仓库的筛选分两层。

第一层是 target 元数据：

```text
type === "page"
url startsWith "app://"
WebSocket URL 形状正确
```

第二层是连接后在页面里探测 DOM：

```js
const markers = {
  shell: Boolean(document.querySelector("main.main-surface")),
  sidebar: Boolean(document.querySelector("aside.app-shell-left-panel")),
  composer: Boolean(document.querySelector(".composer-surface-chrome")),
  main: Boolean(document.querySelector('[role="main"]')),
};
```

本地兼容 Demo 采取了更严格的条件：必须同时存在 shell、sidebar 和 composer 才注入。这样会牺牲一点兼容宽容度，但能降低把主题打到辅助窗口上的概率。

注意：这些 class 不是公开稳定 API。Codex 更新后它们可能变化，因此项目必须有 verify、截图和快速修复流程。

## 5. 注入到底发生了什么

最核心的动作是 `Runtime.evaluate`：让目标 renderer 求值一个 JavaScript 表达式。注入 payload 主要完成四件事：

1. 创建或更新一个带固定 id 的 `<style>`；
2. 把壁纸设置为 blob URL 或 CSS 变量；
3. 给根节点和路由容器添加作用域 class；
4. 添加 `pointer-events: none` 的纯装饰 DOM。

伪代码如下：

```js
(() => {
  const style = document.getElementById("skin-style")
    ?? document.head.appendChild(document.createElement("style"));
  style.id = "skin-style";
  style.textContent = cssText;
  document.documentElement.classList.add("skin-enabled");
  document.documentElement.style.setProperty("--skin-art", `url(${artUrl})`);
})();
```

这段伪代码只解释原理。真实项目还需要清理旧实例、验证 shell、管理 object URL、区分首页和任务页、监控 DOM 变化，以及提供 cleanup。

## 6. 为什么一次注入不够

Codex 是单页应用。用户切换任务或 reload 时，React 可能销毁并重建 DOM。一次性插入的 class、route 标记或节点可能消失。

原项目使用两层策略：

- renderer 内部的 `MutationObserver` 在 DOM/主题属性变化后重新执行 `ensure()`；
- 外部 watcher 保持 CDP 连接，发现新 target、reload 或主题文件变化后重新注入。

最新实现还尝试调用：

```text
Page.addScriptToEvaluateOnNewDocument
```

它让一段脚本在新文档建立时尽早执行，从而减少 reload 后先闪回官方样式、随后才变成皮肤的现象。如果目标不支持，watcher 再退回 `Page.loadEventFired` 后注入。

```mermaid
sequenceDiagram
  participant L as Launcher
  participant C as Codex/Chromium
  participant I as Injector
  participant R as Renderer
  L->>C: 用回环 CDP 参数启动
  I->>C: GET /json/version 与 /json/list
  I->>R: WebSocket 连接 target
  I->>R: Runtime.evaluate 探测 DOM
  I->>R: Page.addScriptToEvaluateOnNewDocument
  I->>R: Runtime.evaluate 应用当前主题
  R-->>I: 返回安装与布局结果
  loop watcher
    I->>C: 检查 target / Browser ID / 主题变化
    I->>R: 必要时重新注入或清理
  end
```

## 7. Browser ID 为什么重要

只记端口不够。原 Codex 退出后，另一个进程可能占用同一端口。如果 watcher 只认 `9335`，它可能错误连接到新的浏览器。

原项目从 `/json/version` 的 browser WebSocket 路径提取 Browser ID，并保持一条 browser WebSocket 作为“身份锚点”：

- 原 browser 关闭，锚点断开；
- watcher 立即停止；
- 不会因为端口被复用而自动接入新进程。

这体现了一个普遍安全原则：**端口是位置，不是身份。**

## 8. `remote-allow-origins` 是什么

Chromium 会校验发起 WebSocket 的 Origin。日常 Node watcher 与手动 DevTools 的连接方式不同。本地实践为了让 Chrome 的 `devtools://devtools` 前端连接，显式使用：

```text
--remote-allow-origins=devtools://devtools
```

并在打开 DevTools 前用原始 WebSocket 握手验证服务器确实对精确 Origin 返回 HTTP 101。这里不应该偷懒写成：

```text
--remote-allow-origins=*
```

通配符会放大调试接口的可连接范围，不符合最小权限思路。

## 9. 官方资料怎么读

- 先读 [Electron Process Model](https://www.electronjs.org/docs/latest/tutorial/process-model)，理解 main/renderer；
- 再看 [CDP 总览](https://chromedevtools.github.io/devtools-protocol/)；
- 查 [Runtime.evaluate](https://chromedevtools.github.io/devtools-protocol/tot/Runtime/#method-evaluate)；
- 查 [Page.addScriptToEvaluateOnNewDocument](https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-addScriptToEvaluateOnNewDocument)；
- 最后结合原项目 `injector.mjs` 阅读，不要反过来死背 900 多行代码。
