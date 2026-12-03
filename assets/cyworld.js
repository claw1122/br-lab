/* BR LAB — 싸이월드 미니홈피 (TODAY/TOTAL · BGM 합성 · 일촌평 · 미니룸 핫스팟)
 * 저장은 전부 이 브라우저 localStorage에만. 서버 전송 없음.
 */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const pad4 = (n) => String(n).padStart(4, '0');
  const store = {
    get(k, d) {
      try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } }
  };

  /* ── TODAY / TOTAL ────────────────────────────────────── */
  function stamp() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function bumpVisits() {
    const today = stamp();
    const saved = store.get('brlab.visit', null);
    let state;
    if (!saved || typeof saved !== 'object') {
      state = { day: today, today: 1, total: 1 };
    } else if (saved.day === today) {
      state = { day: today, today: (saved.today || 0) + 1, total: (saved.total || 0) + 1 };
    } else {
      state = { day: today, today: 1, total: (saved.total || 0) + 1 };
    }
    store.set('brlab.visit', state);
    return state;
  }
  const visits = bumpVisits();
  const todayEl = $('#today-count');
  const totalEl = $('#total-count');
  if (todayEl) todayEl.textContent = pad4(visits.today);
  if (totalEl) totalEl.textContent = pad4(visits.total);

  /* ── 일촌평 ───────────────────────────────────────────── */
  const GB_KEY = 'brlab.guestbook.v1';
  function seedGuestbook() {
    const now = Date.now();
    return [
      { name: 'ㅎ 하티비잡스', text: '사장님, 오늘 봇 10종 모두 정상 가동 중입니다. 커피 한 잔 하세요 ☕', ts: now - 1000 * 60 * 92 },
      { name: '방문자', text: '미니룸 모니터 3대 부럽습니다… 자동화 결과물 보고 갑니다!', ts: now - 1000 * 60 * 60 * 26 },
      { name: '멘티 A', text: '다음 과제도 열심히 해볼게요. 스터디실에서 봬요 🙌', ts: now - 1000 * 60 * 60 * 50 }
    ];
  }
  let gb = store.get(GB_KEY, null);
  if (!Array.isArray(gb)) { gb = seedGuestbook(); store.set(GB_KEY, gb); }

  function fmt(ts) {
    const d = new Date(ts);
    const diff = Date.now() - ts;
    if (diff < 60000) return '방금';
    if (diff < 3600000) return Math.floor(diff / 60000) + '분 전';
    if (diff < 86400000) return Math.floor(diff / 3600000) + '시간 전';
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  function renderGb() {
    const list = $('#gb-list');
    if (!list) return;
    if (!gb.length) {
      list.innerHTML = '<li class="empty">첫 일촌평을 남겨 보세요.</li>';
    } else {
      list.innerHTML = gb.map((g, i) =>
        '<li><b>' + escapeHtml(g.name) + '</b><span>' + escapeHtml(g.text) + '</span><time>' + fmt(g.ts) + '</time>' +
        '<button type="button" class="gb-del" data-i="' + i + '" aria-label="삭제" style="border:0;background:none;color:#b9a683;cursor:pointer;font-size:11px;padding:0 2px">✕</button></li>'
      ).join('');
    }
    const fc = $('#friend-count');
    if (fc) {
      const names = {};
      gb.forEach((g) => { names[g.name] = 1; });
      fc.textContent = String(Object.keys(names).length + 1);
    }
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const form = $('#gb-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const nameEl = $('#gb-name');
      const textEl = $('#gb-text');
      const name = (nameEl.value || '').trim() || '방문자';
      const text = (textEl.value || '').trim();
      if (!text) { if (window.BRUI) window.BRUI.toast('한 줄 내용을 입력해 주세요.'); textEl.focus(); return; }
      gb.unshift({ name: name.slice(0, 12), text: text.slice(0, 60), ts: Date.now() });
      if (gb.length > 40) gb = gb.slice(0, 40);
      store.set(GB_KEY, gb);
      textEl.value = '';
      renderGb();
      if (window.BRUI) window.BRUI.toast('일촌평을 남겼습니다 ✏️');
    });
  }
  const gbList = $('#gb-list');
  if (gbList) {
    gbList.addEventListener('click', (e) => {
      const del = e.target.closest('.gb-del');
      if (!del) return;
      const i = Number(del.getAttribute('data-i'));
      if (!isFinite(i)) return;
      gb.splice(i, 1);
      store.set(GB_KEY, gb);
      renderGb();
    });
  }
  renderGb();

  /* ── BGM: Web Audio로 만드는 짧은 앰비언트 루프 ─────────── */
  const Bgm = (function () {
    let ctx = null, master = null, delay = null, timer = null, playing = false;
    let step = 0;
    const CHORDS = [
      [220.0, 277.18, 329.63, 415.30], // A2 C#3 E3 G#3  (Amaj7)
      [185.0, 220.0, 277.18, 329.63], // F#2 A2 C#3 E3  (F#m7)
      [146.83, 185.0, 220.0, 277.18], // D2 F#2 A2 C#3  (Dmaj7)
      [164.81, 207.65, 246.94, 329.63] // E2 G#2 B2 E3  (E)
    ];
    const PADS = [];

    function ensure() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.6;
      delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.42;
      const fb = ctx.createGain(); fb.gain.value = 0.28;
      const wet = ctx.createGain(); wet.gain.value = 0.32;
      lp.connect(master);
      lp.connect(delay);
      delay.connect(fb); fb.connect(delay);
      delay.connect(wet); wet.connect(master);
      master.connect(ctx.destination);

      // 패드: 4개 보이스(사인+트라이앵글 살짝)
      for (let v = 0; v < 4; v++) {
        const osc = ctx.createOscillator();
        osc.type = v === 3 ? 'sine' : 'triangle';
        const g = ctx.createGain(); g.gain.value = 0.045;
        const det = ctx.createOscillator(); det.frequency.value = 0.07 + v * 0.013;
        const detG = ctx.createGain(); detG.gain.value = 1.6;
        det.connect(detG); detG.connect(osc.detune); det.start();
        osc.connect(g); g.connect(lp); osc.start();
        PADS.push({ osc, gain: g });
      }
      return ctx;
    }

    function setChord(i) {
      if (!ctx) return;
      const ch = CHORDS[i % CHORDS.length];
      const t = ctx.currentTime;
      PADS.forEach((p, k) => {
        p.osc.frequency.cancelScheduledValues(t);
        p.osc.frequency.setTargetAtTime(ch[k], t, 0.65);
        p.gain.gain.setTargetAtTime(0.032 + (k === 0 ? 0.018 : 0), t, 0.8);
      });
    }

    function pluck(freq, when, vol) {
      if (!ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(vol || 0.05, when + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 1.15);
      o.connect(g); g.connect(master);
      o.start(when); o.stop(when + 1.2);
    }

    function tick() {
      if (!ctx) return;
      const ch = CHORDS[Math.floor(step / 8) % CHORDS.length];
      if (step % 8 === 0) setChord(Math.floor(step / 8));
      const note = ch[step % 4] * 2;
      pluck(note, ctx.currentTime + 0.01, 0.035);
      if (step % 8 === 6) pluck(ch[(step + 2) % 4] * 4, ctx.currentTime + 0.01, 0.018);
      step++;
    }

    function setVolume(v) {
      if (!master || !ctx) return;
      const target = Math.max(0, Math.min(1, v)) * 0.42;
      master.gain.setTargetAtTime(playing ? target : 0, ctx.currentTime, 0.15);
    }

    return {
      async toggle() {
        const c = ensure();
        if (!c) { if (window.BRUI) window.BRUI.toast('이 브라우저는 Web Audio를 지원하지 않습니다.'); return false; }
        if (c.state === 'suspended') { try { await c.resume(); } catch (e) { /* 무시 */ } }
        playing = !playing;
        if (playing) {
          setChord(0); step = 0;
          master.gain.setTargetAtTime(0.16, c.currentTime, 0.6);
          timer = setInterval(tick, 850);
          tick();
        } else {
          master.gain.setTargetAtTime(0, c.currentTime, 0.25);
          clearInterval(timer);
          timer = null;
        }
        return playing;
      },
      volume(v) { setVolume(v); },
      isPlaying() { return playing; }
    };
  })();

  const bgmBtn = $('#bgm-toggle');
  const bgmBox = $('#bgm-box');
  const volEl = $('#bgm-vol');
  if (bgmBtn) {
    bgmBtn.addEventListener('click', async () => {
      const on = await Bgm.toggle();
      bgmBtn.setAttribute('aria-pressed', String(!!on));
      bgmBtn.textContent = on ? '❚❚' : '▶';
      if (bgmBox) bgmBox.classList.toggle('playing', !!on);
      if (window.BRUI) window.BRUI.toast(on ? 'BGM 재생 — Web Audio로 합성한 앰비언트' : 'BGM 정지');
    });
  }
  if (volEl) {
    volEl.addEventListener('input', () => Bgm.volume(Number(volEl.value) / 100));
    Bgm.volume(Number(volEl.value) / 100);
  }

  /* ── 미니룸 핫스팟 ────────────────────────────────────── */
  document.querySelectorAll('.hotspot[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-goto');
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (window.BRUI) window.BRUI.toast(btn.textContent.trim() + ' 이동');
    });
  });

  window.BRCy = { visits, reloadGuestbook: renderGb };
})();
