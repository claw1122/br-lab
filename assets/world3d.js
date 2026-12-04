/* BR LAB — 3D 미니월드 (three.js r160, 로컬 번들)
 * 티티박스 방 하나 · 캐릭터(BRH10) · 라이브창고봇 · 크리스마스 장식 · 실시간 김해 날씨
 * 외부 CDN 사용 없음. WebGL 실패 시 안내 문구로 폴백.
 */
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const D = window.BRData;
const ZONES = D ? D.ZONES : [];
const BOTS = D ? D.BOTS : [];

const CELL = 30;                    // 방 한 변
const HALF = CELL / 2 + 6;          // 비·눈이 내리는 범위
const EDGE = CELL / 2 - 1;          // 산책할 수 있는 경계
const PLATFORM_Y = 0.9;
// 라이브창고봇 순찰 경로 (박스 더미와 컨베이어 벨트 둘레)
const PATROL = [[-11, -1], [5, -1], [12.5, 1], [12.5, 12.5], [-11, 12.5]];

const canvas = document.getElementById('world-canvas');
const stage = document.getElementById('stage');
const stageMsg = document.getElementById('stage-msg');
const hudEl = document.getElementById('hud');
const hudBody = document.getElementById('hud-body');

const state = {
  ready: false, mode: 'orbit', season: true, mood: null, moodManual: false,
  autoRotate: false, walk: false, weather: null, reduced: false
};

/* ── 유틸 ─────────────────────────────────────────────── */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const rand = (a, b) => a + Math.random() * (b - a);

function zoneCenter() { return new THREE.Vector3(0, PLATFORM_Y, 0); }

function mat(color, opts) {
  return new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {}));
}
function box(w, h, d, color, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.castShadow = false; m.receiveShadow = false;
  return m;
}
function cyl(rt, rb, h, color, seg) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 14), mat(color));
}
function place(obj, x, y, z) { obj.position.set(x, y, z); return obj; }

/* ── 라벨 스프라이트 ──────────────────────────────────── */
function labelSprite(text, color, sub) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d');
  if (!g) return new THREE.Sprite(new THREE.SpriteMaterial({ color }));
  g.clearRect(0, 0, 512, 128);
  const r = 26;
  g.beginPath();
  g.moveTo(r, 6); g.lineTo(512 - r, 6); g.quadraticCurveTo(506, 6, 506, r);
  g.lineTo(506, 122 - r); g.quadraticCurveTo(506, 122, 512 - r, 122);
  g.lineTo(r, 122); g.quadraticCurveTo(6, 122, 6, 122 - r);
  g.lineTo(6, r); g.quadraticCurveTo(6, 6, r, 6); g.closePath();
  g.fillStyle = 'rgba(3, 26, 21, 0.82)';
  g.fill();
  g.strokeStyle = color; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#faf4e7';
  g.font = '600 42px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, sub ? 52 : 64);
  if (sub) {
    g.fillStyle = color;
    g.font = '500 24px monospace';
    g.fillText(sub, 256, 92);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(10.5, 2.6, 1);
  return sp;
}

/* ── 캐릭터 ───────────────────────────────────────────── */
function makeCharacter(opts) {
  const g = new THREE.Group();
  const bodyColor = opts.body;
  const skin = opts.head || '#f2dcc0';
  // 몸통
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 0.8, 6, 16), mat(bodyColor));
  body.position.y = 1.16; g.add(body);
  // 스카프(골드 링)
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.085, 6, 16), mat('#d8b15c'));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.74; g.add(scarf);
  // 머리
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 16), mat(skin));
  head.position.y = 2.24; g.add(head);
  // 머리카락
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), mat('#2b2118'));
  hair.position.y = 2.26; g.add(hair);
  // 눈
  [-0.2, 0.2].forEach((x) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), new THREE.MeshBasicMaterial({ color: '#14231d' }));
    e.position.set(x, 2.26, 0.53); g.add(e);
  });
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 12, Math.PI), mat('#a4242e'));
  mouth.position.set(0, 2.08, 0.55); mouth.rotation.x = Math.PI; g.add(mouth);
  // 팔
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.5, 4, 8), mat(bodyColor));
  armL.position.set(-0.58, 1.28, 0); armL.rotation.z = 0.18; g.add(armL);
  const armR = armL.clone(); armR.position.x = 0.58; armR.rotation.z = -0.18; g.add(armR);
  // 다리
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.34, 4, 8), mat('#2a3a35'));
  legL.position.set(-0.22, 0.34, 0); g.add(legL);
  const legR = legL.clone(); legR.position.x = 0.22; g.add(legR);
  // 산타 모자
  const hatGroup = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.8, 18), mat('#c9303a'));
  cone.position.set(0, 3.02, 0); hatGroup.add(cone);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.1, 8, 20), mat('#f7f0e1'));
  brim.rotation.x = Math.PI / 2; brim.position.y = 2.7; hatGroup.add(brim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), mat('#f7f0e1'));
  pom.position.set(0, 3.44, 0); hatGroup.add(pom);
  g.add(hatGroup);
  g.userData.hat = hatGroup;
  g.userData.parts = { armL, armR, body, head };
  return g;
}

