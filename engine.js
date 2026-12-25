// HI-Science 엔진 v1: 슬라이드 보기, 넘기기, 반별 필기, 화면 동기화, 집중 표시
// 차시 파일과 과목 첫 화면은 이 파일 하나만 불러요. 로그인(account.js)과 활동지(sheets.js)는 엔진이 이어서 불러요.

import { watchRoster } from './roster.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const W = 1600, H = 900;
const NUMS = 30;
const PENS = {
  light: ['#14213a', '#d92d20', '#1f4fd8', '#087443'],
  dark: ['#ffffff', '#ffd84d', '#7cc4ff', '#ff9db0'],
};
// 권한을 받은 학생이 공용 화면에 쓰는 색. 선생님 필기와 구별돼요.
const SHARED = {
  light: ['#7a3cc2', '#c2570c', '#0f766e', '#be185d'],
  dark: ['#c9a2ff', '#ffb066', '#5fe0cf', '#ff8fc4'],
};
// 형광펜: 노랑, 연두, 분홍, 하늘. 밝은 장에서도 어두운 장에서도 같은 색이에요.
const MARKS = ['#ffe500', '#5dea2f', '#ff5fb7', '#2fc8ff'];
const WIDTHS = [4, 8, 16];
const RUBS = [8, 18, 48]; // 지우개 반지름

// ---------- 작은 도구 ----------
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v; // 엔진 안의 고정된 SVG에만 써요
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  node.append(...kids.filter((k) => k != null));
  return node;
}

// 로고에 이름이 들어 있어서 옆 제목에는 'HI-Science'를 다시 적지 않아요.
export const LOGO = `<img class="r-logo" src="${new URL('logo.svg', import.meta.url)}" width="492" height="154" alt="HI-Science">`;
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  prev: icon('<path d="M15 5l-7 7 7 7"/>'),
  next: icon('<path d="M9 5l7 7-7 7"/>'),
  up: icon('<path d="M12 7l7 10H5z" fill="currentColor"/>'),
  down: icon('<path d="M12 17L5 7h14z" fill="currentColor"/>'),
  home: icon('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'),
  pen: icon('<path d="M4 20l1-5L16 4l4 4L9 19z"/>'),
  eraser: icon('<path d="M8 20l-5-5L14 4l6 6-10 10zM8 20h12M9 9l6 6"/>'),
  marker: icon('<path d="M9 14l-3 3v3h5l2-2M9 14l8-10 4 4-9 9zM3 22h10"/>'),
  text: icon('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'),
  memo: icon('<path d="M4 4h16v10l-6 6H4zM14 20v-6h6"/>'),
  undo: icon('<path d="M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-4"/>'),
  redo: icon('<path d="M16 5l4 4-4 4M20 9H10a5 5 0 000 10h4"/>'),
  plus: icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/>'),
  minus: icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/>'),
  fit: icon('<path d="M4 9V5h5M20 9V5h-5M4 15v4h5M20 15v4h-5"/>'),
  hand: icon('<path d="M8 13V6a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-5a1.5 1.5 0 013 0v8c0 4-2 7-6 7-3 0-4.500-1.500-6-4l-2-3.500a1.500 1.500 0 012.500-1.500z"/>'),
  board: icon('<path d="M4 4h16v12H4zM12 7v6M9 10h6M8 21l2-5M16 21l-2-5"/>'),
};

export async function loadCourse(base) {
  const res = await fetch(new URL('course.json', base));
  if (!res.ok) throw new Error('course.json을 읽지 못했어요');
  const course = await res.json();
  // 한 사이트에 과목이 둘이면(통합과학1·2) 단원에 book을 적어요. id는 주소와 저장 자리라 겹치면 안 되고, 화면에는 no(없으면 id)를 보여요.
  for (const u of course.units) for (const l of u.lessons) { l.book = u.book || ''; l.no ??= l.id; }
  return course;
}
export const allLessons = (course) => course.units.flatMap((u) => u.lessons);
export const booksOf = (course) => [...new Set(course.units.map((u) => u.book || ''))];
// 과목까지 붙인 이름: '통합과학2 생물의 진화'. 목록에서는 번호도 함께: '통합과학2 1-1-02 생물의 진화', '★ 통합과학2 1-1 중단원 방탈출'
export const bookTitle = (l) => (l.book ? `${l.book} ${l.title}` : l.title);
export const lessonName = (l) => (l.kind === 'escape' ? `★ ${bookTitle(l)}` : `${l.book ? `${l.book} ` : ''}${l.no} ${l.title}`);

// ---------- Firebase 연결 ----------
// 교사와 학생은 앱 이름을 달리해서, 한 브라우저에서 둘 다 열어도 로그인이 섞이지 않아요.
const links = {};
export function connect(role) {
  return (links[role] ??= (async () => {
    const [cfg, app, auth, db] = await Promise.all([
      import('./firebase-config.js'),
      import(`${SDK}firebase-app.js`),
      import(`${SDK}firebase-auth.js`),
      import(`${SDK}firebase-database.js`),
    ]);
    const a = app.initializeApp(cfg.firebaseConfig, role);
    const au = role === 'teacher'
      ? auth.getAuth(a)
      : auth.initializeAuth(a, { persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence] });
    const d = db.getDatabase(a);
    if (cfg.emulator) {
      auth.connectAuthEmulator(au, cfg.emulator.auth, { disableWarnings: true });
      db.connectDatabaseEmulator(d, ...cfg.emulator.db);
    }
    await au.authStateReady();
    return { auth, au, db, at: (path) => db.ref(d, path) };
  })().catch((e) => { delete links[role]; throw e; }));
}

