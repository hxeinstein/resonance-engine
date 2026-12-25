// 교사 조작판의 '학생 암호'와 '활동지 글' 화면
import { el, allLessons, lessonName } from './engine.js';
import { sidOf, lockText } from './account.js';
import { lessonSheets, forgetSheets, untilText } from './sheets.js';
import { xlsx, download, tsv } from './xlsx.js';
import { wipeCard } from './records.js';
import { SEATS, rosterOf, watchRoster, readNames, keepNames, parseNames } from './roster.js';

const CLASSES = 8, WAIT = 10 * 60e3; // 잠깐 열어 주는 시간
const TEXTS = '+text', PENS = '+pen', EXTRA = { [TEXTS]: '글상자에 쓴 글', [PENS]: '펜 필기' }; // 글칸 이름에는 +를 못 써서 겹치지 않아요
const button = (text, onclick, kind = '') => el('button', { class: `r-btn ${kind}`, type: 'button', onclick }, text);
// 되돌리기 어려운 일은 두 번 눌러야 해요.
export function sure(text, ask, act, kind = '') {
  let t = 0;
  const calm = () => { clearTimeout(t); t = 0; b.textContent = text; b.classList.toggle('r-danger', kind === 'r-danger'); };
  const b = button(text, () => { if (t) { calm(); act(); } else { b.textContent = ask; b.classList.add('r-danger'); t = setTimeout(calm, 4000); } }, kind);
  return b;
}
export function classPicker(pick) {
  const row = el('div', { class: 't-classes t-wide' });
  for (let i = 1; i <= CLASSES; i++) row.append(el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => row.choose(i) }, `${i}반`));
  row.choose = (c) => { [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === c))); pick(c); };
  return row;
}

// 수업을 시작하거나 차시를 바꿀 때, 그 차시의 활동지 목록을 학생 주머니에 넣어요. 수업 뒤에는 data-after가 붙은 장(통통 주머니)만 고치고, 나머지는 보기만 해요. 마감 시각은 건드리지 않아요.
export async function stock(fb, course, base, c, lesson) {
  const sheets = await lessonSheets(base, lesson, course);
  if (sheets.length) await fb.db.set(fb.at(`${course.id}/classes/${c}/pocket/${lesson}/slides`), Object.fromEntries(sheets.map((s) => [s.id, { title: s.title, after: !!s.after }])));
}