/* ── 봇 ───────────────────────────────────────────────── */
function makeBot(bot, idx) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.72, 18, 14), mat(bot.color));
  body.scale.set(1, 0.9, 1); body.position.y = 0.95; g.add(body);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12), new THREE.MeshBasicMaterial({ color: '#0b1a17' }));
  visor.scale.set(1.35, 0.72, 0.6); visor.position.set(0, 1.1, 0.5); g.add(visor);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: '#a8ffe0' }));
  eye.position.set(0, 1.12, 0.82); g.add(eye);
  const antenna = box(0.06, 0.5, 0.06, '#d8b15c'); antenna.position.set(0, 1.75, 0); g.add(antenna);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshBasicMaterial({ color: '#ffd98a' }));
  bulb.position.set(0, 2.02, 0); g.add(bulb);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.28, 16), mat('#2a3a35'));
  base.position.y = 0.14; g.add(base);
  const tag = labelSprite(bot.name, bot.color, bot.emoji);
  tag.scale.set(5.2, 1.3, 1); tag.position.y = 3.0; g.add(tag);
  g.userData.tag = tag;

  g.userData.botId = bot.id;
  g.userData.motionSeed = idx * 0.7;
  g.userData.motion = idx % 3;
  return g;
}

/* ── 크리스마스 장식 ──────────────────────────────────── */
function makeTree(h) {
  const g = new THREE.Group();
  const trunk = cyl(0.22, 0.28, 1.2, '#6b4320', 10); trunk.position.y = 0.6; g.add(trunk);
  [[1.9, 1.6, 2.4], [1.5, 1.4, 3.4], [1.05, 1.3, 4.25]].forEach((t) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(t[0], t[1], 16), mat('#1f6b4f'));
    c.position.y = t[2]; g.add(c);
  });
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: '#ffd98a' }));
  star.position.y = 5.1; g.add(star);
  const lights = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#f3a6a0' : '#ffd98a' }));
    const a = (i / 10) * Math.PI * 2;
    const rr = 1.75 - (i / 10) * 1.1;
    s.position.set(Math.cos(a) * rr, 1.9 + (i / 10) * 2.6, Math.sin(a) * rr);
    lights.add(s);
  }
  g.add(lights);
  g.scale.setScalar(h || 1);
  return g;
}
function makeGift(size, color) {
  const g = new THREE.Group();
  const b = box(size, size * 1.1, size, color); b.position.y = size * 0.55; g.add(b);
  const rib = box(size * 1.02, size * 1.12, size * 0.16, '#f7f0e1'); rib.position.y = size * 0.55; g.add(rib);
  const rib2 = box(size * 0.16, size * 1.12, size * 1.02, '#d8b15c'); rib2.position.y = size * 0.55; g.add(rib2);
  return g;
}
function makeWreath() {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.32, 10, 24), mat('#1f6b4f'));
  g.add(t);
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#d8b15c' : '#c9303a' }));
    const a = (i / 8) * Math.PI * 2;
    b.position.set(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 0.28);
    g.add(b);
  }
  const bow = box(0.5, 0.34, 0.2, '#c9303a'); bow.position.set(0, -1.3, 0.3); g.add(bow);
  return g;
}
function garlandRun(width, color) {
  const g = new THREE.Group();
  const n = Math.max(6, Math.round(width / 1.6));
  for (let i = 0; i <= n; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? '#f3a6a0' : '#ffd98a' }));
    b.position.set(-width / 2 + (width / n) * i, Math.sin((i / n) * Math.PI) * -0.5, 0);
    g.add(b);
  }
  return g;
}

/* ── 티티박스 방 인테리어 ─────────────────────────────── */
function buildTtbox(root) {
  const wall = box(CELL - 2, 6, 0.7, '#3d1f22'); wall.position.set(0, 3, -CELL / 2 + 1.4); root.add(wall);
  // 택배 박스 더미
  const stack = new THREE.Group();
  const colors = ['#c9a06a', '#b98d55', '#d8b15c', '#a67b45'];
  let n = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      if (Math.random() < 0.15) continue;
      const s = 2.0 + ((n % 3) * 0.25);
      const b = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.85, s), mat(colors[n % colors.length]));
      b.position.set(-9 + c * 3.1, 1.0 + r * 2.1, -6 + (r % 2) * 0.4);
      stack.add(b);
      n++;
    }
  }
  stack.userData.hud = 'ttbox';
  stack.userData.label = '택배 박스 · TT BOX';
  root.add(stack);

  // 컨베이어 벨트
  const belt = new THREE.Group();
  const base = box(16, 0.5, 2.6, '#2a3a35'); base.position.y = 1.6; belt.add(base);
  for (let i = 0; i < 8; i++) {
    const roller = cyl(0.28, 0.28, 2.4, '#4a5a54', 10);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(-7 + i * 2, 1.95, 0);
    belt.add(roller);
  }
  belt.position.set(2, 0, 4);
  root.add(belt);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 1.2), mat('#c9a06a'));
    b.position.set(-3 + i * 3.2, 2.7, 4);
    root.add(b);
  }
  // 정산 스크린
  const scr = new THREE.Group();
  const frame = box(8, 4.4, 0.2, '#0b1a17'); scr.add(frame);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.8), new THREE.MeshBasicMaterial({ color: '#0d3b3a' }));
  face.position.z = 0.12; scr.add(face);
  for (let i = 0; i < 5; i++) {
    const bar = box(0.7, 0.5 + i * 0.45, 0.02, i % 2 ? '#ffd98a' : '#a8e6cf');
    bar.position.set(-2.6 + i * 1.3, -1.2 + (0.5 + i * 0.45) / 2, 0.16);
    scr.add(bar);
  }
  scr.position.set(-6, 4.4, 6); scr.rotation.y = 0.6;
  scr.userData.hud = 'ttbox';
  scr.userData.label = '정산 스크린 · TT BOX';
  root.add(scr);
}

