// 활동지: 글칸 자동 저장, 나의 통통 과학 주머니, 차시 파일에서 활동지 찾기.
// 저장 자리: {과목}/classes/{반}/sheets/{차시}/{슬라이드}/{번호}/blanks/{칸 이름}. 수업 중에도 집에서도 같은 자리예요.
import { el, allLessons } from './engine.js';

const LONG = 2000;
const field = (n) => /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName);
const mark = (n) => n.classList.contains('chk'); // 자료의 ☐/☑ 칸
const tick = (n) => mark(n) || (n.tagName === 'INPUT' && /^(checkbox|radio)$/i.test(n.type));
// ☐/☑ 칸에 이름이 없으면 차례대로 붙여서 함께 저장해요.
const named = (slide) => { slide.querySelectorAll('.chk:not([data-blank])').forEach((n, i) => { n.dataset.blank = `${slide.dataset.id}-chk${i + 1}`; n.dataset.label ||= `${(n.closest('td, li, p')?.textContent || '').replace(/[☐☑\s]+/g, ' ').trim().slice(0, 60)} ✔`; }); return slide; };
// 활동지에서 학생이 쓰는 칸. 이름은 슬라이드 id로 시작해야 해요. 눌러서 답을 여는 칸(.box)은 빼요.
export const cells = (slide) => (slide.dataset.type !== 'sheet' ? [] : [...named(slide).querySelectorAll('[data-blank]')].filter((n) => {
  const id = n.dataset.blank;
  return /^[\w-]+$/.test(id) && id.startsWith(`${slide.dataset.id}-`) && !n.closest('.box') && (field(n) || ![...n.children].some((c) => c.tagName !== 'BR'));
}));
const read = (n) => (mark(n) ? (n.textContent.includes('☑') ? '1' : '') : tick(n) ? (n.checked ? '1' : '') : (field(n) ? n.value : n.innerText.replace(/\n$/, '')));
const show = (n, v) => {
  if (mark(n)) n.textContent = v === '1' ? '☑' : '☐';
  else if (tick(n)) n.checked = v === '1';
  else if (field(n)) n.value = v;
  else if (n.innerText !== v) n.textContent = v;
};
const lock = (n, on) => {
  if (mark(n)) { n.inert = on; return; }
  if (field(n)) { n.disabled = on; return; }
  if (on) n.setAttribute('contenteditable', 'false');
  else { n.setAttribute('contenteditable', 'plaintext-only'); if (!n.isContentEditable) n.setAttribute('contenteditable', 'true'); }
};
export const untilText = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

export const fillCell = show;