// ---------- 필기 좌표 ----------
// 저장 형식: "x0,y0,dx1,dy1,dx2,dy2,…" (1600×900 기준 정수, 둘째 점부터는 앞 점과의 차이)
export function encode(points) {
  const out = [];
  let px = 0, py = 0;
  for (const [x, y] of points) { out.push(x - px, y - py); px = x; py = y; }
  return out.join(',');
}
export function decode(text) {
  const n = String(text).split(',').map(Number), out = [];
  let x = 0, y = 0;
  for (let i = 0; i + 1 < n.length; i += 2) { x += n[i]; y += n[i + 1]; out.push([x, y]); }
  return out;
}
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
// 모양은 그대로 두고 점만 줄여요(Douglas–Peucker).
export function simplify(points, tolerance = 1) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length), stack = [[0, points.length - 1]];
  keep[0] = keep[points.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = tolerance, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segDist(points[i], points[a], points[b]);
      if (d > worst) { worst = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return points.filter((_, i) => keep[i]);
}

function pencil(ctx, { color, width, hi, dash }) {
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.globalAlpha = hi ? 0.45 : 1;
  ctx.setLineDash(dash ? [width * 1.5, width * 2.5] : []);
}
// '항상 이름 보기': 획이 시작된 곳에 쓴 학생 번호를 적어요.
function tag(ctx, stroke) {
  if (!stroke.by || !stroke.points.length) return;
  const [x, y] = stroke.points[0];
  ctx.globalAlpha = 1; ctx.setLineDash([]);
  ctx.font = '700 22px sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillStyle = '#14213a'; ctx.beginPath(); ctx.arc(x - 18, y - 18, 17, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(stroke.by, x - 18, y - 17);
}
export function drawStroke(ctx, stroke, names = false) {
  trace(ctx, stroke);
  if (names) tag(ctx, stroke);
}
function trace(ctx, stroke) {
  const p = stroke.points;
  if (!p.length) return;
  pencil(ctx, stroke);
  ctx.beginPath();
  if (p.length === 1) { ctx.arc(p[0][0], p[0][1], stroke.width / 2, 0, 7); ctx.fill(); return; }
  ctx.moveTo(...p[0]);
  for (let i = 1; i < p.length - 1; i++) {
    ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  }
  ctx.lineTo(...p[p.length - 1]);
  ctx.stroke();
}

// ---------- 슬라이드 보기 ----------
// 좌표: 무대는 가로 0~1600, 세로 0~900. 양옆 여백은 무대 폭의 절반씩이라 가로 -800~2400까지 쓸 수 있어요.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FIT = { z: 1, x: W / 2, y: H / 2 };
const ZOOM = [1, 4];
// 이 위에서 시작한 한 손가락 동작은 화면을 옮기지 않고 그 요소가 받아요.
const OWN = 'button, a, input, textarea, select, label, summary, video, audio, .box, .cd, .chk, [contenteditable]';

export class Viewer {
  constructor() {
    this.pages = [...document.querySelectorAll('section.slide')]; // 차시 파일에 있는 장
    this.order = this.slides = [...this.pages]; // 빈 판서 장까지 끼운 차례
    this.leaf = null; // 모둠 자료를 보는 동안에는 그 쪽들(차시 대신 넘겨 봐요)
    this.boards = new Map();
    this.seen = new Set(); // 한 번이라도 연 장
    this.index = -1;
    this.ink = new Map(); // 슬라이드 id → Map(획 id → 획)
    this.notes = new Map(); // 슬라이드 id → Map(글상자 id → 글)
    this.listeners = [];
    this.tool = null;
    this.toolListeners = [];
    this.view = { ...FIT };
    // 차시 파일에 #stage가 있으면 그대로 엔진 무대로 써요. 자료가 무대 크기로 재는 배율에 확대가 저절로 들어가요.
    this.temp = !!document.getElementById('temp-nav'); // 엔진이 생기기 전의 임시 넘기기가 들어 있는 차시
    for (const s of this.pages) if (s.classList.contains('active')) { s._anim?.leave?.(); s.classList.remove('active'); }
    this.stage = document.getElementById('stage') || el('div');
    this.stage.classList.add('r-stage');
    this.step = 0; // 지금 장에서 몇 단계까지 보였는지
    this.open = ''; // 눌러서 먼저 연 빈칸의 단계 번호들("2,3")
    this.told = 1; // 자료에 마지막으로 알려 준 배율
    this.noteLayer = el('div', { class: 'r-notes' });
    this.world = el('div', { class: 'r-world' }, this.stage, this.noteLayer);
    this.canvas = el('canvas', { class: 'r-ink' });
    this.ctx = this.canvas.getContext('2d');
    this.root = el('div', { class: 'r-view' }, this.world, this.canvas);
    this.stage.append(...this.slides);
    for (const s of this.slides) this.arm(s);
    document.body.append(this.root);
    if (this.temp) this.hush();
    document.documentElement.classList.add('r-lesson');
    this.fit();
    new ResizeObserver(() => this.fit()).observe(this.root);
  }
  // 임시 넘기기 코드가 누르기·키보드를 받지 못하게 해요(차시 파일은 고치지 않아요).
  hush() {
    this.root.addEventListener('click', (e) => { if (e.target === this.stage) e.stopPropagation(); }, true);
    const keys = /^(Arrow(Left|Right)|Page(Up|Down)| )$/;
    this.root.addEventListener('keydown', (e) => { if (keys.test(e.key)) e.stopPropagation(); });
    document.documentElement.addEventListener('keydown', (e) => { if (keys.test(e.key) && !this.root.contains(e.target)) e.stopPropagation(); });
  }
  arm(section) { section.addEventListener('click', (e) => { if (this.temp) e.stopPropagation(); this.ontap?.(e); }); }
  get slide() { return this.slides[this.index]; }
  get id() { return this.slide?.dataset.id; }
  get theme() {
    const lesson = document.querySelector('html[data-theme], body[data-theme], main[data-theme]');
    return (this.slide?.dataset.theme || lesson?.dataset.theme) === 'dark' ? 'dark' : 'light';
  }
  strokes(id = this.id) {
    if (!this.ink.has(id)) this.ink.set(id, new Map());
    return this.ink.get(id);
  }
  texts(id = this.id) {
    if (!this.notes.has(id)) this.notes.set(id, new Map());
    return this.notes.get(id);
  }
  // ----- 화면 맞춤과 확대 -----
  fit() {
    const w = this.root.clientWidth, full = this.root.clientHeight;
    if (!w || !full) return;
    this.root.style.setProperty('--r-s', Math.min(w / W, full / H));
    const tray = this.tray?.(w, full) || 0; // 슬라이드 목록과 단추 막대의 높이(닫혀 있으면 0)
    this.root.style.setProperty('--r-tray', `${tray}px`);
    const h = Math.max(80, full - tray);
    this.w = w; this.h = h;
    this.base = Math.min(w / W, h / H);
    // 필기 그림판은 화면 크기만큼만 만들어요. 확대하거나 여백을 써도 메모리가 늘지 않아요.
    this.res = Math.min(devicePixelRatio || 1, 2, Math.max(1, 2400 / w));
    this.size(this.canvas);
    this.place();
    this.onfit?.();
  }
  size(canvas) {
    canvas.width = Math.round(this.w * this.res);
    canvas.height = Math.round(this.h * this.res);
  }
  // 확대는 두 단계로 해요. 움직이는 동안(glide)에는 transform만 바꾸고, 멈추면(still) 필기를 그 배율로 다시 그려요.
  place() { this.move(); this.still(); }
  glide(view, soft = false) {
    this.view = { z: clamp(view.z, ...ZOOM), x: view.x, y: view.y };
    this.move();
    const d = this.drawn, k = this.scale / d.s;
    this.canvas.style.transform = `translate(${this.tx - k * d.tx}px, ${this.ty - k * d.ty}px) scale(${k})`;
    this.root.classList.add('r-moving');
    this.root.classList.toggle('r-soft', soft);
    clearTimeout(this.rest);
    if (!this.held) { this.rest = setTimeout(() => this.still(), 180); this.onzoom?.(); }
  }
  still() {
    clearTimeout(this.rest);
    this.root.classList.remove('r-moving', 'r-soft');
    this.root.classList.toggle('r-zoomed', this.view.z > 1);
    this.redraw();
    this.onplace?.();
    this.onzoom?.();
    this.tell(this.current, this.view.z);
  }
  // 확대가 끝나면 그 장에 알려요. 자료가 원하면 그림판 해상도를 바꿀 수 있어요.
  tell(section, scale) {
    if (!section || scale === this.told) return;
    this.told = scale;
    section.dispatchEvent(new CustomEvent('rs-zoom', { detail: { scale } }));
  }
  move() {
    const v = this.view, s = this.base * v.z, hw = this.w / 2 / s, hh = this.h / 2 / s;
    // 양옆 여백까지 갈 수 있지만, 무대가 화면에서 다 사라지지는 않게 막아요.
    const left = Math.max(-W / 2 + hw, -W / 4 / v.z);
    v.x = left >= W / 2 ? W / 2 : clamp(v.x, left, W - left);
    v.y = hh >= H / 2 ? H / 2 : clamp(v.y, hh, H - hh);
    this.scale = s;
    this.tx = this.w / 2 - v.x * s;
    this.ty = this.h / 2 - v.y * s;
    this.world.style.transform = `translate(${this.tx}px, ${this.ty}px) scale(${s})`;
  }
  look(view) {
    const v = view || FIT;
    // 주고받으며 반올림한 만큼의 차이는 같은 자리로 봐요.
    if (Math.abs(v.z - this.view.z) < 0.002 && Math.abs(v.x - this.view.x) < 1 && Math.abs(v.y - this.view.y) < 1) return;
    this.glide(v, true);
  }
  // 화면의 한 점(px)에 무대의 같은 자리(at)를 둔 채 확대·축소해요.
  under(px, py) { return [(px - this.tx) / this.scale, (py - this.ty) / this.scale]; }
  zoom(factor, px = this.w / 2, py = this.h / 2, soft = false, at = this.under(px, py)) {
    const z = clamp(this.view.z * factor, ...ZOOM);
    if (z < 1.005 && factor <= 1) { this.glide(FIT, soft); return; } // 1배는 늘 화면에 꼭 맞춰요
    const s = this.base * z;
    this.glide({ z, x: at[0] - (px - this.w / 2) / s, y: at[1] - (py - this.h / 2) / s }, soft);
  }
  spot(e) {
    const box = this.root.getBoundingClientRect();
    return [
      Math.round(clamp((e.clientX - box.left - this.tx) / this.scale, -W / 2, W * 1.5)),
      Math.round(clamp((e.clientY - box.top - this.ty) / this.scale, 0, H)),
    ];
  }
  aim(ctx) { const k = this.res; ctx.setTransform(k * this.scale, 0, 0, k * this.scale, k * this.tx, k * this.ty); }
  wipe(ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height); this.aim(ctx); }
  redraw() {
    this.drawn = { s: this.scale, tx: this.tx, ty: this.ty };
    this.canvas.style.transform = '';
    this.wipe(this.ctx);
    if (this.id) for (const s of this.strokes().values()) drawStroke(this.ctx, s, this.names);
  }
  // ----- 필기와 글상자. 획과 글의 id는 데이터베이스 자리 그대로예요(예: ink/1-1-01/s02/teacher/…) -----
  add(slide, id, data) {
    const stroke = { ...data, points: decode(data.pts), data };
    this.strokes(slide).set(id, stroke);
    if (slide === this.id) drawStroke(this.ctx, stroke, this.names);
  }
  drop(slide, id) {
    if (this.strokes(slide).delete(id) && slide === this.id) this.redraw();
  }
  // 한 판(어떤 자리 아래에 쓴 것 전부)을 화면에서 걷어 내요. 저장된 것은 그대로예요.
  dropAll(slide, root) {
    for (const map of [this.strokes(slide), this.texts(slide)]) for (const id of [...map.keys()]) if (id.startsWith(root)) map.delete(id);
    if (slide !== this.id) return;
    this.redraw();
    for (const n of [...this.noteLayer.children]) if (n.dataset.note.startsWith(root)) n.remove();
  }
  showNames(on) {
    if (on === !!this.names) return;
    this.names = on;
    this.root.classList.toggle('r-names', on);
    this.redraw();
  }
  note(slide, id, data) {
    if (data) this.texts(slide).set(id, data); else this.texts(slide).delete(id);
    if (slide !== this.id) return;
    const old = [...this.noteLayer.children].find((n) => n.dataset.note === id);
    if (old && old.isContentEditable) return; // 지금 쓰고 있는 글은 건드리지 않아요
    if (!data) old?.remove();
    else if (old) old.replaceWith(this.noteNode(id, data)); else this.noteLayer.append(this.noteNode(id, data));
  }
  noteNode(id, d) {
    const node = el('div', { class: `r-note${d.memo ? ' r-memo' : ''}`, 'data-note': id, 'data-by': d.by && d.by !== 't' ? d.by : null });
    node.textContent = d.text;
    node.style.cssText = `left:${d.x}px;top:${d.y}px;font-size:${d.size}px;color:${d.memo ? '#2b2b2b' : d.color}`;
    return node;
  }
  // ----- 단계 보이기: data-step이 지금 단계 이하인 요소에 rs-on을 붙여요 -----
  get steps() { return parseInt(this.slide?.dataset.steps || 0, 10); }
  parts(k) { return [...this.slide.querySelectorAll(`[data-step="${k}"]`)]; }
  setStep(step = 0, open = '') {
    this.step = step; this.open = open;
    const early = open ? open.split(',') : [];
    for (const n of this.slide.querySelectorAll('[data-step]')) {
      n.classList.toggle('rs-on', Number(n.dataset.step) <= step);
      n.classList.toggle('rs-open', early.includes(n.dataset.step) && !!n.closest('.box'));
    }
  }
  // 빈칸을 눌렀을 때 열린 빈칸이 어떻게 바뀌는지. 바뀔 게 없으면 null이에요.
  tapBox(box) {
    const k = box.querySelector('[data-step]')?.dataset.step;
    if (!k || Number(k) <= this.step) return null;
    const early = new Set(this.open ? this.open.split(',') : []);
    if (!early.delete(k)) early.add(k);
    return [...early].join(',');
  }
  // 다음(1)·이전(-1)을 누르면 갈 곳: 단계가 남아 있으면 같은 장, 없으면 옆 장
  ahead(dir) {
    const early = this.open ? this.open.split(',') : [];
    const seen = (k) => { const p = this.parts(k); return p.length > 0 && early.includes(String(k)) && p.every((n) => n.closest('.box')); };
    let k = this.step;
    if (dir > 0) while (k < this.steps && seen(k + 1)) k++;
    if (dir > 0 ? k < this.steps : k > 0) return { id: this.id, step: k + dir, same: true };
    const to = this.slides[this.index + dir];
    return to ? { id: to.dataset.id, step: dir > 0 ? 0 : parseInt(to.dataset.steps || 0, 10) } : null;
  }
  // ----- 넘기기 -----
  show(where, step = 0, open = '') {
    let i = typeof where === 'number' ? where : this.slides.findIndex((s) => s.dataset.id === where);
    if (i < 0 || i >= this.slides.length) {
      if (where && this.index >= 0) { this.wanted = [where, step, open]; return; } // 막 끼운 판서 장이면 곧 와요
      i = 0;
    }
    this.wanted = null;
    if (this.slides[i] === this.current) {
      // 같은 장에서 단계만 바뀔 때는 배율과 위치를 그대로 둬요.
      this.index = i;
      if (step !== this.step || open !== this.open) { this.setStep(step, open); this.changed(); }
      return;
    }
    const old = this.current;
    if (old) { this.tell(old, 1); old.classList.remove('r-on', 'active'); old._anim?.leave?.(); old.dispatchEvent(new CustomEvent('slide:leave')); }
    this.index = i;
    this.current = this.slide;
    this.setStep(step, open);
    this.slide.classList.add('r-on', 'active');
    this.root.dataset.paper = this.theme;
    this.view = { ...FIT };
    this.seen.add(this.slide);
    this.place();
    this.noteLayer.replaceChildren(...[...this.texts()].map(([id, d]) => this.noteNode(id, d)));
    this.slide._anim?.enter?.();
    this.slide.dispatchEvent(new CustomEvent('slide:enter'));
    this.changed();
  }
  changed() { for (const fn of this.listeners) fn(); }
  // 빈 판서 장: {id: {after: 앞 장 id, at: 시각}}. 만든 차례대로 앞 장 바로 뒤에 끼워요.
  setBoards(map) {
    const list = Object.entries(map || {}).sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1));
    const here = this.id, order = [...this.pages];
    for (const [id, b] of list) {
      if (!this.boards.has(id)) {
        const page = el('section', { class: 'slide r-board', 'data-type': 'normal', 'data-id': id });
        this.arm(page);
        this.boards.set(id, page);
      }
      const i = order.findIndex((s) => s.dataset.id === b.after);
      order.splice(i < 0 ? order.length : i + 1, 0, this.boards.get(id));
    }
    for (const [id, node] of this.boards) if (!map?.[id]) { node.remove(); this.boards.delete(id); }
    for (const s of order) if (!s.isConnected) this.stage.append(s);
    const gone = this.index;
    this.order = order;
    if (this.leaf) return;
    this.slides = order;
    if (gone < 0) return;
    this.index = order.findIndex((s) => s.dataset.id === here);
    if (this.wanted && order.some((s) => s.dataset.id === this.wanted[0])) this.show(...this.wanted);
    else if (this.index < 0) this.show(Math.min(Math.max(gone - 1, 0), order.length - 1));
    else this.changed();
  }
  // 차시 대신 다른 쪽들(모둠 자료)을 끼우거나(leaf) 차시로 돌아와요(null). 바로 이어서 show를 불러야 해요.
  swap(leaf) {
    const old = this.leaf;
    this.leaf = leaf; this.slides = leaf || this.order; this.index = -1; this.wanted = null;
    if (leaf) { this.stage.append(...leaf); for (const n of leaf) this.arm(n); }
    if (old) setTimeout(() => old.forEach((n) => n.remove()));
  }
  pick(tool) {
    this.tool = tool;
    this.root.classList.toggle('r-hand', tool === 'hand');
    for (const fn of this.toolListeners) fn();
  }
  toast(text, ms = 4000) {
    this.toastNode?.remove();
    clearTimeout(this.toastTimer);
    if (!text) return;
    this.toastNode = el('div', { class: 'r-toast', role: 'status' }, text);
    this.root.append(this.toastNode);
    if (ms) this.toastTimer = setTimeout(() => this.toastNode.remove(), ms);
  }
  cover(...kids) {
    this.lid?.remove();
    this.lid = kids.length ? el('div', { class: 'r-cover' }, ...kids) : null;
    if (this.lid) this.root.append(this.lid);
  }
}

const typing = (t) => t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
const sep = () => el('span', { class: 'r-sep' });

// ---------- 슬라이드 목록(▲/▼): 화면 아래에 작은 슬라이드를 가로 한 줄로 ----------
// jump(장 id)로 그 장에 가요. 목록은 ▼를 누를 때까지 열려 있어요.
function slideStrip(view, bar, jump) {
  const nodes = new Map(); // 장 id → 작은 슬라이드
  const strip = el('div', { class: 'r-strip' }), tray = el('div', { class: 'r-tray', hidden: true }, strip);
  const button = el('button', { class: 'r-list', type: 'button', onclick: () => (tray.hidden ? open() : close()) });
  let order = '', here = null, timer = 0, queue = [];
  const paint = () => {
    const on = !tray.hidden, name = on ? '슬라이드 목록 닫기' : '슬라이드 목록 열기';
    button.innerHTML = on ? ICON.down : ICON.up;
    button.title = name; button.setAttribute('aria-label', name); button.setAttribute('aria-expanded', on);
  };
  // 작은 슬라이드는 눈에 보이는 것부터 하나씩 만들어요. 한꺼번에 만들면 느린 태블릿이 멈춰요.
  const copy = (node, slide) => {
    const anim = slide._anim, fresh = anim && !view.seen.has(slide);
    if (fresh) try { anim.enter?.(); } catch { /* 첫 장면을 못 그려도 목록은 나와요 */ }
    const c = slide.cloneNode(true), from = slide.querySelectorAll('canvas'), to = c.querySelectorAll('canvas');
    from.forEach((x, i) => { try { to[i].getContext('2d').drawImage(x, 0, 0); } catch { /* 아직 빈 그림판 */ } });
    if (fresh) try { anim.leave?.(); } catch { /* 위와 같음 */ }
    c.classList.remove('r-on');
    c.classList.add('active');
    c.removeAttribute('data-id');
    for (const n of c.querySelectorAll('[id], [name], [data-blank]')) for (const a of ['id', 'name', 'data-blank']) n.removeAttribute(a);
    for (const n of c.querySelectorAll('iframe, audio')) n.remove();
    for (const n of c.querySelectorAll('video')) { n.removeAttribute('autoplay'); n.preload = 'none'; }
    node.querySelector('.r-mini').replaceChildren(c);
  };
  const work = () => {
    timer = 0;
    // 지금 눈에 보이는 가운데에서 가까운 것부터
    const mid = strip.scrollLeft + strip.clientWidth / 2, far = (n) => Math.abs(n.offsetLeft + n.offsetWidth / 2 - mid);
    queue.sort((a, b) => far(a) - far(b));
    const node = queue.shift(), slide = node && view.slides.find((s) => s.dataset.id === node.dataset.to);
    if (slide && !tray.hidden) copy(node, slide);
    if (queue.length) timer = setTimeout(work, 30);
  };
  const watch = new IntersectionObserver((list) => {
    for (const e of list) if (e.isIntersecting) { watch.unobserve(e.target); queue.push(e.target); }
    if (queue.length) timer ||= setTimeout(work, 30);
  }, { root: strip, rootMargin: '0px 200px' });
  const center = (smooth) => {
    const n = nodes.get(view.id);
    if (n) strip.scrollTo({ left: n.offsetLeft - (strip.clientWidth - n.offsetWidth) / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  };
  // 판서 장이 끼거나 빠지면 차례를 맞추고, 지금 장에 테두리를 둘러요.
  const update = () => {
    if (tray.hidden) return;
    const now = view.slides.map((s) => s.dataset.id).join('|'), again = now !== order;
    if (again) {
      order = now;
      const keep = new Set(view.slides.map((s) => s.dataset.id));
      for (const [id, n] of nodes) if (!keep.has(id)) { n.remove(); nodes.delete(id); }
      view.slides.forEach((s, i) => {
        const id = s.dataset.id;
        if (!nodes.has(id)) {
          const n = el('button', { class: 'r-thumb', type: 'button', 'data-to': id, onclick: () => { if (view.id !== id) jump(id); } }, el('span', { class: 'r-frame' }, el('span', { class: 'r-mini', inert: true })), el('b', {}));
          nodes.set(id, n);
          watch.observe(n);
        }
        const n = nodes.get(id), title = view.boards.has(id) ? '빈 판서 장' : s.querySelector('h1, h2')?.textContent.trim() || '';
        n.lastChild.textContent = i + 1;
        n.title = title;
        n.setAttribute('aria-label', `${i + 1}번 슬라이드${title ? `: ${title}` : ''}`);
        if (strip.children[i] !== n) strip.insertBefore(n, strip.children[i] || null);
      });
    }
    if (here === view.id && !again) return;
    const first = here === null;
    here = view.id;
    for (const [id, n] of nodes) if (id === here) n.setAttribute('aria-current', 'true'); else n.removeAttribute('aria-current');
    center(!first);
  };
  view.tray = (w, full) => {
    if (tray.hidden) return 0;
    const high = Math.max(46, Math.round(90 * Math.min(w / W, full / H)));
    tray.style.setProperty('--r-th', `${high}px`);
    tray.style.setProperty('--r-tk', high * 176 / 90 / W);
    tray.style.paddingBottom = `${full - bar.offsetTop + 6}px`; // 단추 막대 자리는 비워 둬요
    return tray.offsetHeight;
  };
  // 작은 슬라이드 크기를 정하고(fit) 채운 뒤(update), 채워진 높이로 다시 맞춰요.
  const open = () => { tray.hidden = false; paint(); view.fit(); update(); view.fit(); center(false); };
  const close = () => {
    if (tray.hidden) return;
    tray.hidden = true;
    clearTimeout(timer); timer = 0; queue = []; order = ''; here = null;
    watch.disconnect(); nodes.clear(); strip.replaceChildren(); // 닫으면 메모리를 비워요
    paint(); view.fit();
  };
  strip.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return;
    e.preventDefault(); e.stopPropagation();
    strip.scrollLeft += (e.deltaY || e.deltaX) * (e.deltaMode ? 30 : 1);
  }, { passive: false });
  // 펜 색 줄이 나와 막대가 높아지거나 창 크기가 바뀌면 다시 맞춰요.
  new ResizeObserver(() => { if (!tray.hidden) { view.fit(); center(false); } }).observe(bar);
  view.listeners.push(update);
  paint();
  view.root.append(tray);
  return { button, close };
}