const BUILDERS = { ttbox: buildTtbox };

/* ── 스카이/조명 ──────────────────────────────────────── */
const skyColors = {
  day: ['#8ec5d8', '#cfe6d8'], dusk: ['#e0975f', '#6b3f57'], night: ['#0a1730', '#101a26']
};
const world = {}; // three 객체 보관

function applyMood(mood, weather) {
  const m = mood || 'day';
  const sky = skyColors[m];
  if (world.skyDome) {
    if (world.skyTex && world.skyTex[m]) {
      world.skyDome.material.map = world.skyTex[m];
      world.skyDome.material.needsUpdate = true;
    }
    world.skyDome.material.color.set('#ffffff');
  }
  world.scene.background = new THREE.Color(sky[1]);
  world.scene.fog.color.set(sky[1]);
  const sun = world.sun;
  if (sun) {
    sun.intensity = m === 'day' ? (weather && weather.cloudy ? 1.4 : 2.2) : m === 'dusk' ? 1.5 : 0.55;
    sun.color.set(m === 'dusk' ? '#ffb27a' : m === 'night' ? '#8fb3ff' : '#fff6dd');
    sun.position.set(m === 'night' ? -60 : 40, m === 'night' ? 70 : 90, m === 'dusk' ? -70 : 40);
  }
  if (world.hemi) {
    world.hemi.intensity = m === 'day' ? 1.15 : m === 'dusk' ? 0.85 : 0.5;
    world.hemi.color.set(m === 'night' ? '#3a4a7a' : '#cfe6d8');
    world.hemi.groundColor.set(m === 'night' ? '#0a1a15' : '#2a3a35');
  }
  if (world.stars) world.stars.visible = m === 'night';
  state.mood = m;
  document.querySelectorAll('[data-mood]').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-mood') === m)));
}

/* ── 날씨 ─────────────────────────────────────────────── */
const WMO = {
  0: ['☀️', '맑음', 0, 0], 1: ['🌤️', '대체로 맑음', 0.1, 0], 2: ['⛅', '구름 조금', 0.3, 0], 3: ['☁️', '흐림', 0.7, 0],
  45: ['🌫️', '안개', 0.5, 0], 48: ['🌫️', '서리 안개', 0.5, 0],
  51: ['🌦️', '이슬비', 0.4, 0], 53: ['🌦️', '이슬비', 0.6, 0], 55: ['🌧️', '약한 비', 0.8, 0],
  61: ['🌧️', '비', 0.6, 0], 63: ['🌧️', '비', 0.8, 0], 65: ['🌧️', '강한 비', 1, 0],
  71: ['🌨️', '약한 눈', 0, 0.4], 73: ['🌨️', '눈', 0, 0.7], 75: ['❄️', '많은 눈', 0, 1],
  77: ['❄️', '눈', 0, 0.5], 80: ['🌦️', '소나기', 0.5, 0], 81: ['🌧️', '소나기', 0.7, 0], 82: ['⛈️', '강한 소나기', 1, 0],
  85: ['🌨️', '소나기 눈', 0, 0.5], 86: ['❄️', '강한 눈', 0, 1],
  95: ['⛈️', '뇌우', 0.9, 0], 96: ['⛈️', '뇌우·우박', 1, 0], 99: ['⛈️', '뇌우·우박', 1, 0]
};
function codeInfo(code) { return WMO[code] || ['🌤️', '구름', 0.3, 0]; }

async function loadWeather() {
  const lat = 35.2342, lon = 128.8894; // 김해
  try {
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=temperature_2m,weather_code,is_day,precipitation&timezone=Asia%2FSeoul';
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('open-meteo ' + res.status);
    const j = await res.json();
    const cur = j.current || {};
    const info = codeInfo(cur.weather_code);
    return {
      source: 'Open-Meteo', temp: cur.temperature_2m, code: cur.weather_code,
      icon: info[0], text: info[1], rain: info[2], snow: info[3] > 0 ? info[3] : (cur.weather_code >= 71 && cur.weather_code <= 86 ? 0.5 : 0),
      isDay: cur.is_day === 1, cloudy: (cur.weather_code >= 2)
    };
  } catch (e) {
    try {
      const res = await fetch('https://wttr.in/Gimhae?format=j1', { cache: 'no-store' });
      if (!res.ok) throw new Error('wttr ' + res.status);
      const j = await res.json();
      const cur = (j.current_condition || [])[0] || {};
      const desc = (cur.weatherDesc || [{}])[0].value || '구름';
      const snow = /snow|sleet|blizzard/i.test(desc);
      const rain = /rain|shower|drizzle|thunder/i.test(desc);
      return {
        source: 'wttr.in', temp: Number(cur.temp_C), code: null,
        icon: snow ? '🌨️' : rain ? '🌧️' : '🌤️', text: desc,
        rain: rain ? 0.7 : 0, snow: snow ? 0.7 : 0, isDay: true, cloudy: /cloud|overcast/i.test(desc)
      };
    } catch (e2) {
      return null;
    }
  }
}

function weatherLocal() {
  const h = new Date().getHours();
  return {
    source: 'local', temp: null, code: null,
    icon: h >= 6 && h < 18 ? '🌤️' : '🌙', text: '실시간 연결 실패 · 시각 기준',
    rain: 0, snow: 0, isDay: h >= 6 && h < 18, cloudy: false
  };
}