// ---------- 판에 쓴 것 이어 받기와 글칸 자동 저장 ----------
// board(장): 지금 그 장에 보이는 판 { path, write(내가 쓸 수 있는지), word(못 쓰는 까닭) } 또는 null.
// 판이 바뀌면(발표, 모둠) update()를 불러요. 쓰던 글은 원래 자리에 저장하고 새 판으로 바꿔 보여요.
// saving: 저장 상태를 화면에 보여 줄지(학생 화면만). saves: 로그아웃 전에 저장할 일 목록
export function desk(view, { fb, at, board, saves = [], saving = false }) {
  const list = [], open = new Map(); // 장 → { path, stops }
  for (const slide of view.pages) for (const node of cells(slide)) list.push({ node, slide, id: node.dataset.blank, first: read(node), saved: '', dirty: false, timer: 0, since: 0, loaded: false, failed: false });
  const badge = el('div', { class: 'r-save', role: 'status', hidden: true });
  if (saving) view.root.append(badge);
  let online = true;

  const paint = () => {
    if (!saving) return;
    const mine = list.filter((c) => c.slide === view.slide), b = view.slide && board(view.slide);
    badge.hidden = !mine.length || !b || (!b.write && !b.word);
    if (badge.hidden) return;
    const word = mine.some((c) => !c.loaded) ? ['', '불러오는 중…']
      : list.some((c) => c.failed) ? ['bad', '저장하지 못했어요. 다시 써 보거나 선생님께 말씀드려요']
        : list.some((c) => c.dirty) ? (online ? ['', '저장 중…'] : ['bad', '인터넷이 끊겼어요. 이어지면 저장해요'])
          : !b.write ? ['', b.word] : mine.some((c) => c.saved) ? ['good', '✓ 저장됨'] : ['', '칸을 눌러 쓰면 저절로 저장돼요'];
    badge.className = `r-save ${word[0]}`;
    if (badge.textContent !== word[1]) badge.textContent = word[1];
  };
  const arm = () => { for (const c of list) { if (!saving && mark(c.node)) continue; const on = c.loaded && !!board(c.slide)?.write; if (c.on !== on) { c.on = on; lock(c.node, !on); } } paint(); };

  const save = async (c) => {
    clearTimeout(c.timer); c.timer = 0; c.since = 0;
    if (!c.dirty) return;
    const { value, path } = c;
    try {
      await fb.db.set(at(`${path}/blanks/${c.id}`), value.trim() ? value : null);
      if (c.path !== path) return;
      c.failed = false;
      if (c.value === value) c.dirty = false;
    } catch (e) { console.error(e); if (c.path === path) c.failed = true; }
    paint();
  };
  const flush = () => Promise.all(list.filter((c) => c.dirty).map(save));
  saves.push(flush);

  const typed = (c, value = read(c.node)) => {
    if (!c.on) return;
    c.value = value;
    if (c.value.length > LONG) { c.value = c.value.slice(0, LONG); view.toast(`한 칸에는 ${LONG}자까지 쓸 수 있어요.`); }
    c.dirty = true; c.failed = false;
    // 쓰다가 1초 멈추면 저장하고, 계속 쓰고 있어도 5초에 한 번은 저장해요. 모두가 보고 있으면 더 자주 보내요.
    c.since ||= Date.now();
    clearTimeout(c.timer);
    const [rest, most] = board(c.slide)?.quick ? [300, 1000] : [1000, 5000];
    c.timer = setTimeout(() => save(c), tick(c.node) ? 0 : Math.min(rest, Math.max(0, c.since + most - Date.now())));
    paint();
  };
  for (const c of list) {
    if (saving || !mark(c.node)) lock(c.node, true); // 선생님은 ☐ 칸을 설명하면서 눌러 볼 수 있어요
    if (mark(c.node)) c.node.addEventListener('click', () => typed(c));
    // 라디오 단추는 하나를 고르면 같은 묶음의 다른 단추가 꺼져서, 묶음을 모두 저장해요.
    c.node.addEventListener('input', () => { for (const x of c.node.type === 'radio' && c.node.name ? list.filter((o) => o.node.name === c.node.name) : [c]) typed(x); });
    c.node.addEventListener('blur', () => { if (c.dirty) save(c); else if (c.loaded) show(c.node, c.saved); });
    if (!c.node.getAttribute('aria-label')) c.node.setAttribute('aria-label', c.node.dataset.label || '쓰는 칸');
  }

  // 글자가 작게 보이는 화면(휴대폰)에서는 칸을 누르면 큰 창에서 써요. 저장하는 길은 똑같아요.
  const big = (c) => {
    const area = el('textarea', { maxlength: String(LONG), 'aria-label': '크게 쓰기' }), note = el('span', {}), path = c.path;
    area.value = c.dirty ? c.value : c.saved;
    area.addEventListener('input', () => { if (c.path !== path) return; show(c.node, area.value); typed(c, area.value); });
    const box = el('dialog', { class: 'r-write' }, el('p', {}, c.node.dataset.label || c.slide.querySelector('h1, h2, h3')?.textContent.trim() || '활동지'), area,
      el('div', { class: 'r-actions' }, note, el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => box.close() }, '다 썼어요')));
    const timer = setInterval(() => { note.textContent = badge.textContent; if (!c.on || c.path !== path) box.close(); }, 300);
    box.addEventListener('close', () => { clearInterval(timer); if (c.path === path) save(c); box.remove(); });
    document.body.append(box); box.showModal(); area.focus(); area.setSelectionRange(area.value.length, area.value.length);
  };
  if (saving && list.length) {
    const small = (c) => !tick(c.node) && c.node.tagName !== 'SELECT' && view.scale * parseFloat(getComputedStyle(c.node).fontSize) < 15;
    const hit = (e) => { const c = list.find((x) => x.node === e.target); return c?.on && small(c) ? c : null; };
    for (const type of ['pointerdown', 'mousedown']) view.root.addEventListener(type, (e) => { if (hit(e)) e.preventDefault(); }); // 작은 칸에 자판이 먼저 뜨지 않게
    view.root.addEventListener('click', (e) => { const c = hit(e); if (c) big(c); });
  }

  // ----- 장마다 판 하나를 이어 받아요. 한 번 연 판은 자리가 바뀌기 전까지 계속 받아요 -----
  const leave = (slide) => {
    const e = open.get(slide);
    open.delete(slide);
    for (const stop of e.stops) stop();
    view.dropAll(slide.dataset.id, `${e.path}/`);
    for (const c of list) {
      if (c.slide !== slide) continue;
      if (document.activeElement === c.node) c.node.blur();
      if (c.dirty) save(c);
      Object.assign(c, { path: null, dirty: false, failed: false, loaded: false, saved: '' });
      show(c.node, c.first);
    }
  };
  const enter = (slide, { path }) => {
    const e = { path, stops: [] }, id = slide.dataset.id, mine = list.filter((c) => c.slide === slide);
    open.set(slide, e);
    const lost = () => { if (open.get(slide) === e) { leave(slide); arm(); } };
    for (const kind of ['strokes', 'marks/strokes']) {
      const ref = at(`${path}/${kind}`);
      e.stops.push(fb.db.onChildAdded(ref, (s) => view.add(id, `${path}/${kind}/${s.key}`, s.val()), lost), fb.db.onChildRemoved(ref, (s) => view.drop(id, `${path}/${kind}/${s.key}`)));
    }
    for (const kind of ['texts', 'marks/texts']) {
      const ref = at(`${path}/${kind}`), put = (s) => view.note(id, `${path}/${kind}/${s.key}`, s.val());
      e.stops.push(fb.db.onChildAdded(ref, put, lost), fb.db.onChildChanged(ref, put), fb.db.onChildRemoved(ref, (s) => view.note(id, `${path}/${kind}/${s.key}`, null)));
    }
    if (!mine.length) return;
    for (const c of mine) c.path = path;
    e.stops.push(fb.db.onValue(at(`${path}/blanks`), (s) => {
      const v = s.val() || {};
      for (const c of mine) {
        const had = c.loaded, before = c.saved;
        c.saved = v[c.id] || ''; c.loaded = true;
        // 지금 쓰고 있는 칸은 그대로 두고, 모둠원이 같은 칸을 고쳤을 때만 바꿔요.
        if (!c.dirty && (document.activeElement !== c.node || (had && c.saved !== before && c.saved !== read(c.node).trim())) && (had || c.saved)) show(c.node, c.saved);
      }
      arm();
    }, lost));
  };
  const update = () => {
    for (const [slide, e] of [...open]) if (board(slide)?.path !== e.path) leave(slide);
    const b = view.slide && board(view.slide);
    if (b && !open.has(view.slide)) enter(view.slide, b);
    arm();
  };
  view.listeners.push(() => { flush(); });
  fb.db.onValue(fb.at('.info/connected'), (s) => { online = !!s.val(); if (online) for (const c of list) if (c.failed) save(c); paint(); });
  if (saving) {
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    addEventListener('pagehide', flush);
    addEventListener('beforeunload', (e) => { if (list.some((c) => c.dirty && !c.failed)) { flush(); if (!online) e.preventDefault(); } });
  }
  return { update, flush };
}