// go(방향)으로 넘기고, box(열린 빈칸)로 빈칸 답을 보여 줘요. free()가 거짓이면(학생이 따라보는 중) 눌러도 그대로예요.
function navBar(view, go, first = [], { jump = (id) => view.show(id), box = (open) => { view.setStep(view.step, open); }, free = () => true } = {}) {
  const prev = el('button', { type: 'button', 'aria-label': '이전 슬라이드', html: ICON.prev, onclick: () => go(-1) });
  const next = el('button', { type: 'button', 'aria-label': '다음 슬라이드', html: ICON.next, onclick: () => go(1) });
  const count = el('button', { class: 'r-count', type: 'button', title: '번호로 바로 가기', onclick: () => ask() });
  const field = el('input', { class: 'r-go', inputmode: 'numeric', maxlength: '3', 'aria-label': '갈 번호', hidden: true });
  // 번호를 누르면 숫자를 써서 그 장으로 바로 가요.
  const ask = () => { if (!free()) return; count.hidden = true; field.hidden = false; field.value = ''; field.placeholder = String(view.index + 1); field.focus(); };
  const answer = (ok) => {
    if (field.hidden) return;
    const to = ok && view.slides[Number(field.value) - 1];
    field.hidden = true; count.hidden = count.off;
    if (to && to !== view.slide) jump(to.dataset.id);
  };
  field.addEventListener('keydown', (e) => { if (e.key === 'Enter') answer(true); else if (e.key === 'Escape') answer(false); });
  field.addEventListener('blur', () => answer(true));
  const row = el('div', { class: 'r-row1' }, ...first, prev, count, field, next);
  const bar = el('nav', { class: 'r-bar', 'aria-label': '슬라이드 도구' }, row);
  const list = slideStrip(view, bar, jump);
  row.append(list.button);
  bar.row = row;
  bar.nav = [prev, count, next, list.button];
  for (const n of [...bar.nav, field]) n.classList.add('r-keep'); // 도구를 접어도 남는 단추
  bar.showNav = (on) => { for (const n of bar.nav) n.hidden = !on; count.off = !on; if (on && !field.hidden) count.hidden = true; if (!on) { field.hidden = true; list.close(); } };
  bar.closeList = list.close;
  const paint = () => {
    count.textContent = `${view.index + 1} / ${view.slides.length}${view.steps ? ` · ${view.step}/${view.steps}` : ''}`;
    prev.disabled = !view.ahead(-1);
    next.disabled = !view.ahead(1);
  };
  view.listeners.push(paint);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || typing(e.target)) return;
    const step = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (step) { e.preventDefault(); go(step); }
  }, true);
  // 화면 왼쪽 절반을 누르면 이전, 오른쪽 절반은 다음. 확대 중에는 단추와 키보드로만 넘겨요.
  // 글을 쓰다가 칸 밖을 누른 것은 '다 썼어요'라는 뜻이라 넘기지 않아요.
  let wrote = false;
  view.root.addEventListener('pointerdown', () => { wrote = typing(document.activeElement); }, true);
  view.ontap = (e) => {
    if (view.tool || !free()) return;
    const blank = e.target.closest('.box');
    if (blank) { const open = view.tapBox(blank); if (open !== null) box(open); return; }
    if (wrote || view.view.z > 1 || e.target.closest(`${OWN}, canvas, .ctrl, .r-note`)) return;
    go((e.clientX - view.tx) / view.scale < W / 2 ? -1 : 1);
  };
  view.root.append(bar);
  return bar;
}

// 확대 단추, 두 손가락 확대, 끌어서 옮기기, Ctrl+휠.
// allowed()가 거짓이면 듣지 않아요(학생이 선생님의 확대를 따라보는 중). hand: 손 도구 단추를 둘지(펜을 쓰는 화면에만)
function zoomTools(view, bar, { allowed = () => true, changed = () => {}, hand = false } = {}) {
  let wait = 0;
  // 0.12초에 한 번, 마지막에는 멈춘 자리를 꼭 보내요.
  const tell = () => { wait ||= setTimeout(() => { wait = 0; changed(view.view); }, 120); };
  const button = (name, html, onclick) => el('button', { type: 'button', 'aria-label': name, title: name, html, onclick });
  const step = (f) => { if (allowed()) { view.zoom(f, undefined, undefined, true); tell(); } };
  const less = button('축소', ICON.minus, () => step(1 / 1.25)), more = button('확대', ICON.plus, () => step(1.25));
  const rate = el('span', { class: 'r-rate', 'aria-label': '배율' });
  const fit = button('화면에 맞춤', ICON.fit, () => { if (allowed()) { view.look(null); tell(); } });
  const nodes = [sep(), less, rate, more, fit];
  view.onzoom = () => {
    const text = `${Math.round(view.view.z * 100)}%`;
    if (rate.textContent !== text) rate.textContent = text;
    less.disabled = view.view.z <= ZOOM[0]; more.disabled = view.view.z >= ZOOM[1];
  };
  view.onzoom();
  if (hand) {
    const grab = button('손(끌어서 옮기기)', ICON.hand, () => view.pick(view.tool === 'hand' ? null : 'hand'));
    view.toolListeners.push(() => grab.setAttribute('aria-pressed', view.tool === 'hand'));
    grab.setAttribute('aria-pressed', 'false');
    nodes.push(grab);
  }
  bar.row.append(...nodes);

  // ----- 손가락·마우스. 그림판이나 자료보다 먼저 보고, 화면을 움직이는 동작이면 여기서 끝내요 -----
  // mode: own(자료나 펜이 받음) → wait(조금 움직이면 옮기기) → pan(옮기기) / pinch(두 손가락)
  const fingers = new Map();
  let mode = null, last = null, grip = null, frame = 0, dragged = false, quiet = false, seen = null;
  const mid = () => {
    const [a, b] = [...fingers.values()];
    return b ? [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)] : [a.x, a.y, 0];
  };
  const follow = () => {
    cancelAnimationFrame(frame); frame = 0;
    if (mode !== 'pan' && mode !== 'pinch') return;
    const now = mid();
    if (now[2] && last[2]) view.zoom(now[2] / last[2], now[0], now[1], false, grip);
    else view.glide({ z: view.view.z, x: view.view.x - (now[0] - last[0]) / view.scale, y: view.view.y - (now[1] - last[1]) / view.scale });
    last = now;
    tell();
  };
  const rest = () => { if (view.held) { view.held = false; view.still(); } };
  const stop = () => { clearTimeout(wait); wait = 0; cancelAnimationFrame(frame); frame = 0; fingers.clear(); mode = null; rest(); };
  // 그리던 획, 끌던 카드, 누르고 있던 걷기 단추를 그만두게 해요.
  const letGo = () => {
    quiet = true;
    for (const [id, f] of fingers) f.target.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, pointerType: f.type, bubbles: true }));
    quiet = false;
  };
  const start = (kind) => { mode = kind; dragged = view.held = true; last = mid(); grip = view.under(last[0], last[1]); };
  view.root.addEventListener('pointerdown', (e) => {
    if (!fingers.size) dragged = false;
    if (!allowed() || e.button > 0 || e.target.closest('.r-bar, .r-tray, .r-cover, .r-corner, .r-chip, .r-full, .r-window')) return;
    const touch = e.pointerType === 'touch', others = [...fingers.values()];
    if (touch && others.some((f) => f.type !== 'touch')) { e.stopPropagation(); return; } // 전자펜으로 쓰는 동안 닿은 손바닥
    if (!touch && others.length) { letGo(); stop(); }
    if (fingers.size > 1) { e.stopPropagation(); return; }
    if (fingers.size === 1 && (mode === 'own' || mode === 'wait')) letGo();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, target: e.target, type: e.pointerType });
    if (fingers.size === 2) { cancelAnimationFrame(frame); frame = 0; start('pinch'); e.stopPropagation(); return; }
    const own = view.tool === 'hand' ? e.target.closest('button, a') : view.tool || view.view.z <= 1 || e.target.closest(OWN);
    mode = own ? 'own' : 'wait';
    last = mid();
    if (view.tool === 'hand' && !own) e.stopPropagation();
  }, true);
  view.root.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX; f.y = e.clientY;
    if (mode === 'own') return;
    if (mode === 'wait') {
      if (Math.hypot(f.x - last[0], f.y - last[1]) < 6) return;
      const from = last;
      start('pan');
      last = from;
      try { view.root.setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ }
    }
    e.stopPropagation();
    frame ||= requestAnimationFrame(follow);
  }, true);
  const lift = (e) => {
    if (quiet || !fingers.has(e.pointerId)) return;
    if (frame) follow(); // 손을 떼기 직전 자리까지 옮겨요
    fingers.delete(e.pointerId);
    if (mode === 'pinch' || mode === 'pan') {
      e.stopPropagation();
      if (fingers.size) { mode = 'pan'; last = mid(); return; }
      tell();
      rest();
    }
    if (!fingers.size) mode = null;
  };
  view.root.addEventListener('pointerup', lift, true);
  view.root.addEventListener('pointercancel', lift, true);
  // 옮기고 나서 손을 뗀 것은 누르기로 치지 않아요.
  view.root.addEventListener('click', (e) => { if (dragged && e.detail) { dragged = false; e.stopPropagation(); e.preventDefault(); } }, true);
  for (const type of ['selectstart', 'dragstart', 'contextmenu']) view.root.addEventListener(type, (e) => { if (mode && mode !== 'own') e.preventDefault(); });
  view.root.addEventListener('wheel', (e) => {
    if (e.ctrlKey) e.preventDefault(); // 브라우저 자체 확대 대신 무대를 확대해요
    if (!allowed() || e.target.closest('.r-cover, .r-tray')) return;
    if (e.ctrlKey) { view.zoom(Math.exp(-e.deltaY / 400), e.clientX, e.clientY); tell(); }
    else if (view.view.z > 1) { view.glide({ z: view.view.z, x: view.view.x + e.deltaX / view.scale, y: view.view.y + e.deltaY / view.scale }); tell(); }
  }, { passive: false });
  view.listeners.push(() => { if (seen !== view.id) { seen = view.id; stop(); } });
  return { nodes, stop, busy: () => !!wait || mode === 'pan' || mode === 'pinch' };
}

export const fullButton = () => (document.documentElement.requestFullscreen
  ? el('button', { class: 'r-full', type: 'button', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) }, '전체 화면')
  : null);

export const lessonUrl = (base, id, query = '') => new URL(`lessons/${id}.html${query}`, base).href;

