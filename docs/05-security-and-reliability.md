# 05｜安全与可靠性：这个项目真正难的部分

## 1. 先定义威胁模型

本项目的目标不是把 CDP 变成互联网服务，而是允许一个受信任的本机工具临时连接官方 Codex renderer。需要防的主要问题包括：

- 调试端口意外绑定到局域网地址；
- 连接到错误端口、错误进程或错误 renderer；
- 原 Codex 退出后端口被其他进程复用；
- 恶意或损坏的主题路径逃出受管目录；
- 超大/畸形图片消耗内存；
- PID 被复用后误杀其他进程；
- 并发 start/restore 破坏状态；
- 写 `config.toml` 时破坏中文、换行或其他 section；
- 启动只完成一半，留下 CDP、watcher 或错误配置。

安全不是一个 `if`，而是多层证明。

## 2. 回环绑定解决什么、不解决什么

```text
--remote-debugging-address=127.0.0.1
```

它阻止其他局域网设备直接访问该监听端口，这是必须的。但它不提供“同一 Windows 用户内的客户端认证”。同一用户下运行的不可信程序仍可能访问 `127.0.0.1:<port>`。

因此还需要：

- 只在使用皮肤时开启 CDP；
- 不运行来源不明的本机程序；
- verify 进程归属和 target；
- restore 时关闭 Codex CDP 会话；
- 不使用 `--remote-allow-origins=*`；
- 不把 CDP 端口写进对外监听或防火墙放行规则。

Chrome 官方也将远程调试端口视为敏感能力，并在 Chrome 136 起加强了默认数据目录的限制。虽然 Codex/Electron 的具体行为不等同于普通 Chrome，这份官方安全说明仍能帮助理解：**调试能力可能访问页面上下文，不应当作普通本地 HTTP 服务。**

## 3. 进程身份必须多因子匹配

### Codex 身份

原项目不是看到 `ChatGPT.exe` 就认为是目标，而是结合：

- `Get-AppxPackage OpenAI.Codex`；
- Store signature kind；
- 非 development mode；
- package full name 与 family name；
- package root；
- executable 精确路径；
- listener owning PID。

### Watcher 身份

停止旧 watcher 前匹配：

- PID；
- executable 文件名和 Node 路径；
- injector 脚本路径；
- `--watch`；
- port；
- Browser ID；
- 进程启动时间。

任何关键证据不一致时，代码选择保留 state 并报错，而不是“尽量杀掉”。这叫 **fail closed**。

## 4. Browser ID 是会话身份锚

假设 watcher 连接 `9335`：

1. Codex 退出；
2. 另一个程序恰好监听 `9335`；
3. 如果 watcher 只看端口，就可能连接错误目标。

所以启动时记录 `/json/version` 中 browser WebSocket 的 ID，并保持 browser WebSocket 连接。原 browser 断开时 watcher 停止，不自动跟随复用端口的新实例。

```mermaid
stateDiagram-v2
  [*] --> Verified: "进程 + 端口 + Browser ID 匹配"
  Verified --> Watching: "连接身份锚"
  Watching --> Watching: "renderer reload / route change"
  Watching --> Stopped: "browser identity 断开"
  Stopped --> [*]
```

## 5. Target guard 防止皮肤打到错误窗口

target 至少要满足：

- `type: page`；
- URL 是 `app://`；
- WebSocket host/port/path 合规；
- renderer 中存在 Codex 主 shell、sidebar，以及 composer 或 main 标记。

这层检查是实际 bug 推动的。辅助窗口可能同属 Codex 包、同样使用 `app://`，但不应该出现整窗壁纸。

## 6. 主题路径为什么要防 junction

仅检查字符串前缀不够。攻击者可以在受管目录中放一个 junction 或符号链接，表面路径在主题目录内，实际文件却指向其他位置。

原项目的主题管理会：

- 规范化绝对路径；
- 确认目标仍在受管 root 内；
- 逐级检查已存在路径组件是否为 reparse point；
- 复制前后再次检查；
- Node 侧再使用 `realpath` 验证图片没有逃逸。

这是“路径安全必须同时检查词法路径和真实路径”的例子。

## 7. 图片为什么有限制

原项目拒绝：

- 空文件；
- 超过 16 MiB 的主题图片；
- 不支持的扩展名；
- 任一边超过 16384 px；
- 总像素超过 50 MP；
- 元数据无法解析的图片。

