# 术语表

| 术语 | 小白解释 |
|---|---|
| Electron | 用 Chromium 绘制界面、用 Node/原生能力管理桌面应用的一套框架。 |
| main process | Electron 应用入口，管理窗口和生命周期。 |
| renderer | 负责绘制某个窗口网页 UI 的进程。 |
| Chromium | Chrome/Electron 使用的开源浏览器核心。 |
| CDP | Chrome DevTools Protocol，DevTools 与 Chromium 调试后端沟通的协议。 |
| target | CDP 可连接的调试对象，例如一个 page renderer。 |
| `app://` | Electron 应用内部页面可能使用的自定义 URL scheme；本项目将其作为第一层筛选条件。 |
| WebSocket | 一条双向长连接；CDP request、response 和 event 通过它交换。 |
| `Runtime.evaluate` | CDP Runtime domain 中在目标页面上下文求值 JavaScript 的方法。 |
| DOM | 浏览器对页面元素组织结构的对象表示。 |
| CSS selector | 用于选择 DOM 元素的表达式。 |
| payload | 注入 renderer 的完整 JavaScript 文本，内含 CSS、主题配置和壁纸。 |
| injector | 连接 CDP、构造并发送 payload 的 Node 程序。 |
| watcher / daemon | 持续运行、处理新 target、reload 和主题变化的注入器模式。 |
| `MutationObserver` | 监听 DOM 节点/属性变化的浏览器 API。 |
| idempotent / 幂等 | 同一安装函数执行多次，最终状态仍与执行一次相同。 |
| cleanup | 移除 style、class、装饰节点、observer、timer 和 object URL 的清理函数。 |
| blob URL | 浏览器为内存中的 Blob 创建的临时 URL，如 `blob:...`。 |
| data URL | 把 MIME 类型和 base64 数据直接编码在 URL 中的表示。 |
| CSS token | 用 CSS variable 表达的设计变量，如主色、表面色和边框色。 |
| semantic color | 表达意义而非装饰偏好的颜色，如新增绿、删除红、警告黄。 |
| stacking context | 浏览器决定元素前后层级的一组局部规则；会影响 `z-index`。 |
| `pointer-events` | 控制元素是否接收鼠标/触摸命中的 CSS 属性。 |
| computed style | 浏览器完成层叠、继承和变量计算后元素真正采用的样式。 |
| loopback / 回环 | 只指向本机的网络地址，如 `127.0.0.1`。 |
| Origin | Web 请求或 WebSocket 握手中表示来源的安全概念。 |
| HTTP 101 | WebSocket upgrade 成功时的 Switching Protocols 状态。 |
| Browser ID | CDP browser WebSocket 路径中的会话标识；用来防端口复用。 |
| Appx/MSIX | Windows Store 应用的包与部署模型。 |
| PackageFullName | 含版本/架构等信息的具体包身份。 |
| PackageFamilyName | 相对稳定的 Store 包家族身份。 |
| AUMID | Windows 用来启动/标识已安装应用入口的 App User Model ID。 |
| PID | 操作系统分配给进程的数字标识；进程退出后可能被复用。 |
| mutex | 互斥锁，确保同一时间只有一个操作修改关键状态。 |
| fail closed | 无法证明安全时拒绝继续，而不是猜测后执行。 |
| rollback | 失败后撤销本次已经完成的部分操作。 |
| atomic write | 先完整写临时文件，再一次性替换，避免留下半个文件。 |
| TOCTOU | 检查与实际使用之间状态变化造成的竞态问题。 |
| junction/reparse point | Windows 可把一个路径转向其他位置的文件系统机制。 |
| image bomb | 文件很小但解码尺寸巨大，可能消耗大量内存的异常图片。 |
| SPA | 单页应用，切换页面时可能不刷新整个 document，而是重建部分 DOM。 |
| portal | React 等框架把菜单/对话框渲染到组件树之外（常在 body 末尾）的技术。 |
| regression test | 防止已经修好的问题以后再次出现的自动测试。 |