// ---------- 로그인 ----------
export const goHome = (base) => (why = '') => location.replace(`${base.href}${why ? `#${why}` : ''}`);
// 자료도 로그인해야 볼 수 있어요. 학생이면 로그인 지킴이를, 교사면 null을 돌려줘요.
async function gate(ctx, cover) {
  const acc = await import('./account.js');
  if (acc.me(ctx.course)) return 'student';
  if (await acc.isTeacher(ctx.course)) return 'teacher';
  await new Promise((ok) => {
    cover(acc.loginCard(ctx.course, async ({ who, code }) => {
      if (code) location.replace(lessonUrl(ctx.base, (await acc.joinClass(ctx.course, who, code)).lesson, '?live=student'));
      else ok();
    }), el('a', { class: 'r-btn', href: ctx.base.href }, '첫 화면으로'));
  });
  return 'student';
}
async function enter(view, ctx) {
  const acc = await import('./account.js'), role = await gate(ctx, (...kids) => view.cover(...kids));
  view.cover();
  if (role === 'teacher') return null;
  return acc.guard(ctx.course, { leave: goHome(ctx.base), warn: (text) => view.toast(text, 0) }).then((g) => g || new Promise(() => {}));
}

// 세워 든 휴대폰에서는 슬라이드가 작아서 돌려 보라고 알려요(보일 때는 CSS가 정해요).
const turnNote = () => el('p', { class: 'r-turnnote' }, '휴대폰을 가로로 돌리면 크게 보여요');

// 유튜브 영상 장이 있는 차시에서만 재생기를 불러요.
const watchTubes = (view) => { if (view.pages.some((s) => s.dataset.type === 'video' && !s.querySelector('a.yt'))) import('./extras.js').then((x) => x.tubes(view, () => true)()).catch((e) => console.warn(e)); };

// ---------- 복습 모드 ----------
async function review(view, ctx) {
  const move = (step) => {
    const to = view.ahead(step);
    if (to) view.show(to.id, to.step, to.same ? view.open : '');
  };
  const bar = navBar(view, move, [
    el('a', { href: ctx.base.href, 'aria-label': '차시 목록', html: ICON.home }),
    sep(),
  ]);
  bar.classList.add('r-slim');
  zoomTools(view, bar);
  watchTubes(view);
  view.root.append(turnNote());
  if (view.pages.some((s) => s.querySelector('a.yt'))) import('./video.js').then((x) => x.warmTube(view)).catch((e) => console.warn(e));
  view.listeners.push(() => { if (!view.leaf) history.replaceState(null, '', `#${view.id}`); });
  const want = decodeURIComponent(location.hash.slice(1));
  view.show(want);
  view.changed();

  const G = await enter(view, ctx);
  if (!G) { (await import('./work.js')).practice(view, bar, penTools); soundButton(bar, true); return; } // 교사가 보는 중
  const me = G.who;
  view.root.append(el('div', { class: 'r-chip' }, `${me.cls}반 ${me.num}번`));
  const looking = await (await import('./work.js')).reviewWork(view, ctx, G, bar, penTools);
  let shown = false, boards = null, classInk = null;
  looking.needBoards = () => (shown ? null : flip());
  const toggle = el('button', { type: 'button', 'aria-pressed': 'false' }, '우리 반 필기');
  const flip = async () => {
    toggle.disabled = true;
    try {
      if (!boards) {
        const fb = await connect('student'), room = `${ctx.course.id}/classes/${me.cls}`;
        const [ink, extra] = await Promise.all([fb.db.get(fb.at(`${room}/ink/${ctx.lesson}`)), fb.db.get(fb.at(`${room}/boards/${ctx.lesson}`))]);
        const root = (slide, kind, s) => `ink/${ctx.lesson}/${slide.key}/${kind}/${s.key}`;
        classInk = (on) => ink.forEach((slide) => {
          for (const kind of ['teacher', 'shared']) slide.child(kind).forEach((s) => { if (on) view.add(slide.key, root(slide, kind, s), s.val()); });
          slide.child('texts').forEach((s) => { if (on) view.note(slide.key, root(slide, 'texts', s), s.val()); });
          if (!on) view.dropAll(slide.key, `ink/${ctx.lesson}/${slide.key}/`);
        });
        boards = extra.val() || {};
      }
      shown = !shown;
      classInk(shown);
      view.setBoards(shown ? boards : {});
      if (shown && want in boards && view.index === 0) view.show(want);
      toggle.setAttribute('aria-pressed', shown);
    } catch {
      view.toast('우리 반 필기를 불러오지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.');
    }
    toggle.disabled = false;
  };
  toggle.addEventListener('click', flip);
  bar.row.append(sep(), toggle);
  soundButton(bar);
  if (ctx.params.has('ink')) flip();
}

// ---------- 움직이는 자료 맞추기 ----------
// 교사가 조작할 때만 상태를 한 번 보내고, 재생은 각 기기가 스스로 해요. t는 초 단위 시점이에요.
function animSync(view, fb, write) {
  const me = Math.random().toString(36).slice(2, 10);
  let n = 0, got = '', offset = 0;
  fb.db.onValue(fb.at('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  // 상태는 글자 한 줄로 보내요. 데이터베이스는 빈 목록과 빈 값을 버려서, 그대로 보내면 받는 쪽 자료가 깨질 수 있어요.
  let sent = '', trail = 0;
  const get = () => view.slide?._anim?.getState?.();
  const sign = (s) => JSON.stringify(s.playing === true ? { ...s, v: 0, t: 0 } : s); // 재생 중에 흐르는 시점은 각 기기가 스스로 세요
  const send = () => {
    const state = get();
    if (!state) return;
    sent = sign(state);
    write({ slide: view.id, by: me, n: ++n, at: fb.db.serverTimestamp(), state: JSON.stringify(state) });
  };
  // 손을 뗀 뒤에 자료가 스스로 움직여서 나온 결과(실험 결과 등)도 따라가며 보내요. 3초 동안 그대로면 그만 봐요.
  const chase = () => {
    clearInterval(trail);
    const slide = view.slide;
    let still = 0;
    trail = setInterval(() => {
      const s = view.slide === slide && get();
      if (!s) { clearInterval(trail); return; }
      if (sign(s) !== sent) { still = 0; send(); } else if (!s.playing && ++still >= 12) clearInterval(trail);
    }, 250);
  };
  const apply = (s, change = (x) => x) => {
    const key = s && `${s.by}:${s.n}`;
    if (!s || s.slide !== view.id || s.by === me || key === got) return;
    got = key;
    clearInterval(trail); // 다른 창에서 조작하면 이 창은 따라가기만 해요
    const state = typeof s.state === 'string' ? JSON.parse(s.state) : { ...s.state };
    if (state.playing && typeof state.t === 'number') state.t += Math.max(0, Date.now() + offset - s.at) / 1000;
    view.slide._anim?.setState?.(change(state));
  };
  return { send, chase, apply, forget() { got = ''; }, offset: () => offset };
}

// 너무 느린 기기(3초 동안 1초에 8장도 못 그림)에서는 그 자료를 멈춰 둬요.
function easeHeavy(view) {
  const heavy = new Set();
  let run = 0;
  return (state) => {
    const slide = view.slide, mine = ++run;
    if (!state.playing) return state;
    if (heavy.has(slide)) return { ...state, playing: false };
    let frames = 0, from = 0;
    const count = (now) => {
      if (mine !== run || slide !== view.slide || document.hidden) return;
      from ||= now;
      if (now - from < 3000) { frames++; requestAnimationFrame(count); return; }
      if (frames >= 24) return;
      heavy.add(slide);
      slide._anim.pause?.();
      view.toast('이 기기에서는 움직임을 멈춰 뒀어요. TV로 봐 주세요.', 6000);
    };
    requestAnimationFrame(count);
    return state;
  };
}

// ---------- 수업 화면 공통 ----------
export const roomOf = (ctx, fb, cls) => (p) => fb.at(`${ctx.course.id}/classes/${cls}${p && `/${p}`}`);
export function follow(view, ctx, fb, at, { onSession, onShown, onDenied, together = () => true }) {
  const watched = new Set();
  // 한 번 본 슬라이드의 필기는 계속 이어 받아서, 다시 넘겨도 바로 보여요.
  const watchInk = () => {
    const slide = view.id;
    if (view.leaf || watched.has(slide)) return;
    watched.add(slide);
    const root = `ink/${ctx.lesson}/${slide}`, texts = at(`${root}/texts`);
    for (const kind of ['teacher', 'shared']) {
      const ink = at(`${root}/${kind}`);
      fb.db.onChildAdded(ink, (s) => view.add(slide, `${root}/${kind}/${s.key}`, s.val()), () => watched.delete(slide));
      fb.db.onChildRemoved(ink, (s) => view.drop(slide, `${root}/${kind}/${s.key}`));
    }
    const put = (s) => view.note(slide, `${root}/texts/${s.key}`, s.val());
    fb.db.onChildAdded(texts, put, () => {});
    fb.db.onChildChanged(texts, put);
    fb.db.onChildRemoved(texts, (s) => view.note(slide, `${root}/texts/${s.key}`, null));
  };
  view.listeners.push(watchInk);
  let offline, lost = false;
  fb.db.onValue(fb.at('.info/connected'), (s) => {
    clearTimeout(offline);
    if (!s.val()) offline = setTimeout(() => { lost = true; view.toast('연결이 끊겼어요. 다시 잇는 중이에요…', 0); }, 3000);
    else if (lost) { lost = false; view.toast(''); }
  });
  let ready = false, held = null, got = null;
  const take = (snap) => {
    const s = snap.val();
    got = snap;
    if (onSession(s) === false) return;
    if (s.lesson !== ctx.lesson) { location.replace(lessonUrl(ctx.base, s.lesson, location.search)); return; }
    if (together() || view.index < 0) view.show(s.slide, s.step || 0, s.open || '');
    onShown(s);
  };
  // 끼운 판서 장을 먼저 알아야 지금 장을 바로 찾을 수 있어요.
  fb.db.onValue(at('session'), (snap) => { if (ready) take(snap); else held = snap; }, onDenied);
  fb.db.onValue(at(`boards/${ctx.lesson}`), (s) => {
    view.setBoards(s.val());
    if (!ready) { ready = true; if (held) take(held); }
  }, onDenied);
  return () => { if (ready && got) take(got); }; // 모둠 편성처럼 다른 값이 바뀌었을 때 다시 맞춰요
}

export const lessonInfo = (ctx) => allLessons(ctx.course).find((l) => l.id === ctx.lesson) || { title: '' };
const clockText = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
setInterval(() => { for (const c of document.querySelectorAll('.r-clock')) if (c.textContent !== clockText()) c.textContent = clockText(); }, 1000);

// 수업 대기 화면: TV에는 코드와 접속 번호까지, 학생에게는 제목·주제·공지만 보여요.
export function waitScreen(ctx, s, ...extra) {
  const info = lessonInfo(ctx);
  return [
    el('div', { class: 'r-clock' }, clockText()),
    el('h1', {}, info.title),
    info.topic ? el('p', { class: 'r-topic' }, info.topic) : null,
    s.notice ? el('p', { class: 'r-notice' }, s.notice) : null,
    ...extra,
  ].filter(Boolean);
}

// 접속 상태: 끊기면 서버가 지우고, 다시 이어지면 다시 써요. where(): 지금 장과 확대 위치
// 화면을 벗어나면 그 시각(away)을 바로 적어요. 숨은 화면에서는 시계가 느려져서, 몇 초가 지났는지는 조작판이 세요.
export function attend(fb, at, num, uid, where = () => ({ slide: '', view: '' })) {
  let away = false, told = '', moving = 0;
  const seat = at(`presence/${num}/${uid}`);
  const mark = () => { const p = where(); told = JSON.stringify(p); return fb.db.set(seat, { at: fb.db.serverTimestamp(), ...(away && { away: fb.db.serverTimestamp() }), ...p }); };
  const look = () => {
    const now = document.hidden || !document.hasFocus();
    if (now === away) return;
    away = now;
    mark().catch(() => {});
  };
  document.addEventListener('visibilitychange', look);
  addEventListener('blur', look);
  addEventListener('focus', look);
  setInterval(look, 1000);
  fb.db.onValue(fb.at('.info/connected'), async (s) => {
    if (!s.val()) return;
    try {
      await fb.db.onDisconnect(seat).remove();
      away = document.hidden || !document.hasFocus();
      await mark();
    } catch { /* 수업이 막 끝난 경우: session 처리에서 나가요 */ }
  });
  // 지금 장과 확대 위치는 선생님의 '따라 보기'에만 써요. 바뀔 때만, 1초에 한 번까지 보내요.
  return () => { moving ||= setTimeout(() => { moving = 0; const p = where(), k = JSON.stringify(p); if (k !== told && !away) { told = k; fb.db.update(seat, p).catch(() => {}); } }, 1000); };
}

// 자료의 소리(window.SOUND) 단추: 모두 → 효과음과 목소리만 → 끔
function soundButton(bar, remember) {
  const S = window.SOUND;
  if (!S?.set || !S.mode) return;
  const words = ['소리 모두 켜짐', '효과음과 목소리만', '소리 꺼짐'], pic = ['<path d="M15 9q3 3 0 6M18 6q6 6 0 12"/>', '<path d="M15 9q3 3 0 6"/>', '<path d="M16 9l5 6M21 9l-5 6"/>'];
  const button = el('button', { class: 'r-sound', type: 'button', onclick: () => S.set((S.mode() + 1) % 3) });
  const paint = (m) => { button.innerHTML = icon(`<path d="M4 10v4h3l5 4V6L7 10z" fill="currentColor"/>${pic[m]}`); button.title = words[m]; button.setAttribute('aria-label', words[m]); };
  S.onmode = (m) => { paint(m); if (m < 2) S.fx?.('tap'); if (remember) try { localStorage.setItem('resonance.sound', m); } catch { /* 저장이 막힌 브라우저 */ } };
  paint(S.mode());
  bar.row.append(sep(), button);
}

// ---------- 학생 수업 화면 ----------
async function student(view, ctx) {
  const acc = await import('./account.js');
  if (!acc.me(ctx.course)?.code) { location.replace(`${ctx.base.href}#join`); return; }
  view.cover('수업 화면을 여는 중이에요…');
  const G = await acc.guard(ctx.course, { live: true, leave: goHome(ctx.base) });
  if (!G) return;
  const { fb, uid, who: me } = G;
  // 수업이 끝나면 쓰던 글을 저장하고 로그아웃해요. 태블릿을 다음 반이 이어 쓰기 때문이에요.
  const leave = () => {
    if (ending) return;
    ending = true;
    view.cover('수업이 끝났어요. 쓰던 글을 저장하고 로그아웃하는 중이에요…');
    G.logout('ended');
  };
  let ending = false;

  const status = el('span', { class: 'r-status' });
  view.root.append(turnNote());
  view.root.append(el('div', { class: 'r-chip' }, `${me.cls}반 ${me.num}번`, status));
  const full = fullButton();
  if (full) view.root.append(full);

  const [work, extras] = await Promise.all([import('./work.js'), import('./extras.js')]);
  const at = roomOf(ctx, fb, me.cls), num = String(me.num);

  // 함께보기가 켜져 있으면 선생님이 넘기는 장을 따라가고, 꺼져 있으면 넘기기 단추가 나와요.
  // 확대는 각자 해요. 선생님이 '확대 같이 보기'를 켰을 때만 배율과 위치까지 따라가요.
  let together = true, zoomed = false, told = false, waiting = '', session = null, allowed = null;
  const paged = () => !!view.leaf && !now.spot; // 모둠 자료를 스스로 넘기는 중
  const free = () => !together || paged();
  const bar = navBar(view, (step) => {
    const to = free() && view.ahead(step);
    if (to) view.show(to.id, to.step, to.same ? view.open : '');
  }, [], { free });
  const zooms = zoomTools(view, bar, { allowed: () => !(together && zoomed) || paged() });
  const quietSlides = view.pages.filter((s) => (s.dataset.type === 'anim' && !('solo' in s.dataset)) || s.dataset.type === 'video');

  // 지금 어디에 쓸 수 있는지: 권한을 받았으면 모두의 화면에, 아니면 내 활동지·모둠 판·모둠 자료에
  let now = work.scene(ctx, null, num, {});
  const shares = () => !!session && !view.leaf && view.id === session.slide && (allowed === view.id || session.allWrite === view.id);
  const goal = () => {
    if (!session || session.wait || session.bell || !view.slide) return null;
    const root = `ink/${ctx.lesson}/${view.id}`;
    if (shares()) return { strokes: `${root}/shared`, texts: `${root}/texts`, by: num, shared: true };
    const b = now.board(view.slide);
    return b?.write ? { strokes: `${b.path}/strokes`, texts: `${b.path}/texts`, by: b.by } : null;
  };
  const pens = penTools(view, bar, work.penStore(fb, at, goal, () => view.toast('저장하지 못했어요. 쓰기 시간이 끝났는지 확인해 주세요.')), { tools: ['pen', 'marker', 'eraser', 'text'] });
  const pad = (await import('./sheets.js')).desk(view, { fb, at, saves: G.saves, board: (slide) => now.board(slide), saving: true });
  const answers = work.answerButton(view, ctx, bar, { fb, at, pad, hide: () => !!now.spot });
  const place = work.placer(view, ctx), mates = work.pageMates(view, bar, { fb, at, num });

  const layout = () => {
    pens.refresh(); pad.update(); answers();
    const mine = paged(), writing = !!goal();
    if (together && zoomed && !mine) zooms.stop();
    bar.showNav(free());
    for (const n of zooms.nodes) n.hidden = together && zoomed && !mine;
    zooms.nodes[0].hidden ||= !free();
    bar.hidden = together && zoomed && !mine && !writing;
    for (const s of quietSlides) s.inert = together; // 함께보기 중에는 움직이는 자료와 영상을 교사가 조작해요
    view.root.classList.toggle('r-watching', together);
    status.textContent = !session ? '' : session.wait ? '수업 기다리는 중' : session.bell ? '선생님을 보는 중'
      : now.spot ? (now.lead ? '내가 발표하는 중' : `${now.spotName} 발표 보는 중`)
        : shares() ? '모두에게 보이게 쓰는 중'
          : view.leaf || (now.group && now.board(view.slide)) ? `${now.group}모둠 활동 중` : together ? '선생님 따라보기 중' : '스스로 보는 중';
  };
  const sync = animSync(view, fb), ease = easeHeavy(view), aids = extras.classAids(view, ctx, { fb, at });
  let team = '', teamCard = null;
  const tellTeam = () => {
    const g = now.group, list = g ? Object.entries(link.set.of).filter(([, v]) => String(v) === g).map(([n]) => Number(n)).sort((a, b) => a - b) : [];
    const key = g ? `${session.groupSet}|${g}|${list}` : '';
    if (key === team) return;
    team = key;
    teamCard?.remove();
    if (!g) return;
    teamCard = el('button', { class: 'r-myteam', type: 'button', onclick: (e) => e.currentTarget.remove() }, el('b', {}, `${g}모둠`), el('span', {}, `${list.join(', ')}번`), el('small', {}, '우리 모둠이에요. 누르면 사라져요'));
    view.root.append(teamCard);
    const mine = teamCard;
    setTimeout(() => mine.remove(), 8000);
  };
  const link = work.links(fb, at, () => again());
  const again = follow(view, ctx, fb, at, {
    together: () => (together || view.index < 0) && !view.leaf,
    onSession(s) {
      if (!s?.live || s.code !== me.code) { leave(); return false; }
      if (s.lesson !== ctx.lesson) return undefined;
      session = s;
      link.take(s);
      pens.close(); // 쓰던 글상자는 판이 바뀌기 전에 저장해요
      now = work.scene(ctx, s, num, link);
      // 발표하는 동안에는 함께보기를 꺼 두었어도 모두 같은 화면을 봐요.
      const on = s.together !== false || !!now.spot, zoom = s.zoomTogether === true;
      if (on !== together) sync.forget();
      together = on; zoomed = zoom;
      view.showNames(!!s.names);
      place(s, now.paper, now.spot ? s.spotPage || 1 : 0);
      if (paged() && s.allPage && s.allPage !== mates.told) { const p = mates.told !== undefined && Number(s.allPage.split(':')[1]); if (p) view.show(`${s.handout}-${Math.min(p, view.slides.length)}`); }
      mates.told = s.allPage || null;
      mates.take(paged() ? { paper: s.handout, group: now.group } : null);
      tellTeam();
      const key = s.wait ? `${s.lesson}|${s.notice || ''}` : '';
      if (key !== waiting || (!key && view.lid)) { waiting = key; view.cover(...(key ? waitScreen(ctx, s, el('small', {}, '곧 수업을 시작해요')) : [])); }
      aids.take(s);
      if (!told) { told = true; view.toast('수업 중에 다른 앱이나 탭으로 가면 선생님 화면에 빨간 표시가 켜져요.', 6000); }
    },
    onShown(s) {
      if (together && !view.leaf) { if (zoomed) view.look(s.view); if (!('solo' in view.slide.dataset)) sync.apply(s.anim, ease); }
      layout();
    },
    onDenied: leave,
  });
  view.listeners.push(layout);
  fb.db.onValue(at(`permissions/${num}`), (s) => { allowed = s.val(); const had = shares(); layout(); if (had) view.toast('선생님이 쓰기 권한을 줬어요. 쓰는 것이 모두에게 보여요.'); }, () => {});
  const moved = attend(fb, at, me.num, uid, () => ({ slide: view.id || '', view: view.view.z > 1 || view.view.x !== FIT.x ? `${view.view.z.toFixed(2)},${Math.round(view.view.x)},${Math.round(view.view.y)}` : '' }));
  view.listeners.push(moved);
  const zoomedTo = view.onzoom;
  view.onzoom = () => { zoomedTo(); moved(); };
  soundButton(bar);
}

// 수업 코드가 든 QR(첫 화면 주소#c1234). 주소가 길어서 못 만들면 과목 저장소의 assets/qr.svg(주소만)를 보여요.
export const CODE_HASH = /^c(\d{4})$/;
function codeQr(base, code) {
  const box = el('div', { class: 'r-qrbox' });
  import('./qr.js').then(({ qrSvg }) => { box.replaceChildren(el('div', { class: 'r-qr', role: 'img', 'aria-label': '학생 첫 화면 QR', html: qrSvg(`${base.href}#c${code}`) }), el('small', {}, 'QR로 들어오면 코드를 안 넣어도 돼요')); })
    .catch(() => { box.replaceChildren(el('img', { class: 'r-qr', src: new URL('assets/qr.svg', base).href, alt: '학생 첫 화면 QR', onerror: () => box.remove() })); });
  return box;
}

// ---------- 교사 화면의 대기·코드 화면 ----------
export function doorway(ctx, fb, cls, { inPanel, push, back }) {
  // 대기 화면에 보일 접속·미접속 번호. 대기 화면에서만 써요(수업 중 TV에는 학생 정보를 띄우지 않아요).
  let present = {}, roster = [], stopNumbers = null;
  const numbers = el('div', { class: 'r-present' });
  const drawNumbers = () => {
    const on = (n) => Object.keys(present[n] || {}).length > 0;
    const all = Array.from({ length: NUMS }, (_, i) => i + 1).filter((n) => roster.includes(n) || on(n));
    numbers.replaceChildren(
      el('p', {}, `접속 ${all.filter(on).length}명 · 미접속 ${all.filter((n) => !on(n)).length}명`),
      el('div', {}, ...all.map((n) => el('span', { class: on(n) ? 'on' : null }, String(n)))));
  };
  watchRoster(fb, ctx.course, cls, (r) => { roster = r.nums; drawNumbers(); }, () => {});
  const stop = () => { stopNumbers?.(); stopNumbers = null; };
  return {
    stop,
    key: (s) => (s.wait ? `wait|${s.code}|${s.lesson}|${s.notice || ''}` : s.showCode ? `code|${s.code}` : ''),
    show(view, s) {
      const start = el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => push({ 'session/wait': null, 'session/showCode': null }) }, '수업 화면 보기');
      const how = el('small', {}, '학번과 암호를 넣은 다음, 이 코드를 넣어 주세요');
      const qr = inPanel ? null : codeQr(ctx.base, s.code);
      if (s.wait) {
        stopNumbers ??= fb.db.onValue(roomOf(ctx, fb, cls)('presence'), (p) => { present = p.val() || {}; drawNumbers(); });
        view.cover(...waitScreen(ctx, s, el('div', { class: 'r-door' }, el('div', { class: 'r-code' }, el('span', {}, `${cls}반 수업 코드`), el('b', {}, s.code), how), qr), numbers, el('div', { class: 'r-actions' }, start, back())));
        view.lid.classList.add('r-wait');
        return;
      }
      stop();
      if (s.showCode) view.cover(`${cls}반 수업 코드`, el('b', {}, s.code), how, qr, start, back());
      else view.cover();
    },
  };
}

// ---------- 교사 발표 화면(TV) ----------
async function presenter(view, ctx) {
  const cls = ctx.params.get('class');
  // 조작판 안에 든 화면에는 돌아가는 버튼이 필요 없어요.
  const inPanel = ctx.params.has('panel');
  const panelUrl = new URL(`teacher.html?course=${ctx.base.pathname.split('/').filter(Boolean).pop()}`, import.meta.url).href;
  const back = () => (inPanel ? null : el('a', { class: 'r-btn', href: panelUrl }, '조작판으로 가기'));
  view.cover('수업 화면을 여는 중이에요…');
  const fb = await connect('teacher');
  if (!fb.au.currentUser || !/^\d+$/.test(cls || '')) {
    view.cover('교사 조작판에서 로그인하고 발표 화면을 열어 주세요.', el('a', { class: 'r-btn r-primary', href: panelUrl }, '교사 조작판 열기'));
    return;
  }
  const failed = () => view.toast('저장하지 못했어요. 교사 계정으로 로그인했는지 확인해 주세요.');
  let session = null;
  const [work, extras, { desk }, { tvStudents }] = await Promise.all([import('./work.js'), import('./extras.js'), import('./sheets.js'), import('./seats.js')]);
  const at = roomOf(ctx, fb, cls);
  const root = `${ctx.course.id}/classes/${cls}`;
  const push = (changes) => fb.db.update(fb.at(root), changes).catch(failed);

  const sync = animSync(view, fb, (state) => { if (session?.live) push({ 'session/anim': state }); });
  // 움직이는 자료를 누르거나 끌면, 자료가 바뀐 뒤의 상태를 보내요(끄는 동안은 0.15초에 한 번).
  let wait = 0;
  const touched = (e) => {
    if (wait || view.tool === 'hand' || (e.type === 'pointermove' && !e.buttons) || !e.target.closest?.('section.slide')) return;
    wait = setTimeout(() => { wait = 0; sync.send(); sync.chase(); }, e.type === 'click' ? 0 : 150);
  };
  for (const type of ['click', 'input', 'change', 'pointermove', 'pointerup']) view.stage.addEventListener(type, touched, true);

  let steered = null;
  // 몇 번째 장까지 했는지. 조작판이 '7/26장까지'라고 알려 주고, 끝까지 했으면 다음 차시를 먼저 골라 둬요.
  const reached = (id) => { const i = view.pages.findIndex((s) => s.dataset.id === id); return i < 0 ? {} : { n: i + 1, of: view.pages.length }; };
  // 다른 장으로 갈 때 함께 바꾸는 것들
  const goTo = (id, step = 0) => {
    steered = id;
    return {
      'session/slide': id, 'session/wait': null, 'session/showCode': null, 'session/anim': null, 'session/view': null, 'session/tube': null, 'session/tubeAsk': null,
      'session/step': step || null, 'session/open': null,
      // 장을 넘기면 발표와 쓰기 권한은 저절로 끝나요.
      'session/spotlight': null, 'session/spotBy': null, 'session/spotPage': null, 'session/allWrite': null, permissions: null,
      [`progress/${ctx.lesson}`]: { lastSlide: id, date: new Date().toLocaleDateString('sv'), ...reached(id) },
    };
  };
  const go = (step) => {
    if (!session?.live) return;
    // 대기 화면이나 코드 화면에서는 먼저 지금 장을 보여 줘요.
    if (session.wait || session.showCode) { push({ 'session/wait': null, 'session/showCode': null }); return; }
    const to = view.ahead(step);
    if (!to) return;
    if (view.leaf) { zooms.stop(); push({ 'session/spotPage': Number(to.id.split('-').pop()), 'session/view': null }); return; }
    if (to.same) { push({ 'session/step': to.step || null }); return; } // 단계만 넘기면 배율은 그대로
    zooms.stop();
    push(goTo(to.id, to.step));
  };
  const bar = navBar(view, go, inPanel ? [] : [
    el('a', { href: panelUrl, 'aria-label': '조작판으로 가기', title: '조작판으로 가기', html: ICON.home }),
    sep(),
  ], {
    box: (open) => { if (session?.live) push({ 'session/open': open || null }); },
    jump: (id) => { if (session?.live) { zooms.stop(); push(view.leaf ? { 'session/spotPage': Number(id.split('-').pop()), 'session/view': null } : goTo(id)); } },
  });
  const chip = el('button', { class: 'r-chip', type: 'button', hidden: true, title: '코드 크게 보기', onclick: () => push({ 'session/showCode': true }) });
  const joint = el('button', { class: 'r-chip r-joint', type: 'button', hidden: true, onclick: () => push({ 'session/together': session?.together === false ? null : false }) });
  const zoomJoint = el('button', { class: 'r-chip r-zoomjoint', type: 'button', hidden: true, title: '학생 화면도 같은 배율과 위치로 맞춰요', onclick: () => push({ 'session/zoomTogether': session?.zoomTogether ? null : true }) });
  // 발표와 모둠 활동은 발표 화면에서도 바로 끝낼 수 있어요.
  const spotEnd = el('button', { class: 'r-chip r-spot', type: 'button', hidden: true, onclick: () => push({ 'session/spotlight': null, 'session/spotBy': null, 'session/spotPage': null }) });
  const teamEnd = sureButton('', '모둠 활동을 끝낼까요?', () => push(work.endGroups(session, fb)));
  teamEnd.className = 'r-chip r-team'; teamEnd.hidden = true;
  const teamWord = () => { if (session?.groupSet && !teamEnd.classList.contains('r-sure')) teamEnd.textContent = `모둠 활동 ${work.since(session.groupAt, sync.offset())} · 끝내기`; };
  setInterval(teamWord, 1000);
  const corner = el('div', { class: 'r-corner' }, ...(inPanel ? [spotEnd, teamEnd] : [fullButton(), spotEnd, teamEnd, zoomJoint, joint, chip]));
  view.root.append(corner);
  if (inPanel) view.root.classList.add('r-inpanel');
  else {
    let calm = 0, slept = false;
    const wake = (e) => { if (e?.type === 'pointerdown') slept = corner.classList.contains('r-calm'); corner.classList.remove('r-calm'); clearTimeout(calm); calm = setTimeout(() => corner.classList.add('r-calm'), 4000); };
    for (const type of ['pointermove', 'pointerdown', 'focusin']) addEventListener(type, wake, { capture: true, passive: true });
    // 숨은 단추 자리를 처음 누르면 단추만 보여 주고, 다시 눌러야 켜지거나 꺼져요.
    corner.addEventListener('click', (e) => { if (slept) { slept = false; e.stopPropagation(); e.preventDefault(); } }, true);
    wake();
  }

  // 학생 단추: 조작판에는 학생 칸이 따로 있어서 발표 화면에만 둬요.
  const kids = inPanel ? null : tvStudents({ fb, at, course: ctx.course, cls, push, say: (t) => view.toast(t) });

  let lid = '';
  const door = doorway(ctx, fb, cls, { inPanel, push, back });

  let now = work.scene(ctx, null, '', {});
  const link = work.links(fb, at, () => again()), place = work.placer(view, ctx), aids = extras.classAids(view, ctx, { fb, at, teacher: true, quiet: inPanel, push });
  const goal = () => {
    if (!view.slide) return null;
    const b = now.spot && now.board(view.slide), ink = `ink/${ctx.lesson}/${view.id}`;
    // 발표 중에는 학생 글을 건드리지 않고 그 위에 따로 써요. 나중에 그 학생도 볼 수 있어요.
    if (b) return { strokes: `${b.path}/marks/strokes`, texts: `${b.path}/marks/texts`, root: `${b.path}/marks/` };
    return view.leaf ? null : { strokes: `${ink}/teacher`, texts: `${ink}/texts`, root: `${ink}/` };
  };
  const again = follow(view, ctx, fb, at, {
    together: () => !view.leaf,
    onSession(s) {
      session = s;
      if (s?.live && s.lesson === ctx.lesson) {
        link.take(s);
        pens.close();
        now = work.scene(ctx, s, '', link);
        view.showNames(!!s.names);
        place(s, now.spot ? now.paper : null, s.spotPage || 1);
      }
      aids.take(s); kids?.take(s);
      spotEnd.hidden = !now.spot || !s?.live;
      spotEnd.textContent = `${now.spotName} 발표 끝`;
      teamEnd.hidden = !s?.live || !s.groupSet;
      teamWord();
      chip.hidden = joint.hidden = zoomJoint.hidden = !s?.live;
      if (!s?.live) {
        lid = 'end';
        door.stop();
        view.cover('수업이 끝났어요.', el('small', {}, '조작판에서 수업을 시작하면 이어서 열려요.'), back());
        return false;
      }
      chip.textContent = `${cls}반 · 코드 ${s.code}`;
      joint.textContent = s.together === false ? '함께보기 꺼짐' : '함께보기 켜짐';
      joint.setAttribute('aria-pressed', s.together !== false);
      zoomJoint.hidden = s.together === false;
      zoomJoint.textContent = s.zoomTogether ? '확대 같이 보기 켜짐' : '확대 같이 보기 꺼짐';
      zoomJoint.setAttribute('aria-pressed', !!s.zoomTogether);
      const key = door.key(s);
      if (key === lid && (key || !view.lid)) return;
      lid = key;
      door.show(view, s);
    },
    onShown(s) {
      if (!zooms.busy()) view.look(s.view);
      sync.apply(s.anim);
      if (steered === view.id) { steered = null; sync.send(); sync.chase(); } // 넘긴 창이 자료의 첫 상태를 알려요
      pens.refresh(); pad.update();
      if (view.leaf) return;
      // 조작판이 '지금 활동지인지' 알 수 있게 적고, 모둠 판을 쓴 장은 편성 기록에 남겨요(나중에 다시 열 때 써요).
      const kind = work.kindOf(view.slide);
      if (s.mode !== kind) push({ 'session/mode': kind });
      if (s.groupSet && !s.handout && /^(sheet|board)$/.test(kind) && link.set && !link.set.used?.[ctx.lesson]?.[view.id]) push({ [`groupSets/${s.groupSet}/used/${ctx.lesson}/${view.id}`]: true });
    },
    onDenied: () => view.cover('이 계정으로는 수업을 조작할 수 없어요.', el('small', {}, '교사 계정으로 다시 로그인해 주세요.'), back()),
  });
  const pens = penTools(view, bar, work.penStore(fb, at, goal, failed));
  const pad = desk(view, { fb, at, board: (slide) => { const b = now.spot && now.board(slide); return b ? { ...b, write: false } : work.answerBoard(ctx, slide); } });
  again();
  const zooms = zoomTools(view, bar, {
    hand: true,
    changed: (v) => { if (session?.live) push({ 'session/view': v.z === 1 && v.x === FIT.x && v.y === FIT.y ? null : { z: +v.z.toFixed(3), x: Math.round(v.x), y: Math.round(v.y) } }); },
  });

  // ----- 빈 판서 장 -----
  const addBoard = el('button', { type: 'button', 'aria-label': '빈 판서 장 끼우기', title: '빈 판서 장 끼우기', html: ICON.board, onclick: () => {
    if (!session?.live) return;
    const id = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    zooms.stop();
    push({ [`boards/${ctx.lesson}/${id}`]: { after: view.id, at: fb.db.serverTimestamp() }, ...goTo(id) });
  } });
  const dropBoard = sureButton('이 장 빼기', '필기까지 지울까요?', () => {
    const id = view.id, i = view.index, before = view.slides[i - 1].dataset.id;
    const changes = { [`boards/${ctx.lesson}/${id}`]: null, [`ink/${ctx.lesson}/${id}`]: null, ...goTo(before) };
    // 이 장 뒤에 끼운 장은 앞 장에 이어 붙여요.
    for (const [other, b] of Object.entries(boards)) if (b.after === id) changes[`boards/${ctx.lesson}/${other}/after`] = before;
    push(changes);
  });
  let boards = {};
  fb.db.onValue(at(`boards/${ctx.lesson}`), (s) => { boards = s.val() || {}; });
  const paint = () => { dropBoard.reset(); dropBoard.hidden = !view.slide?.classList.contains('r-board'); };
  view.listeners.push(paint);
  paint();
  bar.row.append(sep(), addBoard, dropBoard);

  // ----- 도구 접기: 처음에는 넘기기·쪽수·목록·학생만 보이고, '도구 열기'를 누르면 모두 나와요. 이 창에서만 기억해요 -----
  const memo = `resonance.tools.${inPanel ? 'panel' : 'tv'}.${cls}`;
  const foldButton = el('button', { class: 'r-keep r-foldbar', type: 'button', onclick: () => fold(!bar.classList.contains('r-folded')) });
  const fold = (off) => {
    if (off && view.tool) view.pick(null); // 접으면 펜을 놓아요. 고른 색과 굵기는 남아요
    bar.classList.toggle('r-folded', off);
    foldButton.textContent = off ? '도구 열기' : '도구 접기'; foldButton.setAttribute('aria-expanded', String(!off));
    try { if (off) sessionStorage.removeItem(memo); else sessionStorage.setItem(memo, '1'); } catch { /* 저장이 막힌 브라우저 */ }
  };
  if (!inPanel) {
    soundButton(bar, true);
    // 브라우저는 그 화면을 한 번 누르기 전에는 소리를 막아요.
    if (window.SOUND && navigator.userActivation?.hasBeenActive === false) {
      const nudge = el('div', { class: 'r-chip r-nudge' }, '이 화면을 한 번 누르면 소리가 켜져요');
      view.root.append(nudge);
      for (const t of ['pointerup', 'keyup']) addEventListener(t, () => nudge.remove(), { once: true, capture: true });
    }
  }
  if (kids) { kids.button.classList.add('r-keep'); bar.nav.at(-1).after(kids.button); bar.append(kids.box); }
  bar.row.append(sep(), foldButton);
  bar.classList.add('r-many');
  let wide = false;
  try { wide = !!sessionStorage.getItem(memo); } catch { /* 저장이 막힌 브라우저 */ }
  fold(!wide);
}

// 두 번 눌러야 되는 버튼(3초 안에 다시 누르기)
export function sureButton(label, ask, act) {
  let timer = null;
  const reset = () => { clearTimeout(timer); timer = null; button.textContent = label; button.classList.remove('r-sure'); };
  const button = el('button', { type: 'button', onclick: () => {
    if (timer) { reset(); act(); return; }
    button.textContent = ask;
    button.classList.add('r-sure');
    timer = setTimeout(reset, 3000);
  } }, label);
  button.reset = reset;
  return button;
}

// ---------- 모든 색 고르기 ----------
// 네모에서 진하기와 밝기를, 아래 무지개 막대에서 색을 골라요. pick('#rrggbb')
const toHex = (h, s, v) => `#${[5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0'); }).join('')}`;
const toHsv = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  return [d ? 60 * (v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0, v && d / v, v];
};
function palette(pick) {
  let h = 0, s = 1, v = 1;
  const knob = el('i'), field = el('div', { class: 'r-shade', tabindex: '0', role: 'application', 'aria-label': '진하기와 밝기. 화살표로 옮겨요' }, knob);
  const hue = el('input', { class: 'r-hue', type: 'range', min: '0', max: '359', 'aria-label': '무지개 색' });
  const root = el('div', { class: 'r-palette', role: 'group', 'aria-label': '모든 색에서 고르기', hidden: true }, field, hue);
  const draw = () => { field.style.backgroundColor = toHex(h, 1, 1); knob.style.cssText = `left:${s * 100}%;top:${(1 - v) * 100}%;background:${toHex(h, s, v)}`; hue.value = h; };
  const done = () => { draw(); pick(toHex(h, s, v)); };
  const move = (e) => { const b = field.getBoundingClientRect(); s = clamp((e.clientX - b.left) / b.width, 0, 1); v = 1 - clamp((e.clientY - b.top) / b.height, 0, 1); done(); };
  field.addEventListener('pointerdown', (e) => { e.preventDefault(); field.setPointerCapture(e.pointerId); move(e); });
  field.addEventListener('pointermove', (e) => { if (field.hasPointerCapture(e.pointerId)) move(e); });
  // 검정이나 회색에서 무지개 막대를 움직이면 색이 안 바뀐 것처럼 보여서, 또렷한 색으로 올려 줘요.
  hue.addEventListener('input', () => { h = Number(hue.value); if (s < 0.15) s = 1; if (v < 0.35) v = 1; done(); });
  root.addEventListener('keydown', (e) => {
    e.stopPropagation(); // 화살표로 슬라이드가 넘어가지 않게
    const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!go || e.target !== field) return;
    e.preventDefault(); s = clamp(s + go[0] * 0.05, 0, 1); v = clamp(v + go[1] * 0.05, 0, 1); done();
  });
  return { root, set(hex) { const was = h; [h, s, v] = toHsv(hex); if (!s) h = was; h = Math.min(359, Math.round(h)); draw(); } };
}

