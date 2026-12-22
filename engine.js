// 공명 엔진 v1 (0·1단계): 슬라이드 보기, 넘기기, 반별 필기, 화면 동기화
// 차시 파일과 과목 첫 화면이 이 파일 하나만 불러 써요. Firebase는 필요할 때만 내려받아요.

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const W = 1600, H = 900;
const NUMS = 30;
const PENS = {
  light: ['#14213a', '#d92d20', '#1f4fd8', '#087443'],
  dark: ['#ffffff', '#ffd84d', '#7cc4ff', '#ff9db0'],
};
const WIDTHS = [4, 8, 16];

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

export const LOGO = '<svg viewBox="0 0 52 34" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M3 17c5-18 10-18 15.3 0s10.2 18 15.3 0 10.2-18 15.3 0"/><path d="M3 17c5-8 10-8 15.3 0s10.2 8 15.3 0 10.2-8 15.3 0" opacity=".4"/></svg>';
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  prev: icon('<path d="M15 5l-7 7 7 7"/>'),
  next: icon('<path d="M9 5l7 7-7 7"/>'),
  home: icon('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'),
  pen: icon('<path d="M4 20l1-5L16 4l4 4L9 19z"/>'),
  eraser: icon('<path d="M8 20l-5-5L14 4l6 6-10 10zM8 20h12M9 9l6 6"/>'),
};

const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장이 막힌 브라우저 */ } },
};

export async function loadCourse(base) {
  const res = await fetch(new URL('course.json', base));
  if (!res.ok) throw new Error('course.json을 읽지 못했어요');
  return res.json();
}
export const allLessons = (course) => course.units.flatMap((u) => u.lessons);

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

function pencil(ctx, color, width) {
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
}
function drawStroke(ctx, { points: p, color, width }) {
  if (!p.length) return;
  pencil(ctx, color, width);
  ctx.beginPath();
  if (p.length === 1) { ctx.arc(p[0][0], p[0][1], width / 2, 0, 7); ctx.fill(); return; }
  ctx.moveTo(...p[0]);
  for (let i = 1; i < p.length - 1; i++) {
    ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  }
  ctx.lineTo(...p[p.length - 1]);
  ctx.stroke();
}

// ---------- 슬라이드 보기 ----------
class Viewer {
  constructor() {
    this.slides = [...document.querySelectorAll('section.slide')];
    this.index = -1;
    this.ink = new Map(); // 슬라이드 id → Map(획 id → 획)
    this.listeners = [];
    this.stage = el('div', { class: 'r-stage' });
    this.canvas = el('canvas', { class: 'r-ink' });
    this.ctx = this.canvas.getContext('2d');
    this.root = el('div', { class: 'r-view' }, this.stage);
    this.stage.append(...this.slides, this.canvas);
    document.body.append(this.root);
    document.documentElement.classList.add('r-lesson');
    this.fit();
    new ResizeObserver(() => this.fit()).observe(this.root);
  }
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
  fit() {
    const w = this.root.clientWidth, h = this.root.clientHeight;
    if (!w || !h) return;
    const s = Math.min(w / W, h / H);
    this.scale = s;
    this.stage.style.transform = `translate(${(w - W * s) / 2}px, ${(h - H * s) / 2}px) scale(${s})`;
    this.root.style.setProperty('--r-s', s);
    // 필기 그림판은 화면에 보이는 크기만큼만 만들어요(저사양 기기 메모리 절약).
    this.res = Math.min(s * Math.min(devicePixelRatio || 1, 2), 1.5);
    this.size(this.canvas, this.ctx);
    this.redraw();
    this.onfit?.();
  }
  size(canvas, ctx) {
    canvas.width = Math.round(W * this.res);
    canvas.height = Math.round(H * this.res);
    ctx.setTransform(this.res, 0, 0, this.res, 0, 0);
  }
  redraw() {
    this.ctx.clearRect(0, 0, W, H);
    if (this.id) for (const s of this.strokes().values()) drawStroke(this.ctx, s);
  }
  add(slide, id, data) {
    const stroke = { points: decode(data.pts), color: data.color, width: data.width };
    this.strokes(slide).set(id, stroke);
    if (slide === this.id) drawStroke(this.ctx, stroke);
  }
  drop(slide, id) {
    if (this.strokes(slide).delete(id) && slide === this.id) this.redraw();
  }
  show(where) {
    let i = typeof where === 'number' ? where : this.slides.findIndex((s) => s.dataset.id === where);
    if (i < 0 || i >= this.slides.length) i = 0;
    if (i === this.index) return;
    const old = this.slide;
    if (old) { old.classList.remove('r-on'); old._anim?.leave?.(); old.dispatchEvent(new CustomEvent('slide:leave')); }
    this.index = i;
    this.slide.classList.add('r-on');
    this.redraw();
    this.slide._anim?.enter?.();
    this.slide.dispatchEvent(new CustomEvent('slide:enter'));
    for (const fn of this.listeners) fn();
  }
  toast(text, ms = 4000) {
    this.note?.remove();
    clearTimeout(this.noteTimer);
    if (!text) return;
    this.note = el('div', { class: 'r-toast', role: 'status' }, text);
    this.root.append(this.note);
    if (ms) this.noteTimer = setTimeout(() => this.note.remove(), ms);
  }
  cover(...kids) {
    this.lid?.remove();
    this.lid = kids.length ? el('div', { class: 'r-cover' }, ...kids) : null;
    if (this.lid) this.root.append(this.lid);
  }
}

