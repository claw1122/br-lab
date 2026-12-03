/* BR LAB — 3D 미니월드 (three.js r160, 로컬 번들)
 * 9개 존 · 브리지 · 캐릭터 2명 · 봇 10종 · 크리스마스 장식 · 실시간 김해 날씨
 * 외부 CDN 사용 없음. WebGL 실패 시 사진 미니룸으로 폴백.
 */
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const D = window.BRData;
const ZONES = D ? D.ZONES : [];
const BOTS = D ? D.BOTS : [];

const CELL = 30;
const GAP = 8;
const STEP = CELL + GAP;
const HALF = STEP + CELL / 2;       // 월드 반경
const PLATFORM_Y = 0.9;

const canvas = document.getElementById('world-canvas');
const stage = document.getElementById('stage');
const stageMsg = document.getElementById('stage-msg');
const hudEl = document.getElementById('hud');
const hudBody = document.getElementById('hud-body');

const state = {
  ready: false, mode: 'orbit', season: true, mood: null, moodManual: false,
  autoRotate: false, meeting: false, walk: false, weather: null, reduced: false
};

/* ── 유틸 ─────────────────────────────────────────────── */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const rand = (a, b) => a + Math.random() * (b - a);

function zoneCenter(idx) {
  const c = idx % 3, r = Math.floor(idx / 3);
  return new THREE.Vector3((c - 1) * STEP, PLATFORM_Y, (r - 1) * STEP);
}
function zoneById(id) { return ZONES.findIndex((z) => z.id === id); }
function zoneOf(id) { const i = zoneById(id); return i < 0 ? zoneCenter(0) : zoneCenter(i); }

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