// ---------- 펜·글상자 ----------
const NOTE_SIZES = [32, 44, 64];

// db.goal(): 지금 쓰는 자리 { strokes, texts, by(학생 번호), root(전체 지우기 범위), shared } 또는 null(쓸 수 없음)
// db.own(id, 획): 지우거나 고쳐도 되는지. db.write({자리: 값}): 저장
export function penTools(view, bar, db, { tools: kinds = ['pen', 'marker', 'eraser', 'text', 'memo'] } = {}) {
  const live = el('canvas', { class: 'r-live' });
  // desynchronized는 쓰지 않아요. 일부 휴대폰과 크롬이 투명한 그림판을 까맣게 칠해서 슬라이드를 모두 가려요.
  const ctx = live.getContext('2d');
  view.canvas.after(live);
  view.onfit = () => { view.size(live); view.aim(ctx); };
  view.onplace = () => { if (pointer === null) view.wipe(ctx); };

  let step = 1, reach = 1, dash = false, pointer = null, raw = [], slide = null, rubbed = null, aim = null;
  // 고른 색은 펜(글상자도 같이)과 형광펜이 따로 기억해요. 숫자는 기본색 자리, 글자는 모든 색에서 고른 색이에요.
  const chosen = { pen: 0, marker: 0 }, own = { pen: null, marker: null };
  const kind = () => (view.tool === 'marker' ? 'marker' : 'pen');
  const inks = () => (view.tool === 'marker' ? MARKS : (db.goal()?.shared ? SHARED : PENS)[view.theme]);
  const color = () => { const c = chosen[kind()]; return typeof c === 'string' ? c : inks()[c]; };
  const drawing = () => view.tool === 'pen' || view.tool === 'marker';
  const style = () => (view.tool === 'marker'
    ? { color: color(), width: WIDTHS[step] * 4, hi: true }
    : { color: color(), width: WIDTHS[step], ...(dash && { dash: true }) });

  // ----- 되돌리기: 슬라이드마다 따로, 이 창에서 한 일만 -----
  const past = new Map();
  const page = () => `${view.id}|${db.goal()?.strokes || ''}`;
  const book = (id = page()) => { if (!past.has(id)) past.set(id, { undo: [], redo: [] }); return past.get(id); };
  const note = (id, forward, backward) => { const b = book(id); b.undo.push({ forward, backward }); if (b.undo.length > 50) b.undo.shift(); b.redo = []; paint(); };
  const act = (id, forward, backward) => { db.write(forward); note(id, forward, backward); };
  const turn = (from, to, way) => { const b = book(), op = b[from].pop(); if (!op) return; b[to].push(op); db.write(op[way]); paint(); };
  const undoIt = () => turn('undo', 'redo', 'backward'), redoIt = () => turn('redo', 'undo', 'forward');

  const button = (name, html, onclick) => el('button', { type: 'button', 'aria-label': name, title: name, html, onclick });
  const pick = (t) => view.pick(view.tool === t ? null : t);
  const tools = { pen: ['펜', ICON.pen], marker: ['형광펜', ICON.marker], eraser: ['지우개', ICON.eraser], text: ['글상자', ICON.text], memo: ['메모', ICON.memo] };
  const toolButtons = Object.entries(tools).filter(([t]) => kinds.includes(t)).map(([t, [name, html]]) => { const b = button(name, html, () => pick(t)); b.tool = t; return b; });
  const undo = button('되돌리기', ICON.undo, undoIt), redo = button('다시하기', ICON.redo, redoIt);
  const parts = [sep(), ...toolButtons, sep(), undo, redo];
  bar.row.append(...parts);

  const colors = PENS.light.map((_, i) => el('button', { class: 'r-color', type: 'button', 'aria-label': `색 ${i + 1}`, onclick: () => { chosen[kind()] = i; wheel.root.hidden = true; paint(); } }, el('span', { class: 'r-dot' })));
  const wheel = palette((hex) => { chosen[kind()] = own[kind()] = hex; paint(); });
  const more = el('button', { class: 'r-color r-more', type: 'button', 'aria-label': '모든 색', title: '모든 색', onclick: () => {
    const k = kind();
    if (!wheel.root.hidden) { wheel.root.hidden = true; paint(); return; }
    if (own[k]) chosen[k] = own[k]; // 전에 고른 색이 있으면 그 색부터
    wheel.set(color()); wheel.root.hidden = false; paint();
  } }, el('span', { class: 'r-dot' }, el('i')));
  const rubs = RUBS.map((_, i) => el('button', { class: 'r-color', type: 'button', 'aria-label': `${['작게', '보통', '크게'][i]} 지우기`, title: `${['작게', '보통', '크게'][i]} 지우기`, onclick: () => { reach = i; paint(); } },
    el('span', { style: `display:block;width:${[10, 18, 28][i]}px;height:${[10, 18, 28][i]}px;border:3px solid currentColor;border-radius:50%` })));
  const widths = WIDTHS.map((_, i) => el('button', { class: 'r-color', type: 'button', 'aria-label': `굵기 ${['가늘게', '보통', '굵게'][i]}`, onclick: () => { step = i; paint(); } },
    el('span', { style: `display:block;width:24px;height:${[2, 5, 10][i]}px;border-radius:5px;background:currentColor` })));
  const dashed = el('button', { type: 'button', onclick: () => { dash = !dash; paint(); } }, '점선');
  const clear = sureButton('전체 지우기', '정말 지울까요?', () => {
    const back = {}, goal = db.goal(), ok = (k, d) => (goal.root ? k.startsWith(goal.root) : db.own(k, d));
    if (!goal) return;
    for (const [k, s] of view.strokes()) if (ok(k, s.data)) back[k] = s.data;
    for (const [k, d] of view.texts()) if (ok(k, d)) back[k] = d;
    if (Object.keys(back).length) act(page(), Object.fromEntries(Object.keys(back).map((k) => [k, null])), back);
  });
  const extra = el('div', { class: 'r-row2', hidden: true }, wheel.root, ...colors, more, ...rubs, ...widths, dashed, clear);
  bar.prepend(extra);

  function paint() {
    for (const b of toolButtons) b.setAttribute('aria-pressed', view.tool === b.tool);
    colors.forEach((b, i) => { b.firstChild.style.background = inks()[i]; b.title = view.tool === 'marker' ? ['노랑', '연두', '분홍', '하늘'][i] : ''; b.setAttribute('aria-pressed', chosen[kind()] === i); b.hidden = view.tool === 'eraser' || view.tool === 'memo'; });
    more.hidden = colors[0].hidden;
    more.setAttribute('aria-pressed', typeof chosen[kind()] === 'string'); more.setAttribute('aria-expanded', !wheel.root.hidden);
    more.querySelector('i').style.background = own[kind()] || 'transparent';
    rubs.forEach((b, i) => { b.setAttribute('aria-pressed', reach === i); b.hidden = view.tool !== 'eraser'; });
    widths.forEach((b, i) => { b.setAttribute('aria-pressed', step === i); b.hidden = view.tool === 'eraser'; });
    dashed.hidden = view.tool !== 'pen';
    dashed.setAttribute('aria-pressed', dash);
    extra.hidden = !view.tool || view.tool === 'hand';
    undo.disabled = !book().undo.length;
    redo.disabled = !book().redo.length;
    live.classList.toggle('r-drawing', drawing() || view.tool === 'eraser');
    view.noteLayer.classList.toggle('r-edit', view.tool === 'text' || view.tool === 'memo');
  }
  view.toolListeners.push(() => { finishNote(); cancel(); clear.reset(); wheel.root.hidden = true; paint(); });
  view.listeners.push(() => { if (edit && edit.slide !== view.id) finishNote(); if (slide !== view.id) cancel(); clear.reset(); paint(); });

  // ----- 획 -----
  function cancel() {
    if (rubbed && Object.keys(rubbed).length) note(aim, Object.fromEntries(Object.keys(rubbed).map((k) => [k, null])), rubbed);
    rubbed = null; pointer = null; raw = [];
    view.wipe(ctx);
  }
  const radius = () => RUBS[reach] / Math.min(view.view.z, 1.5);
  // 지우는 동안 지우개 크기를 동그라미로 보여요.
  let ringed = null;
  const ring = (at) => {
    const r = radius(), pad = r + 4;
    if (ringed) ctx.clearRect(ringed[0] - pad, ringed[1] - pad, pad * 2, pad * 2);
    ringed = at;
    ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.beginPath(); ctx.arc(...at, r, 0, 7);
    ctx.fillStyle = 'rgba(139, 149, 168, .3)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#5b6476'; ctx.stroke();
  };
  const rub = (from, to) => {
    const gone = {}, r = radius();
    for (const [id, s] of view.strokes(slide)) {
      if (!db.own(id, s.data)) continue;
      const near = r + s.width / 2, p = s.points;
      if (p.some((q, i) => segDist(q, from, to) < near || (i > 0 && segDist(to, p[i - 1], q) < near))) gone[id] = s.data;
    }
    for (const n of view.noteLayer.children) {
      const x = n.offsetLeft, y = n.offsetTop, d = view.texts(slide).get(n.dataset.note);
      if (!d || !db.own(n.dataset.note, d)) continue;
      if (Math.hypot(to[0] - clamp(to[0], x, x + n.offsetWidth), to[1] - clamp(to[1], y, y + n.offsetHeight)) < r) gone[n.dataset.note] = d;
    }
    const keys = Object.keys(gone);
    if (!keys.length) return;
    Object.assign(rubbed, gone);
    db.write(Object.fromEntries(keys.map((k) => [k, null])));
  };
  live.addEventListener('pointerdown', (e) => {
    if (pointer !== null || e.button > 0) return;
    const goal = db.goal();
    if (!goal) return;
    e.preventDefault();
    aim = page(); live.goal = goal;
    pointer = e.pointerId;
    live.setPointerCapture(pointer);
    slide = view.id;
    raw = [view.spot(e)];
    if (!wheel.root.hidden) { wheel.root.hidden = true; paint(); }
    view.aim(ctx);
    if (view.tool === 'eraser') { rubbed = {}; ringed = null; rub(raw[0], raw[0]); ring(raw[0]); return; }
    pencil(ctx, style());
    ctx.setLineDash([]);
    if (view.tool === 'marker') return;
    ctx.beginPath(); ctx.arc(...raw[0], WIDTHS[step] / 2, 0, 7); ctx.fill();
  });
  live.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    const more = e.getCoalescedEvents?.() ?? [];
    const points = (more.length ? more : [e]).map((p) => view.spot(p));
    let last = raw[raw.length - 1];
    if (view.tool === 'eraser') {
      for (const p of points) { rub(last, p); last = p; }
      raw = [last]; ring(last);
      return;
    }
    const from = raw.length - 1;
    for (const p of points) if (p[0] !== last[0] || p[1] !== last[1]) { raw.push(p); last = p; }
    // 형광펜·점선은 이어 그리면 겹친 자리가 진해지거나 점이 어긋나서, 획 전체를 다시 그려요.
    // 화면이 바뀔 때마다 한 번만, 획이 지나간 네모만 지우고 그려서 느린 기기에서도 가벼워요.
    if (view.tool === 'marker' || dash) { again ||= requestAnimationFrame(drawWhole); return; }
    ctx.beginPath();
    ctx.moveTo(...raw[from]);
    for (let i = from + 1; i < raw.length; i++) ctx.lineTo(...raw[i]);
    ctx.stroke();
  });
  let again = 0;
  function drawWhole() {
    again = 0;
    if (pointer === null || !raw.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of raw) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const look = style(), pad = look.width;
    ctx.clearRect(x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad);
    pencil(ctx, look);
    ctx.beginPath();
    ctx.moveTo(...raw[0]);
    for (let i = 1; i < raw.length; i++) ctx.lineTo(...raw[i]);
    ctx.stroke();
  }
  live.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer) return;
    if (drawing()) {
      const { strokes, by } = live.goal, id = `${strokes}/${db.key()}`;
      act(aim, { [id]: { pts: encode(simplify(raw)), ...style(), ...(by && { by }) } }, { [id]: null });
    }
    cancel();
  });
  // 두 번째 손가락이 닿으면 그리던 획은 버리고, 지우던 것은 되살려요.
  live.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== pointer) return;
    if (rubbed && Object.keys(rubbed).length) db.write(rubbed);
    rubbed = null;
    cancel();
  });

  // ----- 글상자와 메모: 빈 곳을 누르면 새로, 있는 글을 누르면 고치기, 끌면 옮기기 -----
  let edit = null, drag = null, closing = false;
  const read = (n) => n.innerText.replace(/\n$/, '').slice(0, 500);
  function finishNote() {
    if (!edit) return;
    const { node, id, slide: where, page: book, before, data, sent } = edit;
    clearTimeout(edit.timer);
    edit = null;
    const text = read(node);
    node.contentEditable = 'false';
    node.remove();
    const after = text.trim() ? { ...data, text } : null;
    view.note(where, id, after);
    if (JSON.stringify(after) !== JSON.stringify(before)) act(book, { [id]: after }, { [id]: before });
    else if (sent) db.write({ [id]: after }); // 쓰는 동안 보낸 글을 원래대로
  }
  const openNote = (id, data, before) => {
    finishNote();
    [...view.noteLayer.children].find((n) => n.dataset.note === id)?.remove();
    const node = view.noteNode(id, data);
    // 줄바꿈이 어디서나 같게 글자만 받아요.
    try { node.contentEditable = 'plaintext-only'; } catch { node.contentEditable = 'true'; }
    node.spellcheck = false;
    edit = { node, id, slide: view.id, page: page(), data, before, timer: 0 };
    view.noteLayer.append(node);
    node.focus();
    getSelection().selectAllChildren(node); getSelection().collapseToEnd();
    node.addEventListener('blur', () => { if (edit?.node === node) finishNote(); });
    node.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
    // 쓰는 동안에도 학생에게 조금씩 보여요.
    node.addEventListener('input', () => {
      const mine = edit;
      if (!mine || mine.timer) return;
      mine.timer = setTimeout(() => { mine.timer = 0; const text = read(node); if (edit === mine && text.trim()) { mine.sent = true; db.write({ [id]: { ...data, text } }); } }, 600);
    });
  };
  const layer = view.noteLayer;
  layer.addEventListener('pointerdown', (e) => {
    closing = !!edit;
    const n = e.target.closest('.r-note');
    if (!n || n.isContentEditable || e.button > 0 || !db.own(n.dataset.note, view.texts().get(n.dataset.note) || {})) return;
    const [x, y] = view.spot(e);
    drag = { n, id: n.dataset.note, x, y, data: view.texts().get(n.dataset.note), moved: false };
    layer.setPointerCapture(e.pointerId);
  });
  layer.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [x, y] = view.spot(e), dx = x - drag.x, dy = y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) * view.scale < 6) return;
    drag.moved = true;
    drag.to = { x: clamp(drag.data.x + dx, -W / 2, W * 1.5 - 40), y: clamp(drag.data.y + dy, 0, H - 40) };
    drag.n.style.left = `${drag.to.x}px`; drag.n.style.top = `${drag.to.y}px`;
  });
  layer.addEventListener('pointercancel', () => { if (drag) { view.note(view.id, drag.id, drag.data); drag = null; } });
  layer.addEventListener('click', (e) => {
    const d = drag;
    drag = null;
    if (d?.moved) { act(page(), { [d.id]: { ...d.data, ...d.to } }, { [d.id]: d.data }); return; }
    if (d) { if (d.data) openNote(d.id, d.data, d.data); return; }
    if (e.target.closest('.r-note')) return;
    if (edit || closing) { finishNote(); return; } // 쓰던 글을 끝내는 누르기
    const [x, y] = view.spot(e), memo = view.tool === 'memo', goal = db.goal();
    if (!goal) return;
    openNote(`${goal.texts}/${db.key()}`, { x: Math.min(x, W * 1.5 - 40), y: Math.min(y, H - 40), text: '', by: goal.by || 't', size: memo ? NOTE_SIZES[step] * 0.75 : NOTE_SIZES[step], color: color(), ...(memo && { memo: true }) }, null);
  });

  addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || typing(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoIt(); }
    if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redoIt(); }
  });
  view.onfit();
  // 쓸 수 없는 화면에서는 펜 단추를 모두 숨겨요.
  let able = null, place = '';
  const refresh = () => {
    const goal = db.goal(), on = !!goal;
    if (goal?.strokes !== place) { place = goal?.strokes; if (view.tool && view.tool !== 'hand' && !on) view.pick(null); }
    if (on !== able) { able = on; for (const n of parts) n.hidden = !on; }
    paint();
  };
  refresh();
  return { refresh, close: () => finishNote() };
}

