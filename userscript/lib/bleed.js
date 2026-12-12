/* ==========================================================================
   vndb-skin-bleed —— 手机右缘补丁（**util，不是用户脚本**）
   ==========================================================================
   被谁用：userscript/vndb-daily-skin.user.js 用 @require 引入（同一个沙箱里执行）：

     // @require https://raw.githubusercontent.com/nikaidou-amane/vndb-skins/main/userscript/lib/bleed.js

   然后主脚本调用 `VNDBSkinBleed.watch()`。不引入也不报错（主脚本用 typeof 判断），
   主题 CSS 里还有 `--theme-bg-bleed: 4vw` 的兜底值可用。

   解决什么问题
   --------------------------------------------------------------------------
   主题 CSS 里图贴在**页面右上角**（`--theme-bg-pos: right top`，custom/ 里 20 套），
   但 body 背景的定位区域只有**布局视口**那么宽（`100%` / `vw` 都按它算）。
   手机浏览器（桌面版网站模式布局视口恒 980；内容更宽时 Chrome 的 shrink-to-fit 也一样）
   会把整页缩小显示，于是「可视视口」比「布局视口」宽出一截 —— **图片右边就空出那一截**，
   只看得见页面底色（实测 1220px 截图里图片右缘停在 1178px，缺 3.4%）。

   本 util 只做一件事：量出那一截，写进 <html> 的**行内** `--theme-bg-bleed`。
   主题 CSS 里的 4vw 是兜底值，行内样式优先级更高，会把它盖掉。

   ⚠️ 四个要点（改之前先看）
     1. 公式 = `visualViewport.width + visualViewport.offsetLeft − documentElement.clientWidth`
        （可视视口 − 布局视口）。等于 0 就写 0px —— **没有空隙时一寸都不裁**。
     2. **不要**用 `scrollWidth − clientWidth`：手机上 scrollWidth 会被夹到 ≥ 可视视口宽，
        无头实测「布局视口 980、内容 1014」时它报 1220，量出来偏大。
     3. 改 vnlist 的列/展示设置、转屏、换页、表格重渲染都会改变这个差值 →
        watch() 挂了 resize / orientationchange / visualViewport / MutationObserver 几路，全部 rAF 合并。
     4. 上限 240px：万一量出离谱的值（奇怪页面 / 极端缩放），至少别把图裁得只剩一条。

   API（沙箱全局 `VNDBSkinBleed`）
     watch()      挂上所有触发源并立刻量一次（重复调用无副作用）
     apply()      量一次并写入，返回 px（0 = 没有空隙）
     resync()     apply() + 打一条 console.info
     now()        返回人类可读的当前值 / 两个视口宽度（调试用）
     version      版本号（与主脚本各自独立，改这里不用动主脚本的 @version）
   ========================================================================== */

(function (root) {
  'use strict';

  const VERSION = '1.0.0';
  const BLEED_MAX = 240;
  const TAG = '[vndb-skin-bleed]';

  /** 量一次并写进 <html> 的行内 `--theme-bg-bleed`（行内优先级高于主题 CSS 的 :root） */
  const apply = () => {
    const de = root.document && root.document.documentElement;
    if (!de) return 0;
    const view = root.visualViewport;
    const layout = de.clientWidth || root.innerWidth || 0;
    const visible = view ? view.width + view.offsetLeft : root.innerWidth;
    const px = Math.min(Math.max(0, Math.round(visible - layout)), BLEED_MAX);
    if (de.style.getPropertyValue('--theme-bg-bleed') !== px + 'px') {
      de.style.setProperty('--theme-bg-bleed', px + 'px');
    }
    return px;
  };

  let frame = 0;
  /** rAF 合并：同一帧里多次触发只量一次 */
  const sync = () => {
    if (frame) return;
    const raf = root.requestAnimationFrame || (f => setTimeout(f, 16));
    frame = raf(() => { frame = 0; apply(); });
  };

  let watching = false;
  const watch = () => {
    sync();
    if (watching) return;
    watching = true;
    root.addEventListener('resize', sync, { passive: true });
    root.addEventListener('orientationchange', sync, { passive: true });
    root.addEventListener('load', sync, { passive: true });
    if (root.visualViewport) {
      root.visualViewport.addEventListener('resize', sync, { passive: true });
      root.visualViewport.addEventListener('scroll', sync, { passive: true });
    }
    // 内容晚一步长出来（图片解码、表格懒加载）也补量两次
    [600, 2000].forEach(ms => setTimeout(sync, ms));
    // 表格重渲染时宽度可能变，但 main 的盒子宽度不变 → ResizeObserver 看不到，只能观察子节点
    try {
      const mo = new root.MutationObserver(sync);
      const doc = root.document;
      if (doc.body) mo.observe(doc.body, { childList: true, subtree: true });
      else doc.addEventListener('DOMContentLoaded', () => mo.observe(doc.body, { childList: true, subtree: true }), { once: true });
    } catch { /* 没有 MutationObserver 就只留上面几路 */ }
  };

  const now = () => {
    const de = root.document.documentElement, view = root.visualViewport;
    return `--theme-bg-bleed = ${de.style.getPropertyValue('--theme-bg-bleed') || '(未设置)'}`
      + `\n可视视口 ${view ? Math.round(view.width) : root.innerWidth}px`
      + `${view ? `（scale ${view.scale.toFixed(3)}）` : ''} / 布局视口 ${de.clientWidth}px`;
  };

  const util = {
    version: VERSION,
    watch,
    apply,
    resync: () => { const px = apply(); console.info(`${TAG} 重新量到 ${px}px`); return px; },
    now,
  };

  root.VNDBSkinBleed = util;
  try { if (typeof module !== 'undefined' && module.exports) module.exports = util; } catch { /* 不是给 Node 用的 */ }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