/* ── 존별 인테리어 ────────────────────────────────────── */
function buildStudio(root) {
  // 벽 + 창 + 시계 + 액자
  const wall = box(CELL - 2, 8, 0.7, '#0d4033'); wall.position.set(0, 4, -CELL / 2 + 1.2); root.add(wall);
  const wallTop = box(CELL - 2, 0.5, 0.9, '#d8b15c'); wallTop.position.set(0, 8.1, -CELL / 2 + 1.2); root.add(wallTop);

  const win = new THREE.Group();
  const frame = box(9.4, 5.6, 0.25, '#c9a06a'); frame.position.set(-6, 5, -CELL / 2 + 1.7); win.add(frame);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 4.9), new THREE.MeshBasicMaterial({ color: '#2a6b86' }));
  pane.position.set(-6, 5, -CELL / 2 + 1.85); win.add(pane);
  for (let i = 0; i < 5; i++) { // 블라인드
    const sl = box(8.6, 0.24, 0.12, '#e9dcc0');
    sl.position.set(-6, 7.1 - i * 0.55, -CELL / 2 + 1.95);
    win.add(sl);
  }
  const cross = box(0.16, 4.9, 0.2, '#c9a06a'); cross.position.set(-6, 5, -CELL / 2 + 1.94); win.add(cross);
  root.add(win);
  root.userData.windowPane = pane;

  // 시계
  const clock = new THREE.Group();
  const face = cyl(1.0, 1.0, 0.16, '#f7f0e1', 22); face.rotation.x = Math.PI / 2; clock.add(face);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 6, 24), mat('#a67b45')); clock.add(ring);
  const h1 = box(0.07, 0.62, 0.05, '#14231d'); h1.position.set(0, 0.26, 0.12); clock.add(h1);
  const h2 = box(0.5, 0.07, 0.05, '#14231d'); h2.position.set(0.2, 0, 0.12); clock.add(h2);
  clock.position.set(9.5, 5.4, -CELL / 2 + 1.6);
  root.add(clock);

  // 나무 액자
  [[4.5, 5.6], [7.2, 5.6]].forEach((p, i) => {
    const f = box(2.2, 2.8, 0.18, i ? '#6b4320' : '#8a5a2b');
    f.position.set(p[0], p[1], -CELL / 2 + 1.5); root.add(f);
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.3), new THREE.MeshBasicMaterial({ color: i ? '#2f8f7a' : '#d8b15c' }));
    inner.position.set(p[0], p[1], -CELL / 2 + 1.6); root.add(inner);
  });

  // 네온사인
  const neonCv = document.createElement('canvas'); neonCv.width = 512; neonCv.height = 128;
  const ng = neonCv.getContext('2d');
  if (ng) {
    ng.clearRect(0, 0, 512, 128);
    ng.font = '800 86px "Segoe UI", system-ui, sans-serif';
    ng.textAlign = 'center'; ng.textBaseline = 'middle';
    ng.shadowColor = '#ffd98a'; ng.shadowBlur = 26;
    ng.fillStyle = '#ffe7ad'; ng.fillText('BR LAB', 256, 66);
    ng.fillStyle = '#ffd98a'; ng.fillText('BR LAB', 256, 66);
  }
  const neonTex = new THREE.CanvasTexture(neonCv);
  neonTex.colorSpace = THREE.SRGBColorSpace;
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({ map: neonTex, transparent: true }));
  neon.position.set(0.5, 6.7, -CELL / 2 + 1.75); root.add(neon);
  const neonLight = new THREE.PointLight('#ffd98a', 0.55, 26, 2);
  neonLight.position.set(0.5, 6.4, -CELL / 2 + 4); root.add(neonLight);

  // L자 책상
  const deskMat = mat('#b98d55');
  const back = new THREE.Mesh(new THREE.BoxGeometry(13, 0.42, 3.2), deskMat);
  back.position.set(0, 2.6, -6.2); root.add(back);
  const side = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 9), deskMat);
  side.position.set(6.6, 2.6, -0.4); root.add(side);
  [[-6, -4.9], [6, -7.3], [-6, -7.3]].forEach((p) => {
    const leg = box(0.3, 2.5, 0.3, '#6b4320'); leg.position.set(p[0], 1.25, p[1]); root.add(leg);
  });
  [[7.2, -4.2], [7.2, 3.4]].forEach((p) => {
    const leg = box(0.3, 2.5, 0.3, '#6b4320'); leg.position.set(p[0], 1.25, p[1]); root.add(leg);
  });

  // 모니터 3대
  const monitors = new THREE.Group();
  [-4.4, 0, 4.4].forEach((x, i) => {
    const g = new THREE.Group();
    const bezel = box(4.0, 2.5, 0.22, '#0b1a17');
    bezel.position.y = 4.1; g.add(bezel);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 2.2), new THREE.MeshBasicMaterial({ color: i === 1 ? '#14625a' : '#0d3b3a' }));
    scr.position.set(0, 4.1, 0.13); g.add(scr);
    // 화면 위 그래프
    const bar1 = box(0.5, 1.0, 0.02, i === 1 ? '#ffd98a' : '#a8e6cf'); bar1.position.set(-1.0, 3.9, 0.16); g.add(bar1);
    const bar2 = box(0.5, 0.7, 0.02, i === 1 ? '#f3a6a0' : '#d8b15c'); bar2.position.set(0, 3.75, 0.16); g.add(bar2);
    const bar3 = box(0.5, 1.3, 0.02, i === 1 ? '#a8e6cf' : '#ffd98a'); bar3.position.set(1.0, 4.05, 0.16); g.add(bar3);
    const stand = box(0.4, 0.9, 0.4, '#2a3a35'); stand.position.y = 2.95; g.add(stand);
    const foot = box(1.7, 0.14, 0.9, '#2a3a35'); foot.position.y = 2.55; g.add(foot);
    g.position.set(x, 0, -7.2);
    monitors.add(g);
  });
  monitors.userData.hud = 'projects';
  monitors.userData.label = '모니터 3대 · 프로젝트 보드';
  root.add(monitors);

  // 노트북 2대 (L자 오른쪽 날개)
  const laptops = new THREE.Group();
  [[-1.6, -2.6], [-1.6, 1.0]].forEach((p, i) => {
    const g = new THREE.Group();
    const base = box(2.4, 0.16, 1.7, '#2a3a35'); g.add(base);
    const lid = box(2.4, 1.5, 0.12, '#0b1a17'); lid.position.set(0, 0.78, -0.8); lid.rotation.x = -0.22; g.add(lid);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.25), new THREE.MeshBasicMaterial({ color: i ? '#0d3b3a' : '#14625a' }));
    scr.position.set(0, 0.78, -0.73); scr.rotation.x = -0.22; g.add(scr);
    g.position.set(6.6 + p[0] * 0.2, 2.9, p[1] + 1.5);
    g.rotation.y = -0.35;
    laptops.add(g);
  });
  laptops.userData.hud = 'automation';
  laptops.userData.label = '노트북 2대 · 자동화';
  root.add(laptops);

  // 의자 · 화분 · 러그
  const chair = new THREE.Group();
  const seat = box(2.4, 0.3, 2.4, '#1b5343'); seat.position.y = 1.5; chair.add(seat);
  const backr = box(2.4, 2.4, 0.3, '#123a2f'); backr.position.set(0, 2.8, -1.1); chair.add(backr);
  const pole = cyl(0.16, 0.16, 1.4, '#2a3a35', 8); pole.position.y = 0.7; chair.add(pole);
  chair.position.set(0, 0, -2.2); root.add(chair);

  const plant = new THREE.Group();
  const pot = cyl(0.8, 0.6, 1.2, '#8a5a2b', 12); pot.position.y = 0.6; plant.add(pot);
  for (let i = 0; i < 5; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), mat('#3f7d6b'));
    leaf.scale.set(0.5, 1.4, 0.5);
    leaf.position.set(Math.cos(i * 1.3) * 0.4, 1.6 + i * 0.28, Math.sin(i * 1.3) * 0.4);
    leaf.rotation.z = Math.cos(i) * 0.5;
    plant.add(leaf);
  }
  plant.position.set(-10, 0, 8); root.add(plant);

  const rug = new THREE.Mesh(new THREE.CircleGeometry(7.5, 28), mat('#0a2b23'));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.06, 2); root.add(rug);

  // 게시판
  const board = new THREE.Group();
  const bd = box(6.4, 3.6, 0.2, '#c9a06a'); bd.position.set(0, 0, 0); board.add(bd);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 3.0), new THREE.MeshBasicMaterial({ color: '#f7f0e1' }));
  paper.position.set(0, 0, 0.12); board.add(paper);
  for (let i = 0; i < 4; i++) {
    const note = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), new THREE.MeshBasicMaterial({ color: ['#ffd98a', '#f3a6a0', '#a8e6cf', '#d8b15c'][i] }));
    note.position.set(-2.1 + i * 1.4, 0.7 - (i % 2) * 0.5, 0.15); board.add(note);
  }
  [-2.4, 2.4].forEach((x) => {
    const leg = box(0.22, 3.6, 0.22, '#6b4320');
    leg.position.set(x, -1.8, 0.22); board.add(leg);
  });
  board.position.set(-CELL / 2 + 2.4, 4.6, 2.0);
  board.rotation.y = Math.PI / 2;
  board.userData.hud = 'week';
  board.userData.label = '게시판 · 이번 주';
  root.add(board);
}