// ---------- 과목 첫 화면 ----------
// 맨 아래 한 줄: 만든 사람과, 무엇이 어디에 저장되는지
export const footer = () => el('footer', { class: 'r-foot' }, el('b', {}, '만든 사람 과하개쌤 · Instagram @too.much.science'),
  el('span', {}, '학번과 활동지 글은 구글 Firebase에 저장하고, 이름은 저장하지 않아요. 글꼴은 구글 글꼴, 영상은 유튜브를 써요.'));

// say: 첫 화면에 보여 줄 안내(수업 코드가 안 맞았을 때 등)
async function home(box, say = '') {
  const base = new URL('.', location.href);
  const [course, acc, shelf] = await Promise.all([loadCourse(base), import('./account.js'), import('./material.js')]);
  const hash = location.hash.slice(1), qr = CODE_HASH.exec(hash)?.[1] || '', why = qr ? '' : hash; // qr: TV QR에 들어 있던 수업 코드
  if (hash) history.replaceState(null, '', location.pathname);
  const top = (...kids) => el('header', { class: 'r-top' }, el('div', { class: 'r-brand' }, el('span', { html: LOGO }), el('h1', {}, course.title.replace(/^HI-Science\s*·\s*/, ''))), el('div', { class: 'r-me' }, ...kids));
  const toClass = (session) => { location.href = lessonUrl(base, session.lesson, '?live=student'); };
  // 코드를 알고 있으면 바로 수업으로. 코드가 안 맞으면 로그인은 그대로 두고 첫 화면에서 알려 줘요.
  const enterClass = async (who, code) => {
    try { toClass(await acc.joinClass(course, who, code)); } catch (e) {
      if (!(e instanceof acc.Refused)) throw e;
      await home(box, e.message);
    }
  };
  const student = acc.me(course), teacher = !student && await acc.isTeacher(course);
  if (!student && !teacher) {
    box.replaceChildren(top(), acc.loginCard(course, async ({ who, code }) => { if (code) await enterClass(who, code); else await home(box); }, why, qr), footer());
    return;
  }

  // 과목마다 탭이 하나예요. 과목이 하나뿐인 사이트에서는 '수업 자료' 탭 하나예요.
  const books = booksOf(course), lists = books.map((_, i) => el('div', { role: 'tabpanel', hidden: i > 0 }));
  let opened = {}; // 이 반 수업에서 연 자료. 학생은 여기 있는 것만 열 수 있어요
  const fillList = (known) => books.forEach((book, at) => {
    let n = 0;
    lists[at].replaceChildren(...course.units.filter((u) => (u.book || '') === book).map((u) => {
      const can = (l) => l.ready && (l.fixed || !student || !!opened[l.id]);
      const rows = el('ol', {}, ...u.lessons.map((l) => {
        const game = l.kind === 'escape', shut = l.ready && !can(l), cells = [el('span', {}, game ? '★' : String(++n)), el('strong', {}, l.title), el('em', {}, shut ? (known ? '수업 뒤에 열려요' : '…') : l.ready ? (game ? '방탈출' : `${l.pages}쪽`) : known ? '준비 중' : '…')];
        return el('li', {}, l.ready && !shut ? el('a', { class: 'r-row', href: lessonUrl(base, l.id) }, ...cells) : el('div', { class: 'r-row' }, ...cells));
      }));
      // 열 수 있는 것이 하나도 없는 단원은 접어 둬요. 이름을 누르면 펼쳐져요.
      if (known && !u.lessons.some(can)) return el('details', { class: 'r-unit r-shut' }, el('summary', {}, el('h2', {}, u.title), el('small', {}, student ? '아직 열린 자료가 없어요' : '아직 올린 자료가 없어요')), rows);
      return el('section', { class: 'r-unit' }, el('h2', {}, u.title), rows);
    }));
  });
  const newest = () => allLessons(course).filter((l) => l.ready && opened[l.id]).sort((a, b) => opened[b.id] - opened[a.id])[0]; // 우리 반이 가장 최근에 수업한 차시
  const stockUp = async (fb) => {
    if (student) opened = (await fb.db.get(fb.at(`${course.id}/classes/${student.cls}/opened`))).val() || {};
    shelf.markReady(course, await shelf.readShelf(fb, course));
    fillList(true);
    if (!chosen) show(lists[Math.max(0, books.indexOf(newest()?.book))]); // 요즘 배우는 과목의 탭을 먼저 열어 둬요
  };
  fillList(false);
  const soon = el('div', { class: 'r-empty', role: 'tabpanel', hidden: true }, '문제풀이는 준비 중이에요.');
  const pocket = el('div', { role: 'tabpanel', hidden: true });
  const names = [...books.map((book, i) => [book || '수업 자료', lists[i]]), ...(student ? [['나의 통통 과학 주머니', pocket]] : []), ['문제풀이(준비 중)', soon]];
  let chosen = false; // 탭을 직접 눌렀으면 저절로 바꾸지 않아요
  const show = (panel) => names.forEach(([, p], i) => { p.hidden = p !== panel; tabs[i].setAttribute('aria-selected', String(p === panel)); });
  const pick = (panel) => { chosen = true; show(panel); if (panel === pocket) fill(); };
  const tabs = names.map(([name, panel], i) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(i === 0), onclick: () => pick(panel) }, name));
  if (teacher) {
    const desk = new URL(`teacher.html?course=${base.pathname.split('/').filter(Boolean).pop()}`, import.meta.url).href;
    box.replaceChildren(top(el('span', {}, '교사로 보는 중'), el('a', { class: 'r-btn', href: desk }, '조작판으로')), el('div', { class: 'r-tabs', role: 'tablist' }, ...tabs), ...lists, soon, footer());
    await stockUp(await connect('teacher'));
    return;
  }
  const note = el('p', { class: 'r-msg', role: 'alert' }, say);
  const guarding = acc.guard(course, { leave: (w) => { location.hash = w; location.reload(); }, warn: (text) => { note.textContent = text; } });
  const stocked = guarding.then((G) => G && stockUp(G.fb)).catch((e) => console.warn(e));
  const fill = async () => {
    pocket.replaceChildren(el('p', { class: 'r-empty' }, '주머니를 여는 중이에요…'));
    try {
      const G = await guarding;
      await stocked;
      if (G) pocket.replaceChildren(...await (await import('./sheets.js')).pocketList(course, base, G, opened));
    } catch (e) { console.error(e); pocket.replaceChildren(el('p', { class: 'r-empty' }, '주머니를 열지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.')); }
  };
  const dialog = el('dialog', { class: 'r-join' }, acc.codeForm(course, student, toClass, { close: () => dialog.close() }));
  const into = el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => { dialog.showModal(); dialog.querySelector('input').focus(); } }, '수업 들어가기');
  const now = el('section', { class: 'r-now', hidden: true });
  box.replaceChildren(
    top(el('span', {}, `1학년 ${student.cls}반 ${student.num}번`),
      el('button', { class: 'r-btn', type: 'button', onclick: async (e) => { e.currentTarget.disabled = true; (await guarding)?.logout(); } }, '로그아웃'), into),
    note, now, el('div', { class: 'r-tabs', role: 'tablist' }, ...tabs), ...lists, pocket, soon, dialog, footer());
  if (qr) { await enterClass(student, qr); return; }
  if (why === 'pocket') pick(pocket);
  guarding.then((G) => G && whatNow(G)).catch((e) => { console.error(e); note.textContent = '연결하지 못했어요. 인터넷을 확인하고 새로 고침해 주세요.'; });

  // ----- 지금 할 일: 우리 반 수업 중이면 코드 칸을, 아니면 아직 안 쓴 활동지와 지난 시간 자료를 맨 위에 보여 줘요 -----
  function whatNow({ fb, who }) {
    const room = `${course.id}/classes/${who.cls}`, spot = fb.at(`${room}/session`);
    let stop = null, timer = 0, state = '';
    const put = (name, ...kids) => { state = name; now.replaceChildren(...kids); now.className = `r-now r-now-${name}`; now.hidden = !kids.length; into.hidden = name === 'class'; };
    // 코드를 넣기 전에는 수업 중인 session을 읽을 수 없게 규칙이 막아요. 그래서 '못 읽음'이 곧 '수업 중'이에요.
    const inClass = () => {
      if (dialog.open) { if (state !== 'wait') { state = 'wait'; dialog.addEventListener('close', () => { state = ''; inClass(); }, { once: true }); } } // 코드 창에 쓰는 중이면 그대로 둬요
      else if (state !== 'class') {
        put('class', acc.codeForm(course, student, toClass, { title: '지금 우리 반 수업 중이에요', hint: 'TV에 보이는 수업 코드 4자리를 넣어 주세요.', ok: '수업에 들어가기' }));
        now.querySelector('input').focus({ preventScroll: true });
      }
      clearTimeout(timer);
      timer = setTimeout(async () => { try { await fb.db.get(spot); listen(); } catch { inClass(); } }, 20e3); // 수업이 끝났는지 가끔 봐요
    };
    const calm = async () => {
      if (state === 'todo') return;
      put('todo');
      if (why === 'join') note.textContent = '지금은 우리 반 수업이 없어요. 수업이 시작되면 여기에 코드 칸이 나와요.';
      await stocked;
      const rows = await (await import('./sheets.js')).pocketData(course, { fb, who }, opened, 3), todo = [];
      if (state !== 'todo') return;
      for (const l of rows) {
        const left = l.rows.filter((r) => r.open && r.total && !r.wrote);
        if (left.length) todo.push(el('a', { class: 'r-row', href: `${lessonUrl(base, l.id)}#${left[0].id}` }, el('span', {}, '✎'), el('strong', {}, `아직 안 쓴 활동지 ${left.length}장`, el('small', {}, `${bookTitle(l)}${l.until ? ` · ${l.until}까지` : ''}`)), el('em', { class: 'on' }, '쓰러 가기')));
      }
      const last = newest();
      if (last) todo.push(el('a', { class: 'r-row', href: lessonUrl(base, last.id) }, el('span', {}, '↺'), el('strong', {}, last.title, el('small', {}, `${last.book ? `${last.book} · ` : ''}지난 시간에 한 것`)), el('em', { class: 'on' }, '다시 보기')));
      if (todo.length) put('todo', el('h2', {}, '지금 할 일'), ...todo);
    };
    function listen() {
      stop?.();
      stop = fb.db.onValue(spot, (s) => {
        const v = s.val();
        // 읽힌다면 이 기기가 이미 코드를 넣고 들어갔던 수업이에요. 코드 없이 다시 들어가요.
        if (v?.live) put('class', el('div', { class: 'r-form' }, el('h2', {}, '지금 우리 반 수업 중이에요'), el('div', { class: 'r-actions' }, el('button', { class: 'r-btn r-primary', type: 'button', onclick: (e) => { e.currentTarget.disabled = true; enterClass(student, v.code).catch((x) => { console.error(x); note.textContent = '연결하지 못했어요. 인터넷을 확인하고 새로 고침해 주세요.'; }); } }, '수업으로 돌아가기'))));
        else calm().catch((e) => console.warn(e));
      }, () => { stop = null; inClass(); });
    }
    listen();
  }
}

