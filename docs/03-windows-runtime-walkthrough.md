# 03｜Windows 运行链路逐层拆解

本文基于原仓库固定提交 [`5fd8af5`](https://github.com/Fei-Away/Codex-Dream-Skin/tree/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows)。

## 1. 先看目录，不要先钻进 900 行文件

```text
windows/
├─ assets/
│  ├─ dream-skin.css          视觉规则
│  ├─ renderer-inject.js      renderer 内的安装、观察、清理
│  ├─ theme.json              主题契约
│  └─ dream-reference.jpg     纯背景资源
├─ scripts/
│  ├─ install-dream-skin.ps1  安装状态目录、主题与快捷方式
│  ├─ start-dream-skin.ps1    启动、身份检查、watcher、验证
│  ├─ injector.mjs            CDP 客户端与守护循环
│  ├─ verify-dream-skin.ps1   实机验证入口
│  ├─ restore-dream-skin.ps1  清理、关闭 CDP、恢复配置
│  ├─ common-windows.ps1      Appx、端口、状态、进程公共函数
│  ├─ config-utf8.ps1         TOML/UTF-8 安全事务
│  ├─ theme-windows.ps1       主题仓库、导入、切换、暂停
│  └─ tray-dream-skin.ps1     系统托盘控制
├─ tests/                     静态与回归测试
└─ references/               QA 与运行说明
```

把它分成五层更容易理解：

| 层 | 负责什么 | 代表文件 |
|---|---|---|
| 平台编排层 | 启动/关闭进程、端口、快捷方式 | PowerShell scripts |
| 通信层 | HTTP + WebSocket + CDP command | `injector.mjs` |
| renderer 层 | DOM 标记、style、observer、cleanup | `renderer-inject.js` |
| 视觉层 | 颜色、玻璃、壁纸、响应式、语义状态 | `dream-skin.css` |
| 可靠性层 | 状态、验证、备份、测试、回滚 | common/config/tests |

## 2. Install：不是修改 Codex，而是准备外部运行环境

[`install-dream-skin.ps1`](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/install-dream-skin.ps1) 的关键步骤：

1. 获取互斥锁，避免 install/start/restore/verify 同时运行；
2. 校验端口范围；
3. 校验 Node runtime；
4. 通过 `Get-AppxPackage OpenAI.Codex` 找到已注册的 Store 包；
5. 确认正在运行的 Codex 已关闭，避免配置事务期间变化；
6. 初始化 `%LOCALAPPDATA%\CodexDreamSkin`；
7. 初始化 active theme、saved themes 与 images；
8. 备份并有限度处理外观配置；
9. 创建启动、恢复和托盘快捷方式。

重要的是它没有把 CSS 写进 Codex 安装目录。安装的是“外部主题工具自己的状态”，不是替换官方应用。

### 为什么动态查询 Appx

Store 更新后的安装路径通常带新版本号。如果把下面这种路径写死：

```text
C:\Program Files\WindowsApps\OpenAI.Codex_某个版本\...
```

下一次更新就会失效。公共函数会检查：

- 包名必须是 `OpenAI.Codex`；
- `SignatureKind` 必须是 `Store`；
- 不能是 development mode；
- `app\ChatGPT.exe` 必须存在；
- 状态里记录的 full name、family name、root 与 exe 要能重新对应当前注册包。

这叫“按身份发现”，不是“按猜测路径启动”。

## 3. Start：整个项目最关键的事务

[`start-dream-skin.ps1`](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/start-dream-skin.ps1) 可以拆成九个阶段。

### 3.1 获取互斥锁

同一个 Windows 用户只能同时执行一项皮肤操作。这避免两次双击同时抢端口、写 state 或关闭进程。

### 3.2 读取并验证旧状态

状态文件不是“看到 PID 就 kill”。代码会核对：

- PID 是否仍存在；
- executable 是否真的是 `node.exe`；
- Node 路径是否与记录一致；
- command line 是否包含正确的 injector、`--watch`、port 和 Browser ID；
- 进程启动时间是否一致。

因为 PID 会被系统复用。如果只凭数字结束进程，可能误杀完全无关的软件。

### 3.3 判断现有 Codex 是否已经有可信 CDP

代码同时检查：

- 监听地址是否只有回环；
- 监听 PID 的 executable 是否正是已验证的 Store Codex；
- `/json/version` 的 WebSocket URL 是否合规；
- `/json/list` 是否存在 `app://` page target。

### 3.4 获得重启授权

普通 Codex 已打开但没有 CDP 时，必须重启一次。快捷方式会弹出确认；CLI 调用必须显式传 `-RestartExisting`。这不是技术细节，而是保护未发送输入的用户体验设计。

### 3.5 选择端口并启动

默认从 `9335` 开始。如果默认端口被未知程序占用：

- 用户显式指定端口时，失败关闭；
- 使用默认端口时，最多向后扫描 100 个空闲端口。

启动参数至少包含：

```text
--remote-debugging-address=127.0.0.1
--remote-debugging-port=<port>
```

本地初音兼容 Demo 额外要求精确的 `--remote-allow-origins=devtools://devtools`，用于打开独立 Chrome DevTools；这不是固定提交中日常 launcher 的同一要求。

### 3.6 等待并验证 endpoint

启动脚本不是睡两秒就假设成功，而是在最长 45 秒内轮询“进程归属 + browser identity + app target”。

### 3.7 启动 watcher

通过 Node 启动：

```text
injector.mjs --watch --port <port> --browser-id <id> --theme-dir <dir>
```

stdout/stderr 重定向到主题工具自己的日志，不污染 Codex 用户数据。

### 3.8 写入 schema 3 状态

状态包含：

- port、Browser ID；
- injector PID、启动时间、脚本路径；
- Node 路径与版本；
- Codex executable、Store package root/full name/family name/version；
- theme dir、pause file、创建时间。

它不是偏好设置，而是下一次 start/restore 用来证明“我只管理自己启动的东西”的证据。

### 3.9 启动后验证，失败则回滚

启动 watcher 后，脚本再运行 `injector.mjs --verify`。若验证失败：

- 尝试停止刚启动且身份匹配的 watcher；
- 清理 state；
- 如果本次为了 CDP 重启过 Codex，则关闭失败会话并正常重开官方 Codex；
- 恢复之前的 paused 状态。

这就是事务思维：不是“命令执行到哪算哪”，而是要么得到已验证的完整状态，要么尽可能回到操作前。

## 4. Injector：四种模式，一套通信内核

[`injector.mjs`](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/injector.mjs) 有四个用户模式：

| 模式 | 作用 |
|---|---|
| `--once` | 对当前目标注入一次 |
| `--watch` | 持续发现 target、处理 reload 和主题变化 |
| `--verify` | 读取 renderer 中的结构化验证结果 |
| `--remove` | 调用 cleanup 并确认残留已经移除 |

内部大致分成这些模块：

```mermaid
flowchart TD
  A["参数解析"] --> B["CDP URL 与 Browser ID 校验"]
  B --> C["CdpSession：请求、响应、超时"]
  C --> D["筛选并探测 Codex target"]
  D --> E["读取 theme.json 与图片"]
  E --> F["构造 CSS + art + renderer payload"]
  F --> G["注入 / 验证 / 截图 / 清理"]
  G --> H["watcher：reload、热更新、退避"]
```

### Payload 为什么使用占位符

注入器读取三个输入：

- `dream-skin.css`；
- 主题图片字节，转成 data URL；
- `theme.json`。

然后将它们用 `JSON.stringify` 安全嵌入 `renderer-inject.js` 的占位符。这样 renderer 不需要读取本机路径，也不会依赖 `file://` 权限。

### 为什么图片最后变成 blob URL

renderer 收到 base64 data URL 后，把字节转换为 `Blob` 和 object URL。CSS 使用这个 URL 作为 `background-image`。重新注入或 cleanup 时会调用 `URL.revokeObjectURL`，避免长期泄漏。

## 5. Verify：把“看起来不错”变成机器可检查

验证器读取：

- 根节点是否有皮肤 class；
- renderer 状态版本是否正确；
- style 和 decoration DOM 是否存在；
- decoration 是否 `pointer-events: none`；
- sidebar 与 composer 是否存在；
- 首页 hero 是否有布局；
- 当前版本若有建议卡，数量是否处于响应式允许范围；
- 是否产生横向/纵向溢出；
- 可选截图是否成功。

本地初音实践进一步加入：

- 壁纸 CSS 变量和主表面的 computed `backgroundImage` 必须真的包含 blob URL；
- 至少一个 sidebar、composer 按钮在中心点命中测试中仍是顶层可点击元素；
- diff 新增/删除颜色非空；
- composer 和 dropdown 不得残留纯白 light shell。

这说明视觉项目也可以有自动化断言。

## 6. Restore：不是简单删除 style

[`restore-dream-skin.ps1`](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/restore-dream-skin.ps1) 要处理：

1. 停止托盘，避免它重新应用主题；
2. 重新验证旧 state 对应的 Store 包和进程；
3. 如需关闭 Codex，先获得授权；
4. 关闭 Codex，让 CDP listener 一起消失；
5. 只结束身份完全匹配的 watcher；
6. 可选地恢复外观配置或精确备份；
7. 归档完成过的备份；
8. 清理 state/paused 标记；
9. 需要时正常重开官方 Codex。

注意：CSS 注入本身只存在于内存中，renderer 关闭后自然消失。Restore 的难点是关闭调试会话和安全处理外围状态，而不是从官方安装包里“卸载补丁”。

## 7. Node runtime：原仓库与本地兼容 Demo 的区别

固定提交的 Windows 实现要求 PATH 中存在 Node.js 22 或更高版本。我们这次本地实践做了一个独立兼容改动：

1. 动态验证 Store Codex 包；
2. 优先选择该已签名包中自带的 `cua_node\bin\node.exe`；
3. 只有未来包结构变化时才考虑 PATH fallback；
4. 自动测试确认 runtime 位于已验证的 Store package root 内。

这样做的优点是少安装一个全局 runtime，且版本和来源更明确；缺点是依赖 Codex 当前内部资源布局，官方更新后仍需要重新验证。它是**本地案例的工程选择**，不能误写成固定提交原本就这样实现。

## 8. 看源码时抓住主线

第一次阅读时，只沿这条调用链：

```text
start-dream-skin.ps1
  → Get-DreamSkinCodexInstall
  → Get-DreamSkinVerifiedCdpIdentity
  → Start-Process Codex
  → Start-Process injector.mjs --watch
  → injector.loadPayload
  → injector.connectCodexTargets
  → Runtime.evaluate(renderer-inject.js)
  → verifySession
```

先看懂成功路径，再回头看 state、TOML、junction、PID 复用等防御逻辑，会轻松很多。