function buildStudy(root) {
  const wall = box(CELL - 2, 6, 0.6, '#0e3b52'); wall.position.set(0, 3, -CELL / 2 + 1.4); root.add(wall);
  // 화이트보드
  const wb = new THREE.Group();
  const frame = box(9, 4.6, 0.2, '#e6d3ab'); wb.add(frame);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 4.1), new THREE.MeshBasicMaterial({ color: '#f4f7f2' }));
  paper.position.z = 0.12; wb.add(paper);
  for (let i = 0; i < 3; i++) {
    const line = box(5.5 - i * 1.2, 0.18, 0.02, ['#3a7bd5', '#a4242e', '#3f7d6b'][i]);
    line.position.set(-1 + i * 0.3, 1.1 - i * 0.9, 0.16); wb.add(line);
  }
  wb.position.set(0, 4.6, -CELL / 2 + 1.75); root.add(wb);
  wb.userData.hud = 'mentoring';
  wb.userData.label = '화이트보드 · 멘토링';
  root.add(wb);

  // 원형 테이블 + 의자 6
  const table = cyl(4.6, 4.6, 0.35, '#c9a06a', 26); table.position.y = 2.3; root.add(table);
  const legT = cyl(0.5, 0.7, 2.3, '#8a5a2b', 12); legT.position.y = 1.15; root.add(legT);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ch = box(1.8, 0.3, 1.8, '#3a7bd5');
    ch.position.set(Math.cos(a) * 6.4, 1.2, Math.sin(a) * 6.4);
    ch.rotation.y = -a;
    root.add(ch);
    const bk = box(1.8, 1.6, 0.25, '#2a5fa0');
    bk.position.set(Math.cos(a) * 7.2, 1.9, Math.sin(a) * 7.2);
    bk.rotation.y = -a;
    root.add(bk);
  }
  // 스터디 자료
  for (let i = 0; i < 4; i++) {
    const b = box(1.2, 0.12, 0.9, ['#d8b15c', '#a4242e', '#3f7d6b', '#f7f0e1'][i]);
    b.position.set(rand(-2, 2), 2.55, rand(-2, 2)); root.add(b);
  }
}

function buildNest(root) {
  const wall = box(CELL - 2, 5, 0.6, '#3a2b52'); wall.position.set(0, 2.5, -CELL / 2 + 1.4); root.add(wall);
  // 침대
  const bed = new THREE.Group();
  const frame = box(9, 0.7, 6.2, '#8a5a2b'); frame.position.y = 1.2; bed.add(frame);
  const matt = box(8.4, 0.9, 5.6, '#f2e7d2'); matt.position.y = 1.9; bed.add(matt);
  const pil = box(3.4, 0.7, 1.6, '#d8b15c'); pil.position.set(0, 2.5, -1.8); bed.add(pil);
  const quilt = box(5.2, 0.5, 3.2, '#6b4a8f'); quilt.position.set(0, 2.4, 1.0); bed.add(quilt);
  bed.position.set(-6, 0, -4); bed.rotation.y = 0.15; root.add(bed);

  // 둥지 (nest)
  const nest = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.55, 10, 22), mat('#a67b45'));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.7; nest.add(ring);
  for (let i = 0; i < 3; i++) {
    const egg = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 10), mat('#f7f0e1'));
    egg.scale.set(0.9, 1.2, 0.9);
    egg.position.set(Math.cos(i * 2.1) * 1.0, 1.05, Math.sin(i * 2.1) * 1.0);
    nest.add(egg);
  }
  nest.position.set(6.5, 0, 3);
  nest.userData.hud = 'nest';
  nest.userData.label = '둥지';
  root.add(nest);

  // 스탠드 + 책장
  const lamp = new THREE.Group();
  const pole = cyl(0.12, 0.12, 5, '#2a3a35', 8); pole.position.y = 2.5; lamp.add(pole);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.5, 16, 1, true), mat('#d8b15c', { side: THREE.DoubleSide }));
  shade.position.y = 5.1; shade.rotation.x = Math.PI; lamp.add(shade);
  const glow = new THREE.PointLight('#ffd98a', 0.8, 18, 2); glow.position.y = 4.7; lamp.add(glow);
  lamp.position.set(10, 0, -6); root.add(lamp);

  const shelf = box(5.4, 4.2, 1.4, '#6b4320'); shelf.position.set(8, 2.1, -CELL / 2 + 2.4); root.add(shelf);
  for (let i = 0; i < 8; i++) {
    const b = box(0.8, 1.0, 1.0, ['#a4242e', '#d8b15c', '#3f7d6b', '#2a5fa0'][i % 4]);
    b.position.set(6.1 + (i % 4) * 1.25, 1.2 + Math.floor(i / 4) * 2.2, -CELL / 2 + 2.3); root.add(b);
  }
}

function buildShorts(root) {
  const wall = box(CELL - 2, 7, 0.6, '#3d1f1a'); wall.position.set(0, 3.5, -CELL / 2 + 1.4); root.add(wall);
  // 그린 스크린
  const gs = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.4), new THREE.MeshBasicMaterial({ color: '#1f6b4f' }));
  gs.position.set(0, 4.2, -CELL / 2 + 1.75); root.add(gs);

  // 카메라 + 삼각대
  const cam = new THREE.Group();
  const body = box(2.6, 1.7, 1.9, '#2a3a35'); cam.add(body);
  const lens = cyl(0.55, 0.65, 1.1, '#0b1a17', 16); lens.rotation.x = Math.PI / 2; lens.position.z = 1.4; cam.add(lens);
  const lensGlow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), new THREE.MeshBasicMaterial({ color: '#4fc3f7' }));
  lensGlow.position.z = 1.98; cam.add(lensGlow);
  const stand = cyl(0.1, 0.1, 4, '#3f4a44', 8); stand.position.y = -2.6; cam.add(stand);
  cam.position.set(-4.5, 4.4, 4.5); cam.rotation.y = -0.5;
  cam.userData.hud = 'shorts';
  cam.userData.label = '쇼츠 카메라 · 오늘 결과물';
  root.add(cam);

  // 링라이트
  const ring = new THREE.Group();
  const torus = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.18, 8, 30), new THREE.MeshBasicMaterial({ color: '#fff3d0' }));
  ring.add(torus);
  const rl = new THREE.PointLight('#fff3d0', 1.1, 22, 2); ring.add(rl);
  const rstand = cyl(0.1, 0.1, 4.4, '#3f4a44', 8); rstand.position.y = -3; ring.add(rstand);
  ring.position.set(6.5, 5.4, 2.5); ring.rotation.y = -0.4; root.add(ring);

  // 편집 데스크
  const desk = box(8, 0.4, 3.4, '#8a5a2b'); desk.position.set(4, 2.4, -8); root.add(desk);
  const mon = box(4.6, 2.6, 0.2, '#0b1a17'); mon.position.set(4, 4.0, -8.4); root.add(mon);
  const ms = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.3), new THREE.MeshBasicMaterial({ color: '#5a2a2a' }));
  ms.position.set(4, 4.0, -8.28); root.add(ms);
  [-0.5, 0.5].forEach((x, i) => {
    const tl = box(1.6, 0.25, 1.0, ['#e2643e', '#d8b15c'][i]);
    tl.position.set(4 + x, 2.65, -7.4); root.add(tl);
  });
  // 클랩보드
  const clap = box(1.4, 1.0, 0.12, '#f7f0e1'); clap.position.set(9, 3.1, -3); clap.rotation.y = 0.4; root.add(clap);
}

