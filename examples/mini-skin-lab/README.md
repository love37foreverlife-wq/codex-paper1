# Mini Skin Lab

这是一个完全离线的静态网页实验，用来理解本项目最核心的 DOM/CSS 思路。

## 怎样运行

直接双击 `index.html`。不需要 Node、npm、服务器、浏览器插件或 CDP。

## 建议操作顺序

1. 先点击模拟界面中的“原生操作”，确认计数增加；
2. 点击顶部“应用皮肤”；
3. 再点“原生操作”，确认装饰没有挡住按钮；
4. 点击“切换模拟路由”，观察首页和任务页外观变化；
5. 打开“模拟菜单”，观察 portal 风格浮层；
6. 开启“故意让装饰挡点击”，再点“原生操作”；
7. 关闭危险模式并点击“恢复”。

## 对应真实项目的概念

| Mini lab | 真实项目 |
|---|---|
| `applySkin()` | renderer payload 安装函数 |
| 根节点 `.learning-skin` | `html.codex-dream-skin` 作用域 |
| `#lab-decoration` | 不参与交互的装饰 DOM |
| `MutationObserver` | 路由 DOM 重建后的 `ensure()` |
| `cleanup()` | restore/remove renderer 残留 |
| 首页/任务页 class | `.dream-home` / `.dream-task` |
| 菜单 portal | Radix menu/popover 等 body 级浮层 |

## 试着修改

- 在 `skin.css` 修改 `--lab-accent`；
- 把 `.learning-skin #mock-main` 的 alpha 调到 `1`，观察壁纸被遮住；
- 为任务页增加更强的阅读遮罩；
- 添加 warning 黄色，但不要把 diff 绿/红改成主题色；
- 在 `app.js` 中连续调用 `applySkin()`，确认装饰层仍只有一个。

这个实验不会连接或修改 Codex。