function applyWeather(w) {
  if (!w) w = weatherLocal();
  state.weather = w;
  const iconEl = document.getElementById('wx-icon');
  const textEl = document.getElementById('wx-text');
  if (iconEl) iconEl.textContent = w.icon;
  if (textEl) {
    textEl.textContent = (w.temp !== null && w.temp !== undefined ? Math.round(w.temp) + '° · ' : '') + w.text;
    textEl.title = w.source === 'local' ? '실시간 날씨를 불러오지 못해 현재 시각 기준으로 표시합니다.' : '출처: ' + w.source;
  }
  if (!state.moodManual) {
    const h = new Date().getHours();
    const mood = w.isDay === false || h >= 19 || h < 6 ? 'night' : (h >= 17 ? 'dusk' : 'day');
    applyMood(mood, w);
  }
  if (world.rain) world.rain.visible = w.rain > 0;
  if (world.snowFall) world.snowFall.visible = w.snow > 0 || state.season;
  if (world.snowFall) world.snowFall.userData.intensity = Math.max(w.snow, state.season ? 0.45 : 0);
  if (world.rainLight) world.rainLight.visible = w.rain > 0.5;
}

/* ── 하늘 그라디언트 ─────────────────────────────────── */
function makeSkyTexture(top, mid, bottom) {
  const cv = document.createElement('canvas');
  cv.width = 8; cv.height = 256;
  const g = cv.getContext('2d');
  if (!g) return null;
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top);
  grd.addColorStop(0.58, mid);
  grd.addColorStop(1, bottom);
  g.fillStyle = grd;
  g.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ── 파티클 (비/눈) ───────────────────────────────────── */
function makeParticles(count, color, sizeY, speed) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rand(-HALF, HALF);
    pos[i * 3 + 1] = rand(0, 55);
    pos[i * 3 + 2] = rand(-HALF, HALF);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color, size: sizeY, transparent: true, opacity: 0.75, depthWrite: false });
  const p = new THREE.Points(geo, m);
  p.userData.speed = speed;
  return p;
}

/* ── HUD 콘텐츠 ───────────────────────────────────────── */
function projectRows(zoneId) {
  const rows = D.PROJECTS.filter((p) => p.zone === zoneId);
  if (!rows.length) return '<ul><li>이 방에 연결된 프로젝트가 아직 없습니다.</li></ul>';
  return '<ul>' + rows.map((p) => '<li>' + p.title + ' — <b>' + p.status + '</b> · ' + p.progress + '% · 다음 ' + p.next + '</li>').join('') + '</ul>';
}
function botRows(zoneId) {
  const rows = D.BOTS.filter((b) => b.zone === zoneId);
  if (!rows.length) return '<ul><li>담당 봇 없음</li></ul>';
  return '<ul>' + rows.map((b) => '<li>' + b.emoji + ' ' + b.name + ' · ' + D.ruleToText(b.rule) + '</li>').join('') + '</ul>';
}
const HUD_CLOSE = '<div class="hud-actions"><button class="btn btn-sm" type="button" data-hud-close>닫기</button></div>';

const HUD = {
  ttbox: () => ({
    title: '📦 TT BOX · 운영·정산',
    tag: '티티박스 방',
    html: '<p>주문·결제 흐름과 정산 대사 항목을 확인합니다. 최근 배포 실패 3건은 재배포 절차로 정리했습니다.</p>' +
      projectRows('ttbox') + botRows('ttbox') + HUD_CLOSE
  }),
  bot: (id) => {
    const b = D.automations().find((x) => x.id === id);
    if (!b) return null;
    const zone = ZONES.find((z) => z.id === b.zone);
    return {
      title: b.emoji + ' ' + b.name,
      tag: (zone ? zone.name : '티티박스 방') + ' 담당',
      html: '<p>' + b.duty + '</p>' +
        '<ul><li>주기: ' + b.ruleText + ' · 다음 실행 ' + b.nextText + '</li>' +
        '<li>최근 결과: ' + b.last.title + '</li><li>' + b.last.meta + '</li></ul>' + HUD_CLOSE
    };
  }
};

function openHud(key, arg) {
  const make = HUD[key];
  if (!make || !hudEl) return;
  const data = make(arg);
  if (!data) return;
  hudBody.innerHTML =
    '<h5>' + data.title + '</h5><span class="hud-tag">' + data.tag + '</span>' + data.html;
  hudEl.hidden = false;
  hudEl.setAttribute('data-hud-key', key);
}
function closeHud() { if (hudEl) hudEl.hidden = true; }

if (hudEl) {
  hudEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-hud-close]') || e.target.closest('#hud-close')) closeHud();
  });
}

/* ── 카메라 이동 ──────────────────────────────────────── */
const camTween = { active: false, t0: 0, dur: 1, fromP: new THREE.Vector3(), toP: new THREE.Vector3(), fromT: new THREE.Vector3(), toT: new THREE.Vector3() };
function flyTo(pos, target, dur) {
  if (!world.controls) return;
  camTween.fromP.copy(world.camera.position);
  camTween.toP.copy(pos);
  camTween.fromT.copy(world.controls.target);
  camTween.toT.copy(target);
  camTween.t0 = performance.now();
  camTween.dur = (dur || 1.25) * 1000;
  camTween.active = true;
  world.controls.enabled = false;
}

