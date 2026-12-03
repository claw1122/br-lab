/* BR LAB — 현황판 UI (KPI · 프로젝트 · 타임라인 · 자동화 · 눈 · 모달) */
(function () {
  'use strict';

  const D = window.BRData;
  if (!D) return;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ── 토스트 / 모달 ─────────────────────────────────────── */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 2400);
  }

  let lastFocus = null;
  function openModal(html, opts) {
    const modal = $('#modal');
    const content = $('#modal-content');
    if (!modal || !content) return;
    lastFocus = document.activeElement;
    content.innerHTML = html;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    const focusTarget = modal.querySelector('button, input, a');
    if (focusTarget) focusTarget.focus({ preventScroll: true });
    if (opts && typeof opts.onReady === 'function') opts.onReady(modal);
  }
  function closeModal() {
    const modal = $('#modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $('#modal-close') && $('#modal-close').addEventListener('click', closeModal);
  $('#modal') && $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModal(); if (window.BRWorld) window.BRWorld.closeHud(); }
  });

  window.BRUI = {
    toast, openModal, closeModal, esc,
    scrollTo(id) {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  /* ── 헤더 메타 ─────────────────────────────────────────── */
  const meta = D.meta;
  const todayEl = $('#today-text');
  if (todayEl) todayEl.textContent = 'TODAY IS ' + meta.todayText;
  const weekNo = $('#week-no');
  if (weekNo) weekNo.textContent = 'W' + meta.weekNo;
  const buildTag = $('#build-tag');
  if (buildTag) buildTag.textContent = meta.version + ' · three.js ' + meta.build;
  const mhSince = $('#mh-since-tag');
  if (mhSince) mhSince.textContent = 'SINCE ' + new Date().getFullYear();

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

  /* ── KPI ───────────────────────────────────────────────── */
  function renderKpi() {
    const s = D.summary();
    const set = (id, v, unit) => {
      const el = $('#' + id);
      if (el) el.innerHTML = v + '<span>' + unit + '</span>';
    };
    set('kpi-active', s.active, '건');
    set('kpi-week', s.weekEvents, '건');
    set('kpi-auto', s.automations, '종');
    set('kpi-pending', s.pending, '건');
    set('kpi-done', s.done, '건');
    const foot = (id, txt) => { const el = $('#' + id); if (el) el.textContent = txt; };
    foot('kpi-active-foot', '예정 ' + s.scheduled + '건 별도');
    foot('kpi-week-foot', '7일 타임라인 · 오늘 ' + (D.thisWeek().find((d) => d.isToday) || { items: [] }).items.length + '건');
    foot('kpi-auto-foot', '미니봇 ' + D.BOTS.length + '종 중 가동 ' + s.automations + '종');
    foot('kpi-pending-foot', '승인·검토 대기');
    foot('kpi-done-foot', '완료 누적');
  }

  /* ── 프로젝트 ──────────────────────────────────────────── */
  const CATS = ['전체', '멘토링·강의', '컨설팅·전문가 풀', '채용', '콘텐츠·자동화'];
  let activeCat = '전체';
  let searchTerm = '';

  function renderFilters() {
    const wrap = $('#filter-tabs');
    if (!wrap) return;
    wrap.innerHTML = CATS.map((c) => {
      const n = c === '전체' ? D.PROJECTS.length : D.PROJECTS.filter((p) => p.cat === c).length;
      return '<button class="chip" type="button" role="tab" data-cat="' + esc(c) + '" aria-selected="' + (c === activeCat) + '">' +
        esc(c) + '<span class="count">' + n + '</span></button>';
    }).join('');
  }

  function projectMatches(p) {
    if (activeCat !== '전체' && p.cat !== activeCat) return false;
    if (!searchTerm) return true;
    const hay = (p.title + ' ' + p.desc + ' ' + p.cat + ' ' + p.meta.join(' ') + ' ' + p.status).toLowerCase();
    return hay.indexOf(searchTerm.toLowerCase()) !== -1;
  }

  function renderProjects() {
    const grid = $('#project-grid');
    if (!grid) return;
    const list = D.PROJECTS.filter(projectMatches);
    if (!list.length) {
      grid.innerHTML = '<div class="empty">조건에 맞는 프로젝트가 없습니다. 검색어나 카테고리를 바꿔 보세요.</div>';
      return;
    }
    grid.innerHTML = list.map((p) => {
      const zone = D.ZONES.find((z) => z.id === p.zone);
      return '<article class="pcard" data-id="' + p.id + '">' +
        '<div class="pcard-top"><span class="pcard-cat">' + esc(p.cat) + '</span>' +
        '<span class="badge" data-status="' + esc(p.status) + '">' + esc(p.status) + '</span></div>' +
        '<h3>' + esc(p.title) + '</h3>' +
        '<p>' + esc(p.desc) + '</p>' +
        '<div class="pcard-meta">' + p.meta.map((m) => '<span class="tag">' + esc(m) + '</span>').join('') + '</div>' +
        '<div class="progress" aria-label="진행률 ' + p.progress + '%"><i style="width:' + p.progress + '%"></i></div>' +
        '<div class="pcard-foot"><span>다음: ' + esc(p.next) + '</span>' +
        (zone ? '<button class="zone-link" type="button" data-zone="' + zone.id + '">' + zone.emoji + ' ' + esc(zone.short) + ' 방 →</button>' : '') +
        '</div></article>';
    }).join('');
  }

  function projectModal(p) {
    const zone = D.ZONES.find((z) => z.id === p.zone);
    const rows = [
      ['카테고리', p.cat], ['상태', p.status], ['다음 일정', p.next],
      ['메타', p.meta.join(' · ')], ['진행률', p.progress + '%'],
      ['담당 방', zone ? zone.emoji + ' ' + zone.name : '—']
    ];
    openModal(
      '<h3 id="modal-title">' + esc(p.title) + '</h3>' +
      '<p class="m-sub">' + esc(p.cat) + ' · <span class="badge" data-status="' + esc(p.status) + '" style="margin-left:0">' + esc(p.status) + '</span></p>' +
      '<div class="modal-body">' +
      '<p style="margin:0;font-size:13px;color:var(--ink-soft);line-height:1.6">' + esc(p.desc) + '</p>' +
      '<div class="progress"><i style="width:' + p.progress + '%"></i></div>' +
      rows.map((r) => '<div class="kv"><b>' + r[0] + '</b><span>' + esc(r[1]) + '</span></div>').join('') +
      '</div>' +
      '<div class="modal-actions">' +
      (zone ? '<button class="btn btn-primary btn-sm" type="button" data-warp="' + zone.id + '">🪐 ' + esc(zone.short) + ' 방으로 워프</button>' : '') +
      '<button class="btn btn-sm" type="button" data-instruct="' + esc(p.title) + '">💬 이 건으로 지시 남기기</button>' +
      '</div>'
    );
  }

  function bindProjectEvents() {
    const grid = $('#project-grid');
    if (!grid) return;
    grid.addEventListener('click', (e) => {
      const zoneBtn = e.target.closest('[data-zone]');
      if (zoneBtn) {
        e.stopPropagation();
        const id = zoneBtn.getAttribute('data-zone');
        document.getElementById('world').scrollIntoView({ behavior: 'smooth' });
        setTimeout(() => { if (window.BRWorld) window.BRWorld.focusZone(id); }, 420);
        return;
      }
      const card = e.target.closest('.pcard');
      if (card) {
        const p = D.PROJECTS.find((x) => x.id === card.getAttribute('data-id'));
        if (p) projectModal(p);
      }
    });

    const tabs = $('#filter-tabs');
    if (tabs) {
      tabs.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cat]');
        if (!b) return;
        activeCat = b.getAttribute('data-cat');
        $$('#filter-tabs .chip').forEach((c) => c.setAttribute('aria-selected', String(c === b)));
        renderProjects();
      });
    }
    const search = $('#project-search');
    if (search) {
      let t = null;
      search.addEventListener('input', () => {
        clearTimeout(t);
        t = setTimeout(() => { searchTerm = search.value.trim(); renderProjects(); }, 120);
      });
    }
  }

  /* ── 이번 주 타임라인 ──────────────────────────────────── */
  function renderWeek() {
    const grid = $('#week-grid');
    if (!grid) return;
    const days = D.thisWeek();
    const first = days[0], last = days[6];
    const range = $('#week-range');
    if (range) range.textContent = '(' + first.month + '.' + first.date + ' – ' + last.month + '.' + last.date + ')';
    grid.innerHTML = days.map((d) => {
      const cls = 'day-col' + (d.isToday ? ' is-today' : '') + (d.isPast ? ' is-past' : '');
      const items = d.items.length
        ? d.items.map((it) => '<div class="ev ' + it.kind + '"><time>' + it.t + '</time><span class="evt">' + esc(it.title) + '</span></div>').join('')
        : '<div class="day-empty">비어 있음</div>';
      return '<div class="' + cls + '" data-ymd="' + d.ymd + '">' +
        '<div class="day-head"><b>' + d.label + '</b><span>' + d.month + '/' + d.date + (d.isToday ? ' · TODAY' : '') + '</span></div>' +
        items + '</div>';
    }).join('');
  }

  /* ── 자동화 카드 ──────────────────────────────────────── */
  function renderAutomations() {
    const grid = $('#auto-grid');
    if (!grid) return;
    const list = D.automations();
    grid.innerHTML = list.map((b) => {
      const zone = D.ZONES.find((z) => z.id === b.zone);
      const soon = b.nextIn <= 90;
      const icon = b.last.kind === 'video' ? '▶' : b.last.kind === 'list' ? '☰' : '¶';
      return '<article class="acard" data-bot="' + b.id + '">' +
        '<div class="acard-head"><div class="acard-emoji">' + b.emoji + '</div>' +
        '<div style="min-width:0"><h4>' + esc(b.name) + '</h4><div class="cycle">' + esc(b.ruleText) + ' · ' + esc(zone ? zone.short : '—') + '</div></div>' +
        '<span class="status' + (soon ? ' wait' : '') + '">' + (soon ? '곧 실행' : '가동') + '</span></div>' +
        '<div class="next">다음 실행 <b>' + esc(b.nextText) + '</b></div>' +
        '<div class="result"><div class="thumb">' + icon + '</div>' +
        '<div class="r-body"><div class="r-title">' + esc(b.last.title) + '</div><div class="r-meta">' + esc(b.last.meta) + '</div></div>' +
        '<button class="r-open" type="button" data-result="' + b.id + '">결과물</button></div>' +
        '</article>';
    }).join('');
  }

  function resultModal(bot) {
    const isVideo = bot.last.kind === 'video';
    const body = isVideo
      ? '<div class="video-mock"><span class="chip-demo">SAMPLE · 모의 결과물</span><span class="play">▶</span>' +
        '<div class="cap"><b>' + esc(bot.last.title) + '</b>' + esc(bot.last.meta) + '</div></div>' +
        '<p class="hint" style="text-align:center;margin:6px 0 0">실제 발행 링크를 연결하면 이 자리에 영상이 재생됩니다. 지금은 샘플 카드입니다.</p>'
      : '<div class="kv"><b>실행 시각</b><span>' + esc(bot.last.meta) + '</span></div>' +
        '<div class="kv"><b>결과 요약</b><span>' + esc(bot.last.title) + '</span></div>' +
        '<div class="kv"><b>담당 방</b><span>' + esc((D.ZONES.find((z) => z.id === bot.zone) || {}).name || '—') + '</span></div>' +
        '<p class="hint" style="margin:4px 0 0">실제 결과 파일(리포트·시트)을 연결하면 여기에서 열립니다.</p>';
    openModal(
      '<h3 id="modal-title">' + bot.emoji + ' ' + esc(bot.name) + ' 결과물</h3>' +
      '<p class="m-sub">' + esc(bot.ruleText) + ' · ' + esc(bot.duty) + '</p>' +
      '<div class="modal-body">' + body + '</div>' +
      '<div class="modal-actions">' +
      '<button class="btn btn-primary btn-sm" type="button" data-instruct="' + esc(bot.name) + ' 오늘 결과물 다시 확인해줘">💬 이 봇에게 지시</button>' +
      '<button class="btn btn-sm" type="button" data-warp="' + bot.zone + '">🪐 담당 방 보기</button>' +
      '</div>'
    );
  }

  /* ── 공용 액션 (모달 내부 버튼) ────────────────────────── */
  document.addEventListener('click', (e) => {
    const warp = e.target.closest('[data-warp]');
    if (warp) {
      const id = warp.getAttribute('data-warp');
      closeModal();
      document.getElementById('world').scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => { if (window.BRWorld) window.BRWorld.focusZone(id); }, 420);
      return;
    }
    const inst = e.target.closest('[data-instruct]');
    if (inst) {
      const text = inst.getAttribute('data-instruct');
      closeModal();
      if (window.BRVoice) window.BRVoice.prefill(text);
      else document.getElementById('chat-input').value = text;
      document.getElementById('console').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const res = e.target.closest('[data-result]');
    if (res) {
      const bot = D.BOTS.find((b) => b.id === res.getAttribute('data-result'));
      if (bot) resultModal(bot);
      return;
    }
    const acard = e.target.closest('.acard');
    if (acard && !e.target.closest('button')) {
      const bot = D.BOTS.find((b) => b.id === acard.getAttribute('data-bot'));
      if (bot && window.BRVoice) window.BRVoice.openBot(bot.id);
    }
  });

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

  /* ── 인쇄 ─────────────────────────────────────────────── */
  const printBtn = $('#print-btn');
  if (printBtn) printBtn.addEventListener('click', () => window.print());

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

  /* ── 기타 버튼 ────────────────────────────────────────── */
  const wtBtn = $('#week-today-btn');
  if (wtBtn) wtBtn.addEventListener('click', () => {
    const el = $('.day-col.is-today');
    if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  });

  /* ── 부팅 ─────────────────────────────────────────────── */
  renderKpi();
  renderFilters();
  renderProjects();
  renderWeek();
  renderAutomations();
  bindProjectEvents();

  window.BRApp = { renderKpi, renderProjects, renderAutomations, renderWeek };
})();
