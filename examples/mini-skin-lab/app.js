(() => {
  "use strict";

  const root = document.documentElement;
  const sheet = document.getElementById("skin-sheet");
  const routeContent = document.getElementById("route-content");
  const mockMain = document.getElementById("mock-main");
  const status = document.getElementById("lab-status");
  const menu = document.getElementById("portal-menu");
  let route = "home";
  let nativeClicks = 0;
  let observer = null;

  const homeMarkup = () => `
    <section class="hero">
      <p>安全的静态学习实验</p>
      <h2>理解运行时换肤，不连接真实应用</h2>
      <p>这里的卡片、按钮和输入框都是原生模拟控件。装饰层不应该抢走点击。</p>
      <button class="native-action" type="button">原生操作（已点击 ${nativeClicks} 次）</button>
    </section>
    <div class="cards" aria-label="模拟建议卡">
      <article class="card"><strong>DOM</strong><p>根 class 让整套 CSS 有明确作用域。</p></article>
      <article class="card"><strong>Observer</strong><p>路由内容重建后再次执行 ensure。</p></article>
      <article class="card"><strong>Cleanup</strong><p>恢复时断开观察器并移除装饰。</p></article>
    </div>`;

  const taskMarkup = () => `
    <article class="panel">
      <p>模拟任务页</p>
      <h2>任务页需要更安静的阅读表面</h2>
      <p>主题主色是青绿，但代码 diff 仍然使用有意义的新增绿与删除红。</p>
      <button class="native-action" type="button">原生操作（已点击 ${nativeClicks} 次）</button>
      <div class="diff" aria-label="模拟代码差异">
        <div class="deletion">- 全局把所有文字强制成白色</div>
        <div class="addition">+ 分别保留正文、状态、代码和 diff 语义色</div>
      </div>
    </article>`;

  const renderRoute = () => {
    routeContent.dataset.route = route;
    routeContent.innerHTML = route === "home" ? homeMarkup() : taskMarkup();
  };

  const ensure = () => {
    const enabled = root.classList.contains("learning-skin");
    mockMain.classList.toggle("is-home", enabled && routeContent.dataset.route === "home");
    mockMain.classList.toggle("is-task", enabled && routeContent.dataset.route === "task");
    const action = routeContent.querySelector(".native-action");
    if (action && !action.dataset.bound) {
      action.dataset.bound = "true";
      action.addEventListener("click", () => {
        nativeClicks += 1;
        renderRoute();
        ensure();
        status.textContent = `原生按钮可点击：${nativeClicks}`;
      });
    }
  };

  const applySkin = () => {
    root.classList.add("learning-skin");
    sheet.disabled = false;
    if (!document.getElementById("lab-decoration")) {
      const decoration = document.createElement("div");
      decoration.id = "lab-decoration";
      decoration.setAttribute("aria-hidden", "true");
      decoration.addEventListener("click", () => {
        status.textContent = "点击被装饰层拦截：这就是 pointer-events 错误";
      });
      document.body.appendChild(decoration);
    }
    observer?.disconnect();
    observer = new MutationObserver(ensure);
    observer.observe(routeContent, { childList: true, subtree: true });
    ensure();
    status.textContent = "皮肤已应用；装饰层不接收点击";
  };

  const cleanup = () => {
    observer?.disconnect();
    observer = null;
    root.classList.remove("learning-skin", "unsafe-overlay");
    sheet.disabled = true;
    mockMain.classList.remove("is-home", "is-task");
    document.getElementById("lab-decoration")?.remove();
    menu.hidden = true;
    status.textContent = "已恢复；observer 与装饰层均已清理";
  };

  document.getElementById("apply-skin").addEventListener("click", applySkin);
  document.getElementById("restore-skin").addEventListener("click", cleanup);
  document.getElementById("switch-route").addEventListener("click", () => {
    route = route === "home" ? "task" : "home";
    renderRoute();
    status.textContent = `已切换到${route === "home" ? "首页" : "任务页"}；observer 会重新 ensure`;
  });
  document.getElementById("toggle-menu").addEventListener("click", () => {
    menu.hidden = !menu.hidden;
  });
  document.getElementById("toggle-unsafe").addEventListener("click", () => {
    if (!root.classList.contains("learning-skin")) applySkin();
    root.classList.toggle("unsafe-overlay");
    status.textContent = root.classList.contains("unsafe-overlay")
      ? "危险演示开启：装饰层会拦截模拟应用的点击"
      : "危险演示关闭：pointer-events 恢复为 none";
  });
  document.getElementById("composer").addEventListener("submit", (event) => {
    event.preventDefault();
    status.textContent = "模拟 composer 仍然可提交（没有发送任何内容）";
  });

  renderRoute();
  ensure();
})();