const PRESETS = {
  overview: () => [new THREE.Vector3(17, 20, 27), new THREE.Vector3(0, 1, 0)],
  near: () => [new THREE.Vector3(14, 13, 19), new THREE.Vector3(0, 3, 0)],
  top: () => [new THREE.Vector3(0, 46, 1), new THREE.Vector3(0, 0, 0)],
  first: () => {
    const p = world.avatar ? world.avatar.position : new THREE.Vector3();
    return [new THREE.Vector3(p.x, 3.2, p.z + 1.2), new THREE.Vector3(p.x, 3.0, p.z - 60)];
  }
};

function setPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  const [pos, tgt] = p();
  flyTo(pos, tgt, 1.15);
  document.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-preset') === name)));
  if (name === 'first') { setWalk(true); } else if (state.walk) { setWalk(false); }
}
function setWalk(on) {
  state.walk = !!on;
  const btn = document.getElementById('btn-walk');
  if (btn) btn.setAttribute('aria-pressed', String(state.walk));
  const joy = document.getElementById('joy');
  if (joy) joy.setAttribute('data-on', String(state.walk));
  if (world.controls) world.controls.enabled = !state.walk;
  const hint = document.getElementById('stage-hint');
  if (hint) hint.textContent = state.walk ? '🚶 WASD / 조이스틱으로 BRH10 산책 · Space 점프 · ESC 해제' : '🖱️ 드래그 회전 · 휠/핀치 줌 · 박스·스크린·봇 클릭 → HUD · WASD 산책';
  if (state.walk && world.avatar) {
    // 카메라를 캐릭터 뒤로
    const p = world.avatar.position;
    flyTo(new THREE.Vector3(p.x, p.y + 4.4, p.z + 7.5), new THREE.Vector3(p.x, p.y + 2.2, p.z), 0.9);
  }
}

/* ── 봇 순찰 ─────────────────────────────────────────── */
function botTarget(bot) {
  const info = world.botState[bot.id];
  const pt = PATROL[info.idx % PATROL.length];
  return new THREE.Vector3(pt[0], PLATFORM_Y, pt[1]);
}
function updateBots(dt, t) {
  BOTS.forEach((bot) => {
    const g = world.bots[bot.id];
    const st = world.botState[bot.id];
    if (!g || !st) return;
    if (st.pause > 0) {
      // 도착 후 업무 모션 (바운스 / 회전 / 스쿼시)
      st.pause -= dt;
      const elapsed = t - st.animStart;
      if (g.userData.motion === 0) {
        g.position.y = PLATFORM_Y + Math.abs(Math.sin(elapsed * 9)) * 0.8;
      } else if (g.userData.motion === 1) {
        g.rotation.y += dt * 7;
        g.position.y = PLATFORM_Y + 0.2;
      } else {
        g.scale.setScalar(1 + Math.sin(elapsed * 10) * 0.1);
        g.position.y = PLATFORM_Y + 0.08;
      }
      if (st.pause <= 0) { g.scale.setScalar(1); g.position.y = PLATFORM_Y; }
      return;
    }
    const target = botTarget(bot);
    const p = g.position;
    const dx = target.x - p.x, dz = target.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.6) {
      const sp = st.speed * dt;
      p.x += (dx / dist) * sp;
      p.z += (dz / dist) * sp;
      g.rotation.y = Math.atan2(dx, dz);
      g.position.y = PLATFORM_Y + Math.abs(Math.sin(t * 8 + st.seed)) * 0.16;
    } else {
      st.idx++;
      st.pause = 1.8;
      st.animStart = t;
    }
  });
}

