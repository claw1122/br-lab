/* BR LAB — 미니봇 10종 · 음성 회의 · 지시함 · AI 두뇌
 * - 봇 카드/모달, 원탁 회의(12명), Web Speech(ko-KR) 음성 입력·출력
 * - AI 모드: 내장(로컬) / Cloudflare Worker 프록시 / Gemini / OpenAI
 * - API 키는 localStorage에만 저장. 저장소 코드에는 어떤 키도 넣지 않는다.
 */
(function () {
  'use strict';

  const D = window.BRData;
  if (!D) return;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.prototype.slice.call(document.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m) => { if (window.BRUI) window.BRUI.toast(m); };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } }
  };

  /* ── 봇 카드 ─────────────────────────────────────────── */
  function renderBotGrid() {
    const grid = $('#bot-grid');
    if (!grid) return;
    grid.innerHTML = D.BOTS.map((b) => {
      const z = D.ZONES.find((x) => x.id === b.zone);
      return '<article class="botcard" data-bot="' + b.id + '" role="button" tabindex="0" aria-label="' + esc(b.name) + ' 상세 보기">' +
        '<div class="avatar">' + b.emoji + '</div>' +
        '<div style="min-width:0"><h4>' + esc(b.name) + ' <span class="tag">' + esc(z ? z.short : '') + '</span></h4>' +
        '<p>' + esc(D.ruleToText(b.rule)) + ' · ' + esc(b.last.title) + '</p></div>' +
        '<span class="dotlamp" aria-hidden="true"></span></article>';
    }).join('');
  }

  function openBot(id) {
    const b = D.BOTS.find((x) => x.id === id);
    if (!b) return;
    const z = D.ZONES.find((x) => x.id === b.zone);
    const n = D.nextRun(b.rule, new Date());
    const nextText = (n.getMonth() + 1) + '.' + String(n.getDate()).padStart(2, '0') + ' (' + D.util.DAY_KO[n.getDay()] + ') ' +
      String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
    window.BRUI.openModal(
      '<h3 id="modal-title">' + b.emoji + ' ' + esc(b.name) + '</h3>' +
      '<p class="m-sub">담당 방 · ' + esc(z ? z.name : '—') + '</p>' +
      '<div class="modal-body">' +
      '<div class="kv"><b>주기</b><span>' + esc(D.ruleToText(b.rule)) + '</span></div>' +
      '<div class="kv"><b>다음 실행</b><span>' + esc(nextText) + '</span></div>' +
      '<div class="kv"><b>상태</b><span>가동 중 · 최근 실행 ' + esc(b.last.meta) + '</span></div>' +
      '<div class="kv"><b>담당 업무</b><span>' + esc(b.duty) + '</span></div>' +
      '<div class="kv"><b>최근 결과</b><span>' + esc(b.last.title) + '</span></div>' +
      '<div class="kv"><b>순찰 경로</b><span>' + b.patrol.map((p) => { const zz = D.ZONES.find((x) => x.id === p); return zz ? zz.short : p; }).join(' → ') + '</span></div>' +
      '</div>' +
      '<div class="modal-actions">' +
      '<button class="btn btn-primary btn-sm" type="button" data-bot-instruct="' + esc(b.name) + '">💬 이 봇에게 지시</button>' +
      '<button class="btn btn-sm" type="button" data-bot-zone="' + b.zone + '">🪐 담당 방으로</button>' +
      '<button class="btn btn-sm" type="button" data-bot-meet="1">📢 회의 소집</button>' +
      '</div>'
    );
  }

  document.addEventListener('click', (e) => {
    const card = e.target.closest('.botcard');
    if (card) { openBot(card.getAttribute('data-bot')); return; }
    const bi = e.target.closest('[data-bot-instruct]');
    if (bi) {
      window.BRUI.closeModal();
      prefill(bi.getAttribute('data-bot-instruct') + ': ');
      $('#console').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const bz = e.target.closest('[data-bot-zone]');
    if (bz) {
      window.BRUI.closeModal();
      document.getElementById('world').scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => { if (window.BRWorld) window.BRWorld.focusZone(bz.getAttribute('data-bot-zone')); }, 420);
      return;
    }
    if (e.target.closest('[data-bot-meet]')) { window.BRUI.closeModal(); startMeeting(); return; }
    if (e.target.closest('[data-action="meeting"]')) { startMeeting(); return; }
  });
  document.addEventListener('keydown', (e) => {
    const card = e.target.closest && e.target.closest('.botcard');
    if (card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openBot(card.getAttribute('data-bot')); }
  });

  /* ── 채팅 로그 ───────────────────────────────────────── */
  const chatLog = $('#chat-log');
  const chatInput = $('#chat-input');
  let chatHistory = [];

  function addMsg(who, text, cls) {
    if (!chatLog) return;
    const div = document.createElement('div');
    div.className = 'msg ' + (cls || 'bot');
    if (who) {
      const w = document.createElement('span');
      w.className = 'who';
      w.textContent = who;
      div.appendChild(w);
    }
    div.appendChild(document.createTextNode(text));
    chatLog.appendChild(div);
    chatLog.scrollTop = chatLog.scrollHeight;
    return div;
  }
  function prefill(text) {
    if (!chatInput) return;
    chatInput.value = text;
    chatInput.focus();
  }

  addMsg('', '안녕하세요. 하티비잡스입니다. 봇 10종과 9개 방을 관리하고 있어요. "오늘 브리핑"이라고 말해 보세요.', 'sys');
  (function welcome() {
    const s = D.summary();
    const t = todayItems();
    addMsg('하티비잡스', t.month + '/' + t.date + ' (' + t.label + ')입니다. 진행 중 ' + s.active + '건, 이번 주 일정 ' + s.weekEvents +
      '건, 대기·심사 ' + s.pending + '건이에요. 지금은 봇 10종이 모두 가동 중입니다.', 'bot');
  })();

  /* ── 음성 출력 ───────────────────────────────────────── */
  const tts = {
    supported: typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined',
    enabled: true,
    voice: null,
    pickVoice() {
      if (!this.supported) return null;
      const vs = window.speechSynthesis.getVoices() || [];
      this.voice = vs.find((v) => /ko(-|_)?KR/i.test(v.lang)) || vs.find((v) => /^ko/i.test(v.lang)) || null;
      return this.voice;
    },
    speak(text, onEnd) {
      if (!this.supported) { if (onEnd) onEnd(); return; }
      if (!this.enabled) { if (onEnd) onEnd(); return; }
      try {
        window.speechSynthesis.cancel();
        const u = new window.SpeechSynthesisUtterance(String(text).replace(/\[[^\]]+\]/g, ' ').slice(0, 600));
        u.lang = 'ko-KR';
        u.rate = 1.02; u.pitch = 1.0;
        const v = this.voice || this.pickVoice();
        if (v) u.voice = v;
        u.onend = () => { if (onEnd) onEnd(); };
        u.onerror = () => { if (onEnd) onEnd(); };
        window.speechSynthesis.speak(u);
      } catch (e) {
        if (onEnd) onEnd();
      }
    },
    stop() { if (this.supported) { try { window.speechSynthesis.cancel(); } catch (e) { /* noop */ } } }
  };
  if (tts.supported && typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', () => tts.pickVoice());
  }
  tts.pickVoice();

  const speakBtn = $('#speak-btn');
  if (speakBtn) {
    speakBtn.addEventListener('click', () => {
      tts.enabled = !tts.enabled;
      speakBtn.setAttribute('aria-pressed', String(tts.enabled));
      speakBtn.textContent = tts.enabled ? '🔊' : '🔇';
      if (!tts.enabled) tts.stop();
      toast(tts.enabled ? '음성 답변 켜짐' : '음성 답변 꺼짐');
    });
  }

  /* ── 음성 입력 ───────────────────────────────────────── */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtn = $('#mic-btn');
  const voiceNote = $('#voice-note');
  let recog = null, listening = false;

  function setVoiceNote(html) { if (voiceNote) voiceNote.innerHTML = html; }
  if (!SR) {
    setVoiceNote('🎧 음성 입력(마이크)은 <b>이 브라우저에서 지원되지 않습니다</b>. 텍스트 입력은 그대로 동작합니다.');
    if (micBtn) { micBtn.disabled = false; micBtn.title = '이 브라우저는 음성 인식을 지원하지 않습니다'; }
  } else {
    setVoiceNote('🎧 음성 입력: <b>Web Speech API(ko-KR)</b> · 지원됨. 마이크 권한이 차단되면 안내가 표시되고 텍스트 입력은 계속 동작합니다.');
  }
  if (micBtn) {
    micBtn.addEventListener('click', () => {
      if (!SR) { toast('이 브라우저는 음성 인식을 지원하지 않습니다. 텍스트로 입력해 주세요.'); return; }
      if (listening) { try { recog && recog.stop(); } catch (e) { /* noop */ } return; }
      try {
        if (!recog) {
          recog = new SR();
          recog.lang = 'ko-KR';
          recog.interimResults = true;
          recog.continuous = false;
          recog.onstart = () => { listening = true; micBtn.classList.add('rec'); micBtn.setAttribute('aria-pressed', 'true'); setVoiceNote('🎙️ 듣는 중… 말씀을 마치면 자동으로 입력됩니다.'); };
          recog.onresult = (ev) => {
            let text = '';
            for (let i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript;
            if (chatInput) chatInput.value = text.trim();
            if (ev.results[ev.results.length - 1].isFinal) {
              setVoiceNote('✅ 음성 인식 완료. 필요하면 고쳐 쓰고 전송하세요.');
            }
          };
          recog.onerror = (ev) => {
            const map = {
              'not-allowed': '마이크 권한이 차단되었습니다. 브라우저 주소창의 권한 설정에서 마이크를 허용해 주세요.',
              'service-not-allowed': '음성 인식 서비스가 차단되었습니다. 텍스트로 입력해 주세요.',
              'no-speech': '소리가 들리지 않았습니다. 다시 눌러 말해 주세요.',
              'audio-capture': '마이크를 찾을 수 없습니다. 장치 연결을 확인해 주세요.',
              'network': '음성 인식 서버에 연결하지 못했습니다. 텍스트를 사용해 주세요.'
            };
            setVoiceNote('⚠️ ' + (map[ev.error] || ('음성 인식 오류(' + ev.error + ')')) + ' 텍스트 입력은 계속 동작합니다.');
            toast(map[ev.error] || '음성 인식에 실패했습니다.');
          };
          recog.onend = () => {
            listening = false;
            micBtn.classList.remove('rec');
            micBtn.setAttribute('aria-pressed', 'false');
          };
        }
        recog.start();
      } catch (e) {
        toast('마이크를 시작하지 못했습니다. 권한을 확인해 주세요.');
      }
    });
  }

  /* ── AI 두뇌 설정 ────────────────────────────────────── */
  const AI_KEY = 'brlab.ai.v1';
  let ai = store.get(AI_KEY, { mode: 'builtin', proxy: '', key: '', model: '' });
  if (!ai || typeof ai !== 'object') ai = { mode: 'builtin', proxy: '', key: '', model: '' };

  const modeEl = $('#ai-mode');
  const proxyEl = $('#ai-proxy');
  const keyEl = $('#ai-key');
  const modelEl = $('#ai-model');
  const rowProxy = $('#row-proxy');
  const rowKey = $('#row-key');
  const rowModel = $('#row-model');
  const aiState = $('#ai-state');
  const brainLabel = $('#brain-label');

  const DEFAULT_MODEL = { gemini: 'gemini-2.0-flash', openai: 'gpt-4o-mini' };

  function syncAiForm() {
    if (modeEl) modeEl.value = ai.mode || 'builtin';
    if (proxyEl) proxyEl.value = ai.proxy || '';
    if (keyEl) keyEl.value = ai.key || '';
    if (modelEl) modelEl.value = ai.model || '';
    const isProxy = ai.mode === 'proxy';
    const isKey = ai.mode === 'gemini' || ai.mode === 'openai';
    if (rowProxy) rowProxy.hidden = !isProxy;
    if (rowKey) rowKey.hidden = !isKey;
    if (rowModel) rowModel.hidden = !isKey;
    if (modelEl && isKey && !modelEl.value) modelEl.placeholder = '예: ' + DEFAULT_MODEL[ai.mode];
    const label = { builtin: '내장', proxy: 'Worker 프록시', gemini: 'Gemini', openai: 'OpenAI' }[ai.mode] || '내장';
    if (brainLabel) brainLabel.textContent = label;
    if (aiState) {
      aiState.innerHTML = ai.mode === 'builtin'
        ? '현재: 내장 두뇌 (키 필요 없음)'
        : '현재: ' + label + ' · ' + (ai.mode === 'proxy' ? (ai.proxy ? 'URL 저장됨' : 'URL 미입력') : (ai.key ? '키 저장됨(이 브라우저)' : '키 미입력'));
    }
  }
  syncAiForm();

  if (modeEl) modeEl.addEventListener('change', () => {
    ai.mode = modeEl.value;
    syncAiForm();
  });
  const aiForm = $('#ai-form');
  if (aiForm) aiForm.addEventListener('submit', (e) => {
    e.preventDefault();
    ai.mode = modeEl ? modeEl.value : 'builtin';
    ai.proxy = proxyEl ? proxyEl.value.trim() : '';
    ai.key = keyEl ? keyEl.value.trim() : '';
    ai.model = modelEl ? modelEl.value.trim() : '';
    store.set(AI_KEY, ai);
    syncAiForm();
    toast('AI 설정을 이 브라우저에 저장했습니다. 저장소에는 아무것도 기록되지 않습니다.');
  });
  const aiClear = $('#ai-clear');
  if (aiClear) aiClear.addEventListener('click', () => {
    ai.key = ''; ai.proxy = ''; ai.model = '';
    store.set(AI_KEY, ai);
    syncAiForm();
    toast('저장된 키를 지웠습니다.');
  });
  const aiTest = $('#ai-test');
  if (aiTest) aiTest.addEventListener('click', async () => {
    const saved = Object.assign({}, ai);
    ai.mode = modeEl ? modeEl.value : ai.mode;
    ai.proxy = proxyEl ? proxyEl.value.trim() : ai.proxy;
    ai.key = keyEl ? keyEl.value.trim() : ai.key;
    ai.model = modelEl ? modelEl.value.trim() : ai.model;
    toast('연결을 확인하는 중…');
    try {
      const res = await askRemote('연결 테스트입니다. "연결됨"이라고만 답해 주세요.', { test: true });
      toast('연결 성공: ' + res.slice(0, 60));
    } catch (err) {
      toast('연결 실패: ' + (err && err.message ? err.message : '알 수 없는 오류'));
      ai = saved;
      syncAiForm();
    }
  });

  /* ── 내장 두뇌 ───────────────────────────────────────── */
  function todayItems() {
    const days = D.thisWeek();
    return days.find((d) => d.isToday) || days[0];
  }
  function builtinAnswer(q) {
    const s = q.toLowerCase();
    const sum = D.summary();
    const has = (...ws) => ws.some((w) => s.indexOf(w) >= 0);

    if (has('회의', '소집')) {
      setTimeout(() => startMeeting(), 350);
      return '[하티비잡스]\n회의를 소집합니다. 12명이 티타임 라운지 원탁에 모입니다.\n[액션 아이템]\n- 회의 중에는 브리핑이 순서대로 재생됩니다\n- 끝나면 “회의 중지”로 해산할 수 있습니다';
    }
    if (has('쇼츠', '영상', '결과물', '유튜브')) {
      const b = D.BOTS.find((x) => x.id === 'shorts-bot');
      return '[하티비잡스]\n오늘 08:00 쇼츠봇이 1편을 발행했습니다: “' + b.last.title + '” (' + b.last.meta + ').\n' +
        '[쇼츠봇]\n다음 실행은 내일 08:00입니다. 소재는 AI 업무 자동화 3편 중 2편째로 잡혀 있습니다.\n' +
        '[액션 아이템]\n- 자동화 섹션에서 “결과물” 카드를 눌러 미리보기\n- 실제 채널 링크를 연결하면 영상이 그 자리에서 재생됩니다';
    }
    if (has('대기', '심사', '승인')) {
      const list = D.PROJECTS.filter((p) => p.status === '대기');
      return '[하티비잡스]\n대기·심사 ' + list.length + '건입니다.\n' +
        list.map((p, i) => (i + 1) + '. ' + p.title + ' — ' + p.desc.split('.')[0] + ' (' + p.meta.join(' · ') + ')').join('\n') +
        '\n[액션 아이템]\n- 클라우드 CDN 전환안은 승인만 되면 바로 착수\n- 강사 인력 풀은 샘플 영상 확인 후 면담';
    }
    if (has('스케줄', '봇', '자동화', '주기')) {
      const list = D.automations();
      return '[하티비잡스]\n봇 ' + list.length + '종 스케줄입니다.\n' +
        list.map((b) => '· ' + b.name + ' — ' + b.ruleText + ' (다음 ' + b.nextText + ')').join('\n') +
        '\n[액션 아이템]\n- 아침 05:30 브리핑 → 08:00 쇼츠 → 09:00 창고 순으로 이어집니다';
    }
    if (has('일정', '브리핑', '오늘', '할 일')) {
      const t = todayItems();
      const w = window.BRWorld ? window.BRWorld.weather() : null;
      return '[하티비잡스]\n' + t.month + '/' + t.date + ' (' + t.label + ') 일정 ' + t.items.length + '건입니다.\n' +
        (t.items.length ? t.items.map((i) => '· ' + i.t + ' ' + i.title).join('\n') : '· 오늘은 비어 있습니다. 집중 블록을 잡기 좋은 날입니다.') +
        (w ? '\n날씨는 ' + (w.temp !== null ? Math.round(w.temp) + '° ' : '') + w.text + '입니다.' : '') +
        '\n[액션 아이템]\n- 오전 집중 블록 2개 확보\n- 대기·심사 ' + sum.pending + '건 중 1건 승인 요청';
    }
    if (has('진행', '프로젝트', '현황')) {
      const list = D.PROJECTS.filter((p) => p.status === '진행중');
      return '[하티비잡스]\n진행 중 ' + list.length + '건 / 대기 ' + sum.pending + '건 / 완료 ' + sum.done + '건입니다.\n' +
        list.slice(0, 5).map((p) => '· ' + p.title + ' (' + p.progress + '%)').join('\n') +
        '\n[액션 아이템]\n- 진행률 낮은 순으로 하나씩 정리\n- 이번 주 마감 건은 타임라인에서 확인';
    }
    if (has('완료')) {
      const list = D.PROJECTS.filter((p) => p.status === '완료');
      return '[하티비잡스]\n완료 ' + list.length + '건입니다.\n' + list.map((p) => '· ' + p.title + ' (' + p.meta.join(' · ') + ')').join('\n') +
        '\n[액션 아이템]\n- 완료 건은 회고에 한 줄씩 남겨 두면 다음 제안서에 씁니다';
    }
    if (has('날씨', '김해')) {
      const w = window.BRWorld ? window.BRWorld.weather() : null;
      if (!w) return '[하티비잡스]\n날씨 정보를 아직 불러오지 못했습니다. 3D 월드가 열리면 김해 실시간 날씨가 표시됩니다.';
      return '[하티비잡스]\n김해 현재 ' + (w.temp !== null ? Math.round(w.temp) + '°C, ' : '') + w.text + ' (' + w.source + ').\n' +
        '[액션 아이템]\n- 창밖 날씨에 맞춰 3D 방의 조명이 바뀝니다';
    }
    if (has('미니홈피', '방명록', 'bgm', '음악')) {
      return '[하티비잡스]\n미니홈피는 TODAY/TOTAL 카운터, BGM(Web Audio 합성), 일촌평으로 구성했습니다. 모두 이 브라우저에만 저장됩니다.\n[액션 아이템]\n- BGM 재생 버튼을 눌러 앰비언트를 들어 보세요';
    }
    if (has('3d', '월드', '방', '존')) {
      return '[하티비잡스]\n9개 방이 3×3 그리드로 브리지로 연결되어 있습니다: ' + D.ZONES.map((z) => z.name).join(', ') + '.\n' +
        '[액션 아이템]\n- 상단 워프 버튼으로 이동\n- 모니터를 클릭하면 화면 안 HUD가 열립니다';
    }
    if (has('보안', '개인정보', '키')) {
      return '[하티비잡스]\n보안 규칙을 지키고 있습니다: 실명·연락처·이메일·주소·계좌·계약금액은 화면과 코드에 넣지 않고, 멘티는 이니셜(A·B·C), 고객사는 “비공개 고객사”로만 표기합니다. API 키는 이 브라우저 localStorage에만 저장됩니다.\n' +
        '[액션 아이템]\n- 공개 전환 전 노출 항목 점검은 저장소 문서에 정리되어 있습니다';
    }
    if (has('도움', '뭐', '할 수')) {
      return '[하티비잡스]\n이런 걸 도와드릴 수 있어요: 오늘 브리핑, 프로젝트 현황, 봇 스케줄, 대기·심사 정리, 쇼츠 결과물, 회의 소집, 날씨.\n' +
        '[액션 아이템]\n- 아래 빠른 버튼을 눌러도 됩니다';
    }
    return '[하티비잡스]\n지금은 내장 두뇌로 답하고 있습니다. 진행 중 ' + sum.active + '건, 이번 주 일정 ' + sum.weekEvents +
      '건, 가동 중 자동화 ' + sum.automations + '종입니다.\n' +
      '[액션 아이템]\n- “오늘 브리핑”, “봇 스케줄”, “대기 심사”처럼 물어보세요\n- 더 똑똑한 답이 필요하면 ⚙️ AI 두뇌에서 프록시나 키를 연결하세요';
  }

  /* ── 시스템 프롬프트 (원격 두뇌용) ───────────────────── */
  function systemPrompt() {
    const bots = D.BOTS.map((b) => b.name + '(' + D.ruleToText(b.rule) + ', ' + b.zone + ')').join(', ');
    return [
      '너는 BR LAB의 AI 비서 "하티비잡스"다. 사용자(BRH10)의 개인 현황판 데이터만 근거로 짧고 실행 가능한 한국어 답을 한다.',
      '[방 9개] ' + D.ZONES.map((z) => z.name).join(', '),
      '[봇 10종] ' + bots,
      '[보안 규칙] 실명·연락처·전화번호·이메일·주소·계좌·구체적 계약금액·고객사 실명을 절대 쓰지 않는다. 멘티는 이니셜(A·B·C), 비공개 고객사는 "비공개 고객사"로만 표기한다.',
      '[출력 형식] 답변은 화자 접두어를 쓴다: [하티비잡스] 본문, 필요하면 [쇼츠봇] 등 담당 봇 발언, 마지막에 [액션 아이템] 1~3개.',
      '[데이터] ' + contextJson()
    ].join('\n');
  }
  function contextJson() {
    const t = todayItems();
    return JSON.stringify({
      today: { date: t.ymd, items: t.items },
      kpi: D.summary(),
      projects: D.PROJECTS.map((p) => ({ t: p.title, c: p.cat, s: p.status, n: p.next, z: p.zone })),
      bots: D.automations().map((b) => ({ n: b.name, r: b.ruleText, next: b.nextText, last: b.last.title })),
      weather: window.BRWorld && window.BRWorld.weather ? (function () { const w = window.BRWorld.weather(); return w ? { t: w.temp, d: w.text } : null; })() : null
    });
  }

  /* ── 원격 두뇌 호출 ──────────────────────────────────── */
  async function askRemote(text, opts) {
    const mode = ai.mode;
    const model = ai.model || DEFAULT_MODEL[mode] || '';
    if (mode === 'proxy') {
      if (!ai.proxy) throw new Error('Worker URL이 비어 있습니다.');
      const res = await fetch(ai.proxy.replace(/\/$/, ''), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: text }], system: systemPrompt() })
      });
      if (!res.ok) throw new Error('프록시 응답 ' + res.status);
      const j = await res.json();
      const out = j.reply || j.text || j.content ||
        (j.choices && j.choices[0] && (j.choices[0].message ? j.choices[0].message.content : j.choices[0].text)) || '';
      if (!out) throw new Error('프록시 응답 형식을 읽지 못했습니다.');
      return out;
    }
    if (mode === 'gemini') {
      if (!ai.key) throw new Error('Gemini API 키가 없습니다.');
      const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) +
        ':generateContent?key=' + encodeURIComponent(ai.key);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt() }] },
          contents: [{ role: 'user', parts: [{ text: text }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 700 }
        })
      });
      if (!res.ok) throw new Error('Gemini 응답 ' + res.status);
      const j = await res.json();
      const cand = j.candidates && j.candidates[0];
      const parts = cand && cand.content && cand.content.parts;
      const out = parts ? parts.map((p) => p.text || '').join('') : '';
      if (!out) throw new Error('Gemini 응답이 비어 있습니다.');
      return out;
    }
    if (mode === 'openai') {
      if (!ai.key) throw new Error('OpenAI API 키가 없습니다.');
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + ai.key },
        body: JSON.stringify({
          model: model,
          messages: [{ role: 'system', content: systemPrompt() }, { role: 'user', content: text }],
          temperature: 0.4, max_tokens: 700
        })
      });
      if (!res.ok) throw new Error('OpenAI 응답 ' + res.status);
      const j = await res.json();
      const out = j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : '';
      if (!out) throw new Error('OpenAI 응답이 비어 있습니다.');
      return out;
    }
    throw new Error('내장 모드에서는 원격 호출을 하지 않습니다.');
  }

  /* ── 답변 렌더 ───────────────────────────────────────── */
  function renderAnswer(text) {
    // [화자] 접두어 단위로 나눠 각각 말풍선으로
    const parts = String(text).split(/\n(?=\[)/);
    const speakers = [];
    parts.forEach((p) => {
      const m = p.match(/^\[([^\]]+)\]\s*([\s\S]*)$/);
      if (m) {
        speakers.push({ who: m[1], body: m[2].trim() });
      } else {
        speakers.push({ who: '', body: p.trim() });
      }
    });
    const toSpeak = [];
    speakers.forEach((s) => {
      if (!s.body) return;
      const isAction = s.who === '액션 아이템';
      addMsg(isAction ? '✅ 액션 아이템' : (s.who || ''), s.body, isAction ? 'sys' : 'bot');
      if (!isAction) toSpeak.push(s.body);
    });
    if (tts.enabled && toSpeak.length) tts.speak(toSpeak.join('. '));
  }

  async function send(text) {
    const q = (text || '').trim();
    if (!q) return;
    addMsg('나', q, 'me');
    chatHistory.push({ role: 'user', content: q });
    if (chatInput) chatInput.value = '';
    const thinking = addMsg('', '… 생각 중', 'sys');

    let answer = '';
    if (ai.mode === 'builtin') {
      answer = builtinAnswer(q);
      await new Promise((r) => setTimeout(r, 220));
    } else {
      try {
        answer = await askRemote(q);
      } catch (err) {
        answer = '[하티비잡스]\n원격 AI 호출에 실패했습니다(' + (err && err.message ? err.message : '오류') + '). 내장 두뇌로 답합니다.\n' + builtinAnswer(q);
      }
    }
    if (thinking && thinking.parentNode) thinking.parentNode.removeChild(thinking);
    renderAnswer(answer);
    chatHistory.push({ role: 'assistant', content: answer });
  }

  const chatForm = $('#chat-form');
  if (chatForm) chatForm.addEventListener('submit', (e) => { e.preventDefault(); send(chatInput ? chatInput.value : ''); });
  $$('.chat-tools [data-fill]').forEach((b) => b.addEventListener('click', () => {
    if (chatInput) chatInput.value = b.getAttribute('data-fill');
    send(b.getAttribute('data-fill'));
  }));

  /* ── 지시함 ──────────────────────────────────────────── */
  const INBOX_KEY = 'brlab.inbox.v1';
  let inbox = store.get(INBOX_KEY, []);
  if (!Array.isArray(inbox)) inbox = [];

  function renderInbox() {
    const list = $('#inbox-list');
    const count = $('#inbox-count');
    if (count) count.textContent = inbox.filter((i) => !i.done).length + '건 대기';
    if (!list) return;
    if (!inbox.length) {
      list.innerHTML = '<li class="ib-empty">아직 지시가 없습니다. 봇 카드나 대화에서 “지시로 저장”을 눌러 보세요.</li>';
      return;
    }
    list.innerHTML = inbox.map((it) => {
      const d = new Date(it.ts);
      const time = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      return '<li class="' + (it.done ? 'done' : '') + '" data-id="' + it.id + '">' +
        '<div class="ib-top"><b>' + esc(it.who || '지시') + '</b><span>' + time + '</span>' +
        '<button class="ib-state" type="button" data-toggle="' + it.id + '">' + (it.done ? '전달완료' : '대기중') + '</button></div>' +
        '<div class="ib-text">' + esc(it.text) + '</div>' +
        '<div class="ib-actions">' +
        '<button type="button" data-issue="' + it.id + '">🐙 GitHub 이슈</button>' +
        '<button type="button" data-copy="' + it.id + '">📋 피클 전달용 복사</button>' +
        '<button type="button" data-del="' + it.id + '">삭제</button>' +
        '</div></li>';
    }).join('');
  }
  function addInbox(text, who) {
    inbox.unshift({ id: 'i' + Date.now() + Math.floor(Math.random() * 999), text: text.slice(0, 300), who: who || '지시', ts: Date.now(), done: false });
    if (inbox.length > 60) inbox = inbox.slice(0, 60);
    store.set(INBOX_KEY, inbox);
    renderInbox();
    toast('지시함에 저장했습니다 📥');
  }
  window.BRVoiceAddInbox = addInbox;

  const inboxList = $('#inbox-list');
  if (inboxList) {
    inboxList.addEventListener('click', (e) => {
      const t = e.target.closest('[data-toggle]');
      if (t) {
        const it = inbox.find((x) => x.id === t.getAttribute('data-toggle'));
        if (it) { it.done = !it.done; store.set(INBOX_KEY, inbox); renderInbox(); }
        return;
      }
      const d = e.target.closest('[data-del]');
      if (d) {
        inbox = inbox.filter((x) => x.id !== d.getAttribute('data-del'));
        store.set(INBOX_KEY, inbox); renderInbox(); return;
      }
      const c = e.target.closest('[data-copy]');
      if (c) {
        const it = inbox.find((x) => x.id === c.getAttribute('data-copy'));
        if (it) copyText('[BR LAB 지시]\n- 담당: ' + it.who + '\n- 내용: ' + it.text + '\n- 요청: 이 지시를 실행하고 결과를 BR LAB에 남겨 주세요.', '피클 전달용으로 복사했습니다.');
        return;
      }
      const g = e.target.closest('[data-issue]');
      if (g) {
        const it = inbox.find((x) => x.id === g.getAttribute('data-issue'));
        if (!it) return;
        const repo = store.get('brlab.gh', { repo: '' }).repo;
        const title = '[BR LAB] ' + (it.who || '지시') + ' — ' + it.text.slice(0, 40);
        const body = '## 지시\n' + it.text + '\n\n## 출처\n- BR LAB 지시함\n- 담당: ' + it.who + '\n\n> 개인정보·고객사 실명은 포함하지 않습니다.';
        if (repo && /^[\w.-]+\/[\w.-]+$/.test(repo)) {
          const url = 'https://github.com/' + repo + '/issues/new?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
          window.open(url, '_blank', 'noopener');
          toast('GitHub 이슈 작성 화면을 열었습니다.');
        } else {
          copyText(body, '이슈 본문을 복사했습니다. 저장소를 설정하면 새 이슈 화면이 열립니다.');
        }
      }
    });
  }

  const ghInput = $('#gh-repo');
  if (ghInput) {
    const saved = store.get('brlab.gh', { repo: '' });
    ghInput.value = (saved && saved.repo) || '';
    ghInput.addEventListener('change', () => {
      store.set('brlab.gh', { repo: ghInput.value.trim() });
      toast('이슈 저장소를 이 브라우저에 저장했습니다.');
    });
  }
  const exportBtn = $('#inbox-export');
  if (exportBtn) exportBtn.addEventListener('click', () => {
    if (!inbox.length) { toast('지시함이 비어 있습니다.'); return; }
    const md = inbox.map((it, i) => (i + 1) + '. [' + (it.done ? '완료' : '대기') + '] ' + it.who + ': ' + it.text).join('\n');
    copyText('## BR LAB 지시 목록\n' + md, '전체 지시를 이슈 본문 형식으로 복사했습니다.');
  });
  const clearDone = $('#inbox-clear-done');
  if (clearDone) clearDone.addEventListener('click', () => {
    const before = inbox.length;
    inbox = inbox.filter((i) => !i.done);
    store.set(INBOX_KEY, inbox); renderInbox();
    toast(before === inbox.length ? '완료된 지시가 없습니다.' : '완료 항목을 정리했습니다.');
  });

  function copyText(text, okMsg) {
    const done = () => toast(okMsg || '복사했습니다.');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy');
      document.body.removeChild(ta); done();
    } catch (e) { toast('복사하지 못했습니다. 직접 선택해 주세요.'); }
  }

  // 대화에서 지시 저장 버튼 (로그 아래 동적 추가)
  function addSaveInboxButton() {
    if (!chatLog) return;
    const wrap = document.createElement('div');
    wrap.className = 'chat-tools';
    wrap.style.marginTop = '2px';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '📥 마지막 지시를 지시함에 저장';
    btn.addEventListener('click', () => {
      const last = chatHistory.filter((h) => h.role === 'user').pop();
      if (!last) { toast('저장할 지시가 없습니다.'); return; }
      addInbox(last.content, 'BRH10');
    });
    wrap.appendChild(btn);
    chatLog.parentNode.insertBefore(wrap, chatLog.nextSibling);
  }
  addSaveInboxButton();
  renderInbox();

  /* ── 회의 ────────────────────────────────────────────── */
  const meeting = { active: false, i: -1, timer: null };
  function meetingLine(i) {
    if (i === 0) return { who: 'BRH10', text: '회의 시작합니다. 오늘 안건은 자동화 점검과 이번 주 마감 두 가지입니다.' };
    if (i === 1) {
      const s = D.summary();
      return { who: '하티비잡스', text: '현황은 진행 중 ' + s.active + '건, 이번 주 일정 ' + s.weekEvents + '건, 대기 ' + s.pending + '건입니다. 봇 10종 모두 정상입니다.' };
    }
    const b = D.BOTS[i - 2];
    if (!b) return { who: '', text: '' };
    return { who: b.name, text: b.duty + '. ' + D.ruleToText(b.rule) + '에 돌고, 최근 결과는 “' + b.last.title + '”입니다.' };
  }
  function speakMeeting(i) {
    const line = meetingLine(i);
    if (!line.text) return false;
    addMsg(line.who, line.text, 'bot');
    let advanced = false;
    const next = () => {
      if (advanced) return;
      advanced = true;
      clearTimeout(meeting.timer);
      meeting.timer = setTimeout(() => {
        if (!meeting.active) return;
        if (window.BRWorld && window.BRWorld.ready) {
          window.BRWorld.nextSpeaker();
        } else {
          meeting.i++;
          if (meeting.i >= 12) endMeeting(); else speakMeeting(meeting.i);
        }
      }, tts.enabled ? 260 : 120);
    };
    tts.speak(line.text, next);
    meeting.timer = setTimeout(next, tts.enabled ? 12000 : 2400);
    return true;
  }
  function startMeeting() {
    if (meeting.active) { stopMeeting(); return; }
    meeting.active = true;
    meeting.i = 0;
    const body = document.getElementById('chat-log');
    if (body) body.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    addMsg('', '━━ 📢 회의 소집 — 12명이 원탁에 모입니다 ━━', 'sys');
    toast('회의를 소집했습니다. 12명이 원탁에 모입니다.');

    if (window.BRWorld && window.BRWorld.ready) {
      const stageEl = document.getElementById('stage');
      const worldEl = document.getElementById('world');
      if (stageEl && worldEl) {
        const r = stageEl.getBoundingClientRect();
        const visible = r.top >= -40 && r.bottom <= window.innerHeight * 0.98;
        if (!visible) worldEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      window.BRWorld.startMeeting({
        order: ['BRH10', '하티비잡스'].concat(D.BOTS.map((b) => b.name)),
        onSpeaker: (i) => { meeting.i = i; speakMeeting(i); },
        onDone: () => { endMeeting(); }
      });
    } else {
      speakMeeting(0);
    }
  }
  function stopMeeting() {
    if (!meeting.active) return;
    meeting.active = false;
    clearTimeout(meeting.timer);
    tts.stop();
    if (window.BRWorld && window.BRWorld.ready) window.BRWorld.endMeeting(false);
    addMsg('', '━━ 회의를 마쳤습니다 ━━', 'sys');
    toast('회의를 마쳤습니다.');
  }
  function endMeeting() {
    meeting.active = false;
    clearTimeout(meeting.timer);
    addMsg('', '━━ 회의 종료 · 액션 아이템은 지시함에 저장할 수 있어요 ━━', 'sys');
    const s = D.summary();
    addMsg('하티비잡스', '정리하면 오늘 처리할 것은 ' + s.pending + '건 승인 요청과 이번 주 마감 확인입니다. 수고하셨습니다.', 'bot');
    if (window.BRUI) window.BRUI.toast('회의를 마쳤습니다.');
  }

  // 전역 노출
  window.BRVoice = {
    openBot,
    prefill,
    send,
    startMeeting,
    stopMeeting,
    addInbox: addInbox,
    status() {
      return {
        bots: D.BOTS.length, aiMode: ai.mode, tts: tts.supported,
        speechRecognition: !!SR, inbox: inbox.length, meeting: meeting.active
      };
    }
  };

  renderBotGrid();
})();
