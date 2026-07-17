# 04｜Renderer、DOM 与 CSS：视觉效果为什么比想象中难

## 1. “注入成功”不等于“用户看到了背景”

一个常见误区是：只要 `<style>` 出现在 `<head>`，背景就应该出现。实际上，画面可能经过很多不透明层：

```text
body 壁纸
  └─ sidebar 不透明背景
  └─ main.main-surface 不透明背景
       └─ header 背景/渐变
       └─ route 主表面
       └─ thread 顶部/底部 fade
       └─ composer 背后的渐变托板
       └─ composer 自己的表面
```

如果壁纸画在 `body`，但 `main.main-surface` 是 100% 不透明，那么用户只能看到主题颜色，看不到图。这就是为什么“颜色变了，图片没出来”通常不是图片解码失败，而是**层叠与遮挡问题**。

排查顺序应该是：

1. CSS 变量中是否真的有 `url(...)`；
2. 图片是否成功解码成 blob URL；
3. 目标节点 computed `background-image` 是否包含该 URL；
4. 该节点是否有尺寸；
5. 上方是否存在不透明兄弟/子层；
6. `background-size`、`position`、mask 和 opacity 是否让图近乎不可见。

## 2. Payload 的三种输入

原项目把 renderer payload 看成三份数据：

```mermaid
flowchart LR
  A["dream-skin.css"] --> D["payload builder"]
  B["theme.json"] --> D
  C["壁纸字节"] --> D
  D --> E["renderer-inject.js 模板"]
  E --> F["Runtime.evaluate"]
```

### CSS

负责颜色 token、层级、玻璃表面、响应式布局和组件适配。

### Theme JSON

不是任意配置，而是一份小型契约，例如：

```json
{
  "appearance": "auto",
  "art": {
    "focusX": 0.72,
    "focusY": 0.45,
    "safeArea": "left",
    "taskMode": "ambient"
  }
}
```

- `focusX/focusY`：壁纸主体焦点的归一化坐标；
- `safeArea`：文字和控件适合放在哪一侧；
- `taskMode`：任务页继续显示环境背景、横幅，还是关闭图片；
- `appearance`：跟随原生外观或显式选择浅/深色。

### 图片字节

注入器先验证格式、大小和尺寸，再编码进 payload。renderer 将其转换为 object URL，CSS 不需要读取外部文件路径。

## 3. Renderer 安装函数的职责

