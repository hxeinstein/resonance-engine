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
// 작은 칸에 길게 쓰면 글이 잘려 보여서, 다 들어갈 때까지 글씨를 줄여요(원래 크기의 절반까지). 짧아지면 다시 커져요.
export function squeeze(n) {
  if (tick(n) || n.tagName === 'SELECT' || !n.clientHeight) return;
  n.size0 ??= n.style.fontSize;
  const over = () => (n.tagName === 'INPUT' ? n.scrollWidth > n.clientWidth + 1 : n.scrollHeight > n.clientHeight + 2);
  if (n.style.fontSize !== n.size0) n.style.fontSize = n.size0;
  if (!read(n) || !over()) return; // 빈 칸은 안내 글씨 때문에 넘친 것처럼 보일 수 있어요
  const full = parseFloat(getComputedStyle(n).fontSize);
  for (const k of [0.9, 0.8, 0.7, 0.6, 0.5]) { n.style.fontSize = `${full * k}px`; if (!over()) return; }
}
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
// only: 글칸만 있는 판(선생님 답). 펜과 글상자는 다른 자리(ink)에서 받아요.
// saving: 저장 상태를 화면에 보여 줄지(학생 화면만). saves: 로그아웃 전에 저장할 일 목록
export function desk(view, { fb, at, board, saves = [], saving = false }) {
  const list = [], open = new Map(); // 장 → { path, stops }
  for (const slide of view.pages) for (const node of cells(slide)) list.push({ node, slide, id: node.dataset.blank, first: read(node), saved: '', dirty: false, timer: 0, since: 0, loaded: false, failed: false });
  const badge = el('div', { class: 'r-save', role: 'status', hidden: true });
  if (saving) view.root.append(badge);
  let online = true, peek = null; // peek: 학생이 잠깐 보는 선생님 답 { slide, values }
  const peeking = (c) => peek?.slide === c.slide;
  const draw = (c) => { show(c.node, peeking(c) ? peek.values[c.id] || '' : c.dirty ? c.value : c.saved || c.first); squeeze(c.node); };

  const paint = () => {
    if (!saving) return;
    const mine = list.filter((c) => c.slide === view.slide), b = view.slide && board(view.slide);
    badge.hidden = !mine.length || !b || (!b.write && !b.word);
    if (badge.hidden) return;
    const word = peek?.slide === view.slide ? ['', '선생님 답을 보는 중'] : mine.some((c) => !c.loaded) ? ['', '불러오는 중…']
      : list.some((c) => c.failed) ? ['bad', '저장하지 못했어요. 다시 써 보거나 선생님께 말씀드려요']
        : list.some((c) => c.dirty) ? (online ? ['', '저장 중…'] : ['bad', '인터넷이 끊겼어요. 이어지면 저장해요'])
          : !b.write ? ['', b.word] : mine.some((c) => c.saved) ? ['good', '✓ 저장됨'] : ['', '칸을 눌러 쓰면 저절로 저장돼요'];
    badge.className = `r-save ${word[0]}`;
    if (badge.textContent !== word[1]) badge.textContent = word[1];
  };
  const arm = () => { for (const c of list) { const on = c.loaded && !peeking(c) && !!board(c.slide)?.write; if (c.on !== on) { c.on = on; if (saving || !mark(c.node)) lock(c.node, !on); } } paint(); };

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
    squeeze(c.node);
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
    c.node.addEventListener('blur', () => { if (c.dirty) save(c); else if (c.loaded && !peeking(c)) { show(c.node, c.saved); squeeze(c.node); } });
  }

  // 글자가 작게 보이는 화면(휴대폰)에서는 칸을 누르면 큰 창에서 써요. 저장하는 길은 똑같아요.
  const big = (c) => {
    const area = el('textarea', { maxlength: String(LONG), 'aria-label': '크게 쓰기' }), note = el('span', {}), path = c.path;
    area.value = c.dirty ? c.value : c.saved;
    if (c.node.dataset.hint) area.placeholder = c.node.dataset.hint;
    area.addEventListener('input', () => { if (c.path !== path) return; show(c.node, area.value); typed(c, area.value); });
    const box = el('dialog', { class: 'r-write' }, el('p', {}, c.node.dataset.label || askOf(c.node, c.slide) || c.slide.querySelector('h1, h2, h3')?.textContent.trim() || '활동지'), area,
      el('div', { class: 'r-actions' }, note, el('button', { class: 'r-btn r-primary', type: 'button', onclick: () => box.close() }, '다 썼어요')));
    const timer = setInterval(() => { note.textContent = badge.textContent; if (!c.on || c.path !== path) box.close(); }, 300);
    box.addEventListener('close', () => { clearInterval(timer); if (c.path === path) save(c); box.remove(); });
    document.body.append(box); box.showModal(); area.focus(); area.setSelectionRange(area.value.length, area.value.length);
  };
  if (list.length) {
    const small = (c) => !tick(c.node) && c.node.tagName !== 'SELECT' && view.scale * parseFloat(getComputedStyle(c.node).fontSize) < 15;
    const hit = (e) => { const c = list.find((x) => x.node === e.target); return c?.on && small(c) ? c : null; };
    for (const type of ['pointerdown', 'mousedown']) view.root.addEventListener(type, (e) => { if (hit(e)) e.preventDefault(); }); // 작은 칸에 자판이 먼저 뜨지 않게
    // 칸마다 달아요. 임시 넘기기(#temp-nav)가 든 자료는 장에서 누르기가 멈춰서 view.root까지 올라오지 않아요.
    for (const c of list) c.node.addEventListener('click', () => { if (c.on && small(c)) big(c); });
  }

  // ----- 장마다 판 하나를 이어 받아요. 한 번 연 판은 자리가 바뀌기 전까지 계속 받아요 -----
  const leave = (slide) => {
    const e = open.get(slide);
    open.delete(slide);
    if (peek?.slide === slide) { peek = null; slide.classList.remove('r-teach'); }
    for (const stop of e.stops) stop();
    if (!e.only) view.dropAll(slide.dataset.id, `${e.path}/`);
    for (const c of list) {
      if (c.slide !== slide) continue;
      if (document.activeElement === c.node) c.node.blur();
      if (c.dirty) save(c);
      Object.assign(c, { path: null, dirty: false, failed: false, loaded: false, saved: '' });
      show(c.node, c.first);
    }
  };
  const enter = (slide, { path, only }) => {
    const e = { path, only, stops: [] }, id = slide.dataset.id, mine = list.filter((c) => c.slide === slide);
    open.set(slide, e);
    const lost = () => { if (open.get(slide) === e) { leave(slide); arm(); } };
    for (const kind of only ? [] : ['strokes', 'marks/strokes']) {
      const ref = at(`${path}/${kind}`);
      e.stops.push(fb.db.onChildAdded(ref, (s) => view.add(id, `${path}/${kind}/${s.key}`, s.val()), lost), fb.db.onChildRemoved(ref, (s) => view.drop(id, `${path}/${kind}/${s.key}`)));
    }
    for (const kind of only ? [] : ['texts', 'marks/texts']) {
      const ref = at(`${path}/${kind}`), put = (s) => view.note(id, `${path}/${kind}/${s.key}`, s.val());
      e.stops.push(fb.db.onChildAdded(ref, put, lost), fb.db.onChildChanged(ref, put), fb.db.onChildRemoved(ref, (s) => view.note(id, `${path}/${kind}/${s.key}`, null)));
    }
    if (!mine.length) return;
    for (const c of mine) { c.path = path; if (!c.node.getAttribute('aria-label')) c.node.setAttribute('aria-label', c.node.dataset.label || askOf(c.node, slide).slice(0, 120) || '쓰는 칸'); }
    e.stops.push(fb.db.onValue(at(`${path}/blanks`), (s) => {
      const v = s.val() || {};
      for (const c of mine) {
        const had = c.loaded, before = c.saved;
        c.saved = v[c.id] || ''; c.loaded = true;
        // 지금 쓰고 있는 칸은 그대로 두고, 모둠원이 같은 칸을 고쳤을 때만 바꿔요.
        if (!peeking(c) && !c.dirty && (document.activeElement !== c.node || (had && c.saved !== before && c.saved !== read(c.node).trim())) && (had || c.saved)) { show(c.node, c.saved); squeeze(c.node); }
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
  // 안 보이는 장에서는 칸 크기를 잴 수 없어서, 장이 열릴 때 다시 맞춰요.
  view.listeners.push(() => { flush(); for (const c of list) if (c.slide === view.slide) squeeze(c.node); });
  fb.db.onValue(fb.at('.info/connected'), (s) => { online = !!s.val(); if (online) for (const c of list) if (c.failed) save(c); paint(); });
  // 학생이 '선생님 답 보기'를 누르면 칸에 선생님 답을 잠깐 보여 줘요. 내 글은 그대로 저장돼 있고, 끄면 돌아와요.
  const look = (slide, values) => {
    if (!slide && !peek) return;
    const old = peek;
    peek = slide ? { slide, values } : null;
    for (const s of new Set([old?.slide, slide])) s?.classList.toggle('r-teach', s === slide);
    for (const c of list) if (c.slide === old?.slide || c.slide === slide) draw(c);
    arm();
  };
  if (list.length) {
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    addEventListener('pagehide', flush);
    addEventListener('beforeunload', (e) => { if (list.some((c) => c.dirty && !c.failed)) { flush(); if (!online) e.preventDefault(); } });
  }
  return { update, flush, look };
}
// 선생님이 '열어 보기'로 볼 때: 글칸에 써 볼 수 있지만 어디에도 저장하지 않아요.
export function tryCells(view) {
  for (const slide of view.pages) for (const n of cells(slide)) { lock(n, false); n.addEventListener('input', () => squeeze(n)); }
}

// ---------- 나의 통통 과학 주머니 ----------
// 수업한 차시의 활동지와 내가 쓴 정도. 최근에 수업한 차시부터예요. most: 이만큼의 차시만(첫 화면의 '지금 할 일')
export async function pocketData(course, { fb, who }, opened = {}, most = 99) {
  const room = `${course.id}/classes/${who.cls}`, all = (await fb.db.get(fb.at(`${room}/pocket`))).val() || {}, now = Date.now();
  const lessons = allLessons(course).filter((l) => all[l.id] && l.ready).reverse().sort((a, b) => (opened[b.id] || 0) - (opened[a.id] || 0)).slice(0, most);
  return (await Promise.all(lessons.map(async (l) => {
    const { slides = {}, until } = all[l.id], shape = JSON.parse(l.info?.sheets || '[]');
    const rows = await Promise.all(Object.entries(slides).sort(([a], [b]) => (a < b ? -1 : 1)).map(async ([id, s]) => {
      const mine = await fb.db.get(fb.at(`${room}/sheets/${l.id}/${id}/${who.num}`)), cells = shape.find((x) => x.id === id)?.cells;
      const ticks = (cells || []).filter((c) => c.tick).map((c) => c.id), keys = Object.keys(mine.child('blanks').val() || {});
      const n = keys.filter((k) => !ticks.includes(k)).length, hand = mine.child('strokes').exists() || mine.child('texts').exists();
      // total: 글을 쓰는 칸 수(체크 칸은 빼요). 펜으로만 쓰는 활동지는 0, 옛날 자료라 모르면 1
      return { id, title: s.title, n, hand, ticked: keys.length > n, wrote: keys.length > 0 || hand, total: cells ? cells.length - ticks.length : 1, known: !!cells, open: s.after && !(until <= now), after: s.after };
    }));
    return { id: l.id, book: l.book, title: l.title, until: until ? untilText(until) : '', closed: until <= now, rows };
  }))).filter((l) => l.rows.length);
}
export async function pocketList(course, base, G, opened) {
  const list = await pocketData(course, G, opened);
  if (!list.length) return [el('p', { class: 'r-empty' }, '아직 활동지가 없어요. 수업에서 활동지를 하면 여기에 모여요.')];
  // 1학기와 2학기 활동지가 섞이지 않게 과목끼리 모아요. 최근에 수업한 과목이 위예요.
  return [...new Set(list.map((l) => l.book))].flatMap((book) => [...(book ? [el('h2', { class: 'r-book' }, book)] : []), ...list.filter((l) => l.book === book).map((l) => el('section', { class: 'r-unit' }, el('h2', {}, l.title), el('ol', {}, ...l.rows.map((r) => {
    const word = !r.after ? '보기만 · 수업 중에만 써요' : r.open ? (l.until ? `쓸 수 있음 · ${l.until}까지` : '쓸 수 있음') : '보기만 · 마감됐어요';
    const did = r.n ? `${r.known && r.total > r.n ? `${r.total}칸 가운데 ` : ''}${r.n}칸 썼어요` : r.hand ? '펜으로 썼어요' : r.ticked ? '체크했어요' : r.total ? '아직 안 썼어요' : '쓰는 칸이 없는 활동이에요';
    return el('li', {}, el('a', { class: 'r-row r-pocket', href: new URL(`lessons/${l.id}.html#${r.id}`, base).href },
      el('span', {}, r.wrote ? '✓' : '·'), el('strong', {}, r.title, el('small', {}, did)), el('em', { class: r.open ? 'on' : '' }, word)));
  }))))]);
}

// ---------- 차시 파일에서 활동지 찾기(교사 화면) ----------
export const sheetsOf = (doc) => [...doc.querySelectorAll('section.slide[data-type="sheet"]')].map((s) => ({
  id: s.dataset.id,
  title: (s.querySelector('h1, h2, h3')?.textContent || '활동지').replace(/\s+/g, ' ').trim().slice(0, 200),
  after: s.dataset.after === 'true',
  cells: labels(s, cells(s)),
}));
// 칸 이름: 자료에 적혀 있으면(data-label) 그대로, 없으면 칸 바로 앞의 질문이나 표의 제목 칸에서 찾아요. 그래도 없으면 '3번째 칸'이에요.
const holes = (n) => [n, ...n.querySelectorAll('[data-blank]')].some((x) => x.dataset?.blank && !tick(x)); // 학생이 글을 쓰는 칸이 들어 있는지
const plainText = (n, any = false) => {
  if (!n || n.matches('.ex, [data-step], script, style, template, svg, [hidden]') || holes(n)) return '';
  const c = n.cloneNode(true);
  for (const x of c.querySelectorAll('.num, .chk, .ex, [data-step], script, style, template, svg, button, [hidden]')) x.remove();
  for (const x of c.querySelectorAll('br, p, li, div, td, th')) x.before(' ');
  const t = c.textContent.replace(/[☐☑✔]/g, ' ').replace(/\s+/g, ' ').trim();
  return any || /[가-힣A-Za-z]/.test(t) ? t : '';
};
const joinUp = (list) => list.filter((x, i, a) => x && a.indexOf(x) === i).join(' · ');
// 표를 칸이 합쳐진 것까지 풀어서 [줄][자리] = 칸 으로 만들어요.
const grid = (table) => {
  const g = [];
  [...table.rows].forEach((r, y) => { let x = 0; for (const c of r.cells) { while (g[y]?.[x]) x++; for (let dy = 0; dy < c.rowSpan; dy++) for (let dx = 0; dx < c.colSpan; dx++) (g[y + dy] ??= [])[x + dx] = c; x += c.colSpan; } });
  return g;
};
const columns = (v) => v.replace(/repeat\((\d+),\s*([^()]*(?:\([^()]*\)[^()]*)*)\)/g, (_, n, x) => Array(Number(n)).fill(x.trim()).join(' ')).replace(/\([^()]*\)/g, '').trim().split(/\s+/).length;
export function askOf(node, slide) {
  const cell = node.closest('td, th'), table = cell?.closest('table');
  if (table && slide.contains(table)) {
    // 표: 그 줄에서 앞에 있는 제목 칸들과, 그 세로줄 맨 위의 제목 칸
    const g = grid(table), y = cell.parentElement.rowIndex, x = g[y].indexOf(cell);
    const side = joinUp(g[y].slice(0, x).map((c) => plainText(c))).replaceAll(' · ', ' ');
    let over = '';
    for (let r = 0; r < y && !over; r++) { const c = g[r][x], t = c && plainText(c, true); if (t) over = /[가-힣A-Za-z]/.test(t) ? t : joinUp([plainText(g[r][0]), t]).replace(' · ', ' '); }
    const found = joinUp([side, over, plainTextAround(node, cell)]);
    if (found) return found;
  }
  // 바둑판처럼 놓은 칸(grid): 첫 줄이 모두 제목이면 표처럼 읽어요.
  for (let n = node; n !== slide && n.parentElement; n = n.parentElement) {
    const box = n.parentElement, cols = box.style?.gridTemplateColumns && columns(box.style.gridTemplateColumns);
    if (!(cols > 1)) continue;
    const kids = [...box.children].filter((c) => !c.matches('.ex, script, style, template')), at = kids.indexOf(n), heads = kids.slice(0, cols).map((c) => plainText(c));
    if (at < cols || heads.some((t, i) => !t && i)) break;
    const side = at % cols ? plainText(kids[at - (at % cols)]) : '';
    return joinUp([side, heads[at % cols]]) || plainTextAround(node, slide);
  }
  return plainTextAround(node, slide);
}
// 칸의 앞쪽 형제에서 가장 가까운 글을 찾고, 없으면 한 단계씩 밖으로 나가며 찾아요.
function plainTextAround(node, edge) {
  for (let n = node; n && n !== edge; n = n.parentElement) {
    for (let p = n.previousSibling; p; p = p.previousSibling) {
      if (p.nodeType === 3) { const t = p.textContent.replace(/\s+/g, ' ').trim(); if (/[가-힣A-Za-z]/.test(t)) return t; continue; }
      if (p.nodeType !== 1 || p.matches('.hd, header, h1')) continue;
      const t = plainText(p);
      if (t) return t;
    }
  }
  return '';
}
function labels(slide, list) {
  // 앞에 긴 보기 글이 있는 칸은, 칸에 적힌 도움말(data-hint)이 더 알아보기 쉬워요.
  const brief = (n) => { const t = askOf(n, slide); return t.length > 90 ? n.dataset.hint || `${t.slice(0, 80)}…` : t; };
  const asks = list.map((n) => n.dataset.label || (tick(n) ? n.getAttribute('aria-label') : '') || brief(n) || n.getAttribute('aria-label') || '');
  return list.map((n, i) => {
    let label = asks[i];
    const same = asks.filter((x) => x === label).length > 1;
    if (!label) label = `${i + 1}번째 칸${n.dataset.hint ? ` (${n.dataset.hint})` : ''}`;
    else if (same) label += n.dataset.hint && n.dataset.hint !== label ? ` (${n.dataset.hint})` : ` (${asks.slice(0, i + 1).filter((x) => x === asks[i]).length})`;
    return { id: n.dataset.blank, tick: tick(n), label };
  });
}
const read1 = new Map();
// 올린 자료는 올릴 때 적어 둔 활동지 목록(shelf)을 써서, 자료 전체를 다시 받지 않아요.
// 예전에 올려서 질문 없이 '3번째 칸'으로만 적힌 자료는, 자료를 한 번 읽어 질문을 찾아요(fb를 준 교사 화면에서만).
export async function lessonSheets(base, id, course, fb) {
  const l = course && allLessons(course).find((x) => x.id === id);
  if (l?.info) {
    const list = JSON.parse(l.info.sheets || '[]'), key = `${id}|${l.info.at}`;
    if (!fb || !list.some((s) => s.cells.some((c) => /^\d+번째 칸/.test(c.label)))) return list;
    if (!read1.has(key)) {
      read1.set(key, import('./material.js').then((m) => m.readMaterial(fb, course, id)).then((html) => {
        const now = new Map(sheetsOf(new DOMParser().parseFromString(html || '', 'text/html')).flatMap((s) => s.cells.map((c) => [`${s.id}|${c.id}`, c.label])));
        return list.map((s) => ({ ...s, cells: s.cells.map((c) => ({ ...c, label: now.get(`${s.id}|${c.id}`) || c.label })) }));
      }).catch((e) => { console.warn(e); read1.delete(key); return list; }));
    }
    return read1.get(key);
  }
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