/* ── 3D 초기화 ────────────────────────────────────────── */
function initThree() {
  const small = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.setSize(stage.clientWidth || 800, stage.clientHeight || 420, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfe6d8');
  scene.fog = new THREE.Fog('#cfe6d8', 120, 260);

  const camera = new THREE.PerspectiveCamera(48, (stage.clientWidth || 800) / (stage.clientHeight || 420), 0.1, 700);
  camera.position.set(17, 20, 27);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 10;
  controls.maxDistance = 120;
  controls.maxPolarAngle = Math.PI / 2.08;
  controls.enablePan = true;
  controls.autoRotateSpeed = 0.55;

  const hemi = new THREE.HemisphereLight('#cfe6d8', '#2a3a35', 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff6dd', 2.1);
  sun.position.set(40, 90, 40);
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#ffd98a', 0.35);
  fill.position.set(-40, 30, -30);
  scene.add(fill);

  // 하늘 돔 (무드별 그라디언트)
  const skyGeo = new THREE.SphereGeometry(400, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({ map: makeSkyTexture('#6fa8bf', '#a9cfcf', '#e8f0e2'), side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);
  world.skyTex = {
    day: makeSkyTexture('#5d97b0', '#a9cfcf', '#eef3e4'),
    dusk: makeSkyTexture('#3d2b46', '#c9754f', '#f5d6a8'),
    night: makeSkyTexture('#050b16', '#0d2233', '#1d3a4a')
  };

  // 별
  const starGeo = new THREE.BufferGeometry();
  const sp = [];
  for (let i = 0; i < 400; i++) {
    const v = new THREE.Vector3(rand(-1, 1), rand(0.1, 1), rand(-1, 1)).normalize().multiplyScalar(360);
    sp.push(v.x, v.y, v.z);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, transparent: true, opacity: 0.8, fog: false }));
  stars.visible = false;
  scene.add(stars);

  // 바닥(구름 위)
  const ground = new THREE.Mesh(new THREE.CircleGeometry(HALF + 300, 72), new THREE.MeshLambertMaterial({ color: '#07241d' }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.4;
  scene.add(ground);

  world.scene = scene; world.camera = camera; world.controls = controls;
  world.renderer = renderer; world.hemi = hemi; world.sun = sun; world.fill = fill;
  world.skyDome = skyDome; world.stars = stars; world.ground = ground;

  // 티티박스 방 (data.js ZONES에 남은 방)
  const zoneGroup = new THREE.Group();
  ZONES.forEach((z) => {
    const c = zoneCenter();
    const g = new THREE.Group();
    g.position.copy(c);

    const base = box(CELL, 1.8, CELL, z.color, { emissive: new THREE.Color(z.color).multiplyScalar(0.12) });
    base.position.y = -0.9;
    g.add(base);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(CELL - 2.4, CELL - 2.4), new THREE.MeshLambertMaterial({ color: '#12352c' }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.02;
    g.add(top);
    // 테두리
    const edge = new THREE.Mesh(new THREE.BoxGeometry(CELL + 0.5, 0.2, CELL + 0.5), new THREE.MeshBasicMaterial({ color: z.color }));
    edge.position.y = -1.8;
    g.add(edge);

    const label = labelSprite(z.name, z.color, 'TT BOX');
    label.position.set(0, 9.2, -CELL / 2 - 1.2);
    g.add(label);

    const inner = new THREE.Group();
    g.add(inner);
    (BUILDERS[z.id] || function () {})(inner);

    // 바닥 클릭 → 방 가까이
    top.userData.zone = z.id;
    g.userData.zoneId = z.id;

    // 크리스마스 장식
    const xmas = new THREE.Group();
    const tree = makeTree(0.55);
    tree.position.set(CELL / 2 - 5.0, 0, CELL / 2 - 5.0);
    xmas.add(tree);
    xmas.add(place(makeGift(0.75, '#c9303a'), CELL / 2 - 7.4, 0, CELL / 2 - 4.4));
    xmas.add(place(makeGift(0.55, '#d8b15c'), CELL / 2 - 5.9, 0, CELL / 2 - 6.6));
    const wreath = makeWreath();
    wreath.position.set(-CELL / 2 + 2.4, 5.2, -CELL / 2 + 1.6);
    xmas.add(wreath);
    const gar = garlandRun(CELL - 6);
    gar.position.set(0, 8.4, -CELL / 2 + 1.4);
    xmas.add(gar);
    xmas.visible = state.season;
    g.userData.xmas = xmas;
    g.add(xmas);

    zoneGroup.add(g);
    world.zoneGroups = world.zoneGroups || {};
    world.zoneGroups[z.id] = g;
  });
  scene.add(zoneGroup);

  // 캐릭터
  const avatar = makeCharacter({ body: '#2f8f7a' });
  avatar.position.set(1, PLATFORM_Y, 9);
  scene.add(avatar);
  const aid = labelSprite('BRH10', '#d8b15c', '나');
  aid.scale.set(2.9, 0.72, 1); aid.position.set(0, 3.55, 0);
  avatar.add(aid);
  avatar.userData.tag = aid;
  world.avatar = avatar;

  // 봇 (라이브창고봇) — 순찰 경로에서 시작, 여럿이면 경로 위에 나눠 선다
  world.bots = {};
  world.botState = {};
  BOTS.forEach((bot, i) => {
    const g = makeBot(bot, i);
    const start = (i * 2) % PATROL.length;
    g.position.set(PATROL[start][0], PLATFORM_Y, PATROL[start][1]);
    scene.add(g);
    world.bots[bot.id] = g;
    world.botState[bot.id] = { idx: start + 1, seed: i * 0.7, speed: 3.2 + (i % 3) * 0.5, pause: 0, animStart: 0 };
  });

  // 비 · 눈
  const rain = makeParticles(small ? 320 : 600, '#9fd6e6', 0.24, 26);
  rain.visible = false;
  scene.add(rain);
  world.rain = rain;
  const snowFall = makeParticles(small ? 240 : 450, '#ffffff', 0.32, 3.2);
  snowFall.visible = true;
  scene.add(snowFall);
  world.snowFall = snowFall;
  const rainLight = new THREE.PointLight('#9fd6e6', 0.0, 80, 2);
  rainLight.visible = false;
  scene.add(rainLight);
  world.rainLight = rainLight;

  // WebGL 컨텍스트 손실/복구
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    paused = true;
    if (window.BRUI) window.BRUI.toast('3D 컨텍스트가 잠시 끊겼습니다. 복구를 기다리는 중입니다.');
  }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    paused = false;
    if (world.renderer) world.renderer.setSize(stage.clientWidth, stage.clientHeight, false);
  }, false);

  // 조작
  setupRaycast(scene, camera, canvas);
  setupKeyboard();
  setupJoystick();
  setupResize(renderer, camera);
  setupFullscreen();

  document.querySelectorAll('[data-preset]').forEach((b) => {
    b.addEventListener('click', () => setPreset(b.getAttribute('data-preset')));
  });
  document.querySelectorAll('[data-mood]').forEach((b) => {
    b.addEventListener('click', () => {
      state.moodManual = true;
      applyMood(b.getAttribute('data-mood'), state.weather);
      if (window.BRUI) window.BRUI.toast('조명 무드: ' + b.textContent);
    });
  });
  const rotBtn = document.getElementById('btn-rotate');
  if (rotBtn) rotBtn.addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    controls.autoRotate = state.autoRotate;
    rotBtn.setAttribute('aria-pressed', String(state.autoRotate));
  });
  const walkBtn = document.getElementById('btn-walk');
  if (walkBtn) walkBtn.addEventListener('click', () => setWalk(!state.walk));

  state.ready = true;
  window.BRWorld = api;
  applyWeather(state.weather || weatherLocal());
  window.dispatchEvent(new CustomEvent('brworld:ready'));
  animate();
}

