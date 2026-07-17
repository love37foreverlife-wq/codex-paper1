# 08｜源码阅读地图

固定基线：[`5fd8af532efbaa87d2d0092297fd2d45cd56574e`](https://github.com/Fei-Away/Codex-Dream-Skin/tree/5fd8af532efbaa87d2d0092297fd2d45cd56574e)。

## 第一轮：30 分钟建立全景

按这个顺序，只看标题、参数和函数名：

1. [根 README](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/README.md)
2. [Windows SKILL](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/SKILL.md)
3. [Windows QA inventory](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/references/qa-inventory.md)
4. [start-dream-skin.ps1](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/start-dream-skin.ps1)
5. [injector.mjs](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/injector.mjs)
6. [renderer-inject.js](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/assets/renderer-inject.js)
7. [dream-skin.css](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/assets/dream-skin.css)

目标不是记住代码，而是画出：谁启动谁、数据从哪里来、CSS 最后进入哪里。

## 第二轮：沿成功路径跟踪

### PowerShell 入口

在 `start-dream-skin.ps1` 中寻找：

- 参数 `Port`、`RestartExisting`、`PromptRestart`；
- `Enter-DreamSkinOperationLock`；
- `Get-DreamSkinCodexInstall`；
- `Get-DreamSkinVerifiedCdpIdentity`；
- 启动 Codex 的参数数组；
- 启动 `injector.mjs --watch`；
- 写 `state.json`；
- `--verify`；
- catch 中的 rollback。

先把异常分支折叠，只回答：“正常启动时按什么顺序发生？”

### Node 注入器

按函数顺序阅读：

1. `parseArgs`
2. `validatedDebuggerUrl`
3. `CdpSession`
4. `fetchCdpJson`
5. `listAppTargets`
6. `loadTheme`
7. `loadPayload`
8. `probeSession`
9. `connectCodexTargets`
10. `applyToSession`
11. `verifySession`
12. `runOneShot`
13. `runWatch`

在纸上写出每个函数的输入和输出，不必抄实现。

### Renderer payload

在 `renderer-inject.js` 中抓六个动作：

- 清理 previous state；
- 生成 object URL；
- 分析图片；
- `ensure()`；
- `MutationObserver`；
- `cleanup()`。

### CSS

先找变量，再找组件，不要从第一行逐字读到最后：

1. `--dream-*` token；
2. light/dark；
3. sidebar/main/header；
4. `.dream-home`；
5. `.dream-task`；
6. composer；
7. full-window wide art；
8. fade 清理；
9. responsive media query。

## 第三轮：专门看失败路径

阅读 [common-windows.ps1](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/common-windows.ps1)，把函数按风险分类。

| 风险 | 代表函数 |
|---|---|
| 并发 | `Enter-DreamSkinOperationLock` |
| Store 包身份 | `Get-DreamSkinRegisteredCodexInstalls` |
| CDP URL | `Test-DreamSkinWebSocketUrl` |
| 端口归属 | `Test-DreamSkinCodexPortOwner` |
| Browser ID | `Get-DreamSkinCdpBrowserIdentity` |
| state | `Read-DreamSkinState`、`Write-DreamSkinState` |
| PID 复用 | `Stop-DreamSkinRecordedInjector` |
| Codex 关闭 | `Stop-DreamSkinCodex` |
| 用户授权 | `Confirm-DreamSkinRestart` |

再读 [restore-dream-skin.ps1](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/restore-dream-skin.ps1)，回答：它在什么证据不足时拒绝继续？

## 第四轮：看配置与主题输入

### UTF-8/TOML

[config-utf8.ps1](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/config-utf8.ps1) 很长，但先按三组读：

1. 严格读取、字节比较、原子写；
2. `[desktop]` section 与安全行编辑；
3. install marker、selective restore、exact recovery。

不要尝试在第一次阅读时掌握所有 TOML 正则。先理解为什么项目宁可拒绝复杂合法结构，也不冒险写坏文件。

### 主题仓库

[theme-windows.ps1](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/scripts/theme-windows.ps1) 的主线：

```text
初始化受管目录
  → 验证图片
  → 写 active theme
  → 保存当前主题
  → 枚举/切换 saved theme
  → paused 标记
```

特别注意词法路径、real path 与 reparse point 是三层不同检查。

## 第五轮：让测试解释设计

阅读顺序：

1. [run-tests.ps1](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/tests/run-tests.ps1)
2. [renderer-inject.test.mjs](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/tests/renderer-inject.test.mjs)
3. [injector-bootstrap.test.mjs](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/tests/injector-bootstrap.test.mjs)
4. [injector-one-shot.test.mjs](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/tests/injector-one-shot.test.mjs)
5. [image-metadata.test.mjs](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/tests/image-metadata.test.mjs)

测试名称往往比实现更直接地告诉你“作者害怕什么再次发生”。

## 提交历史怎么读

| 提交 | 观察重点 |
|---|---|
| `5cd6396` | 首次公开版已经有哪些模块 |
| `d80a3bc` | Windows 安全与生命周期加固增加了什么 |
| `170b844` | 为什么辅助透明窗口需要 shell guard |
| `0437e18` | 固定皮肤怎样演化成自适应主题系统 |
| `5fd8af5` | 素材名称与公开表述如何维护 |

可以执行：

```bash
git show --stat d80a3bc
git diff d80a3bc^ d80a3bc -- windows/scripts/start-dream-skin.ps1
```

先看 `--stat` 决定范围，再看单个文件。不要一次打开整个跨平台大 diff。

## 每轮阅读都回答这些问题

1. 这一层拥有哪部分状态？
2. 它从上一层接收什么可信/不可信输入？
3. 它怎样证明目标身份？
4. 哪些动作会影响用户？
5. 它是否幂等？
6. 它如何判断成功？
7. 它如何清理？
8. 应用更新后最可能先坏哪里？

当你能回答这些问题，就已经不是“照着命令复现”，而是在做真正的源码阅读。