原因不仅是磁盘大小。高度压缩的图片解码后可能占用巨大内存，形成“压缩炸弹”效果。先读取元数据和设置上限，可以在进入 Canvas/base64/payload 前拒绝异常输入。

## 8. 为什么 `config.toml` 需要近 500 行防御代码

“改三行主题设置”听起来很简单，但真实配置文件可能包含：

- 中文项目路径；
- LF 或 CRLF；
- 带注释或引号的 table header；
- 其他 section 中的同名 key；
- dotted key、数组、多行字符串；
- BOM、UTF-16、非法 UTF-8；
- 用户在写入过程中同时修改文件。

原项目的策略包括：

1. 严格按 UTF-8 读取，拒绝不支持编码；
2. 保存原换行风格；
3. 只处理 `[desktop]` 范围内明确支持的形状；
4. 遇到歧义 TOML 结构就停止；
5. 写入临时文件后进行同目录原子替换；
6. 替换前再次确认原始字节没有变化；
7. 保存可恢复备份；
8. 精确恢复前再备份当前文件。

这里的普遍教训是：**配置文件是用户数据，不是脚本随便重写的缓存。**

本地初音兼容 Demo 选择了更小的范围：完全不修改 `~/.codex/config.toml`，只做 renderer 运行时注入。这进一步缩小了风险面。

## 9. 互斥锁解决并发事务

用户可能双击两次，托盘也可能同时触发操作。如果两个 start 同时：

- 都认为端口空闲；
- 都启动 Codex/watcher；
- 后写 state 覆盖前写 state；
- restore 不知道该停止谁。

项目使用按 Windows 用户 SID 命名的本地 mutex。第二个操作立即失败并给出清晰错误，不等待并继续修改状态。

## 10. 回滚为什么必须围绕“本次改了什么”

启动失败时不能粗暴关闭所有 Codex，也不能删除所有状态。较好的回滚记录：

- 本次是否启动了 Codex；
- 本次是否关闭了已有 Codex；
- 本次是否启动了 watcher；
- state 是否已经成功写入；
- 之前是否处于 paused；
- 当前 Browser ID 是否仍与本次一致。

只撤销本次拥有且能够证明身份的资源。无法证明时保留证据，让用户人工处理。

## 11. 日志也有隐私边界

调试工具很容易把窗口标题、页面文本、路由和用户输入写入日志。原项目的安全说明要求日志只保留临时 target ID、结构标记和布局结果，不记录页面文本或被拒绝 URL 的具体内容。

公开仓库尤其不能提交：

- `auth.json`；
- API Key、Base URL 凭据；
- 用户对话；
- 本机完整运行 state；
- 带私人任务内容的截图；
- 私人壁纸和未经授权素材。

## 12. 自动测试覆盖什么

当前 Windows 测试不只检查语法，还覆盖：

- 非 ASCII 路径；
- UTF-8、UTF-16、LF/CRLF；
- 配置并发写和精确恢复；
- Appx/state 身份；
- Windows 参数引用；
- CDP loopback URL 拒绝；
- Browser ID；
- 主题导入/切换/暂停；
- 大小与尺寸限制；
- junction 拒绝；
- 辅助透明窗口；
- early bootstrap；
- one-shot 模式。

但自动测试仍不能替代实机验证。应用更新后的 DOM、真实点击命中和视觉对比仍要在真实 Codex 窗口中检查。

## 13. 安全检查清单

准备自己写类似工具时，至少回答：

- [ ] 调试端口是否只绑定回环？
- [ ] 是否拒绝通配 Origin？
- [ ] 是否验证 listener 所属 executable？
- [ ] 是否验证 Browser ID 和 target URL？
- [ ] 是否探测主界面 DOM 标记？
- [ ] 是否只停止自己能证明身份的进程？
- [ ] 是否有互斥锁？
- [ ] 主题输入是否限制格式、大小、尺寸与真实路径？
- [ ] 配置写入是否原子、可恢复并保留编码？
- [ ] 启动失败是否关闭本次 CDP 会话？
- [ ] restore 是否验证确实清理完成？
- [ ] 日志是否避免用户内容和凭据？

少一项不一定立即出事，但每一项都对应一类真实可预见故障。
