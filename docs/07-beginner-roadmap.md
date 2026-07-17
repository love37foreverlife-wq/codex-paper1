# 07｜小白学习路线：从会看懂到能做安全原型

不建议一上来阅读 900 多行 `injector.mjs`。更有效的方法是按依赖关系补知识，每一步都做一个看得见的小实验。

## 总路线

```mermaid
flowchart LR
  A["HTML / CSS"] --> B["DOM / JavaScript"]
  B --> C["Electron 进程模型"]
  C --> D["HTTP / WebSocket / CDP"]
  D --> E["PowerShell 进程编排"]
  E --> F["安全状态与回滚"]
  F --> G["真实应用适配与测试"]
```

## 第 1 阶段：先能看懂一张网页

### 要学什么

- HTML 元素、class、id、attribute；
- CSS selector、层叠、继承、specificity；
- box model、position、z-index、overflow；
- background、gradient、opacity、mask；
- `pointer-events`；
- CSS variable；
- DevTools Elements 与 Computed 面板。

### 达标练习

打开 [mini-skin-lab](../examples/mini-skin-lab/)：

1. 把 `--lab-accent` 从青绿色换成紫色；
2. 暂时删除装饰层的 `pointer-events: none`，观察为什么按钮可能无法点击；
3. 把主表面背景改成完全不透明，观察底层壁纸消失；
4. 恢复代码。

### 你应该能回答

- 为什么元素存在却看不见？
- 为什么 `z-index: 9999` 有时仍然无效？
- 为什么全局 `!important` 会破坏组件状态？

## 第 2 阶段：理解 DOM 与运行时注入

### 要学什么

- `document.querySelector()`；
- `classList` 与 `style.setProperty()`；
- 创建/删除 `<style>` 和普通节点；
- `MutationObserver`；
- `getComputedStyle()`；
- `getBoundingClientRect()`；
- `document.elementFromPoint()`；
- 幂等函数与 cleanup。

### 达标练习

在 mini lab 中：

1. 找到 `applySkin()`；
2. 连续点击应用皮肤十次，确认页面不会产生十个 style；
3. 点击“切换模拟路由”，确认 observer 会重新标记新内容；
4. 点击“恢复”，确认根 class、style、decorator 和 observer 都被清理。

### 一个好问题

如果 React 删除了你加 class 的节点，怎样恢复？如果整个 document reload，renderer 内的 observer 还在吗？这两个问题分别对应 renderer observer 与外部 watcher。

## 第 3 阶段：理解 Electron

### 要学什么

- main process 与 renderer process；
- BrowserWindow 与 webContents；
- preload/context isolation 的基本目的；
- 为什么一个应用会有多个 renderer；
- 为什么不能把所有 `app://` target 都当主窗口。

### 阅读

