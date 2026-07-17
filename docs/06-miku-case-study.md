# 06｜本地初音主题兼容案例：症状、根因类别与修复思路

本章记录一次 Windows Codex Desktop 本地换肤实践。它不是原仓库的官方功能说明，也不公开私人壁纸、截图、运行日志或本机用户名。

## 1. 目标约束

这次实践提出了比“改颜色”更严格的要求：

- 不修改官方 Codex、`app.asar`、签名和用户数据；
- CDP 只绑定 `127.0.0.1`；
- 精确允许 `devtools://devtools`，不用 `*`；
- 优先复用已验证 Store Codex 包内的 Node runtime；
- 只连接包含主界面、sidebar 和 composer 的 `app://` renderer；
- 初音壁纸、淡蓝玻璃、青绿主色、紫色辅助；
- sidebar、项目选择器、建议卡、composer、菜单全部可点；
- 保留 diff、error、warning 和图标语义色；
- 清除 light shell 遗留的白色渐变和浮窗；
- 最后验证 DevTools 元素选择器。

这个需求本身就是一份很好的验收清单。

## 2. 问题一：路径存在“想象版本”

### 症状

PowerShell 执行：

```text
Set-Location D:\...\Codex-Dream-Skin-fixed\windows
```

提示路径不存在。

### 根因类别

ZIP 解压后的实际目录层级、名字或位置与命令中的假设不同。路径里还有空格，进一步增加了手工拼接错误概率。

### 正确思路

不要继续猜。先枚举真实目录：

```powershell
Get-ChildItem -LiteralPath 'D:\目标父目录' -Force
```

再从真实结果构造 `Set-Location -LiteralPath`。脚本中应动态以 `$PSScriptRoot` 推导相对目录，而不是写死某台机器的 D 盘路径。

### 后续教训

桌面快捷方式一度仍指向旧 D 盘路径，即使新版本已放在其他目录，双击入口仍会失败。修复时不仅要改脚本，还要读取 `.lnk` 的 Target、Arguments、WorkingDirectory 和 IconLocation 做验证。

## 3. 问题二：颜色变了，但壁纸看不到

### 症状

Codex 整体色调改变，说明 CSS 大概率已进入 renderer；但背景图没有出现在主区域。

### 不能直接下的结论

不能只凭肉眼断言“图片文件坏了”。可能性包括：

- 注入的是旧 payload；
- CSS 变量有图，但目标节点未使用；
- 壁纸画在 `body`，上方 main/route 是不透明表面；
- 图片被极低 opacity、mask 或渐变遮住；
- target 不是当前主 renderer；
- 路由变化后 class 丢失；
- 导入的是概念效果图，而不是纯壁纸。

### 修复思路

本地验证器增加了两类证据：

1. 根节点 `--miku-art` 必须解析为 blob URL；
2. `main.main-surface` 的 computed `backgroundImage` 必须实际包含该 blob URL。

CSS 同时：

- 在正确的主表面绘制连续背景；
- 将 sidebar/main/header 改为协调的半透明可读层；
- 清除原生顶部和 composer 后方的白色 fade；
- 保留 composer 自己的一层实体玻璃表面。

这让验证从“style 标签存在”升级为“用户实际能看到的绘制链路存在”。

## 4. 问题三：概念效果图不是壁纸

原仓库 gallery 中的图片可能包含完整 UI，用来说明最终视觉方向。把这类图直接当壁纸，会把假侧栏、假卡片和假输入框烘焙到背景，再叠上真实 Codex 控件。

正确素材应该是：

- 连续铺满画布；
- 没有窗口、侧栏、卡片、输入框；
- 没有 UI 文本、Logo、水印；
- 主体位置给真实控件留安全区；
- 公开发布时有合法使用权。

最终本地实践使用用户提供的纯壁纸副本，但该私人图片不进入公开学习仓库。

## 5. 问题四：主题一更新就消失

### 原因

运行时注入存在于 renderer 内存中。完全退出 Codex 或不带 CDP 参数重新启动后，官方应用不会自己重新加载外部 CSS。

### 设计结果

需要两个明确入口：

- **Dream Skin 启动器**：带受限 CDP 参数启动并运行 watcher；
- **Official/Restore 入口**：关闭 CDP 会话并正常启动官方外观。

如果主题版已经运行，点击官方快捷方式可能只聚焦当前单实例窗口；想立即恢复，需要先执行 Restore。

这不是“没有安装成功”，而是外部运行时方案为了不改官方文件所接受的生命周期代价。

## 6. 问题五：Chrome 总弹“谁在使用 Chrome”

### 症状

启动换肤流程后出现 Chrome 个人资料选择器，看起来像要求登录 Google。

