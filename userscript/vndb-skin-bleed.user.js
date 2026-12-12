// ==UserScript==
// @name         VNDB Skin Right Edge
// @name:zh-CN   VNDB 皮肤右缘补丁
// @namespace    https://github.com/nikaidou-amane/vndb-skins
// @version      1.0.0
// @description  把「图在右上角」的皮肤背景图补到手机屏幕真正的右缘：量出「可视视口 − 布局视口」写进 --theme-bg-bleed
// @author       nikaidou-amane
// @match        https://vndb.org/*
// @run-at       document-start
// @grant        none
// @updateURL    https://raw.githubusercontent.com/nikaidou-amane/vndb-skins/main/userscript/vndb-skin-bleed.user.js
// @downloadURL  https://raw.githubusercontent.com/nikaidou-amane/vndb-skins/main/userscript/vndb-skin-bleed.user.js
// ==/UserScript==

/* ==========================================================================
   这是什么
   --------------------------------------------------------------------------
   主题 CSS 里图贴在**页面右上角**（`--theme-bg-pos: right top`，仓库 custom/ 里 20 套），
   但 body 背景的定位区域只有**布局视口**那么宽（`100%` / `vw` 都按它算）。
   手机浏览器（桌面版网站模式布局视口恒 980；内容更宽时 Chrome 的 shrink-to-fit 也一样）
   会把整页缩小显示，于是「可视视口」比「布局视口」宽出一截 —— **图片右边就空出那一截**，
   只看得见页面底色（实测 1220px 截图里图片右缘停在 1178px，缺 3.4%）。

   本脚本只做一件事：量出那一截，写进 <html> 的**行内** `--theme-bg-bleed`。
   主题 CSS 里 `--theme-bg-bleed: 4vw` 是**兜底值**（不装本脚本、只贴 Custom CSS 时用），
   行内样式优先级更高，会把它盖掉。

   ⚠️ 三个要点（改之前先看）
     1. 公式 = `visualViewport.width + visualViewport.offsetLeft − documentElement.clientWidth`
        （可视视口 − 布局视口）。等于 0 就写 0px —— **没有空隙时一寸都不裁**。
     2. **不要**用 `scrollWidth − clientWidth`：手机上 scrollWidth 会被夹到 ≥ 可视视口宽，
        无头实测「布局视口 980、内容 1014」时它报 1220，量出来偏大。
     3. 改 vnlist 的列/展示设置、转屏、换页、表格重渲染都会改变这个差值 →
        下面挂了 resize / orientationchange / visualViewport / MutationObserver 几路，全部 rAF 合并。
     4. 上限 240px：万一量出离谱的值（奇怪页面 / 极端缩放），至少别把图裁得只剩一条。

   ⚠️ 与每日皮肤脚本（vndb-daily-skin.user.js）**互不依赖**：那个负责"今天用哪套皮肤"，
      这个只负责"右上角的图贴到屏幕右缘"。各自装、各自升级。

   ⚠️ 自己怎么更新：走 raw.githubusercontent.com（max-age=300，5 分钟），不用 jsDelivr
      （@main 有 7 天缓存）。改脚本记得升 @version。
   ========================================================================== */

(() => {
  'use strict';

  const VERSION = '1.0.0';
  const BLEED_MAX = 240;
  const TAG = '[vndb-skin-bleed]';

  /** 量一次并写进 <html> 的行内 `--theme-bg-bleed`（行内优先级高于主题 CSS 的 :root） */
  const apply = () => {
    const de = document.documentElement;
    if (!de) return 0;
    const vv = window.visualViewport;
    const layout = de.clientWidth || window.innerWidth || 0;
    const visible = vv ? vv.width + vv.offsetLeft : window.innerWidth;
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
    const raf = window.requestAnimationFrame || (f => setTimeout(f, 16));
    frame = raf(() => { frame = 0; apply(); });
  };

  const watch = () => {
    sync();
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });
    window.addEventListener('load', sync, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', sync, { passive: true });
      window.visualViewport.addEventListener('scroll', sync, { passive: true });
    }
    // 内容晚一步长出来（图片解码、表格懒加载）也补量两次
    [600, 2000].forEach(ms => setTimeout(sync, ms));
    // 表格重渲染时宽度可能变，但 main 的盒子宽度不变 → ResizeObserver 看不到，只能观察子节点
    try {
      const mo = new MutationObserver(sync);
      if (document.body) mo.observe(document.body, { childList: true, subtree: true });
      else document.addEventListener('DOMContentLoaded', () => mo.observe(document.body, { childList: true, subtree: true }), { once: true });
    } catch { /* 没有 MutationObserver 就只留上面几路 */ }
  };

  /* 控制台小工具：vndbSkinBleed.now() / vndbSkinBleed.resync() */
  try {
    (typeof unsafeWindow !== 'undefined' ? unsafeWindow : window).vndbSkinBleed = {
      version: VERSION,
      now: () => {
        const de = document.documentElement, vv = window.visualViewport;
        return `--theme-bg-bleed = ${de.style.getPropertyValue('--theme-bg-bleed') || '(未设置)'}`
          + `\n可视视口 ${vv ? Math.round(vv.width) : window.innerWidth}px`
          + `${vv ? `（scale ${vv.scale.toFixed(3)}）` : ''} / 布局视口 ${de.clientWidth}px`;
      },
      resync: () => { const px = apply(); console.info(`${TAG} 重新量到 ${px}px`); return px; },
    };
  } catch { /* ignore */ }

  watch();
})();