[Electron 官方 Process Model](https://www.electronjs.org/docs/latest/tutorial/process-model)。先只读 main、renderer 和 preload 三节。

### 达标描述

不用术语堆砌，用自己的话解释：

> 换肤工具连接的是负责画界面的 renderer，不是去改 Electron main process 的源代码，也不是把整个 Windows 窗口重新画一遍。

## 第 4 阶段：理解 CDP

### 要学什么

- HTTP endpoint 与 WebSocket 的区别；
- `/json/version`、`/json/list`；
- target；
- `{id, method, params}`；
- `Runtime.evaluate`；
- `Page.loadEventFired`；
- `Page.addScriptToEvaluateOnNewDocument`；
- request timeout 与事件监听。

### 安全练习

不要先连接真实 Codex。可以：

1. 阅读 CDP 官方 viewer；
2. 手写一条 JSON request 和对应 response；
3. 根据本仓库的序列图复述启动过程；
4. 解释为什么 WebSocket URL 必须再次验证 host、port、path 和 id。

### 达标问题

- 端口为什么不是身份？
- `Runtime.evaluate` 为什么既强大又敏感？
- `Page.addScriptToEvaluateOnNewDocument` 与 load 后注入有什么差异？

## 第 5 阶段：PowerShell 与 Windows 编排

### 要学什么

- `$PSScriptRoot` 与 `Join-Path`；
- `-LiteralPath`；
- `Start-Process`；
- `Get-CimInstance Win32_Process`；
- `Get-NetTCPConnection`；
- `Get-AppxPackage`；
- try/catch/finally；
- mutex；
- JSON state；
- Windows 参数引用。

### 达标练习

只做无破坏性的查询：

```powershell
Get-AppxPackage -Name 'OpenAI.Codex' |
  Select-Object Name, Version, PackageFullName, PackageFamilyName, SignatureKind
```

然后解释为什么脚本应动态读取这些字段，而不是写死 `WindowsApps` 版本目录。

### 重点习惯

- 文件路径默认可能有空格和中文；
- 操作系统返回的 PID、路径和端口都要重新核验；
- 不要为了省事拼接一长串未转义命令；
- 不要默认 force kill；
- 不要在没有用户授权时关闭可能含未保存输入的应用。

## 第 6 阶段：可靠性与安全

### 要学什么

- fail open 与 fail closed；
- TOCTOU（检查后使用之间状态变化）；
- 原子写入；
- PID 复用；
- path traversal、symlink、junction；
- 输入大小/尺寸限制；
- 最小权限与最小暴露面；
- 日志隐私。

### 达标练习

为下面每个故障写出“检测—处理—保留证据”：

1. 默认端口已被未知程序占用；
2. state 记录的 PID 现在是另一个程序；
3. 主题图片扩展名是 PNG，但文件为空；
4. 主题目录中的图片通过 junction 指向外部；
5. Codex 更新后旧版本进程仍在运行；
6. verify 失败，但本次已经重启过 Codex。

## 第 7 阶段：测试视觉工具

### 静态测试

- PowerShell/JavaScript 语法；
- launcher 必须含回环参数；
- 不允许 wildcard Origin；
- CSS 不允许全局白字；
- 必须存在 diff 新增/删除 token；
- payload 占位符必须全部替换。

### renderer 单元测试

构造模拟 DOM，检查：

- 主 shell 正常注入；
- 辅助窗口拒绝/清理；
- 重复注入不重复节点；
- cleanup 完整；
- observer 在 DOM 替换后恢复 class；
- early payload generation 不应用旧主题。

### 实机测试

- 首页与任务页；
- 浅色与深色；
- 1280×820 与窄窗口；
- sidebar、composer、项目选择器、菜单；
- diff、代码块、error/warning；
- reload；
- restore/reapply；
- Codex 更新后的包发现；
- 截图人工复核。

## 一个四周学习安排

| 周 | 内容 | 成果 |
|---|---|---|
| 第 1 周 | HTML/CSS/DOM/DevTools | 能解释遮挡、层叠和点击命中 |
| 第 2 周 | JavaScript observer/cleanup + mini lab | 能写幂等主题安装函数 |
| 第 3 周 | Electron/CDP/WebSocket | 能画出 target 发现与注入时序图 |
| 第 4 周 | PowerShell、安全、测试 | 能读懂 start/restore 主链路并设计失败回滚 |

## 推荐的个人练习项目顺序

1. 给静态 HTML 加可恢复主题；
2. 给自己写的 Electron Hello World 加主题；
3. 为自己的 Electron 应用增加正式主题 API；
4. 写一个只连接测试应用的 CDP inspector；
5. 最后才阅读和实验第三方应用的外部注入，并严格遵守许可、安全和可逆边界。

## 读源码的笔记模板

每看一个函数，记录五件事：

```text
输入是什么？
它相信了什么？
它验证了什么？
它改变了什么状态？
失败时怎样恢复？
```

这样你会从“逐行翻译代码”进步到“理解系统设计”。