function navBar(view, go, first = []) {
  const prev = el('button', { type: 'button', 'aria-label': '이전 슬라이드', html: ICON.prev, onclick: () => go(-1) });
  const next = el('button', { type: 'button', 'aria-label': '다음 슬라이드', html: ICON.next, onclick: () => go(1) });
  const count = el('span', { class: 'r-count' });
  const bar = el('nav', { class: 'r-bar', 'aria-label': '슬라이드 도구' }, ...first, prev, count, next);
  view.listeners.push(() => {
    count.textContent = `${view.index + 1} / ${view.slides.length}`;
    prev.disabled = view.index === 0;
    next.disabled = view.index === view.slides.length - 1;
  });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const step = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (step) { e.preventDefault(); go(step); }
  });
  view.root.append(bar);
  return bar;
}

const fullButton = () => (document.documentElement.requestFullscreen
  ? el('button', { class: 'r-full', type: 'button', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) }, '전체 화면')
  : null);

const lessonUrl = (base, id, query = '') => new URL(`lessons/${id}.html${query}`, base).href;

// ---------- 복습 모드 ----------
async function review(view, ctx) {
  const move = (step) => {
    const i = view.index + step;
    if (i >= 0 && i < view.slides.length) view.show(i);
  };
  const bar = navBar(view, move, [
    el('a', { href: ctx.base.href, 'aria-label': '차시 목록', html: ICON.home }),
    el('span', { class: 'r-sep' }),
  ]);
  view.listeners.push(() => history.replaceState(null, '', `#${view.id}`));
  view.show(decodeURIComponent(location.hash.slice(1)));

  const me = store.get(ctx.meKey);
  if (!me) return;
  let shown = false, loaded = false;
  const toggle = el('button', { type: 'button', 'aria-pressed': 'false' }, '우리 반 필기');
  const flip = async () => {
    toggle.disabled = true;
    try {
      if (!loaded) {
        const fb = await connect('student');
        const snap = await fb.db.get(fb.at(`${ctx.course.id}/classes/${me.cls}/ink/${ctx.lesson}`));
        snap.forEach((slide) => { slide.child('teacher').forEach((s) => { view.add(slide.key, s.key, s.val()); }); });
        loaded = true;
      }
      shown = !shown;
      view.canvas.hidden = !shown;
      toggle.setAttribute('aria-pressed', shown);
    } catch {
      view.toast('우리 반 필기를 불러오지 못했어요. 수업에 들어왔던 기기에서만 볼 수 있어요.');
    }
    toggle.disabled = false;
  };
  toggle.addEventListener('click', flip);
  bar.append(el('span', { class: 'r-sep' }), toggle);
  if (ctx.params.has('ink')) flip();
}