function buildTeatime(root) {
  // 원탁 (회의 장소)
  const table = cyl(5.2, 5.2, 0.4, '#c9a06a', 30); table.position.y = 2.4; root.add(table);
  const cloth = cyl(5.35, 5.35, 0.12, '#a4242e', 30); cloth.position.y = 2.62; root.add(cloth);
  const leg = cyl(0.7, 1.0, 2.4, '#8a5a2b', 14); leg.position.y = 1.2; root.add(leg);
  // 의자 12
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const ch = box(1.7, 0.26, 1.7, i % 3 === 0 ? '#d8b15c' : '#2a3a35');
    ch.position.set(Math.cos(a) * 7.4, 1.3, Math.sin(a) * 7.4); ch.rotation.y = -a; root.add(ch);
    const bk = box(1.7, 1.2, 0.22, '#1b5343');
    bk.position.set(Math.cos(a) * 8.1, 1.9, Math.sin(a) * 8.1); bk.rotation.y = -a; root.add(bk);
  }
  // 컵들
  for (let i = 0; i < 5; i++) {
    const cup = cyl(0.32, 0.26, 0.5, '#f7f0e1', 12);
    const a = i * 1.2;
    cup.position.set(Math.cos(a) * 2.6, 2.9, Math.sin(a) * 2.6); root.add(cup);
  }
  // 소파
  const sofa = new THREE.Group();
  const seat = box(7, 1.2, 2.6, '#6b4a8f'); seat.position.y = 1.1; sofa.add(seat);
  const backr = box(7, 2.2, 0.6, '#543a70'); backr.position.set(0, 2.4, -1.1); sofa.add(backr);
  const armL = box(0.7, 1.8, 2.6, '#543a70'); armL.position.set(-3.4, 1.5, 0); sofa.add(armL);
  const armR = box(0.7, 1.8, 2.6, '#543a70'); armR.position.set(3.4, 1.5, 0); sofa.add(armR);
  sofa.position.set(0, 0, 11); sofa.rotation.y = Math.PI; root.add(sofa);

  // 커피 머신
  const machine = box(2.4, 3.4, 1.8, '#3f4a44'); machine.position.set(-9.5, 1.7, -8); root.add(machine);
  const mtop = box(2.4, 0.4, 1.8, '#d8b15c'); mtop.position.set(-9.5, 3.4, -8); root.add(mtop);
  const spout = cyl(0.16, 0.16, 0.7, '#2a3a35', 8); spout.position.set(-9.5, 2.6, -7.0); root.add(spout);
}

function buildClass(root) {
  // 책장 벽
  const wall = box(CELL - 2, 9, 1.2, '#3f4a44'); wall.position.set(0, 4.5, -CELL / 2 + 1.8); root.add(wall);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 9; c++) {
      if (Math.random() < 0.22) continue;
      const b = box(1.5, 1.3, 1.0, ['#a4242e', '#d8b15c', '#3f7d6b', '#2a5fa0', '#f7f0e1'][(r * 9 + c) % 5]);
      b.position.set(-11 + c * 2.65, 1.5 + r * 2.1, -CELL / 2 + 2.3); root.add(b);
    }
  }
  // 강의 책상 3열
  for (let i = 0; i < 3; i++) {
    const d = box(14, 0.3, 1.8, '#c9a06a');
    d.position.set(-4, 1.8, -2 + i * 5); root.add(d);
    for (let j = 0; j < 3; j++) {
      const ch = box(1.4, 0.25, 1.3, '#1b5343');
      ch.position.set(-9 + j * 5, 1.0, -0.8 + i * 5); root.add(ch);
    }
  }
  // 스크린
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(13, 5.2), new THREE.MeshBasicMaterial({ color: '#123a2f' }));
  screen.position.set(-12, 4.6, 2); screen.rotation.y = Math.PI / 2; root.add(screen);
  screen.userData.hud = 'lecture';
  screen.userData.label = '강의 스크린 · 강의·채용';
  root.add(screen);
  const podium = box(2.6, 3.2, 1.8, '#8a5a2b'); podium.position.set(-9, 1.6, 6); root.add(podium);
}

function buildUniv(root) {
  const wall = box(CELL - 2, 7.5, 0.8, '#26344f'); wall.position.set(0, 3.75, -CELL / 2 + 1.4); root.add(wall);
  // 현수막
  const banner = new THREE.Group();
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.6), new THREE.MeshBasicMaterial({ color: '#4467a8' }));
  banner.add(cloth);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(16, 0.4), new THREE.MeshBasicMaterial({ color: '#f7f0e1' }));
  stripe.position.y = -1.2; banner.add(stripe);
  banner.position.set(0, 6.2, -CELL / 2 + 1.9); root.add(banner);
  // 게시판 (공고)
  const board = new THREE.Group();
  const bd = box(7.5, 5, 0.2, '#c9a06a'); board.add(bd);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 4.3), new THREE.MeshBasicMaterial({ color: '#f7f0e1' }));
  p.position.z = 0.12; board.add(p);
  for (let i = 0; i < 5; i++) {
    const note = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.3), new THREE.MeshBasicMaterial({ color: ['#ffd98a', '#f3a6a0', '#a8e6cf'][i % 3] }));
    note.position.set(-2.2 + (i % 3) * 2.3, 1.2 - Math.floor(i / 3) * 1.7, 0.16); board.add(note);
  }
  board.position.set(8, 4.2, 2); board.rotation.y = -Math.PI / 2;
  board.userData.hud = 'jobs';
  board.userData.label = '공고 게시판 · 채용';
  root.add(board);

  // 강단 · 책상
  const desk = box(10, 0.4, 3.4, '#8a5a2b'); desk.position.set(-2, 2.4, -2); root.add(desk);
  const mon = box(5, 2.8, 0.2, '#0b1a17'); mon.position.set(-2, 4.0, -2.8); root.add(mon);
  const ms = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.5), new THREE.MeshBasicMaterial({ color: '#26344f' }));
  ms.position.set(-2, 4.0, -2.68); root.add(ms);
  // 의자들
  for (let i = 0; i < 12; i++) {
    const c = box(1.3, 0.24, 1.3, '#2f4a78');
    c.position.set(-11 + (i % 6) * 4.2, 1.0, 6 + Math.floor(i / 6) * 4);
    root.add(c);
  }
}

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