/* ── 레이캐스트 ───────────────────────────────────────── */
function setupRaycast(scene, camera, el) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;

  el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  el.addEventListener('pointerup', (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 7) return;
    const r = el.getBoundingClientRect();
    ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);

    // 봇 우선
    const botMeshes = Object.keys(world.bots).map((k) => world.bots[k]);
    let hits = ray.intersectObjects(botMeshes, true);
    if (hits.length) {
      let o = hits[0].object;
      while (o && !o.userData.botId) o = o.parent;
      if (o && o.userData.botId) {
        openHud('bot', o.userData.botId);
        return;
      }
    }
    // HUD 대상 (userData.hud를 가진 그룹/메시)
    const targets = [];
    scene.traverse((o) => { if (o.userData && (o.userData.hud || o.userData.zone)) targets.push(o); });
    hits = ray.intersectObjects(targets, true);
    if (hits.length) {
      let o = hits[0].object;
      while (o && !(o.userData && (o.userData.hud || o.userData.zone))) o = o.parent;
      if (o && o.userData.hud) { openHud(o.userData.hud); return; }
      if (o && o.userData.zone) {
        const g = world.zoneGroups[o.userData.zone];
        const c = g ? g.position : null;
        if (c) flyTo(new THREE.Vector3(c.x + 18, 17, c.z + 23), new THREE.Vector3(c.x, 3, c.z), 1.1);
        return;
      }
    }
    closeHud();
  });
}

/* ── 키보드 (WASD) ──────────────────────────────────── */
const keys = {};
function setupKeyboard() {
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd'].indexOf(k) >= 0) {
      keys[k] = true;
      if (!state.walk) setWalk(true);
    }
    if (k === 'escape') { closeHud(); if (state.walk) setWalk(false); }
    if (k === ' ') {
      const a = world.avatar;
      if (a && state.walk) { a.userData.jump = 1; e.preventDefault(); }
    }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd'].indexOf(k) >= 0) keys[k] = false;
  });
}

/* ── 조이스틱 ────────────────────────────────────────── */
const joyState = { x: 0, y: 0, active: false };
function setupJoystick() {
  const joy = document.getElementById('joy');
  const knob = document.getElementById('joy-knob');
  if (!joy || !knob) return;
  const R = 34;
  function set(e) {
    const r = joy.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    joyState.x = dx / R; joyState.y = dy / R;
  }
  joy.addEventListener('pointerdown', (e) => {
    joyState.active = true;
    if (joy.setPointerCapture) joy.setPointerCapture(e.pointerId);
    set(e); e.preventDefault();
  });
  joy.addEventListener('pointermove', (e) => { if (joyState.active) { set(e); e.preventDefault(); } });
  const end = (e) => {
    joyState.active = false; joyState.x = 0; joyState.y = 0;
    knob.style.transform = 'translate(0,0)';
    if (e && e.pointerId !== undefined && joy.releasePointerCapture) { try { joy.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ } }
  };
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
  joy.addEventListener('pointerleave', () => { if (!joyState.active) return; });
}

/* ── 이동 ────────────────────────────────────────────── */
function moveAvatar(dt) {
  const a = world.avatar;
  if (!a) return;
  let ix = 0, iz = 0;
  if (keys['w']) iz -= 1;
  if (keys['s']) iz += 1;
  if (keys['a']) ix -= 1;
  if (keys['d']) ix += 1;
  if (joyState.x || joyState.y) { ix += joyState.x; iz += joyState.y; }
  const len = Math.hypot(ix, iz);
  if (len > 0.05 && state.walk) {
    ix /= Math.max(1, len); iz /= Math.max(1, len);
    const speed = 11 * dt;
    a.position.x = clamp(a.position.x + ix * speed, -EDGE, EDGE);
    a.position.z = clamp(a.position.z + iz * speed, -EDGE, EDGE);
    a.rotation.y = Math.atan2(ix, iz) + Math.PI;
    a.userData.walkPhase = (a.userData.walkPhase || 0) + dt * 9;
  }
  // 점프
  if (a.userData.jump > 0) {
    a.userData.jump -= dt * 2.2;
    a.position.y = PLATFORM_Y + Math.sin(Math.max(0, a.userData.jump) * Math.PI) * 2.2;
  } else {
    a.position.y = PLATFORM_Y + (len > 0.05 && state.walk ? Math.abs(Math.sin(a.userData.walkPhase || 0)) * 0.12 : 0);
  }
  // 카메라 팔로우
  if (state.walk && world.controls) {
    const tgt = new THREE.Vector3(a.position.x, a.position.y + 2.2, a.position.z);
    world.controls.target.lerp(tgt, Math.min(1, dt * 5));
    const desired = new THREE.Vector3(a.position.x - Math.sin(a.rotation.y - Math.PI) * 8, a.position.y + 5.2, a.position.z - Math.cos(a.rotation.y - Math.PI) * 8);
    world.camera.position.lerp(desired, Math.min(1, dt * 3));
  }
}