// ---------- 움직이는 자료 맞추기 ----------
// 교사가 조작할 때만 상태를 한 번 보내고, 재생은 각 기기가 스스로 해요. t는 초 단위 시점이에요.
function animSync(view, fb, write) {
  const me = Math.random().toString(36).slice(2, 10);
  let n = 0, got = '', offset = 0;
  fb.db.onValue(fb.at('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  const send = () => {
    const state = view.slide?._anim?.getState?.();
    if (state) write({ slide: view.id, by: me, n: ++n, at: fb.db.serverTimestamp(), state: JSON.parse(JSON.stringify(state)) });
  };
  const apply = (s, change = (x) => x) => {
    const key = s && `${s.by}:${s.n}`;
    if (!s || s.slide !== view.id || s.by === me || key === got) return;
    got = key;
    const state = { ...s.state };
    if (state.playing && typeof state.t === 'number') state.t += Math.max(0, Date.now() + offset - s.at) / 1000;
    view.slide._anim?.setState?.(change(state));
  };
  return { send, apply };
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
function follow(view, ctx, fb, cls, { onSession, onShown, onDenied }) {
  const at = (p) => fb.at(`${ctx.course.id}/classes/${cls}/${p}`);
  const watched = new Set();
  // 한 번 본 슬라이드의 필기는 계속 이어 받아서, 다시 넘겨도 바로 보여요.
  const watchInk = () => {
    const slide = view.id;
    if (watched.has(slide)) return;
    watched.add(slide);
    const ref = at(`ink/${ctx.lesson}/${slide}/teacher`);
    fb.db.onChildAdded(ref, (s) => view.add(slide, s.key, s.val()), () => watched.delete(slide));
    fb.db.onChildRemoved(ref, (s) => view.drop(slide, s.key));
  };
  let offline, lost = false;
  fb.db.onValue(fb.at('.info/connected'), (s) => {
    clearTimeout(offline);
    if (!s.val()) offline = setTimeout(() => { lost = true; view.toast('연결이 끊겼어요. 다시 잇는 중이에요…', 0); }, 3000);
    else if (lost) { lost = false; view.toast(''); }
  });
  fb.db.onValue(at('session'), (snap) => {
    const s = snap.val();
    if (onSession(s) === false) return;
    if (s.lesson !== ctx.lesson) { location.replace(lessonUrl(ctx.base, s.lesson, location.search)); return; }
    view.show(s.slide);
    onShown(s);
    watchInk();
  }, onDenied);
  return at;
}

// ---------- 학생 수업 화면 ----------
async function student(view, ctx) {
  const me = store.get(ctx.meKey);
  const leave = () => location.replace(lessonUrl(ctx.base, ctx.lesson, `?ink=1#${view.id || ''}`));
  if (!me) { location.replace(`${ctx.base.href}#join`); return; }
  view.cover('수업 화면을 여는 중이에요…');
  const fb = await connect('student');
  const uid = fb.au.currentUser?.uid;
  if (!uid) { location.replace(`${ctx.base.href}#join`); return; }

  view.root.append(el('div', { class: 'r-chip' }, `${me.cls}반 ${me.num}번`));
  const full = fullButton();
  if (full) view.root.append(full);

  // 수업 중에는 움직이는 자료를 교사가 조작해요.
  for (const s of view.slides) if (s.dataset.type === 'anim') s.inert = true;
  const sync = animSync(view, fb), ease = easeHeavy(view);
  let told = false;
  const at = follow(view, ctx, fb, me.cls, {
    onSession(s) {
      if (!s?.live || s.code !== me.code) { leave(); return false; }
      view.cover();
      if (!told) { told = true; view.toast('수업 중에 다른 앱이나 탭으로 가면 선생님 화면에 빨간 표시가 켜져요.', 6000); }
    },
    onShown: (s) => sync.apply(s.anim, ease),
    onDenied: leave,
  });
  // 접속 상태: 끊기면 서버가 지우고, 다시 이어지면 다시 써요.
  // 화면을 벗어나면 그 시각(away)을 바로 적어요. 숨은 화면에서는 시계가 느려져서, 몇 초가 지났는지는 조작판이 세요.
  let away = false;
  const mark = () => fb.db.set(seat, { at: fb.db.serverTimestamp(), ...(away && { away: fb.db.serverTimestamp() }) });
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
  const seat = at(`presence/${me.num}/${uid}`);
  fb.db.onValue(fb.at('.info/connected'), async (s) => {
    if (!s.val()) return;
    try {
      await fb.db.onDisconnect(seat).remove();
      away = document.hidden || !document.hasFocus();
      await mark();
    } catch { /* 수업이 막 끝난 경우: 위의 session 처리에서 복습 모드로 넘어가요 */ }
  });
}

// ---------- 교사 발표 화면(TV) ----------
async function presenter(view, ctx) {
  const cls = ctx.params.get('class');
  // 조작판 안에 든 화면에는 돌아가는 버튼이 필요 없어요.
  const panelUrl = new URL(`teacher.html?course=${ctx.base.pathname.split('/').filter(Boolean).pop()}`, import.meta.url).href;
  const back = () => (ctx.params.has('panel') ? null : el('a', { class: 'r-btn', href: panelUrl }, '조작판으로 가기'));
  view.cover('수업 화면을 여는 중이에요…');
  const fb = await connect('teacher');
  if (!fb.au.currentUser || !/^\d+$/.test(cls || '')) {
    view.cover('교사 조작판에서 로그인하고 TV 화면을 열어 주세요.', el('a', { class: 'r-btn r-primary', href: panelUrl }, '교사 조작판 열기'));
    return;
  }
  const failed = () => view.toast('저장하지 못했어요. 교사 계정으로 로그인했는지 확인해 주세요.');
  let session = null;
  const root = `${ctx.course.id}/classes/${cls}`;

  const sync = animSync(view, fb, (state) => { if (session?.live) fb.db.set(fb.at(`${root}/session/anim`), state).catch(failed); });
  // 움직이는 자료를 누르거나 끌면, 자료가 바뀐 뒤의 상태를 보내요(끄는 동안은 0.15초에 한 번).
  let wait = 0;
  const touched = (e) => {
    if (wait || (e.type === 'pointermove' && !e.buttons) || !e.target.closest?.('section.slide')) return;
    wait = setTimeout(() => { wait = 0; sync.send(); }, e.type === 'click' ? 0 : 150);
  };
  for (const type of ['click', 'input', 'change', 'pointermove', 'pointerup']) view.stage.addEventListener(type, touched, true);

  let steered = null;
  const go = (step) => {
    const to = view.slides[view.index + step];
    if (!to || !session?.live) return;
    steered = to.dataset.id;
    fb.db.update(fb.at(root), {
      'session/slide': to.dataset.id,
      'session/showCode': null,
      'session/anim': null,
      [`progress/${ctx.lesson}`]: { lastSlide: to.dataset.id, date: new Date().toLocaleDateString('sv') },
    }).catch(failed);
  };
  const bar = navBar(view, go, ctx.params.has('panel') ? [] : [
    el('a', { href: panelUrl, 'aria-label': '조작판으로 가기', title: '조작판으로 가기', html: ICON.home }),
    el('span', { class: 'r-sep' }),
  ]);
  const chip = el('button', { class: 'r-chip', type: 'button', hidden: true, onclick: () => fb.db.set(fb.at(`${root}/session/showCode`), true).catch(failed) });
  view.root.append(chip);
  if (!ctx.params.has('panel')) { const full = fullButton(); if (full) view.root.append(full); }

  const at = follow(view, ctx, fb, cls, {
    onSession(s) {
      session = s;
      chip.hidden = !s?.live;
      if (!s?.live) {
        view.cover('수업이 끝났어요.', el('small', {}, '조작판에서 수업을 시작하면 이어서 열려요.'), back());
        return false;
      }
      chip.textContent = `${cls}반 · 코드 ${s.code}`;
      if (s.showCode) {
        view.cover(`${cls}반 수업 코드`, el('b', {}, s.code), el('small', {}, "'수업 들어가기'를 누르고 코드를 넣어 주세요"),
          el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => fb.db.set(fb.at(`${root}/session/showCode`), null).catch(failed) }, '수업 화면 보기'), back());
      } else view.cover();
    },
    onShown(s) {
      sync.apply(s.anim);
      if (steered === view.id) { steered = null; sync.send(); } // 넘긴 창이 자료의 첫 상태를 알려요
    },
    onDenied: () => view.cover('이 계정으로는 수업을 조작할 수 없어요.', el('small', {}, '교사 계정으로 다시 로그인해 주세요.'), back()),
  });
  penTools(view, bar, {
    save: (slide, stroke) => fb.db.set(fb.db.push(at(`ink/${ctx.lesson}/${slide}/teacher`)), stroke).catch(failed),
    erase: (slide, id) => fb.db.remove(at(`ink/${ctx.lesson}/${slide}/teacher/${id}`)).catch(failed),
    clear: (slide) => fb.db.remove(at(`ink/${ctx.lesson}/${slide}/teacher`)).catch(failed),
  });
}