function buildAx(root) {
  const wall = box(CELL - 2, 8, 0.7, '#2b333d'); wall.position.set(0, 4, -CELL / 2 + 1.4); root.add(wall);
  // 대형 스크린 (지표)
  const screen = new THREE.Group();
  const frame = box(14, 7, 0.25, '#0b1a17'); screen.add(frame);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 6.3), new THREE.MeshBasicMaterial({ color: '#12232e' }));
  face.position.z = 0.14; screen.add(face);
  const line = [];
  for (let i = 0; i < 9; i++) {
    line.push(new THREE.Vector3(-5.8 + i * 1.45, -1.6 + Math.sin(i * 0.9) * 1.4 + i * 0.22, 0.2));
  }
  const curve = new THREE.CatmullRomCurve3(line);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.08, 6, false), new THREE.MeshBasicMaterial({ color: '#d8b15c' }));
  screen.add(tube);
  for (let i = 0; i < 3; i++) {
    const b = box(2.4, 1.4, 0.02, ['#a8e6cf', '#ffd98a', '#f3a6a0'][i]);
    b.position.set(-4.6 + i * 4.6, 2.3, 0.2); screen.add(b);
  }
  screen.position.set(0, 5.4, -CELL / 2 + 1.8);
  screen.userData.hud = 'ax';
  screen.userData.label = '전략 스크린 · AX컨설팅';
  root.add(screen);

  // 회의 테이블
  const table = box(13, 0.4, 4.4, '#f2e7d2'); table.position.set(0, 2.3, 1.5); root.add(table);
  for (let i = 0; i < 4; i++) {
    const leg = box(0.35, 2.2, 0.35, '#3f4a44');
    leg.position.set(-5.6 + i * 3.7, 1.1, 1.5 + (i < 2 ? -1.6 : 1.6)); root.add(leg);
  }
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const ch = box(1.6, 1.4, 1.6, '#3f4a44');
    ch.position.set(-5.4 + Math.floor(i / 2) * 3.6, 1.3, 1.5 + side * 3.2);
    ch.rotation.y = side * -0.2;
    root.add(ch);
  }
  // 유리 파티션
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(CELL - 6, 6), new THREE.MeshLambertMaterial({ color: '#9fd6e6', transparent: true, opacity: 0.18 }));
  glass.position.set(0, 3.4, CELL / 2 - 4); glass.rotation.y = Math.PI; root.add(glass);
}

const BUILDERS = {
  studio: buildStudio, study: buildStudy, nest: buildNest, shorts: buildShorts,
  teatime: buildTeatime, class: buildClass, univ: buildUniv, ttbox: buildTtbox, ax: buildAx
};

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
  if (world.windowPane) {
    const c = m === 'night' ? '#0e2a44' : m === 'dusk' ? '#c07a4f' : '#5fa7c4';
    world.windowPane.material.color.set(c);
  }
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
function projectRows(zoneId, limit) {
  const rows = D.PROJECTS.filter((p) => p.zone === zoneId).slice(0, limit || 4);
  if (!rows.length) return '<ul><li>이 방에 연결된 프로젝트가 아직 없습니다.</li></ul>';
  return '<ul>' + rows.map((p) => '<li>' + p.title + ' — <b>' + p.status + '</b></li>').join('') + '</ul>';
}
function botRows(zoneId) {
  const rows = D.BOTS.filter((b) => b.zone === zoneId);
  if (!rows.length) return '<ul><li>담당 봇 없음</li></ul>';
  return '<ul>' + rows.map((b) => '<li>' + b.emoji + ' ' + b.name + ' · ' + D.ruleToText(b.rule) + '</li>').join('') + '</ul>';
}