// ---------- 시작 ----------
const loadTitle = () => document.head.append(el('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Jua&display=swap' }));
const loadFont = () => document.head.append(el('link', { rel: 'stylesheet', href: new URL('fonts/pretendard.css', import.meta.url).href }));
// 빈 껍데기 쪽: 로그인을 확인하고, 데이터베이스에서 자료를 받아 이 문서에 심은 다음 차시나 방탈출을 열어요.
async function shell() {
  const base = new URL('..', location.href), params = new URLSearchParams(location.search), id = location.pathname.split('/').pop().replace(/\.html$/, '');
  let lid = null;
  const cover = (...kids) => { lid?.remove(); lid = kids.length ? el('div', { class: 'r-cover r-first' }, ...kids.filter(Boolean)) : null; if (lid) document.body.append(lid); };
  const homeLink = () => el('a', { class: 'r-btn', href: base.href }, '첫 화면으로');
  document.body.replaceChildren();
  cover('자료를 여는 중이에요…');
  loadFont(); loadTitle();
  try {
    const live = params.get('live'), course = await loadCourse(base), ctx = { base, params, course, lesson: id };
    const [store, acc] = await Promise.all([import('./material.js'), import('./account.js')]);
    let role = 'teacher';
    if (live === 'student') { if (!acc.me(course)?.code) { location.replace(`${base.href}#join`); return; } role = 'student'; } else if (!live) role = await gate(ctx, cover);
    cover('자료를 받는 중이에요…');
    const fb = await connect(role);
    if (role === 'teacher' && !fb.au.currentUser) { cover('교사 조작판에서 로그인하고 열어 주세요.', el('a', { class: 'r-btn r-primary', href: new URL('teacher.html', import.meta.url).href }, '교사 조작판 열기')); return; }
    let html;
    try { html = await store.readMaterial(fb, course, id); } catch (e) {
      if (role !== 'student' || !/permission.denied/i.test(`${e.code} ${e.message}`)) throw e;
      // 로그인이 풀렸으면 첫 화면으로 가고, 아니면 아직 수업에서 열지 않은 자료예요.
      if (await acc.guard(course, { leave: goHome(base) })) cover('아직 수업에서 열지 않은 자료예요.', el('small', {}, '우리 반이 수업한 뒤에 볼 수 있어요.'), homeLink());
      return;
    }
    if (!html) { cover(`${lessonInfo(ctx).title || '이'} 자료는 아직 준비 중이에요.`, homeLink()); return; }
    const loud = role === 'teacher' && !params.has('panel') && !params.has('card') && !/^(watch|grid)$/.test(live), hash = location.hash;
    await store.plant(html, { quiet: !loud });
    if (location.hash !== hash) history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
    document.body.append(lid);
    if (window._escape) await (await import('./escape.js')).escapeRoom(ctx); else await lesson(ctx);
    cover();
  } catch (e) {
    console.error(e);
    cover('화면을 열지 못했어요. 인터넷을 확인해 주세요.', el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => location.reload() }, '다시 열기'), homeLink());
  }
}