// ---------- 펜 ----------
function penTools(view, bar, db) {
  const live = el('canvas', { class: 'r-live' });
  const ctx = live.getContext('2d', { desynchronized: true });
  view.stage.append(live);
  view.onfit = () => view.size(live, ctx);
  view.onfit();

  let tool = null, tone = 0, width = WIDTHS[1], pointer = null, points = [], raw = [], slide = null;
  const color = () => PENS[view.theme][tone];

  const pen = el('button', { type: 'button', 'aria-label': '펜', html: ICON.pen, onclick: () => pick(tool === 'pen' ? null : 'pen') });
  const eraser = el('button', { type: 'button', 'aria-label': '지우개', html: ICON.eraser, onclick: () => pick(tool === 'eraser' ? null : 'eraser') });
  const colors = PENS.light.map((_, i) => el('button', { class: 'r-color', type: 'button', 'aria-label': `펜 색 ${i + 1}`, onclick: () => { tone = i; pick('pen'); } }, el('span', { class: 'r-dot' })));
  const widths = WIDTHS.map((w, i) => el('button', { class: 'r-color r-width', type: 'button', 'aria-label': `굵기 ${['가늘게', '보통', '굵게'][i]}`, onclick: () => { width = w; pick('pen'); } },
    el('span', { style: `display:block;width:24px;height:${[2, 5, 10][i]}px;border-radius:5px;background:currentColor` })));
  let sure;
  const clear = el('button', { type: 'button', onclick: () => {
    if (sure) { reset(); db.clear(view.id); return; }
    clear.textContent = '정말 지울까요?';
    clear.classList.add('r-sure');
    sure = setTimeout(reset, 3000);
  } }, '전체 지우기');
  const reset = () => { clearTimeout(sure); sure = null; clear.textContent = '전체 지우기'; clear.classList.remove('r-sure'); };
  bar.append(el('span', { class: 'r-sep' }), pen, ...colors, ...widths, eraser, clear);

  function paint() {
    pen.setAttribute('aria-pressed', tool === 'pen');
    eraser.setAttribute('aria-pressed', tool === 'eraser');
    colors.forEach((b, i) => { b.firstChild.style.background = PENS[view.theme][i]; b.setAttribute('aria-pressed', tool === 'pen' && tone === i); });
    widths.forEach((b, i) => b.setAttribute('aria-pressed', tool === 'pen' && width === WIDTHS[i]));
    live.classList.toggle('r-drawing', !!tool);
  }
  function pick(next) { tool = next; paint(); }
  view.listeners.push(() => { cancel(); reset(); paint(); });

  const spot = (e) => {
    const box = view.stage.getBoundingClientRect();
    const fix = (v, max) => Math.max(0, Math.min(max, Math.round(v / view.scale)));
    return [fix(e.clientX - box.left, W), fix(e.clientY - box.top, H)];
  };
  const wipe = (from, to) => {
    for (const [id, s] of view.strokes(slide)) {
      const reach = 14 + s.width / 2, p = s.points;
      const hit = p.some((q, i) => segDist(q, from, to) < reach || (i > 0 && segDist(to, p[i - 1], q) < reach));
      if (hit) db.erase(slide, id);
    }
  };
  function cancel() { pointer = null; raw = []; points = []; ctx.clearRect(0, 0, W, H); }

  live.addEventListener('pointerdown', (e) => {
    if (!tool || pointer !== null || e.button > 0) return;
    e.preventDefault();
    pointer = e.pointerId;
    live.setPointerCapture(pointer);
    slide = view.id;
    raw = [spot(e)];
    if (tool === 'eraser') wipe(raw[0], raw[0]);
    else { pencil(ctx, color(), width); ctx.beginPath(); ctx.arc(...raw[0], width / 2, 0, 7); ctx.fill(); }
  });
  live.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    const more = e.getCoalescedEvents?.() ?? [];
    points = (more.length ? more : [e]).map(spot);
    let last = raw[raw.length - 1];
    if (tool === 'eraser') {
      for (const p of points) { wipe(last, p); last = p; }
      raw = [last];
      return;
    }
    ctx.beginPath();
    ctx.moveTo(...last);
    for (const p of points) if (p[0] !== last[0] || p[1] !== last[1]) { ctx.lineTo(...p); raw.push(p); last = p; }
    ctx.stroke();
  });
  live.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer) return;
    if (tool === 'pen') db.save(slide, { pts: encode(simplify(raw)), color: color(), width });
    cancel();
  });
  live.addEventListener('pointercancel', (e) => { if (e.pointerId === pointer) cancel(); });
  paint();
}