const HUD = {
  projects: () => ({
    title: '🖥️ 모니터 3대 · 프로젝트 보드',
    tag: '작업실',
    html: '<p>모니터마다 다른 일을 띄워 둡니다. 왼쪽은 멘토링, 가운데는 전체 현황, 오른쪽은 자동화 결과.</p>' +
      projectRows('studio', 3) +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="projects">프로젝트 섹션 열기</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  }),
  automation: () => ({
    title: '💻 노트북 2대 · 자동화',
    tag: '작업실',
    html: '<p>노트북은 봇 스케줄과 결과물 확인용입니다. 지금 가동 중: <b>' + D.BOTS.length + '종</b>.</p>' +
      '<ul>' + D.BOTS.slice(0, 4).map((b) => '<li>' + b.name + ' — ' + D.ruleToText(b.rule) + ' · ' + b.last.title + '</li>').join('') + '</ul>' +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="automation">자동화 섹션</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  }),
  week: () => {
    const days = D.thisWeek();
    const t = days.find((d) => d.isToday) || days[0];
    return {
      title: '🗓️ 게시판 · 이번 주',
      tag: '작업실',
      html: '<p>' + t.month + '/' + t.date + ' (' + t.label + ') 일정 ' + t.items.length + '건.</p>' +
        '<ul>' + (t.items.length ? t.items.map((i) => '<li>' + i.t + ' ' + i.title + '</li>').join('') : '<li>오늘은 비어 있습니다.</li>') + '</ul>' +
        '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="week">타임라인 열기</button>' +
        '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
    };
  },
  shorts: () => {
    const bot = D.BOTS.find((b) => b.id === 'shorts-bot');
    return {
      title: '🎬 쇼츠 카메라 · 오늘 결과물',
      tag: 'AXroa 쇼츠 스튜디오',
      html: '<p>오늘 08:00 자동 발행분입니다. (샘플 카드)</p>' +
        '<div style="background:#0a2b23;border:1px solid #d8b15c;border-radius:8px;padding:8px;font-size:11px;color:#f7f0e1">' +
        '<b style="color:#ffd98a">' + bot.last.title + '</b><br>' + bot.last.meta + '</div>' +
        '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-result="shorts-bot">결과물 카드 열기</button>' +
        '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
    };
  },
  ttbox: () => ({
    title: '📦 TT BOX · 운영·정산',
    tag: '티티박스 방',
    html: '<p>주문·결제 흐름과 정산 대사 항목을 확인합니다. 최근 배포 실패 3건은 재배포 절차로 정리했습니다.</p>' +
      projectRows('ttbox', 3) + botRows('ttbox') +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="projects">프로젝트 보기</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  }),
  ax: () => ({
    title: '📈 AX컨설팅 · 전략 스크린',
    tag: 'AX컨설팅 방',
    html: '<p>비공개 고객사 지표와 제안서 목차. 금액·계약 조건은 이 화면에 넣지 않습니다.</p>' +
      projectRows('ax', 3) + botRows('ax') +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="projects">프로젝트 보기</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  }),
  jobs: () => ({
    title: '📢 공고 게시판 · 채용',
    tag: '동명대학교 방',
    html: '<p>공고봇(매일 07:00)·겸임봇(매주 월 06:00)이 모은 공고를 조건 대조표로 정리합니다.</p>' +
      projectRows('univ', 3) + botRows('univ') +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="projects">채용 프로젝트</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  }),
  mentoring: () => ({
    title: '🧑‍🏫 화이트보드 · 멘토링',
    tag: '김해 AI 스터디실',
    html: '<p>멘티는 이니셜(A·B·C)로만 표기합니다. 이번 주 과제 점검은 수요일 09:00.</p>' +
      projectRows('study', 3) + botRows('study') +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="projects">멘토링 프로젝트</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  }),
  lecture: () => ({
    title: '📚 강의 스크린 · 강의·채용',
    tag: '강의실&서재',
    html: '<p>강의 자료와 전문가 풀 서류가 모여 있습니다. 12.11 동명대 특강 준비 중.</p>' +
      projectRows('class', 4) + botRows('class') +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="projects">프로젝트 보기</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  }),
  nest: () => ({
    title: '🪺 둥지',
    tag: '개인공간',
    html: '<p>둥지봇이 일요일 09:00에 한 주를 정리합니다. 여기는 아무것도 하지 않는 방.</p>' +
      '<ul><li>이번 주 회고 템플릿 준비됨</li><li>다음 주 목표 3개 후보</li><li>BGM: Ambient No.12</li></ul>' +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-goto="minihome">미니홈피 가기</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  }),
  teatime: () => ({
    title: '☕ 티타임 라운지 · 원탁',
    tag: '티타임 라운지',
    html: '<p>회의가 열리는 자리입니다. 12명(BRH10 + 하티비잡스 + 봇 10종)이 모여 순서대로 브리핑합니다.</p>' +
      '<div class="hud-actions"><button class="btn btn-sm btn-primary" data-hud-meeting>📢 회의 소집</button>' +
      '<button class="btn btn-sm" data-hud-close>닫기</button></div>'
  })
};

function openHud(key) {
  const make = HUD[key];
  if (!make || !hudEl) return;
  const data = make();
  hudBody.innerHTML =
    '<h5>' + data.title + '</h5><span class="hud-tag">' + data.tag + '</span>' + data.html;
  hudEl.hidden = false;
  hudEl.setAttribute('data-hud-key', key);
}
function closeHud() { if (hudEl) hudEl.hidden = true; }

if (hudEl) {
  hudEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-hud-close]') || e.target.closest('#hud-close')) { closeHud(); return; }
    const g = e.target.closest('[data-hud-goto]');
    if (g) {
      closeHud();
      const el = document.getElementById(g.getAttribute('data-hud-goto'));
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const r = e.target.closest('[data-hud-result]');
    if (r) { closeHud(); const btn = document.querySelector('[data-result="' + r.getAttribute('data-hud-result') + '"]'); if (btn) btn.click(); return; }
    if (e.target.closest('[data-hud-meeting]')) {
      closeHud();
      document.querySelectorAll('[data-action="meeting"]')[0] && document.querySelectorAll('[data-action="meeting"]')[0].click();
    }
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
  overview: () => [new THREE.Vector3(60, 74, 96), new THREE.Vector3(0, 1, 0)],
  studio: () => [new THREE.Vector3(-37 + 24, 21, -37 + 27), new THREE.Vector3(-37, 4, -37)],
  top: () => [new THREE.Vector3(0, 132, 2), new THREE.Vector3(0, 0, 0)],
  first: () => {
    const p = world.avatar ? world.avatar.position : new THREE.Vector3();
    return [new THREE.Vector3(p.x, 3.2, p.z + 1.2), new THREE.Vector3(p.x, 3.0, p.z - 60)];
  }
};