async function lesson(given) {
  const view = new Viewer();
  const base = new URL('..', location.href);
  const params = new URLSearchParams(location.search);
  const id = location.pathname.split('/').pop().replace(/\.html$/, '');
  // 작은 화면(따라 보기, 모아 보기)에서는 자료의 유튜브를 틀지 않아요.
  if (/^(watch|grid)$/.test(params.get('live'))) addEventListener('click', (e) => { if (e.target.closest?.('a.yt')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  // 복습 모드는 차시 목록을 기다리지 않고 첫 장부터 보여 줘요.
  if (!given && !params.has('live') && !params.has('card')) {
    view.show(decodeURIComponent(location.hash.slice(1)));
    if (!Object.keys(sessionStorage).some((k) => /^resonance\..+\.me$/.test(k))) view.cover('로그인 화면을 여는 중이에요…');
  }
  try {
    const ctx = given || { base, params, course: await loadCourse(base), lesson: id };
    const teacherView = { watch: 'watch', grid: 'grid' }[params.get('live')]; // 조작판이 여는 작은 화면
    if (teacherView) await (await import('./work.js'))[teacherView](view, ctx, { fb: await connect('teacher'), roomOf });
    else if (params.has('card')) watchTubes(view), navBar(view, (step) => { const to = view.ahead(step); if (to) view.show(to.id, to.step, to.same ? view.open : ''); }), view.show(0), view.changed();
    else await ({ student, tv: presenter }[params.get('live')] ?? review)(view, ctx);
  } catch (e) {
    console.error(e);
    view.cover('화면을 열지 못했어요. 인터넷을 확인해 주세요.', el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => location.reload() }, '다시 열기'));
  }
  // 느린 기기에서 첫 화면이 늦어지지 않게, 첫 장을 그린 다음에 글꼴을 받아요.
  if (!given) requestAnimationFrame(() => setTimeout(loadFont));
}

if (document.querySelector('section.slide')) lesson();
else if (document.querySelector('[data-resonance="lesson"]')) shell();
else {
  const box = document.querySelector('[data-resonance="course"]');
  if (box) home(box).catch((e) => { console.error(e); box.textContent = '차시 목록을 불러오지 못했어요. 새로 고침해 주세요.'; });
}

// 제목 글꼴은 첫 화면, 조작판, 올린 자료에서 받아요.
if (document.body?.classList.contains('r-page')) { loadFont(); loadTitle(); }