// ---------- 과목 첫 화면 ----------
async function home(box) {
  const base = new URL('.', location.href);
  const course = await loadCourse(base);
  let n = 0;
  const list = el('div', { role: 'tabpanel' }, ...course.units.map((u) => el('section', { class: 'r-unit' },
    el('h2', {}, u.title),
    el('ol', {}, ...u.lessons.map((l) => {
      const cells = [el('span', {}, String(++n)), el('strong', {}, l.title), el('em', {}, l.ready ? `${l.pages}쪽` : '준비 중')];
      return el('li', {}, l.ready ? el('a', { class: 'r-row', href: lessonUrl(base, l.id) }, ...cells) : el('div', { class: 'r-row' }, ...cells));
    })))));
  const soon = el('div', { class: 'r-empty', role: 'tabpanel', hidden: true }, '문제풀이는 준비 중이에요.');
  const tabs = [['수업 자료', list], ['문제풀이(준비 중)', soon]].map(([name, panel], i) => el('button', {
    type: 'button', role: 'tab', 'aria-selected': String(i === 0),
    onclick: () => {
      list.hidden = panel !== list; soon.hidden = panel !== soon;
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t === tabs[i])));
    },
  }, name));
  const dialog = joinDialog(course, base);
  const enter = el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => dialog.open_() }, '수업 들어가기');
  box.replaceChildren(
    el('header', { class: 'r-top' }, el('div', { class: 'r-brand' }, el('span', { html: LOGO }), el('h1', {}, course.title)), enter),
    el('div', { class: 'r-tabs', role: 'tablist' }, ...tabs), list, soon, dialog);
  if (location.hash === '#join') dialog.open_();
}

