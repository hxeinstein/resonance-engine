// 활동지: 글칸 자동 저장, 나의 통통 과학 주머니, 차시 파일에서 활동지 찾기.
// 저장 자리: {과목}/classes/{반}/sheets/{차시}/{슬라이드}/{번호}/blanks/{칸 이름}. 수업 중에도 집에서도 같은 자리예요.
import { el, allLessons } from './engine.js';

const LONG = 2000;
const field = (n) => /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName);
const tick = (n) => n.tagName === 'INPUT' && /^(checkbox|radio)$/i.test(n.type);
// 활동지에서 학생이 쓰는 칸. 이름은 슬라이드 id로 시작해야 해요. 눌러서 답을 여는 칸(.box)은 빼요.
export const cells = (slide) => (slide.dataset.type !== 'sheet' ? [] : [...slide.querySelectorAll('[data-blank]')].filter((n) => {
  const id = n.dataset.blank;
  return /^[\w-]+$/.test(id) && id.startsWith(`${slide.dataset.id}-`) && !n.closest('.box') && (field(n) || ![...n.children].some((c) => c.tagName !== 'BR'));
}));
const read = (n) => (tick(n) ? (n.checked ? '1' : '') : (field(n) ? n.value : n.innerText.replace(/\n$/, '')));
const show = (n, v) => {
  if (tick(n)) n.checked = v === '1';
  else if (field(n)) n.value = v;
  else if (n.innerText !== v) n.textContent = v;
};
const lock = (n, on) => {
  if (field(n)) { n.disabled = on; return; }
  if (on) n.setAttribute('contenteditable', 'false');
  else { n.setAttribute('contenteditable', 'plaintext-only'); if (!n.isContentEditable) n.setAttribute('contenteditable', 'true'); }
};
export const untilText = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// ---------- 학생이 쓰는 활동지 ----------
// live면 수업 중(모든 활동지), 아니면 수업한 차시의 data-after 활동지만 마감 전까지 쓸 수 있어요.
export function sheetPad(view, ctx, G, { live = false } = {}) {
  const { fb, who } = G, at = (p) => fb.at(`${ctx.course.id}/classes/${who.cls}/${p}`);
  const list = [];
  for (const slide of view.pages) for (const node of cells(slide)) list.push({ node, slide, id: node.dataset.blank, saved: '', dirty: false, timer: 0, since: 0, loaded: false, failed: false });
  if (!list.length) return;
  const badge = el('div', { class: 'r-save', role: 'status', hidden: true });
  view.root.append(badge);
  let pocket = live ? {} : null, online = true, offset = 0;
  fb.db.onValue(fb.at('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });

  const state = (slide) => {
    if (live) return 'write';
    const p = pocket?.slides?.[slide.dataset.id];
    if (!pocket) return 'wait';
    if (!p) return 'untaught';
    if (!p.after) return 'class';
    return pocket.until && pocket.until <= Date.now() + offset ? 'closed' : 'write';
  };
  const paint = () => {
    const mine = list.filter((c) => c.slide === view.slide);
    badge.hidden = !mine.length;
    if (!mine.length) return;
    const s = state(view.slide);
    const word = s === 'wait' || mine.some((c) => !c.loaded) ? ['', '불러오는 중…']
      : list.some((c) => c.failed) ? ['bad', '저장하지 못했어요. 다시 써 보거나 선생님께 말씀드려요']
        : list.some((c) => c.dirty) ? (online ? ['', '저장 중…'] : ['bad', '인터넷이 끊겼어요. 이어지면 저장해요'])
          : s === 'closed' ? ['', '보기만 · 마감됐어요'] : s === 'class' ? ['', '보기만 · 수업 중에만 써요'] : s === 'untaught' ? ['', '수업한 뒤에 쓸 수 있어요']
            : mine.some((c) => c.saved) ? ['good', '✓ 저장됨'] : ['', '칸을 눌러 쓰면 저절로 저장돼요'];
    badge.className = `r-save ${word[0]}`;
    if (badge.textContent !== word[1]) badge.textContent = word[1];
  };
  const arm = () => { for (const c of list) { const on = c.loaded && state(c.slide) === 'write'; if (c.on !== on) { c.on = on; lock(c.node, !on); } } paint(); };

  const save = async (c) => {
    clearTimeout(c.timer); c.timer = 0; c.since = 0;
    if (!c.dirty) return;
    const value = c.value;
    try {
      await fb.db.set(at(`sheets/${ctx.lesson}/${c.slide.dataset.id}/${who.num}/blanks/${c.id}`), value.trim() ? value : null);
      c.failed = false;
      if (c.value === value) c.dirty = false;
    } catch (e) { console.error(e); c.failed = true; }
    paint();
  };
  const flush = () => Promise.all(list.filter((c) => c.dirty).map(save));
  G.saves.push(flush);

  const typed = (c, value = read(c.node)) => {
    c.value = value;
    if (c.value.length > LONG) { c.value = c.value.slice(0, LONG); view.toast(`한 칸에는 ${LONG}자까지 쓸 수 있어요.`); }
    c.dirty = true; c.failed = false;
    // 쓰다가 1초 멈추면 저장하고, 계속 쓰고 있어도 5초에 한 번은 저장해요.
    c.since ||= Date.now();
    clearTimeout(c.timer);
    c.timer = setTimeout(() => save(c), tick(c.node) ? 0 : Math.min(1000, Math.max(0, c.since + 5000 - Date.now())));
    paint();
  };
  for (const c of list) {
    lock(c.node, true);
    // 라디오 단추는 하나를 고르면 같은 묶음의 다른 단추가 꺼져서, 묶음을 모두 저장해요.
    c.node.addEventListener('input', () => { for (const x of c.node.type === 'radio' && c.node.name ? list.filter((o) => o.node.name === c.node.name) : [c]) typed(x); });
    c.node.addEventListener('blur', () => { if (c.dirty) save(c); else show(c.node, c.saved); });
    if (!c.node.getAttribute('aria-label')) c.node.setAttribute('aria-label', c.node.dataset.label || '쓰는 칸');
  }

  // 글자가 작게 보이는 화면(휴대폰)에서는 칸을 누르면 큰 창에서 써요. 저장하는 길은 똑같아요.
  const big = (c) => {
    const area = el('textarea', { maxlength: String(LONG), 'aria-label': '크게 쓰기' }), note = el('span', {});
    area.value = c.dirty ? c.value : c.saved;
    area.addEventListener('input', () => { show(c.node, area.value); typed(c, area.value); });
    const box = el('dialog', { class: 'r-write' }, el('p', {}, c.node.dataset.label || c.slide.querySelector('h1, h2, h3')?.textContent.trim() || '활동지'), area,
      el('div', { class: 'r-actions' }, note, el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => box.close() }, '다 썼어요')));
    const timer = setInterval(() => { note.textContent = badge.textContent; if (!c.on) box.close(); }, 300);
    box.addEventListener('close', () => { clearInterval(timer); save(c); box.remove(); });
    document.body.append(box); box.showModal(); area.focus(); area.setSelectionRange(area.value.length, area.value.length);
  };
  const small = (c) => !tick(c.node) && c.node.tagName !== 'SELECT' && view.scale * parseFloat(getComputedStyle(c.node).fontSize) < 15;
  view.root.addEventListener('pointerdown', (e) => { const c = list.find((x) => x.node === e.target); if (c?.on && small(c)) e.preventDefault(); });
  view.root.addEventListener('mousedown', (e) => { const c = list.find((x) => x.node === e.target); if (c?.on && small(c)) e.preventDefault(); }); // 작은 칸에 자판이 먼저 뜨지 않게
  view.root.addEventListener('click', (e) => { const c = list.find((x) => x.node === e.target); if (c?.on && small(c)) big(c); });

  // 한 번 연 활동지는 계속 이어 받아서, 다른 기기에서 쓴 글도 바로 보여요.
  const watched = new Set();
  const watch = () => {
    const slide = view.slide, mine = list.filter((c) => c.slide === slide);
    paint();
    if (!mine.length || watched.has(slide)) return;
    watched.add(slide);
    fb.db.onValue(at(`sheets/${ctx.lesson}/${slide.dataset.id}/${who.num}/blanks`), (s) => {
      const v = s.val() || {};
      for (const c of mine) {
        const had = c.loaded;
        c.saved = v[c.id] || ''; c.loaded = true;
        if (!c.dirty && document.activeElement !== c.node && (had || c.saved)) show(c.node, c.saved);
      }
      arm();
    }, () => { watched.delete(slide); });
  };
  view.listeners.push(watch, () => { flush(); });
  if (!live) {
    fb.db.onValue(at(`pocket/${ctx.lesson}`), (s) => { pocket = s.val() || {}; arm(); }, () => { pocket = {}; arm(); });
    setInterval(arm, 3000); // 마감 시각이 지나면 보기만으로 바꿔요
  }
  fb.db.onValue(fb.at('.info/connected'), (s) => { online = !!s.val(); if (online) for (const c of list) if (c.failed) save(c); paint(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('pagehide', flush);
  addEventListener('beforeunload', (e) => { if (list.some((c) => c.dirty && !c.failed)) { flush(); if (!online) e.preventDefault(); } });
  watch();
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
const read1 = new Map();
export function lessonSheets(base, id) {
  if (!read1.has(id)) {
    read1.set(id, (async () => {
      const res = await fetch(new URL(`lessons/${id}.html`, base), { cache: 'no-cache' });
      if (!res.ok) throw new Error(`${id} 차시 파일을 읽지 못했어요`);
      const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
      return [...doc.querySelectorAll('section.slide[data-type="sheet"]')].map((s) => ({
        id: s.dataset.id,
        title: (s.querySelector('h1, h2, h3')?.textContent || '활동지').replace(/\s+/g, ' ').trim().slice(0, 200),
        after: s.dataset.after === 'true',
        cells: cells(s).map((n, i) => ({ id: n.dataset.blank, tick: tick(n), label: n.dataset.label || n.getAttribute('aria-label') || `${i + 1}번째 칸${n.dataset.hint ? ` (${n.dataset.hint})` : ''}` })),
      })).filter((s) => s.cells.length);
    })().catch((e) => { read1.delete(id); throw e; }));
  }
  return read1.get(id);
}
export const forgetSheets = () => read1.clear();
