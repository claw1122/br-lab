/* BR LAB — 데이터 레이어
 * 모든 수치는 데모/샘플입니다. 실제 값은 이 파일만 고치면 화면 전체에 반영됩니다.
 * 보안 규칙: 실명·연락처·이메일·주소·계좌·계약금액·고객사 실명은 넣지 않습니다.
 *           멘티는 이니셜(A·B·C), 비공개 고객사는 "비공개 고객사"로만 표기합니다.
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
  function mondayOf(d) {
    const base = new Date(d.getTime());
    base.setHours(0, 0, 0, 0);
    const diff = (base.getDay() + 6) % 7; // 월=0
    return addDays(base, -diff);
  }
  function ymd(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 86400000 + 1) / 7);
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

  /* ── 9개 존 ────────────────────────────────────────────── */
  const ZONES = [
    { id: 'studio',   name: '작업실',              short: '작업실',   emoji: '🖥️', color: '#2f8f7a', desc: 'L자 책상·모니터 3대·노트북 2대. 하루의 시작점.' },
    { id: 'study',    name: '김해 AI 스터디실',    short: '스터디실', emoji: '🧑‍🏫', color: '#3a7bd5', desc: '멘티 A·B·C와 함께하는 AI 스터디.' },
    { id: 'nest',     name: '개인공간',            short: '개인공간', emoji: '🪺', color: '#8e6bd1', desc: '둥지. 충전하고 정리하는 조용한 방.' },
    { id: 'shorts',   name: 'AXroa 쇼츠 스튜디오', short: '쇼츠',     emoji: '🎬', color: '#e2643e', desc: '매일 08:00 쇼츠가 자동 발행되는 스튜디오.' },
    { id: 'teatime',  name: '티타임 라운지',       short: '라운지',   emoji: '☕', color: '#c08a2e', desc: '회의 소집이 열리는 원탁.' },
    { id: 'class',    name: '강의실&서재',         short: '강의실',   emoji: '📚', color: '#5c8a46', desc: '강의 자료와 서재, 인력 풀 자료.' },
    { id: 'univ',     name: '동명대학교 방',       short: '동명대',   emoji: '🏫', color: '#4467a8', desc: '겸임 채용 공고와 학교 일정.' },
    { id: 'ttbox',    name: '티티박스 방',         short: '티티박스', emoji: '📦', color: '#b5433f', desc: 'TT BOX 운영·결제·정산 점검.' },
    { id: 'ax',       name: 'AX컨설팅 방',         short: '컨설팅',   emoji: '📈', color: '#6b7a8f', desc: '비공개 고객사 컨설팅과 전략 회의.' }
  ];

  /* ── 봇 10종 ───────────────────────────────────────────── */
  const BOTS = [
    {
      id: 'shorts-bot', name: '쇼츠봇', emoji: '🎬', color: '#e2643e', zone: 'shorts',
      rule: { kind: 'daily', hour: 8, minute: 0 },
      duty: 'AXroa 쇼츠 1편을 렌더링·검수·발행',
      patrol: ['shorts', 'teatime', 'studio'],
      last: { title: '「AI로 하루 3시간 줄이기」 45초', meta: '00:45 · 자동 자막 · 발행 완료', kind: 'video' },
      sample: true
    },
    {
      id: 'job-bot', name: '공고봇', emoji: '📢', color: '#d9a441', zone: 'univ',
      rule: { kind: 'daily', hour: 7, minute: 0 },
      duty: '채용·겸임 공고 수집과 중복 제거',
      patrol: ['univ', 'class', 'studio'],
      last: { title: '신규 공고 3건 · 마감 임박 1건', meta: '07:00 수집 · 12개 게시판', kind: 'list' }
    },
    {
      id: 'adjunct-bot', name: '겸임봇', emoji: '🏫', color: '#4467a8', zone: 'univ',
      rule: { kind: 'weekly', weekday: 1, hour: 6, minute: 0 },
      duty: '겸임 교원 공고 조건 대조표 갱신',
      patrol: ['univ', 'ax'],
      last: { title: '조건 대조표 4개 항목 갱신', meta: '월 06:00 · 서류 마감 D-5', kind: 'list' }
    },
    {
      id: 'brief-bot', name: '브리핑봇', emoji: '🌅', color: '#4c9a8a', zone: 'studio',
      rule: { kind: 'daily', hour: 5, minute: 30 },
      duty: '오늘 일정·날씨·할 일 3줄 브리핑',
      patrol: ['studio', 'teatime'],
      last: { title: '오늘의 브리핑: 오전 집중 블록 2개', meta: '05:30 · 김해 날씨 반영', kind: 'text' }
    },
    {
      id: 'nest-bot', name: '둥지봇', emoji: '🪺', color: '#8e6bd1', zone: 'nest',
      rule: { kind: 'weekly', weekday: 0, hour: 9, minute: 0 },
      duty: '한 주 정리·다음 주 목표 세팅',
      patrol: ['nest', 'teatime'],
      last: { title: '주간 회고 템플릿 3개 생성', meta: '일 09:00 · 지난주 완료 6건', kind: 'text' }
    },
    {
      id: 'security-bot', name: '연결·보안봇', emoji: '🔐', color: '#3f7d6b', zone: 'studio',
      rule: { kind: 'daily', hour: 6, minute: 30 },
      duty: '연결 상태·키 노출·권한 점검',
      patrol: ['studio', 'ttbox', 'ax'],
      last: { title: '점검 6항목 정상 · 조치 0건', meta: '06:30 · 키는 브라우저에만 저장', kind: 'list' }
    },
    {
      id: 'lecture-bot', name: '강의·AI뉴스봇', emoji: '🧠', color: '#5c8a46', zone: 'class',
      rule: { kind: 'weekly', weekday: 1, hour: 7, minute: 30 },
      duty: 'AI 뉴스 요약과 강의 자료 후보',
      patrol: ['class', 'study', 'teatime'],
      last: { title: '주간 AI 뉴스 5건 요약', meta: '월 07:30 · 강의 슬라이드 2장 추가', kind: 'text' }
    },
    {
      id: 'mentoring-bot', name: '멘토링봇', emoji: '🤝', color: '#3a7bd5', zone: 'study',
      rule: { kind: 'weekly', weekday: 3, hour: 9, minute: 0 },
      duty: '멘티 A·B·C 과제 점검과 피드백 초안',
      patrol: ['study', 'teatime'],
      last: { title: '멘티 3명 과제 점검 · 피드백 초안', meta: '수 09:00 · 이니셜 표기 유지', kind: 'list' }
    },
    {
      id: 'live-bot', name: '라이브창고봇', emoji: '📦', color: '#b5433f', zone: 'ttbox',
      rule: { kind: 'daily', hour: 9, minute: 0 },
      duty: '상품 소싱·재고·발주 상태 정리',
      patrol: ['ttbox', 'studio', 'teatime'],
      last: { title: '재고 경고 2건 · 발주 초안 1건', meta: '09:00 · 판매 채널 3곳', kind: 'list' }
    },
    {
      id: 'ax-bot', name: 'AX전략봇', emoji: '📈', color: '#6b7a8f', zone: 'ax',
      rule: { kind: 'weekly', weekday: 2, hour: 9, minute: 0 },
      duty: '컨설팅 지표와 제안서 초안',
      patrol: ['ax', 'class', 'teatime'],
      last: { title: '정산 지표 주간 표 · 제안서 목차', meta: '화 09:00 · 비공개 고객사', kind: 'text' }
    }
  ];

  /* ── 프로젝트 ──────────────────────────────────────────── */
  const PROJECTS = [
    {
      id: 'p01', cat: '멘토링·강의', status: '진행중', title: '김해 AI 스터디 6기',
      desc: '멘티 A·B·C 포함 6명. 8주 커리큘럼 중 5주차 진행, 과제 점검은 매주 수요일.',
      meta: ['~12.20', '6명', '주 1회'], zone: 'study', progress: 62, next: '12.09 (수) 09:00'
    },
    {
      id: 'p02', cat: '멘토링·강의', status: '예정', title: '동명대학교 생성형 AI 특강',
      desc: '2시간 특강. 실습용 프롬프트 세트와 결과물 템플릿 준비 중.',
      meta: ['12.11 (금) 14:00', '2시간'], zone: 'univ', progress: 20, next: '12.11 (금) 14:00'
    },
    {
      id: 'p03', cat: '멘토링·강의', status: '진행중', title: '멘티 A 1:1 멘토링',
      desc: '포트폴리오 정리와 발표 자료 구조 잡기. 다음 세션까지 목차 3개 작성.',
      meta: ['격주 금요일', '온라인'], zone: 'study', progress: 45, next: '12.05 (금) 19:00'
    },
    {
      id: 'p04', cat: '멘토링·강의', status: '완료', title: '하티비잡스 운영 코칭 4주',
      desc: '비서 캐릭터 운영 규칙 정리와 응답 템플릿 확정. 종료 후 가이드 문서 배포.',
      meta: ['완료 11.28', '4주'], zone: 'study', progress: 100, next: '—'
    },
    {
      id: 'p05', cat: '컨설팅·전문가 풀', status: '진행중', title: 'TT BOX 운영·정산 점검',
      desc: '주문·결제 흐름과 정산 대사 항목 점검. 지난주 배포 실패 3건 원인과 재배포 절차 정리.',
      meta: ['상시', 'B2B·B2C'], zone: 'ttbox', progress: 58, next: '12.04 (목) 10:00'
    },
    {
      id: 'p06', cat: '컨설팅·전문가 풀', status: '진행중', title: '비공개 고객사 쇼핑몰 운영',
      desc: '지자체 농특산물 쇼핑몰 상품·주문 운영. 시즌 프로모션 문구와 배송 안내 정비.',
      meta: ['상시', '운영 대행'], zone: 'ax', progress: 50, next: '12.05 (금) 11:00'
    },
    {
      id: 'p07', cat: '컨설팅·전문가 풀', status: '대기', title: '클라우드 CDN 전환 (비공개 고객사)',
      desc: 'CDN 교체안 견적 비교 후 승인 대기. 전환 시 캐시 무효화 절차 사전 합의 필요.',
      meta: ['승인 대기', 'D+3'], zone: 'ax', progress: 35, next: '승인 후 착수'
    },
    {
      id: 'p08', cat: '컨설팅·전문가 풀', status: '예정', title: 'AX 컨설팅 제안서 (비공개 고객사)',
      desc: '현황 진단 → 자동화 후보 3개 → 단계별 일정. 금액·계약 조건은 문서에만.',
      meta: ['12.15 제출'], zone: 'ax', progress: 15, next: '12.15 (화)'
    },
    {
      id: 'p09', cat: '컨설팅·전문가 풀', status: '완료', title: '전문가 풀 매칭 프로세스 정비',
      desc: '전문가 등록 서식·검토 체크리스트·매칭 기준 표준화.',
      meta: ['완료 11.20'], zone: 'class', progress: 100, next: '—'
    },
    {
      id: 'p10', cat: '채용', status: '진행중', title: '겸임교원 공고 모니터링',
      desc: '공고봇·겸임봇이 수집한 공고를 조건 대조표로 비교. 서류 마감 D-5 건 우선.',
      meta: ['매일 07:00', 'D-5'], zone: 'univ', progress: 70, next: '12.04 (목) 07:00'
    },
    {
      id: 'p11', cat: '채용', status: '대기', title: '강사 인력 풀 등록 심사',
      desc: '신규 강사 2명 서류 검토 대기. 강의 샘플 영상 확인 후 면담 일정 조율.',
      meta: ['심사 대기', '2명'], zone: 'class', progress: 30, next: '12.08 (화)'
    },
    {
      id: 'p12', cat: '채용', status: '예정', title: '채용 인터뷰 (비공개 고객사)',
      desc: '1차 서류 통과자 인터뷰. 질문지 10문항과 평가 시트 준비.',
      meta: ['12.12 (토)'], zone: 'ax', progress: 10, next: '12.12 (토)'
    },
    {
      id: 'p13', cat: '콘텐츠·자동화', status: '진행중', title: 'AXroa 쇼츠 매일 발행',
      desc: '쇼츠봇이 매일 08:00 렌더링·자막·발행. 오늘 결과물까지 화면에서 확인 가능.',
      meta: ['매일 08:00', '45초'], zone: 'shorts', progress: 88, next: '내일 08:00'
    },
    {
      id: 'p14', cat: '콘텐츠·자동화', status: '진행중', title: '라이브창고 소싱 리포트',
      desc: '판매 채널 3곳의 재고·발주 상태를 매일 09:00 정리. 경고 2건 처리 중.',
      meta: ['매일 09:00'], zone: 'ttbox', progress: 65, next: '내일 09:00'
    },
    {
      id: 'p15', cat: '콘텐츠·자동화', status: '완료', title: '데일리 브리핑 자동화',
      desc: '05:30 브리핑봇이 일정·날씨·할 일 3줄 요약을 만들어 둔다.',
      meta: ['완료 11.30'], zone: 'studio', progress: 100, next: '—'
    },
    {
      id: 'p16', cat: '콘텐츠·자동화', status: '예정', title: '12월 뉴스레터',
      desc: '한 해 정리 + 내년 자동화 계획. 초안은 12.18까지.',
      meta: ['12.24 발행'], zone: 'studio', progress: 5, next: '12.18 (금)'
    }
  ];

  /* ── 이번 주 타임라인 (요일 기준 템플릿) ───────────────── */
  const WEEK_TEMPLATE = [
    { day: 0, items: [ { t: '06:00', title: '겸임봇 공고 대조표', kind: 'bot' }, { t: '07:30', title: '강의·AI뉴스 요약', kind: 'bot' }, { t: '09:00', title: '주간 계획 정리', kind: 'work' } ] },
    { day: 1, items: [ { t: '05:30', title: '브리핑봇 3줄 요약', kind: 'bot' }, { t: '08:00', title: '쇼츠 자동 발행', kind: 'bot' }, { t: '09:00', title: 'AX전략봇 주간 지표', kind: 'bot' }, { t: '14:00', title: 'TT BOX 정산 점검', kind: 'work' } ] },
    { day: 2, items: [ { t: '08:00', title: '쇼츠 자동 발행', kind: 'bot' }, { t: '09:00', title: '멘토링봇 과제 점검', kind: 'bot' }, { t: '19:00', title: '김해 AI 스터디 6기', kind: 'class' } ] },
    { day: 3, items: [ { t: '06:30', title: '연결·보안 점검', kind: 'bot' }, { t: '08:00', title: '쇼츠 자동 발행', kind: 'bot' }, { t: '10:00', title: '비공개 고객사 운영 회의', kind: 'work' } ] },
    { day: 4, items: [ { t: '08:00', title: '쇼츠 자동 발행', kind: 'bot' }, { t: '11:00', title: '쇼핑몰 프로모션 문구 확정', kind: 'work' }, { t: '19:00', title: '멘티 A 1:1 멘토링', kind: 'class' } ] },
    { day: 5, items: [ { t: '09:00', title: '이번 주 회고 · 다음 주 세팅', kind: 'work' }, { t: '13:00', title: 'AX 컨설팅 제안서 초안', kind: 'work' } ] },
    { day: 6, items: [ { t: '09:00', title: '둥지봇 주간 회고', kind: 'bot' }, { t: '15:00', title: '다음 주 일정 확정', kind: 'work' } ] }
  ];

  function thisWeek() {
    const monday = mondayOf(new Date());
    const today = startOfToday();
    return WEEK_TEMPLATE.map((d) => {
      const date = addDays(monday, d.day);
      return {
        day: d.day,
        label: DAY_KO[date.getDay()],
        date: date.getDate(),
        month: date.getMonth() + 1,
        ymd: ymd(date),
        isToday: date.getTime() === today.getTime(),
        isPast: date.getTime() < today.getTime(),
        items: d.items
      };
    });
  }

  /* ── 오늘 요약 (KPI·헤더) ──────────────────────────────── */
  function summary() {
    const by = (s) => PROJECTS.filter((p) => p.status === s).length;
    const week = thisWeek();
    const eventsThisWeek = week.reduce((n, d) => n + d.items.length, 0);
    return {
      active: by('진행중'),
      weekEvents: eventsThisWeek,
      automations: BOTS.filter((b) => !b.paused).length,
      pending: by('대기'),
      done: by('완료'),
      scheduled: by('예정')
    };
  }

  /* ── 자동화 파이프라인 ─────────────────────────────────── */
  function automations() {
    const now = new Date();
    return BOTS.map((b) => {
      const n = nextRun(b.rule, now);
      return Object.assign({}, b, {
        ruleText: ruleToText(b.rule),
        next: n,
        nextText: (n.getMonth() + 1) + '.' + pad(n.getDate()) + ' (' + DAY_KO[n.getDay()] + ') ' + pad(n.getHours()) + ':' + pad(n.getMinutes()),
        nextIn: Math.max(0, Math.round((n - now) / 60000))
      });
    });
  }

  const today = new Date();
  const meta = {
    title: 'BR LAB',
    ownerLine: 'BRH10의 개인 현황판',
    todayText: today.getFullYear() + '.' + pad(today.getMonth() + 1) + '.' + pad(today.getDate()) + ' (' + DAY_KO[today.getDay()] + ')',
    weekNo: isoWeek(today),
    isDecember: today.getMonth() === 11,
    build: 'r160',
    version: 'v0.1.0-local'
  };

  window.BRData = {
    meta, ZONES, BOTS, PROJECTS,
    thisWeek, summary, automations, nextRun, ruleToText,
    util: { pad, addDays, mondayOf, ymd, DAY_KO, startOfToday }
  };
})();