function focusZone(id) {
  const idx = zoneById(id);
  if (idx < 0) return;
  const c = zoneCenter(idx);
  const pos = new THREE.Vector3(c.x + 17, 16, c.z + 22);
  const tgt = new THREE.Vector3(c.x, 3.4, c.z);
  flyTo(pos, tgt, 1.35);
  document.querySelectorAll('.warp').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-zone') === id)));
  document.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  closeHud();
}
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
  if (hint) hint.textContent = state.walk ? '🚶 WASD / 조이스틱으로 BRH10 산책 · Space 점프 · ESC 해제' : '🖱️ 드래그 회전 · 휠/핀치 줌 · 모니터 클릭 → HUD · WASD 산책';
  if (state.walk && world.avatar) {
    // 카메라를 캐릭터 뒤로
    const p = world.avatar.position;
    flyTo(new THREE.Vector3(p.x, p.y + 4.4, p.z + 7.5), new THREE.Vector3(p.x, p.y + 2.2, p.z), 0.9);
  }
}

/* ── 봇 순찰 ─────────────────────────────────────────── */
function botTarget(bot) {
  const info = world.botState[bot.id];
  const zoneId = bot.patrol[info.idx % bot.patrol.length];
  const c = zoneOf(zoneId);
  const a = info.seed;
  return new THREE.Vector3(c.x + Math.cos(a) * 9, PLATFORM_Y, c.z + Math.sin(a) * 9);
}
function updateBots(dt, t) {
  BOTS.forEach((bot) => {
    const g = world.bots[bot.id];
    const st = world.botState[bot.id];
    if (!g || !st || state.meeting) return;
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

/* ── 회의 ────────────────────────────────────────────── */
const meeting = { active: false, order: [], i: 0, onSpeaker: null, onDone: null, slots: [] };

function meetingPeople() {
  const p = [];
  if (world.avatar) p.push(world.avatar);
  if (world.assistant) p.push(world.assistant);
  BOTS.forEach((b) => { if (world.bots[b.id]) p.push(world.bots[b.id]); });
  return p;
}
function buildMeetingSlots() {
  const c = zoneOf('teatime');
  const slots = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    slots.push(new THREE.Vector3(c.x + Math.cos(a) * 7.9, PLATFORM_Y, c.z + Math.sin(a) * 7.9));
  }
  return slots;
}
function startMeeting(opts) {
  meeting.active = true;
    state.meeting = true;
  meeting.order = (opts && opts.order) || [];
  meeting.onSpeaker = (opts && opts.onSpeaker) || function () {};
  meeting.onDone = (opts && opts.onDone) || function () {};
  meeting.i = 0;
  meeting.slots = buildMeetingSlots();
  const c = zoneOf('teatime');
  flyTo(new THREE.Vector3(c.x + 16, 18, c.z + 21), new THREE.Vector3(c.x, 2.6, c.z), 1.6);

  // 12명 배치: BRH10, 하티비잡스, 봇 10
  const people = meetingPeople();
  people.forEach((g, i) => {
    g.userData.meetingFrom = g.position.clone();
    g.userData.meetingTo = meeting.slots[i] || meeting.slots[0];
    if (g.userData.tag) g.userData.tag.visible = false; // 발언자만 이름표 표시
    if (g.userData.botId) g.userData.savedPatrol = true;
  });
  // 도착 후 발언 시작
  setTimeout(() => { if (meeting.active) meeting.onSpeaker(0, meetingName(0)); }, 1700);
}
function meetingName(i) {
  if (i === 0) return 'BRH10';
  if (i === 1) return '하티비잡스';
  return BOTS[i - 2] ? BOTS[i - 2].name : '';
}
function nextSpeaker() {
  if (!meeting.active) return;
  meeting.i++;
  if (meeting.i >= 12) { endMeeting(true); return; }
  meeting.onSpeaker(meeting.i, meetingName(meeting.i));
}
function endMeeting(finished) {
  if (!meeting.active) { return; }
  meeting.active = false;
  state.meeting = false;
  const people = meetingPeople();
  people.forEach((g) => {
    if (g.userData.meetingFrom && !g.userData.botId) g.position.copy(g.userData.meetingFrom);
    g.scale.setScalar(1);
    if (g.userData.tag) g.userData.tag.visible = true;
  });
  if (world.spot) world.spot.visible = false;
  if (finished && meeting.onDone) meeting.onDone();
  meeting.order = [];
}
function meetingUpdate(dt, t) {
  if (!meeting.active) return;
  const people = meetingPeople();
  people.forEach((g, i) => {
    const to = g.userData.meetingTo;
    if (!to) return;
    g.position.lerp(to, Math.min(1, dt * 4.6));
    // 원탁 중심 바라보기
    const c = zoneOf('teatime');
    g.rotation.y = Math.atan2(c.x - g.position.x, c.z - g.position.z);
    if (g.userData.tag) g.userData.tag.visible = (i === meeting.i);
    const speaking = i === meeting.i;
    const base = g.userData.botId ? 1.25 : 1.05;
    g.scale.setScalar(speaking ? base + 0.2 : base);
    if (speaking) {
      g.position.y = to.y + Math.abs(Math.sin(t * 6)) * 0.2;
      if (world.spot) {
        world.spot.visible = true;
        world.spot.position.set(g.position.x, PLATFORM_Y + 0.06, g.position.z);
      }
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
  camera.position.set(60, 74, 96);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 2, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 10;
  controls.maxDistance = 230;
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

  // 9개 존
  const zoneGroup = new THREE.Group();
  ZONES.forEach((z, i) => {
    const c = zoneCenter(i);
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

    const label = labelSprite((i + 1) + '. ' + z.name, z.color, z.short);
    label.position.set(0, 9.2, -CELL / 2 - 1.2);
    g.add(label);

    const inner = new THREE.Group();
    g.add(inner);
    (BUILDERS[z.id] || function () {})(inner);

    // 바닥 클릭 → 존 포커스
    top.userData.zone = z.id;
    g.userData.zoneId = z.id;

    // 크리스마스 장식
    const xmas = new THREE.Group();
    const tree = makeTree(i === 0 ? 0.62 : 0.55);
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

  // 브리지
  const bridgeMat = mat('#2b5b4c');
  const bridgeEdge = new THREE.MeshBasicMaterial({ color: '#d8b15c' });
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const i = r * 3 + c;
      const p = zoneCenter(i);
      if (c < 2) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(GAP + 2, 0.5, 4.4), bridgeMat);
        b.position.set(p.x + STEP / 2, PLATFORM_Y - 0.2, p.z);
        scene.add(b);
        const l = new THREE.Mesh(new THREE.BoxGeometry(GAP + 2, 0.12, 0.2), bridgeEdge);
        l.position.set(p.x + STEP / 2, PLATFORM_Y + 0.1, p.z - 2.2); scene.add(l);
        const l2 = l.clone(); l2.position.z = p.z + 2.2; scene.add(l2);
      }
      if (r < 2) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.5, GAP + 2), bridgeMat);
        b.position.set(p.x, PLATFORM_Y - 0.2, p.z + STEP / 2);
        scene.add(b);
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, GAP + 2), bridgeEdge);
        l.position.set(p.x - 2.2, PLATFORM_Y + 0.1, p.z + STEP / 2); scene.add(l);
        const l2 = l.clone(); l2.position.x = p.x + 2.2; scene.add(l2);
      }
    }
  }

  // 캐릭터
  const avatar = makeCharacter({ body: '#2f8f7a' });
  avatar.position.set(-38.5, PLATFORM_Y, -34.5);
  scene.add(avatar);
  const aid = labelSprite('BRH10', '#d8b15c', '나');
  aid.scale.set(2.9, 0.72, 1); aid.position.set(0, 3.55, 0);
  avatar.add(aid);
  avatar.userData.tag = aid;
  world.avatar = avatar;

  const assistant = makeCharacter({ body: '#6b4a8f', head: '#f2dcc0' });
  assistant.position.set(-34.8, PLATFORM_Y, -33.2);
  scene.add(assistant);
  const hid = labelSprite('ㅎ 하티비잡스', '#f3a6a0', '비서');
  hid.scale.set(4.6, 1.15, 1); hid.position.set(0, 3.55, 0);
  assistant.add(hid);
  assistant.userData.tag = hid;
  world.assistant = assistant;

  // 회의 발언자 스포트라이트
  const spot = new THREE.Mesh(new THREE.CircleGeometry(1.8, 26), new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.4, depthWrite: false }));
  spot.rotation.x = -Math.PI / 2;
  spot.visible = false;
  scene.add(spot);
  world.spot = spot;

  // 봇 10종
  world.bots = {};
  world.botState = {};
  BOTS.forEach((bot, i) => {
    const g = makeBot(bot, i);
    const c = zoneOf(bot.zone);
    g.position.set(c.x + Math.cos(i * 0.9) * 8, PLATFORM_Y, c.z + Math.sin(i * 0.9) * 8);
    scene.add(g);
    world.bots[bot.id] = g;
    world.botState[bot.id] = { idx: 0, seed: i * 0.7, speed: 3.2 + (i % 3) * 0.5, pause: 0, animStart: 0 };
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

  // 워프 버튼
  const warpList = document.getElementById('warp-list');
  if (warpList) {
    warpList.innerHTML = ZONES.map((z, i) =>
      '<button class="warp" type="button" data-zone="' + z.id + '" aria-pressed="false" title="' + z.desc + '">' + (i + 1) + '. ' + z.emoji + ' ' + z.short + '</button>'
    ).join('');
    warpList.addEventListener('click', (e) => {
      const b = e.target.closest('[data-zone]');
      if (b) focusZone(b.getAttribute('data-zone'));
    });
  }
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
        if (window.BRVoice) window.BRVoice.openBot(o.userData.botId);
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
  if (state.meeting) return; // 회의 중에는 자리를 지킨다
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
    a.position.x = clamp(a.position.x + ix * speed, -HALF, HALF);
    a.position.z = clamp(a.position.z + iz * speed, -HALF, HALF);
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
  // 비서가 따라오기
  const as = world.assistant;
  if (as) {
    const target = new THREE.Vector3(a.position.x + 3.2, PLATFORM_Y, a.position.z + 2.6);
    as.position.lerp(target, Math.min(1, dt * 2.4));
    as.rotation.y = Math.atan2(a.position.x - as.position.x, a.position.z - as.position.z);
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
  meetingUpdate(dt, t);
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
      '<b style="color:#ffd98a">3D 월드를 열 수 없어 사진 미니룸으로 대체했습니다.</b><br>' +
      '<span style="font-size:11.5px;opacity:.85">' + (reason || 'WebGL을 사용할 수 없습니다.') + '</span><br><br>' +
      '<span style="font-size:11px">아래 방을 누르면 해당 업무 섹션으로 이동합니다.</span><br>' +
      '<div style="display:flex;flex-wrap:wrap;gap:4px;justify-content:center;margin-top:8px">' +
      ZONES.map((z, i) => '<button class="warp" type="button" data-fb="' + z.id + '">' + (i + 1) + '. ' + z.emoji + ' ' + z.short + '</button>').join('') +
      '</div>';
    stageMsg.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fb]');
      if (!b) return;
      const id = b.getAttribute('data-fb');
      const map = { studio: 'projects', study: 'projects', nest: 'minihome', shorts: 'automation', teatime: 'console', class: 'projects', univ: 'week', ttbox: 'automation', ax: 'projects' };
      const el = document.getElementById(map[id] || 'projects');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    });
  }
  if (stage) {
    stage.style.background = '#04150f url("./assets/studio-room.svg") center/cover no-repeat';
    stage.style.minHeight = '380px';
  }
  // 워프 버튼은 안내용으로 채움
  const warpList = document.getElementById('warp-list');
  if (warpList && !warpList.children.length) {
    warpList.innerHTML = ZONES.map((z, i) => '<button class="warp" type="button" disabled>' + (i + 1) + '. ' + z.emoji + ' ' + z.short + '</button>').join('');
  }
  window.BRWorld = api;
  window.dispatchEvent(new CustomEvent('brworld:ready'));
}

/* ── 공개 API ────────────────────────────────────────── */
const api = {
  get ready() { return state.ready; },
  focusZone,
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
  startMeeting,
  nextSpeaker,
  endMeeting,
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