function joinDialog(course, base) {
  const input = el('input', { inputmode: 'numeric', autocomplete: 'off', maxlength: '4', 'aria-label': '수업 코드 4자리' });
  const msg = el('p', { class: 'r-msg', role: 'alert' });
  const title = el('h2', {}, 'TV에 보이는 수업 코드를 넣어 주세요');
  const nums = el('div', { class: 'r-nums', hidden: true });
  const ok = el('button', { class: 'r-btn r-primary', type: 'submit' }, '다음');
  let cls = null, num = null, code = null;

  for (let i = 1; i <= NUMS; i++) {
    nums.append(el('button', { type: 'button', 'aria-pressed': 'false', onclick: (e) => {
      num = i;
      ok.disabled = false;
      for (const b of nums.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    } }, String(i)));
  }
  const step = (toNums) => {
    input.hidden = toNums; nums.hidden = !toNums; msg.textContent = '';
    title.textContent = toNums ? `${cls}반이에요. 내 번호를 골라 주세요` : 'TV에 보이는 수업 코드를 넣어 주세요';
    ok.textContent = toNums ? '들어가기' : '다음';
    ok.disabled = toNums && !num;
  };
  const submit = async (e) => {
    e.preventDefault();
    if (ok.disabled) return;
    ok.disabled = true;
    msg.textContent = '';
    try {
      const fb = await connect('student');
      if (!cls) {
        code = input.value.trim();
        if (!/^\d{4}$/.test(code)) { msg.textContent = '숫자 4자리를 넣어 주세요.'; return; }
        if (!fb.au.currentUser) await fb.auth.signInAnonymously(fb.au);
        const snap = await fb.db.get(fb.at(`${course.id}/codes/${code}`));
        if (!snap.exists()) { msg.textContent = '지금 쓰는 수업 코드가 아니에요. TV를 다시 확인해 주세요.'; return; }
        cls = String(snap.val().cls);
        step(true);
        return;
      }
      const uid = fb.au.currentUser.uid, room = `${course.id}/classes/${cls}`;
      try {
        await fb.db.set(fb.at(`${room}/members/${uid}`), { num, code });
      } catch { cls = null; step(false); msg.textContent = '수업이 끝난 코드예요. 새 코드를 넣어 주세요.'; return; }
      const session = (await fb.db.get(fb.at(`${room}/session`))).val();
      store.set(`resonance.${course.id}.me`, { cls, num, code });
      location.href = lessonUrl(base, session.lesson, '?live=student');
    } catch (err) {
      console.error(err);
      msg.textContent = '연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.';
    } finally { ok.disabled = !!cls && !num; }
  };
  const dialog = el('dialog', { class: 'r-join' }, el('form', { onsubmit: submit }, title, input, nums, msg,
    el('div', { class: 'r-actions' }, el('button', { class: 'r-btn', type: 'button', onclick: () => dialog.close() }, '닫기'), ok)));
  dialog.open_ = () => {
    cls = num = null; input.value = '';
    for (const b of nums.children) b.setAttribute('aria-pressed', 'false');
    step(false);
    dialog.showModal();
    input.focus();
    connect('student').catch(() => {}); // 코드를 넣는 동안 미리 연결해 둬요
  };
  return dialog;
}

// ---------- 시작 ----------
const loadFont = () => document.head.append(el('link', { rel: 'stylesheet', href: new URL('fonts/pretendard.css', import.meta.url).href }));
async function lesson() {
  const view = new Viewer();
  const base = new URL('..', location.href);
  const params = new URLSearchParams(location.search);
  const id = location.pathname.split('/').pop().replace(/\.html$/, '');
  try {
    const course = await loadCourse(base);
    const ctx = { base, params, course, lesson: id, meKey: `resonance.${course.id}.me` };
    await ({ student, tv: presenter }[params.get('live')] ?? review)(view, ctx);
  } catch (e) {
    console.error(e);
    view.cover('화면을 열지 못했어요. 인터넷을 확인해 주세요.', el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => location.reload() }, '다시 열기'));
  }
  // 느린 기기에서 첫 화면이 늦어지지 않게, 첫 장을 그린 다음에 글꼴을 받아요.
  requestAnimationFrame(() => setTimeout(loadFont));
}

if (document.querySelector('section.slide')) lesson();
else {
  const box = document.querySelector('[data-resonance="course"]');
  if (box) home(box).catch((e) => { console.error(e); box.textContent = '차시 목록을 불러오지 못했어요. 새로 고침해 주세요.'; });
}

// 제목 글꼴은 첫 화면과 조작판에서만 받아요. 차시 화면은 가볍게 기기 글꼴을 써요.
if (document.body?.classList.contains('r-page')) {
  loadFont();
  document.head.append(el('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Jua&display=swap' }));
}
