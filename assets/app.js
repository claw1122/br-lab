/* BR LAB — 페이지 공용 (토스트 · 시계 · 시즌 토글 · 배경 눈) */
(function () {
  'use strict';

  const D = window.BRData;
  if (!D) return;
  const $ = (sel, root) => (root || document).querySelector(sel);

  /* ── 토스트 ────────────────────────────────────────────── */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2400);
  }
  window.BRUI = { toast };

  /* ── 빌드 표기 · 시계 ──────────────────────────────────── */
  const meta = D.meta;
  const buildTag = $('#build-tag');
  if (buildTag) buildTag.textContent = meta.version + ' · three.js ' + meta.build;

  function clockTick() {
    const now = new Date();
    const t = D.util.pad(now.getHours()) + ':' + D.util.pad(now.getMinutes()) + ':' + D.util.pad(now.getSeconds());
    const f = $('#footer-clock');
    if (f) f.textContent = 'KST ' + t;
    const w = $('#world-clock');
    if (w) w.textContent = t.slice(0, 5);
  }
  clockTick();
  setInterval(clockTick, 1000);

  /* ── 시즌 토글 ────────────────────────────────────────── */
  const seasonBtn = $('#season-toggle');
  function applySeason(on) {
    document.body.classList.toggle('season-christmas', on);
    document.body.classList.toggle('season-off', !on);
    if (seasonBtn) seasonBtn.setAttribute('aria-pressed', String(on));
    try { localStorage.setItem('brlab.season', on ? 'christmas' : 'off'); } catch (err) { /* 저장 불가 시 무시 */ }
    if (window.BRWorld) window.BRWorld.setSeason(on);
  }
  let savedSeason = null;
  try { savedSeason = localStorage.getItem('brlab.season'); } catch (err) { /* noop */ }
  applySeason(savedSeason ? savedSeason === 'christmas' : meta.isDecember);
  if (seasonBtn) seasonBtn.addEventListener('click', () => applySeason(!document.body.classList.contains('season-christmas')));
  // 3D 월드가 나중에 준비되면 현재 시즌을 한 번 더 맞춘다
  window.addEventListener('brworld:ready', () => {
    if (window.BRWorld) window.BRWorld.setSeason(document.body.classList.contains('season-christmas'));
  });

  /* ── 배경 눈 (canvas) ─────────────────────────────────── */
  (function snow() {
    const canvas = $('#snow-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    let flakes = [];
    let raf = null;

    function resize() {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(120, Math.round((w * h) / 18000));
      flakes = new Array(count).fill(0).map(() => ({
        x: Math.random() * w, y: Math.random() * h,
        r: 0.7 + Math.random() * 2.1, s: 0.25 + Math.random() * 0.75,
        d: Math.random() * Math.PI * 2, o: 0.25 + Math.random() * 0.55
      }));
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.s; f.d += 0.008;
        f.x += Math.sin(f.d) * 0.5;
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
        if (f.x > w + 4) f.x = -4; else if (f.x < -4) f.x = w + 4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 246, 236, ' + f.o + ')';
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    }

    function start() { if (!raf && !reduce) frame(); }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = null; } }

    resize();
    window.addEventListener('resize', () => { resize(); if (reduce) { ctx.clearRect(0, 0, w, h); } });
    document.addEventListener('visibilitychange', () => { document.hidden ? stop() : start(); });
    if (reduce) {
      // 정지 상태: 정적인 눈송이 한 장만
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250,246,236,' + (f.o * 0.7) + ')'; ctx.fill();
      }
    } else {
      start();
    }
  })();
})();