/* ── 애니메이션 루프 ─────────────────────────────────── */
let last = 0, rafId = null, paused = false;
function animate(now) {
  rafId = requestAnimationFrame(animate);
  if (paused) return;
  const t = (now || performance.now()) / 1000;
  const dt = Math.min(0.05, last ? t - last : 0.016);
  last = t;
  if (!world.renderer) return;

  if (camTween.active) {
    const k = clamp((performance.now() - camTween.t0) / camTween.dur, 0, 1);
    const e = smooth(k);
    world.camera.position.lerpVectors(camTween.fromP, camTween.toP, e);
    world.controls.target.lerpVectors(camTween.fromT, camTween.toT, e);
    if (k >= 1) {
      camTween.active = false;
      world.controls.enabled = !state.walk;
    }
  }

  updateBots(dt, t);
  moveAvatar(dt);

  // 파티클
  updateParticles(world.rain, dt, -26, t);
  updateParticles(world.snowFall, dt, -2.6, t, true);

  // 봇 안테나 반짝임
  world.controls.update();
  world.renderer.render(world.scene, world.camera);
}

function updateParticles(p, dt, vy, t, drift) {
  if (!p || !p.visible) return;
  const pos = p.geometry.attributes.position;
  const arr = pos.array;
  const n = arr.length / 3;
  for (let i = 0; i < n; i++) {
    arr[i * 3 + 1] += vy * dt;
    if (drift) arr[i * 3] += Math.sin(t * 0.8 + i) * dt * 1.4;
    if (arr[i * 3 + 1] < 0) {
      arr[i * 3 + 1] = 52;
      arr[i * 3] = rand(-HALF, HALF);
      arr[i * 3 + 2] = rand(-HALF, HALF);
    }
  }
  pos.needsUpdate = true;
}

/* ── 리사이즈 / 전체화면 ─────────────────────────────── */
function setupResize(renderer, camera) {
  function onResize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', onResize);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(onResize);
    ro.observe(stage);
  }
  onResize();
}
function setupFullscreen() {
  const btn = document.getElementById('btn-full');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const el = stage;
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (!fs) {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) req.call(el).catch(() => { if (window.BRUI) window.BRUI.toast('이 브라우저에서는 전체화면을 열 수 없습니다.'); });
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document);
    }
  });
  document.addEventListener('fullscreenchange', () => {
    btn.setAttribute('aria-pressed', String(!!document.fullscreenElement));
    btn.textContent = document.fullscreenElement ? '⛶ 나가기' : '⛶ 전체화면';
  });
}

/* ── 폴백 ────────────────────────────────────────────── */
function fallback(reason) {
  state.ready = false;
  if (canvas) canvas.style.display = 'none';
  if (stageMsg) {
    stageMsg.hidden = false;
    stageMsg.innerHTML =
      '<b style="color:#ffd98a">3D 월드를 열 수 없습니다.</b><br>' +
      '<span style="font-size:11.5px;opacity:.85">' + (reason || 'WebGL을 사용할 수 없습니다.') + '</span><br><br>' +
      '<span style="font-size:11px">하드웨어 가속을 켜거나 다른 브라우저(크롬·엣지 최신판)로 열어 주세요.</span>';
  }
  window.BRWorld = api;
  window.dispatchEvent(new CustomEvent('brworld:ready'));
}

/* ── 공개 API ────────────────────────────────────────── */
const api = {
  get ready() { return state.ready; },
  setPreset,
  setWalk,
  openHud,
  closeHud,
  setSeason(on) {
    state.season = !!on;
    if (world.zoneGroups) {
      Object.keys(world.zoneGroups).forEach((k) => {
        const g = world.zoneGroups[k];
        if (g.userData.xmas) g.userData.xmas.visible = state.season;
      });
    }
    if (world.snowFall) world.snowFall.visible = state.season || (state.weather && state.weather.snow > 0);
  },
  weather() { return state.weather; },
  pause() { paused = true; },
  resume() { paused = false; },
  refreshWeather() { loadWeather().then(applyWeather); },
  status() {
    return {
      ready: state.ready, zones: Object.keys(world.zoneGroups || {}).length,
      bots: Object.keys(world.bots || {}).length, season: state.season,
      weather: state.weather ? state.weather.source : null
    };
  }
};

/* ── 부팅 ────────────────────────────────────────────── */
function boot() {
  const test = document.createElement('canvas');
  const gl = test.getContext('webgl2') || test.getContext('webgl') || test.getContext('experimental-webgl');
  if (!gl) { fallback('이 브라우저에서 WebGL을 사용할 수 없습니다.'); return; }
  try {
    initThree();
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      state.reduced = true;
    }
    loadWeather().then(applyWeather).catch(() => applyWeather(weatherLocal()));
    // 화면에 보일 때만 렌더
    if (window.IntersectionObserver) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => { paused = !en.isIntersecting; });
      }, { threshold: 0.01 });
      io.observe(stage);
    }
    document.addEventListener('visibilitychange', () => { paused = document.hidden; });
  } catch (err) {
    console.warn('[BR LAB] 3D 초기화 실패:', err && err.message);
    fallback('초기화 오류: ' + (err && err.message ? err.message : '알 수 없음'));
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
