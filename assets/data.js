/* BR LAB — 데이터 레이어 (티티박스 방 전용)
 * 모든 수치는 데모/샘플입니다. 실제 값은 이 파일만 고치면 3D 월드에 반영됩니다.
 * 보안 규칙: 실명·연락처·이메일·주소·계좌·계약금액·고객사 실명은 넣지 않습니다.
 */
(function () {
  'use strict';

  /* ── 날짜 유틸 ─────────────────────────────────────────── */
  const pad = (n) => String(n).padStart(2, '0');
  const DAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

  function startOfToday() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }
  function addDays(d, n) {
    const x = new Date(d.getTime());
    x.setDate(x.getDate() + n);
    return x;
  }

  /* ── 다음 실행 시각 계산 ───────────────────────────────── */
  // rule: { kind:'daily', hour, minute } | { kind:'weekly', weekday(0=일), hour, minute }
  function nextRun(rule, from) {
    const now = from ? new Date(from.getTime()) : new Date();
    for (let i = 0; i < 8; i++) {
      const cand = addDays(startOfToday(), i);
      cand.setHours(rule.hour, rule.minute || 0, 0, 0);
      if (rule.kind === 'weekly' && cand.getDay() !== rule.weekday) continue;
      if (cand.getTime() > now.getTime()) return cand;
    }
    const fallback = addDays(startOfToday(), 8);
    fallback.setHours(rule.hour, rule.minute || 0, 0, 0);
    return fallback;
  }
  function ruleToText(rule) {
    const t = pad(rule.hour) + ':' + pad(rule.minute || 0);
    return rule.kind === 'daily' ? '매일 ' + t : '매주 ' + DAY_KO[rule.weekday] + ' ' + t;
  }

  /* ── 방 ────────────────────────────────────────────────── */
  const ZONES = [
    { id: 'ttbox', name: '티티박스 방', short: '티티박스', emoji: '📦', color: '#b5433f', desc: 'TT BOX 운영·결제·정산 점검.' }
  ];

  /* ── 봇 ────────────────────────────────────────────────── */
  const BOTS = [
    {
      id: 'live-bot', name: '라이브창고봇', emoji: '📦', color: '#b5433f', zone: 'ttbox',
      rule: { kind: 'daily', hour: 9, minute: 0 },
      duty: '상품 소싱·재고·발주 상태 정리',
      last: { title: '재고 경고 2건 · 발주 초안 1건', meta: '09:00 · 판매 채널 3곳', kind: 'list' }
    }
  ];

  /* ── 프로젝트 (HUD에 표시) ─────────────────────────────── */
  const PROJECTS = [
    {
      id: 'p05', cat: '컨설팅·전문가 풀', status: '진행중', title: 'TT BOX 운영·정산 점검',
      desc: '주문·결제 흐름과 정산 대사 항목 점검. 지난주 배포 실패 3건 원인과 재배포 절차 정리.',
      meta: ['상시', 'B2B·B2C'], zone: 'ttbox', progress: 58, next: '12.04 (목) 10:00'
    },
    {
      id: 'p14', cat: '콘텐츠·자동화', status: '진행중', title: '라이브창고 소싱 리포트',
      desc: '판매 채널 3곳의 재고·발주 상태를 매일 09:00 정리. 경고 2건 처리 중.',
      meta: ['매일 09:00'], zone: 'ttbox', progress: 65, next: '내일 09:00'
    }
  ];

  /* ── 봇 다음 실행 ──────────────────────────────────────── */
  function automations() {
    const now = new Date();
    return BOTS.map((b) => {
      const n = nextRun(b.rule, now);
      return Object.assign({}, b, {
        ruleText: ruleToText(b.rule),
        next: n,
        nextText: (n.getMonth() + 1) + '.' + pad(n.getDate()) + ' (' + DAY_KO[n.getDay()] + ') ' + pad(n.getHours()) + ':' + pad(n.getMinutes())
      });
    });
  }

  const meta = {
    title: 'BR LAB',
    isDecember: new Date().getMonth() === 11,
    build: 'r160',
    version: 'v0.2.0-ttbox'
  };

  window.BRData = {
    meta, ZONES, BOTS, PROJECTS,
    automations, nextRun, ruleToText,
    util: { pad }
  };
})();