### 实际原因

它不是 Codex 登录，也不是换肤需要 Google 账号。调试流程把“日常启动皮肤”和“打开 Chrome DevTools”绑定在一起；Chrome 本身又启用了启动时显示个人资料选择器。

### 修复

分离两个动作：

- 日常 Dream Skin 快捷方式不传 `-OpenDevTools`，完全不启动 Chrome；
- 显式打开 DevTools 时才启动 Chrome，并指定 `--profile-directory=Default`，避免进入 profile chooser；
- 不修改 Chrome 用户偏好和用户数据。

这个案例说明：开发工具入口不应该污染普通用户的日常启动路径。

## 7. 问题六：桌面图标空白

### 检查结果

旧快捷方式存在两个问题：

- Arguments 仍指向已经失效的 D 盘目录；
- IconLocation 是空的 `,0`。

### 修复

1. 动态验证当前 Store Codex 包；
2. 从官方包复制图标到主题项目的稳定资源路径；
3. 重建 Dream Skin、Restore 和 Official 三个快捷方式；
4. 为每个快捷方式写入正确 Target、Arguments、WorkingDirectory 和 IconLocation；
5. 刷新 Windows 图标显示；
6. 再用 COM 读取快捷方式属性做只读验证。

注意：复制图标只是让快捷方式引用稳定文件，不等于修改官方安装包。

## 8. 问题七：怎样确保按钮没有被装饰挡住

只写 `pointer-events: none` 仍可能漏掉某个装饰子节点或 stacking context。本地验证器取真实 sidebar/composer 按钮，检查：

- 元素有可见尺寸；
- `display`/`visibility` 正常；
- `pointer-events` 不是 `none`；
- 按钮没有 disabled；
- 按钮中心点 `elementFromPoint()` 命中按钮或它的后代。

这比“我用鼠标点了一次”更容易形成可重复回归检查。

## 9. 问题八：深色主题不能靠全局白字

初音主题希望青绿/紫色，但代码 diff 必须继续表达新增与删除。本地 CSS 明确维护：

- addition green；
- deletion red；
- error red；
- warning amber；
- code syntax 自己的 token；
- 图标根据组件状态使用 `currentColor`。

自动测试会拒绝全局 `* { color: white !important }`。这是一条可以迁移到所有主题项目的质量规则。

## 10. 问题九：怎样打开真正可用的 DevTools

目标不是简单拼一个 URL，而是完成以下证明链：

1. 从 `http://127.0.0.1:<port>/json/list` 按最新顺序寻找 target；
2. target 必须是 `app://` page；
3. 连接后必须存在 shell、sidebar、composer；
4. Browser ID 必须与启动时一致；
5. 用 `Origin: devtools://devtools` 发起原始 WebSocket upgrade；
6. 状态行必须是 HTTP 101；
7. CDP `DOM.enable`、`Overlay.enable` 成功；
8. `Overlay.setInspectMode` 接受 selector 模式；
9. 最后才用 Chrome 打开精确 target URL。

本地启动参数明确禁止 `--remote-allow-origins=*`。

## 11. 本次兼容层相对原仓库固定提交的变化

| 项目 | 固定提交中的 Windows 实现 | 本地兼容 Demo |
|---|---|---|
| Node | 要求 PATH 中 Node.js 22+ | 优先复用已验证 Store 包内 Node |
| DevTools Origin | 日常 CDP 启动未绑定该需求 | 精确允许 `devtools://devtools` |
| Target guard | shell + sidebar + composer 或 main | 强制 shell + sidebar + composer |
| 视觉 | 通用自适应主题 | 针对新版 UI 的淡蓝初音主题 |
| 组件覆盖 | 通用 sidebar/home/composer | 额外覆盖 dropdown、popover、toolbar、side-thread、diff、麦克风等 |
| 验证 | 安装标记、布局、卡片、截图 | 再验证壁纸绘制、点击命中、语义色、白色残留 |
| 日常入口 | 启动主题 | 明确与 Chrome DevTools 分离 |

这张表很重要：学习报告不能把自己做的兼容修改冒充原作者代码。

## 12. 一次排错的正确节奏

```mermaid
flowchart TD
  A["复现并记录症状"] --> B["验证路径与进程身份"]
  B --> C["验证端口 / Browser ID / target"]
  C --> D["验证 payload 是否进入 renderer"]
  D --> E["检查 computed style 与图层"]
  E --> F["检查交互命中与语义色"]
  F --> G["截图 + 自动断言"]
  G --> H["修复快捷方式和日常入口"]
  H --> I["把故障写成回归测试"]
```

不要从“图片没显示”直接跳到重装应用。逐层证明，才能知道修复的是根因还是偶然现象。