// ---------- 나의 통통 과학 주머니 ----------
export async function pocketList(course, base, G) {
  const { fb, who } = G, room = `${course.id}/classes/${who.cls}`;
  const all = (await fb.db.get(fb.at(`${room}/pocket`))).val() || {}, now = Date.now();
  const lessons = allLessons(course).filter((l) => all[l.id] && l.ready);
  const parts = await Promise.all(lessons.map(async (l) => {
    const { slides = {}, until } = all[l.id];
    const rows = await Promise.all(Object.entries(slides).sort(([a], [b]) => (a < b ? -1 : 1)).map(async ([id, s]) => {
      const n = Object.keys((await fb.db.get(fb.at(`${room}/sheets/${l.id}/${id}/${who.num}/blanks`))).val() || {}).length;
      const open = s.after && !(until <= now);
      const word = !s.after ? '보기만 · 수업 중에만 써요' : open ? (until ? `쓸 수 있음 · ${untilText(until)}까지` : '쓸 수 있음') : '보기만 · 마감됐어요';
      return el('li', {}, el('a', { class: 'r-row r-pocket', href: new URL(`lessons/${l.id}.html#${id}`, base).href },
        el('span', {}, n ? '✓' : '·'), el('strong', {}, s.title, el('small', {}, n ? `${n}칸 썼어요` : '아직 안 썼어요')), el('em', { class: open ? 'on' : '' }, word)));
    }));
    return rows.length ? el('section', { class: 'r-unit' }, el('h2', {}, l.title), el('ol', {}, ...rows)) : null;
  }));
  const found = parts.filter(Boolean);
  return found.length ? found : [el('p', { class: 'r-empty' }, '아직 활동지가 없어요. 수업에서 활동지를 하면 여기에 모여요.')];
}

// ---------- 차시 파일에서 활동지 찾기(교사 화면) ----------
export const sheetsOf = (doc) => [...doc.querySelectorAll('section.slide[data-type="sheet"]')].map((s) => ({
  id: s.dataset.id,
  title: (s.querySelector('h1, h2, h3')?.textContent || '활동지').replace(/\s+/g, ' ').trim().slice(0, 200),
  after: s.dataset.after === 'true',
  cells: cells(s).map((n, i) => ({ id: n.dataset.blank, tick: tick(n), label: n.dataset.label || n.getAttribute('aria-label') || `${i + 1}번째 칸${n.dataset.hint ? ` (${n.dataset.hint})` : ''}` })),
}));
const read1 = new Map();
// 올린 자료는 올릴 때 적어 둔 활동지 목록(shelf)을 써서, 자료 전체를 다시 받지 않아요.
export async function lessonSheets(base, id, course) {
  const l = course && allLessons(course).find((x) => x.id === id);
  if (l?.info) return JSON.parse(l.info.sheets || '[]');
  if (l && !l.ready) return [];
  if (!read1.has(id)) {
    read1.set(id, (async () => {
      const res = await fetch(new URL(`lessons/${id}.html`, base), { cache: 'no-cache' });
      if (!res.ok) throw new Error(`${id} 차시 파일을 읽지 못했어요`);
      return sheetsOf(new DOMParser().parseFromString(await res.text(), 'text/html'));
    })().catch((e) => { read1.delete(id); throw e; }));
  }
  return read1.get(id);
}
export const forgetSheets = () => read1.clear();