// ---------- 명단·암호 ----------
export function pinsView(fb, course, first) {
  const at = (p) => fb.at(`pins/${course.id}/${p}`);
  let cls = null, stops = [], set = {}, fail = {}, open = {}, roster = rosterOf(null), offset = 0, picked = null, nick = {};
  const msg = el('p', { class: 'r-msg', role: 'alert' }), tally = el('h2', {}, '반을 골라 주세요'), grid = el('div', { class: 't-grid' }), side = el('div', { class: 't-pick', hidden: true });
  const guard = (fn) => async () => { msg.textContent = ''; try { await fn(); } catch (e) { console.error(e); msg.textContent = '처리하지 못했어요. 인터넷과 로그인 상태를 확인해 주세요.'; } };
  const lockOf = (f) => lockText(f, Date.now() + offset);
  const windowOf = (sid) => (open[sid]?.until > Date.now() + offset ? open[sid] : null);
  const reset = async (sid, num) => {
    const signins = (await fb.db.get(at('signin'))).val() || {};
    await fb.db.update(at(''), {
      [`secret/${sid}`]: null, [`fail/${sid}`]: null, [`open/${sid}`]: null, [`pinset/${cls}/${num}`]: null,
      ...Object.fromEntries(Object.entries(signins).filter(([, s]) => s.sid === sid).map(([uid]) => [`signin/${uid}`, null])),
    });
  };
  const letIn = async (sid) => {
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await fb.db.set(at(`open/${sid}`), { code, until: Date.now() + offset + WAIT });
  };
  const rollAt = (p) => fb.at(`${course.id}/roster/${cls}${p}`);
  let drawn = '';
  function draw() {
    if (!cls) return;
    const { nums, out, count } = roster, seats = Array.from({ length: SEATS }, (_, i) => i + 1).filter((n) => n <= count || set[n]);
    const yes = nums.filter((n) => set[n]).length, f = (n) => fail[sidOf(cls, n)];
    const now = JSON.stringify([cls, roster, set, picked, nick, seats.map((n) => [lockOf(f(n)), windowOf(sidOf(cls, n))])]);
    if (now === drawn) return;
    drawn = now;
    tally.textContent = `${cls}반 ${nums.length}명 · 암호 정함 ${yes}명 · 안 정함 ${nums.length - yes}명`;
    grid.replaceChildren(...seats.map((n) => {
      const lock = lockOf(f(n)), win = windowOf(sidOf(cls, n)), name = nick[n] ? el('i', {}, nick[n]) : null, press = { type: 'button', 'aria-pressed': String(picked === n), onclick: () => { picked = n; draw(); } };
      if (!nums.includes(n)) return el('button', { ...press, class: 't-seat gone' }, String(n), el('small', {}, '빠짐'), name);
      return el('button', { ...press, class: `t-seat${lock ? ' away' : set[n] ? ' on' : ' dup'}` }, String(n), el('small', {}, lock || (set[n] ? '정함' : win ? '열림' : '안 정함')), name);
    }));
    side.hidden = !picked;
    if (!picked) return;
    const sid = sidOf(cls, picked), win = windowOf(sid), n = picked;
    const head = el('h2', {}, `${cls}반 ${n}번 (${sid})`);
    if (!nums.includes(n)) {
      side.replaceChildren(head, el('p', {}, n > count ? '마지막 번호보다 뒤의 번호예요. 우리 반이면 아래에서 마지막 번호를 늘려 주세요.' : '명단에서 뺀 번호예요. 로그인할 수 없고 모둠에도 들어가지 않아요.'),
        ...(out.includes(n) ? [el('div', { class: 't-row' }, button('다시 넣기', guard(() => fb.db.remove(rollAt(`/out/${n}`))), 'r-primary'))] : []), el('p', { class: 't-hint' }, "써 둔 글은 그대로 있어요. '활동지 글'에서 볼 수 있어요."));
      return;
    }
    side.replaceChildren(head, ...(set[n]
      ? [el('p', {}, lockOf(f(n)) ? '여러 번 틀려서 막혀 있어요. 학생이 암호를 알면 잠금만 풀고, 잊었으면 초기화하세요.' : '암호를 정했어요. 암호는 아무에게도 보이지 않아요.'),
        el('div', { class: 't-row' }, lockOf(f(n)) ? button('잠금만 풀기', guard(() => fb.db.remove(at(`fail/${sid}`))), 'r-primary') : null, sure('암호 초기화', '정말 초기화할까요?', guard(() => reset(sid, n)))),
        el('p', { class: 't-hint' }, '초기화하면 학생이 암호를 새로 정해야 해요. 써 둔 글은 그대로 남아요.')]
      : win
        ? [el('p', {}, '이 번호를 학생에게 알려 주세요. 수업 코드 칸에 넣으면 암호를 정할 수 있어요.'), el('div', { class: 't-code' }, win.code), el('p', { class: 't-hint' }, `${untilText(win.until)}까지 쓸 수 있어요.`),
          el('div', { class: 't-row' }, button('닫기', guard(() => fb.db.remove(at(`open/${sid}`)))))]
        : [el('p', {}, '아직 암호를 안 정했어요. 수업 시간에는 수업 코드로 바로 정할 수 있어요.'),
          el('div', { class: 't-row' }, button('잠깐 열기(10분)', guard(() => letIn(sid)), 'r-primary')),
          el('p', { class: 't-hint' }, '수업 시간이 아닐 때 이 학생만 암호를 정하게 해 줘요.')]),
      el('div', { class: 't-row' }, sure('명단에서 빼기(전출)', '정말 뺄까요?', guard(() => fb.db.set(rollAt(`/out/${n}`), true)))),
      el('p', { class: 't-hint' }, '빼면 로그인과 모둠에서 빠져요. 써 둔 글은 남고, 언제든 다시 넣을 수 있어요.'));
  }
  const choose = (c) => {
    stops.forEach((s) => s());
    cls = c; set = {}; picked = null; drawn = ''; names.value = readNames(course, c); nick = parseNames(names.value, c); rollNote();
    stops = [
      fb.db.onValue(at(`pinset/${c}`), (s) => { set = s.val() || {}; if (Array.isArray(set)) set = { ...set }; draw(); }),
      fb.db.onValue(at('fail'), (s) => { fail = s.val() || {}; draw(); }),
      fb.db.onValue(at('open'), (s) => { open = s.val() || {}; draw(); }),
      watchRoster(fb, course, c, (r) => { roster = r; sizePick.value = String(r.count); rollNote(); draw(); }),
    ];
  };
  const sizePick = el('select', { 'aria-label': '마지막 번호', onchange: guard(async () => { if (cls) await fb.db.set(rollAt('/count'), Number(sizePick.value)); }) },
    ...Array.from({ length: SEATS }, (_, i) => el('option', { value: String(i + 1) }, `${i + 1}번`)));
  // 이름은 이 컴퓨터에만 두고, 단추를 누르면 번호만 인터넷 명단에 맞춰요.
  const names = el('textarea', { rows: '8', 'aria-label': '이름 명단', placeholder: '1\t김하나\n2\t이두리', spellcheck: 'false', autocomplete: 'off', oninput: () => {
    if (!cls) return;
    if (!keepNames(course, cls, names.value)) msg.textContent = '이 브라우저에는 이름을 저장할 수 없어요.';
    nick = parseNames(names.value, cls); rollNote(); draw();
  } });
  const rollWord = el('p', { class: 't-hint' });
  const fit = button('이 명단대로 번호 맞추기', guard(async () => {
    const list = Object.keys(nick).map(Number), last = Math.max(...list);
    await fb.db.set(rollAt(''), { count: last, out: Object.fromEntries(Array.from({ length: last }, (_, i) => i + 1).filter((n) => !list.includes(n)).map((n) => [n, true])) });
  }), 'r-primary');
  function rollNote() {
    const list = Object.keys(nick).map(Number), lines = names.value.split('\n').filter((l) => l.trim()).length, same = list.join() === roster.nums.join();
    fit.disabled = !list.length || same;
    rollWord.textContent = !lines ? '' : `${list.length}명을 읽었어요.${lines > list.length ? ` 번호가 없거나 겹친 ${lines - list.length}줄은 뺐어요.` : ''}${list.length && same ? ' 지금 명단과 같아요.' : ''}`;
  }
  fb.db.onValue(fb.at('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  const timer = setInterval(draw, 5000), picker = classPicker(choose);
  const node = el('main', { class: 't-page' }, picker, msg,
    el('div', { class: 't-two' },
      el('section', { class: 't-card' }, tally, grid, el('p', { class: 't-hint' }, '번호를 누르면 암호를 초기화하거나, 전출 간 번호를 뺄 수 있어요.'), el('label', { class: 't-size' }, '마지막 번호', sizePick)), side),
    el('section', { class: 't-card t-roll' }, el('h2', {}, '이름 명단 (이 컴퓨터에만 저장)'), el('p', {}, '구글 시트나 엑셀에서 번호와 이름 두 칸을 복사해서 붙여 넣으세요. 이름은 인터넷에 올라가지 않고, 이 컴퓨터의 이 브라우저에만 남아요. 칸을 비우면 지워져요.'), names, rollWord, el('div', { class: 't-row' }, fit)));
  if (first) picker.choose(first);
  return { node, stop() { clearInterval(timer); stops.forEach((s) => s()); }, cls: () => cls };
}

// ---------- 활동지 글 ----------
export function worksView(fb, course, base, first) {
  const lessons = allLessons(course), titleOf = (id) => { const l = lessons.find((x) => x.id === id); return l ? lessonName(l) : id; };
  const room = (c, p) => fb.at(`${course.id}/classes/${c}/${p}`);
  let cls = null, data = {}, pocket = {}, nums = [], lesson = null, num = null, tab = 'lesson', turn = 0, book = {}, taught = {}, wiping = false, nick = {};
  const msg = el('p', { class: 'r-msg', role: 'alert' }), body = el('div', {});
  const guard = (fn) => async () => { msg.textContent = ''; try { await fn(); } catch (e) { console.error(e); msg.textContent = '처리하지 못했어요. 인터넷과 로그인 상태를 확인해 주세요.'; } };
  const ids = (d, p) => [...new Set([...lessons.map((l) => l.id).filter((id) => d[id] || p[id]), ...Object.keys(d)])];

  // 차시 파일에 적힌 활동지와 저장된 글을 맞춰요. 파일에서 빠지거나 이름이 바뀐 칸에 쓴 글도 버리지 않고 뒤에 붙여요.
  async function load(c) {
    const [s, p, r, gs, gi, hs, hi, op, pr] = await Promise.all([fb.db.get(room(c, 'sheets')), fb.db.get(room(c, 'pocket')), fb.db.get(fb.at(`${course.id}/roster/${c}`)), ...['groupSets', 'groupInk', 'handouts', 'handoutInk', 'opened', 'progress'].map((k) => fb.db.get(room(c, k)))]);
    const d = {}, books = {}, teams = {};
    const note = (l, sl, n, b, v) => { (((d[l] ??= {})[sl] ??= {})[n] ??= {})[b] = v; };
    // 펜으로 쓴 것은 획 수만, 글상자는 글을 한 칸에 모아요. 모둠에서는 그 번호가 쓴 것만 세요.
    const hand = (box, by) => {
      let pens = 0; const said = [];
      box.child('strokes').forEach((x) => { if (!by || x.val().by === by) pens++; });
      box.child('texts').forEach((x) => { const t = x.val(); if ((!by || t.by === by) && t.text?.trim()) said.push(t.text.trim()); });
      return [pens ? `펜으로 씀 (${pens}획)` : '', said.join(' / ')];
    };
    const both = (l, sl, n, box, by) => { const [pens, said] = hand(box, by); if (said) note(l, sl, n, TEXTS, said); if (pens) note(l, sl, n, PENS, pens); };
    const membersOf = (set, g) => { const list = []; gs.child(`${set}/of`).forEach((m) => { if (String(m.val()) === String(g)) list.push(m.key); }); return list; };
    const when = (t) => { const x = new Date(t); return `${x.getMonth() + 1}/${x.getDate()}`; };
    // 번호만 있는 가지는 배열로 올 수 있어서, 하나씩 옮겨 담아요.
    s.forEach((l) => { l.forEach((sl) => { sl.forEach((n) => { n.child('blanks').forEach((b) => { note(l.key, sl.key, n.key, b.key, b.val()); }); both(l.key, sl.key, n.key, n); }); }); });
    // 모둠 판: 글칸은 함께 쓴 것이라 모둠원 모두에게 넣어요.
    gi.forEach((l) => { l.forEach((sl) => { sl.forEach((set) => { set.forEach((g) => {
      const id = `${sl.key}~${set.key}`, made = gs.child(`${set.key}/made`).val();
      (teams[l.key] ??= {})[id] = { of: sl.key, made, name: `모둠 판 ${when(made)}` };
      for (const n of membersOf(set.key, g.key)) { g.child('blanks').forEach((b) => { note(l.key, id, n, b.key, b.val()); }); both(l.key, id, n, g, n); }
    }); }); }); });
    hi.forEach((paper) => {
      const h = hs.child(paper.key).val();
      if (!h) return;
      paper.forEach((g) => { g.forEach((page) => { for (const n of membersOf(h.groupSet, g.key)) {
        const file = (course.handouts || []).find((x) => x.id === h.assign?.[g.key]), id = `${paper.key}~${page.key}`;
        (teams[h.lesson] ??= {})[id] = { made: h.made, name: `나눠 준 자료 ${when(h.made)} · ${page.key}쪽` };
        both(h.lesson, id, n, page, n);
        if (file && d[h.lesson]?.[id]?.[n]) for (const k of [TEXTS, PENS]) if (d[h.lesson][id][n][k]) d[h.lesson][id][n][k] += ` [${file.title}]`;
      } }); });
    });
    const pk = p.val() || {};
    await Promise.all(ids(d, pk).map(async (id) => {
      let list = [];
      try { list = (await lessonSheets(base, id, course, fb)).map((x) => ({ ...x, cells: [...x.cells] })); } catch (e) { console.warn(e); }
      for (const [k, t] of Object.entries(teams[id] || {}).sort((a, b) => a[1].made - b[1].made)) {
        if (!d[id]?.[k]) continue;
        const from = list.find((x) => x.id === t.of);
        list.push({ id: k, title: t.of ? `${from?.title || (/^b/.test(t.of) ? '빈 판서 장' : t.of)} (${t.name})` : t.name, after: false, cells: from ? from.cells.filter((x) => !EXTRA[x.id]).map((x) => ({ ...x })) : [] });
      }
      for (const [sl, byNum] of Object.entries(d[id] || {})) {
        let page = list.find((x) => x.id === sl);
        if (!page) list.push(page = { id: sl, title: `${pk[id]?.slides?.[sl]?.title || sl} (지금 자료에는 없는 활동지)`, after: false, cells: [] });
        for (const b of new Set(Object.values(byNum).flatMap(Object.keys))) if (!page.cells.some((x) => x.id === b)) page.cells.push({ id: b, label: EXTRA[b] || `지금 자료에는 없는 칸 (${b})` });
        page.cells.sort((a, b) => (Object.keys(EXTRA).indexOf(a.id)) - (Object.keys(EXTRA).indexOf(b.id)));
      }
      books[id] = list;
    }));
    return { d, pk, nums: rosterOf(r.val()).nums, books, taught: { ...op.val(), ...pr.val() } };
  }
  const answer = (cell, v) => (cell.tick ? (v === '1' ? '✓' : v) : v);
  // 표 한 줄: 학번, (이름), 차시, 활동지, 질문, 답. 이름은 이 컴퓨터에 이름 명단이 있을 때만 넣어요.
  const namesOf = (c) => parseNames(readNames(course, c), c), called = (n) => (nick[n] ? `${n} ${nick[n]}` : String(n));
  const HEAD = ['학번', '차시', '활동지', '질문', '답'], WIDE = [8, 34, 28, 36, 70];
  const withNames = (c, list) => { const map = namesOf(c); return Object.values(map).some(Boolean) ? { head: ['학번', '이름', ...HEAD.slice(1)], wide: [8, 10, ...WIDE.slice(1)], rows: list.map(([sid, ...r]) => [sid, map[Number(sid.slice(2))] || '', ...r]) } : { head: HEAD, wide: WIDE, rows: list }; };
  function rows(c, set, { nums, only } = {}) {
    const out = [];
    for (const id of only ? [only] : ids(set.d, set.pk)) for (const page of set.books[id] || []) for (const cell of page.cells) {
      for (const [n, blanks] of Object.entries(set.d[id]?.[page.id] || {})) if ((!nums || nums.includes(Number(n))) && blanks[cell.id]) out.push([sidOf(c, n), titleOf(id), page.title, cell.label, answer(cell, blanks[cell.id])]);
    }
    return out.map((r, i) => [r, i]).sort(([a, i], [b, j]) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : i - j)).map(([r]) => r);
  }
  const now = () => ({ d: data, pk: pocket, books: book });
  const day = () => new Date().toLocaleDateString('sv');
  const copy = (list) => guard(async () => {
    if (!list.length) { msg.textContent = '복사할 글이 없어요.'; return; }
    const t = withNames(cls, list);
    await navigator.clipboard.writeText(tsv([t.head, ...t.rows]));
    msg.textContent = `${list.length}칸을 복사했어요. 엑셀이나 한글에 붙여 넣으세요.`;
  });
  const save = (list, name) => guard(async () => {
    if (!list.length) { msg.textContent = '내려받을 글이 없어요.'; return; }
    const t = withNames(cls, list);
    download(xlsx([{ name: '활동지 글', widths: t.wide, rows: [t.head, ...t.rows] }]), `${name} ${day()}.xlsx`);
  });

  const range = () => Array.from({ length: SEATS }, (_, i) => i + 1).filter((n) => nums.includes(n) || Object.values(data).some((l) => Object.values(l).some((s) => s[n])));
  const wrote = (n) => Object.values(data).some((l) => Object.values(l).some((s) => s[n]));
  function deadline() {
    const p = pocket[lesson], after = p && Object.values(p.slides || {}).some((s) => s.after);
    if (!p) return el('p', { class: 't-hint' }, '이 차시는 아직 이 반에서 수업하지 않았어요. 수업을 시작하면 학생 주머니에 들어가요.');
    if (!after) return el('p', { class: 't-hint' }, '이 차시에는 수업 뒤에도 쓰는 활동지가 없어요. 모두 수업 중에만 써요.');
    const closed = p.until && p.until <= Date.now(), pad = (x) => String(x).padStart(2, '0'), d = new Date(p.until && !closed ? p.until : Date.now() + 7 * 864e5);
    if (!p.until || closed) d.setHours(23, 59);
    const when = el('input', { type: 'datetime-local', 'aria-label': '마감 시각', value: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` });
    const set = (v) => guard(async () => { const c = cls, l = lesson; await fb.db.set(room(c, `pocket/${l}/until`), v()); if (c === cls) { pocket[l].until = v() ?? undefined; draw(); } });
    const time = () => { const t = new Date(when.value).getTime(); if (!t) throw new Error('마감 시각이 비었어요'); return t; };
    return el('div', { class: 't-due' }, el('strong', {}, closed ? `마감됨 (${untilText(p.until)})` : p.until ? `${untilText(p.until)}에 마감` : '집에서 쓰기 열려 있음 · 마감 없음'),
      when, button('이 시각에 마감', set(time)), closed || p.until ? button(closed ? '다시 열기' : '마감 없애기', set(() => null)) : null, closed ? null : button('지금 마감', () => { const t = Date.now(); set(() => t)(); }));
  }
  function byLesson() {
    // 활동지가 있는 차시, 활동지는 없어도 수업한 차시, 방탈출을 차시 차례대로 보여요. 처음에는 활동지가 있는 마지막 차시예요.
    const sheets = ids(data, pocket), games = lessons.filter((l) => l.kind === 'escape' && l.ready).map((l) => l.id);
    const list = [...new Set([...lessons.map((l) => l.id).filter((id) => sheets.includes(id) || games.includes(id) || taught[id]), ...sheets])];
    if (!list.length) return [el('p', { class: 'r-empty' }, '아직 이 반에는 활동지가 없어요.')];
    if (!list.includes(lesson)) lesson = sheets.at(-1) || list.at(-1);
    const pick = el('select', { 'aria-label': '차시', onchange: () => { lesson = pick.value; wiping = false; draw(); } }, ...list.map((id) => el('option', { value: id }, titleOf(id))));
    pick.value = lesson;
    const wipe = button('기록 지우기', () => { wiping = !wiping; draw(); }), name = titleOf(lesson);
    wipe.setAttribute('aria-expanded', String(wiping));
    const card = wiping ? wipeCard({ fb, course, cls, lesson, name, sure, done: () => { wiping = false; guard(fetchAll)().then(() => { if (!msg.textContent) msg.textContent = `${name} 기록을 지웠어요.`; }); }, fail: (e) => { console.error(e); msg.textContent = '처리하지 못했어요. 인터넷과 로그인 상태를 확인해 주세요.'; } }) : '';
    if (games.includes(lesson)) {
      return [el('div', { class: 't-tools' }, pick, el('a', { class: 'r-btn r-primary', target: '_blank', href: new URL(`lessons/${lesson}.html?live=grid&class=${cls}&past=1`, base).href }, '오답 통계 보기'), wipe), card,
        el('p', { class: 't-hint' }, '방탈출에는 활동지가 없어요. 모둠이 문제마다 어떤 답을 틀렸는지 볼 수 있어요.')];
    }
    const lines = rows(cls, now(), { only: lesson });
    return [el('div', { class: 't-tools' }, pick, button('복사', copy(lines)), button('엑셀 받기', save(lines, `${cls}반 ${titleOf(lesson)}`)), el('a', { class: 'r-btn', target: '_blank', href: new URL(`lessons/${lesson}.html?live=grid&class=${cls}&past=1`, base).href }, '펜 필기·모둠 판 보기'), wipe), card, deadline(),
      ...(book[lesson] || []).map((page) => {
        const got = data[lesson]?.[page.id] || {}, yes = range().filter((n) => got[n]), no = range().filter((n) => !got[n]);
        const said = (cell) => yes.filter((n) => got[n][cell.id]), full = page.cells.filter((c) => said(c).length), empty = page.cells.filter((c) => !said(c).length);
        if (!page.cells.length && !yes.length) return el('section', { class: 't-card' }, el('h2', {}, page.title), el('p', { class: 't-hint' }, '글칸이 없는 활동이에요. 학생이 펜이나 글상자로 쓰면 여기에 나와요.'));
        return el('section', { class: 't-card' }, el('h2', {}, page.title, page.after ? el('span', { class: 't-tag' }, '수업 뒤에도') : null),
          el('p', { class: 't-who' }, el('b', {}, `쓴 번호 ${yes.length}명`), ` ${yes.map(called).join(', ') || '없음'}`),
          el('p', { class: 't-who' }, el('b', {}, `안 쓴 번호 ${no.length}명`), ` ${no.map(called).join(', ') || '없음'}`, no.length && yes.length ? el('button', { class: 't-mini', type: 'button', 'aria-label': '안 쓴 번호 복사', onclick: guard(async () => { await navigator.clipboard.writeText(no.map(called).join(', ')); msg.textContent = `안 쓴 번호 ${no.length}명을 복사했어요.`; }) }, '복사') : null),
          ...full.map((cell) => el('details', { open: true }, el('summary', {}, `${cell.label} (${said(cell).length}명)`), el('dl', { class: `t-says${Object.values(nick).some(Boolean) ? ' t-named' : ''}` }, ...said(cell).flatMap((n) => [el('dt', {}, el('button', { type: 'button', title: '이 학생 글만 보기', onclick: () => { num = n; tab = 'one'; draw(); } }, `${n}번${nick[n] ? ` ${nick[n]}` : ''}`)), el('dd', {}, answer(cell, got[n][cell.id]))])))),
          empty.length ? el('details', { class: 't-none' }, el('summary', {}, `아직 아무도 안 쓴 칸 ${empty.length}개`), el('ul', {}, ...empty.map((c) => el('li', {}, c.label)))) : null);
      })];
  }
  function byStudent() {
    const seats = el('div', { class: 't-grid t-small' }, ...range().map((n) => el('button', { type: 'button', class: `t-seat${wrote(n) ? ' on' : ''}`, 'aria-pressed': String(num === n), onclick: () => { num = n; draw(); } }, String(n), nick[n] ? el('i', {}, nick[n]) : null)));
    if (!num) return [seats, el('p', { class: 'r-empty' }, '번호를 누르면 그 학생이 쓴 글만 모아서 보여요.')];
    const lines = rows(cls, now(), { nums: [num] });
    return [seats, el('div', { class: 't-tools' }, el('strong', {}, `${cls}반 ${num}번${nick[num] ? ` ${nick[num]}` : ''} · ${lines.length}칸`), button('복사', copy(lines)), button('엑셀 받기', save(lines, `${sidOf(cls, num)} 활동지 글`))),
      ...ids(data, pocket).filter((id) => Object.values(data[id] || {}).some((s) => s[num])).map((id) => el('section', { class: 't-card' }, el('h2', {}, titleOf(id)),
        ...book[id].filter((page) => data[id][page.id]?.[num]).map((page) => el('div', {}, el('h3', {}, page.title),
          el('dl', { class: 't-one' }, ...page.cells.filter((c) => data[id][page.id][num][c.id]).flatMap((c) => [el('dt', {}, c.label), el('dd', {}, answer(c, data[id][page.id][num][c.id]))])))))),
      ...(lines.length ? [] : [el('p', { class: 'r-empty' }, '이 학생이 쓴 글이 아직 없어요.')])];
  }
  function draw() {
    if (!cls) return;
    const tabs = [['lesson', '차시별로 보기'], ['one', '학생 한 명 보기']].map(([k, name]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; draw(); } }, name));
    body.replaceChildren(el('div', { class: 'r-tabs', role: 'tablist' }, ...tabs, el('span', { class: 't-gap' }), button('새로 고침', guard(() => { forgetSheets(); return fetchAll(); })), button(`${cls}반 전체 엑셀 받기`, save(rows(cls, now()), `${cls}반 활동지 글`))), ...(tab === 'one' ? byStudent() : byLesson()));
  }
  async function fetchAll() {
    const mine = ++turn, c = cls;
    // 차시 파일이 바뀌었으면(활동지 추가, data-after) 학생 주머니 목록도 새로 맞춰요.
    const before = (await fb.db.get(room(c, 'pocket'))).val() || {};
    await Promise.all(Object.keys(before).map((id) => stock(fb, course, base, c, id).catch((e) => console.warn(e))));
    const got = await load(c);
    if (mine !== turn) return;
    data = got.d; pocket = got.pk; nums = got.nums; book = got.books; taught = got.taught;
    draw();
  }
  const picker = classPicker((c) => { cls = c; nick = namesOf(c); num = null; lesson = null; wiping = false; body.replaceChildren(el('p', { class: 'r-empty' }, '글을 모으는 중이에요…')); guard(fetchAll)(); });

  // ---------- 새 학년도 ----------
  // 같은 학번을 새 학생이 쓰게 되므로, 지난 글을 모두 내려받은 뒤에만 비울 수 있어요.
  const year = el('details', { class: 't-card t-year' }, el('summary', {}, '새 학년도 준비'));
  const word = el('input', { type: 'text', 'aria-label': '확인 글자', placeholder: '비우기', autocomplete: 'off' });
  const wipe = button('모두 비우기', guard(async () => {
    if (word.value.trim() !== '비우기') { msg.textContent = "빈칸에 '비우기'라고 써 주세요."; return; }
    if (Object.keys((await fb.db.get(fb.at(`${course.id}/codes`))).val() || {}).length) { msg.textContent = '수업이 켜져 있어요. 수업을 끝낸 뒤에 해 주세요.'; return; }
    await clearYear(fb, course);
    word.value = ''; wipe.disabled = true;
    msg.textContent = '학생 글과 암호, 이 컴퓨터의 이름 명단을 모두 비웠어요.';
    if (cls) await fetchAll();
  }), 'r-danger');
  wipe.disabled = true;
  year.append(el('p', {}, '3월에 새 학생이 같은 학번을 쓰기 전에 해 주세요. 먼저 8개 반의 글을 엑셀로 받고, 그다음에 학생 글과 암호, 빠진 번호, 이 컴퓨터의 이름 명단을 비워요. 선생님 필기와 진도는 그대로 남아요.'),
    el('div', { class: 't-row' }, button('① 8개 반 글 엑셀로 받기', guard(async () => {
      const books = [];
      for (let c = 1; c <= CLASSES; c++) { const got = await load(c), t = withNames(c, rows(c, got)); books.push({ name: `${c}반`, widths: t.wide, rows: [t.head, ...t.rows] }); }
      download(xlsx(books), `활동지 글 전체 ${day()}.xlsx`);
      wipe.disabled = false;
      msg.textContent = '받은 엑셀 파일을 열어서 확인한 다음에 비워 주세요.';
    }))), el('p', {}, "② 비우면 되돌릴 수 없어요. 엑셀 파일을 확인했으면 빈칸에 '비우기'라고 쓰고 눌러 주세요."), el('div', { class: 't-row' }, word, wipe));

  const node = el('main', { class: 't-page' }, picker, msg, body, year);
  if (first) picker.choose(first);
  return { node, stop() { turn++; }, cls: () => cls };
}

async function clearYear(fb, course) {
  const changes = {};
  for (let c = 1; c <= CLASSES; c++) for (const k of ['sheets', 'pocket', 'opened', 'members', 'permissions', 'groupSets', 'groupInk', 'handouts', 'handoutInk', 'handoutAt', 'escape']) changes[`${course.id}/classes/${c}/${k}`] = null;
  for (let c = 1; c <= CLASSES; c++) {
    const ink = await fb.db.get(fb.at(`${course.id}/classes/${c}/ink`));
    ink.forEach((l) => { l.forEach((s) => {
      const root = `${course.id}/classes/${c}/ink/${l.key}/${s.key}`;
      if (s.hasChild('shared')) changes[`${root}/shared`] = null;
      s.child('texts').forEach((t) => { if ((t.val().by || 't') !== 't') changes[`${root}/texts/${t.key}`] = null; });
    }); });
  }
  const [set, fail, signin] = await Promise.all(['pinset', 'fail', 'signin'].map((k) => fb.db.get(fb.at(`pins/${course.id}/${k}`))));
  set.forEach((c) => { c.forEach((n) => { changes[`pins/${course.id}/secret/${sidOf(c.key, n.key)}`] = null; }); });
  fail.forEach((s) => { changes[`pins/${course.id}/fail/${s.key}`] = null; });
  signin.forEach((s) => { changes[`pins/${course.id}/signin/${s.key}`] = null; });
  for (const k of ['pinset', 'open', 'guess']) changes[`pins/${course.id}/${k}`] = null;
  // 작년에 빠진 번호와 이 컴퓨터에 적어 둔 이름도 비워요. 마지막 번호는 남겨요.
  for (let c = 1; c <= CLASSES; c++) changes[`${course.id}/roster/${c}/out`] = null;
  await fb.db.update(fb.at('/'), changes);
  for (let c = 1; c <= CLASSES; c++) keepNames(course, c, '');
}