[`renderer-inject.js`](https://github.com/Fei-Away/Codex-Dream-Skin/blob/5fd8af532efbaa87d2d0092297fd2d45cd56574e/windows/assets/renderer-inject.js) 的主流程可以压缩为：

```js
cleanupPreviousInstance();
const profile = await analyzeWallpaper();
if (!isCodexMainShell()) return;
installOrUpdateStyle();
markHomeOrTaskRoute();
applyThemeClassesAndVariables(profile);
installPointerTransparentDecoration();
observeDomChanges();
registerCleanup();
```

每一步都在解决不同故障。

### 清理上一实例

热更新会重复注入。如果不先断开旧 observer、interval 和 object URL，就会出现多个观察器互相触发、装饰节点重复、内存增长。

### Shell guard

只有出现预期的 `main.main-surface` 与 `aside.app-shell-left-panel` 才启用皮肤。辅助窗口不满足条件时，应清理可能残留的主题，而不是将其强行变成有背景的矩形。

### 固定 style id

用固定 id 找到已有 `<style>` 并替换内容，可以实现幂等：执行一次和执行十次，最终只有一个受管 style。

### 根 class 作用域

所有规则从类似下面的选择器开始：

```css
html.codex-dream-skin ...
```

这比把全页面所有元素都改掉更安全。cleanup 只需移除根 class、style 和少量装饰节点。

## 4. 为什么要区分首页和任务页

首页适合展示主题氛围；任务页需要阅读长文本、代码和 diff。两者用同样强度的壁纸会影响工作。

原项目通过 DOM 特征找到首页：

```css
[role="main"]:has([data-testid="home-icon"])
```

然后分别添加：

- `.dream-home`：允许更强的 hero 和壁纸表达；
- `.dream-task`：增加更安静的遮罩或降低背景；
- `.dream-home-shell`：让整窗 shell 知道当前是否是首页。

这个设计比依赖窗口标题或 URL 更贴近实际 UI，但仍然依赖内部 DOM，必须通过回归测试监控。

## 5. 一张壁纸应该画一次

初版主题常犯的错误是把同一张图分别画在 sidebar、main、card 和 composer 背后。不同容器各自 `background-size: cover`，会产生不同裁剪，人物会被重复或错位。

更成熟的整窗策略是：

1. 对 16:9 或更宽图片，在 `body` 画一张 fixed/cover 壁纸；
2. sidebar 和 main 变成协调的半透明可读层；
3. header 去掉不协调的独立白色渐变；
4. composer 保留一个明确表面，不能完全透明；
5. 首页和任务页只改变遮罩强度，不重新裁一张图。

这样视觉连续，原生控件仍位于自己的 DOM 位置。

## 6. 自动分析壁纸做了什么

当前 renderer 会把图片缩小采样到一个小 Canvas，从像素中估算：

- 平均亮度；
- 可用强调色；
- 左右两侧的信息密度；
- 视觉焦点；
- 图片宽高比。

信息密度不是“真正识别人脸”，而是用亮度方差和相邻像素边缘近似哪一侧更复杂。较空的一侧更适合放文字，显著性较强的位置更可能是主体焦点。

这是一个很好的小型算法设计：不调用云端 AI，不上传图片，也不追求完美理解，只提供足以改善默认构图的启发式结果。用户显式填写的焦点和安全区仍优先。

## 7. 设计 token 比散落颜色更重要

成熟 CSS 会先定义主题 token：

```css
:root.skin-enabled {
  --skin-canvas: ...;
  --skin-surface: ...;
  --skin-sidebar: ...;
  --skin-text: ...;
  --skin-text-muted: ...;
  --skin-line: ...;
  --skin-accent: ...;
}
```

组件规则再使用 token。这样换一张图或改深浅色时，不必在数百个 selector 中逐个搜索颜色。

原项目还使用 `color-mix()` 和 `oklch()`。它们适合从强调色推导表面和边框，但要注意目标 Chromium 版本支持情况。

## 8. 为什么不能“全局白字”

这种规则看起来省事：

```css
* { color: white !important; }
```

但它会破坏：

- diff 新增绿、删除红；
- error、warning、success 状态；
- 代码语法高亮；
- disabled/secondary 层级；
- 图标通过 `currentColor` 表达的状态；
- 浅色浮层中的可读性。

正确方式是分别定义主文字、弱文字、链接、状态和代码语义色。主题色可以是青绿/紫色，diff 仍然应该保留易识别的绿色和红色。

本地初音实践甚至用静态测试拒绝下面的模式：

```text
全局 * 选择器 + white/#fff + !important
```

## 9. 装饰 DOM 为什么必须透明于指针

星光、品牌文字、光斑等装饰通常是绝对定位。如果它们盖在 UI 上，即使完全透明，也可能抢走点击。

安全规则是：

```css
#skin-decoration,
#skin-decoration * {
  pointer-events: none !important;
}
```

并让真实控件保持正常 stacking context。仅检查 CSS 还不够，可以进一步对真实按钮中心点调用 `document.elementFromPoint()`：如果命中的顶层元素不是按钮或其子元素，说明仍有覆盖层挡住交互。

## 10. Composer 为什么需要一个实体表面

输入框是高频交互区域：文本、placeholder、caret、附件按钮、麦克风、发送按钮都必须清晰。背景完全透明会让壁纸细节穿过文字；叠两层白色表面又会像“输入框下面还有一块白板”。

较好的策略是：

- composer 自己拥有唯一一层可读玻璃表面；
- 清除它背后的原生底部渐变；
- 保留 focus-within 边框反馈；
- 加号、麦克风和发送 SVG 分开处理；
- placeholder 与正文使用不同 token；
- 不把 `pointer-events` 或 `z-index` 强加到所有后代。

## 11. 浮层为什么经常漏掉

dropdown、popover 和 menu 往往被 portal 到 `body` 末尾，不是 composer 或 sidebar 的子节点。因此只写：

```css
.sidebar * { ... }
.composer * { ... }
```

不会覆盖浮层。需要按语义或组件特征处理：

```css
[data-radix-popper-content-wrapper] > *,
[role="menu"],
[role="listbox"],
[role="dialog"] { ... }
```

同时不要把所有 dialog 变得完全透明，否则确认对话框可能失去边界。

## 12. 稳定 selector 的选择顺序

从相对稳定到脆弱，可以按下面顺序选择：

1. 语义属性：`role`、`aria-label`、`data-testid`；
2. 项目明确的稳定 shell class；
3. token class 或组件状态属性；
4. class 名包含片段；
5. `nth-child` 与深层 DOM 路径。

原项目不可避免地使用了一些深层结构和 hashed class 片段，因为 Codex 没有公开主题 API。代价是每次 Codex UI 更新都必须跑实机 verify。

## 13. 响应式与无障碍

主题不能只在作者的分辨率上好看。至少测试：

- 1280×820；
- 更窄窗口；
- 首页卡片数量响应式变化；
- 无横向滚动；
- composer 不遮住内容；
- `prefers-reduced-motion: reduce` 时关闭不必要动画；
- 浅色和深色外观；
- 菜单、键盘焦点、disabled 状态。

真正的“皮肤”不是一张图，而是一套继续尊重原应用行为的视觉系统。
