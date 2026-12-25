// 함께 쓰는 판: 내 활동지, 모둠 판, 모둠 자료, 발표. '지금 이 화면에 누구의 판이 보이고 내가 쓸 수 있는지'를 여기 한 곳에서 정해요.
// 판은 모두 같은 모양이에요: {자리}/strokes(펜) · texts(글상자) · blanks(글칸) · marks(선생님이 덧쓴 것)
//   내 활동지  sheets/{차시}/{슬라이드}/{번호}
//   모둠 판    groupInk/{차시}/{슬라이드}/{편성}/{모둠}
//   모둠 자료  handoutInk/{배부}/{모둠}/{쪽}
import { el, decode, drawStroke, follow, lessonInfo, bookTitle } from './engine.js';
import { cells, desk, fillCell, squeeze, tryCells, untilText } from './sheets.js';
import { rosterOf, watchRoster } from './roster.js';

export const kindOf = (slide) => (slide.classList.contains('r-board') ? 'board' : slide.dataset.type || 'normal');
export const since = (at, offset = 0) => { const t = Math.max(0, Math.floor((Date.now() + offset - (at || Date.now())) / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const day = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
const paperOf = (course, id) => (course.handouts || []).find((h) => h.id === id);

// ---------- 지금 쓰는 모둠 편성과 배부 자료를 이어 받아요 ----------
export function links(fb, at, again) {
  const on = {};
  const hold = (kind, id) => {
    if ((on[kind]?.id || null) === (id || null)) return;
    on[kind]?.stop?.();
    on[kind] = null;
    if (!id) return;
    const h = on[kind] = { id, value: null };
    h.stop = fb.db.onValue(at(`${kind}/${id}`), (s) => { h.value = s.val(); again(); }, () => {});
  };
  return {
    take(s) { hold('groupSets', s.groupSet); hold('handouts', s.handout); },
    get set() { return on.groupSets?.value || null; },
    get paper() { return on.handouts?.value || null; },
  };
}

// ---------- 장면: 누구의 판이 보이는지 ----------
// num: 학생 번호(발표 화면은 빈 글자). s.spotlight: '12'(학생) 또는 'g3'(모둠), s.spotBy: 모둠에서 발표하는 한 사람
export function scene(ctx, s, num, link) {
  const L = ctx.lesson, live = !!s?.live;
  const group = live && s.groupSet && num && link.set?.of?.[num] ? String(link.set.of[num]) : '';
  const spot = (live && s.spotlight) || '', team = spot[0] === 'g' ? spot.slice(1) : '';
  const lead = !!spot && !!num && (team ? team === group && (!s.spotBy || s.spotBy === num) : spot === num);
  const shown = spot ? team : group;
  const paper = live && s.handout && shown ? paperOf(ctx.course, link.paper?.assign?.[shown]) || null : null;
  const board = (slide) => {
    if (!slide || !live) return null;
    const id = slide.dataset.id;
    if (slide.dataset.type === 'handout') return shown ? { path: `handoutInk/${s.handout}/${shown}/${slide.dataset.page}`, write: !spot || lead, by: num } : null;
    const kind = kindOf(slide);
    if (kind !== 'sheet' && kind !== 'board') return null;
    if (spot && id === s.slide) {
      if (team) return { path: `groupInk/${L}/${id}/${s.groupSet}/${team}`, write: lead, by: num, team, quick: true };
      return kind === 'sheet' ? { path: `sheets/${L}/${id}/${spot}`, write: lead, quick: true } : null;
    }
    if (s.groupSet && num && !link.set) return null; // 편성을 받는 중
    if (group) return { path: `groupInk/${L}/${id}/${s.groupSet}/${group}`, write: true, by: num, team: group, quick: true };
    return kind === 'sheet' && num ? { path: `sheets/${L}/${id}/${num}`, write: true } : null;
  };
  return { spot, lead, group, paper, board, spotName: team ? `${team}모둠${s.spotBy ? ` ${s.spotBy}번` : ''}` : `${spot}번` };
}

export const endGroups = (s, fb) => ({
  'session/groupSet': null, 'session/groupAt': null, 'session/handout': null, 'session/allPage': null,
  'session/groupLast': s?.groupSet || null, 'session/groupEnd': fb.db.serverTimestamp(),
  'session/spotlight': null, 'session/spotBy': null, 'session/spotPage': null,
});

// ---------- 펜이 저장하는 길 ----------
export const penStore = (fb, at, goal, failed) => ({
  goal,
  key: () => fb.db.push(at('ink')).key,
  write: (changes) => fb.db.update(at(''), changes).catch((e) => { console.error(e); failed(); }),
  // 교사(root가 있음)는 자기 필기와 공용 필기를, 학생은 자기가 쓴 것만 지우고 고쳐요.
  own(id, d) {
    const g = goal();
    if (!g) return false;
    if (g.root) return id.startsWith('ink/') || id.includes('/marks/');
    return (id.startsWith(`${g.strokes}/`) || id.startsWith(`${g.texts}/`)) && (!g.by || d.by === g.by);
  },
});

// ---------- 선생님이 활동지 글칸에 쓴 답 ----------
// 저장 자리: extras/answers/{차시}/{슬라이드}/blanks/{칸}. extras는 교사만 쓰고 그 반 학생만 읽어요. 학생 글과는 다른 자리라 서로 덮어쓰지 않아요.
export const answerBoard = (ctx, slide) => (slide && kindOf(slide) === 'sheet' ? { path: `extras/answers/${ctx.lesson}/${slide.dataset.id}`, write: true, quick: true, only: true } : null);
// 학생 화면의 '선생님 답 보기' 단추. 선생님이 답을 쓴 장에서만 나와요. 돌려주는 함수를 부르면 다시 맞춰요.
export function answerButton(view, ctx, bar, { fb, at, pad, hide = () => false }) {
  let all = {}, on = '';
  const button = el('button', { type: 'button', hidden: true, onclick: () => { on = on === view.id ? '' : view.id; draw(); } });
  const draw = () => {
    const values = !view.leaf && !hide() && all[view.id]?.blanks;
    if (on !== view.id || !values) on = '';
    button.hidden = !values;
    button.textContent = on ? '내 글로 돌아가기' : '선생님 답 보기';
    button.setAttribute('aria-pressed', String(!!on));
    pad.look(on ? view.slide : null, values);
  };
  bar.row.append(button);
  fb.db.onValue(at(`extras/answers/${ctx.lesson}`), (s) => { all = s.val() || {}; draw(); }, () => {});
  view.listeners.push(draw);
  return draw;
}

// ---------- 선생님의 '열어 보기': 학생처럼 다 써 볼 수 있고, 저장하지 않아요 ----------
export function practice(view, bar, penTools) {
  let n = 0;
  tryCells(view);
  const goal = () => { const root = `practice/${view.id}/`; return view.slide ? { strokes: `${root}strokes`, texts: `${root}texts`, root } : null; };
  const write = (changes) => {
    for (const [id, d] of Object.entries(changes)) {
      const [, slide, kind] = id.split('/');
      if (kind === 'texts') view.note(slide, id, d); else if (d) view.add(slide, id, d); else view.drop(slide, id);
    }
  };
  penTools(view, bar, { goal, write, own: () => true, key: () => String(++n) });
  view.root.append(el('div', { class: 'r-chip' }, '연습 · 저장 안 돼요'));
}

// ---------- 배부 자료: 한 쪽 = 한 장 ----------
// course.json handouts: { id, title, pages: ["handouts/…/1.webp" 또는 "….html"], size: [가로, 세로](html만) }
export function leafPages(ctx, key, paper) {
  const [w, h] = paper.size || [1600, 900], k = Math.min(1600 / w, 900 / h);
  return paper.pages.map((file, i) => {
    const src = new URL(file, ctx.base).href, name = `${paper.title} ${i + 1}쪽`;
    const page = el('section', { class: 'slide r-leaf', 'data-type': 'handout', 'data-id': `${key}-${i + 1}`, 'data-page': String(i + 1) });
    if (/\.html?$/.test(file)) {
      const frame = el('iframe', { title: name, style: `width:${w}px;height:${h}px;left:${(1600 - w * k) / 2}px;top:${(900 - h * k) / 2}px;transform:scale(${k})` });
      page.append(frame);
      page.addEventListener('slide:enter', () => { if (!frame.src) frame.src = src; });
    } else page.append(el('img', { src, alt: name, loading: i ? 'lazy' : 'eager', decoding: 'async', draggable: 'false' }));
    return page;
  });
}
// 볼 자료가 있으면 차시 대신 끼우고, 없으면 차시로 돌아와요. page가 0이면 학생이 스스로 넘겨요(보던 쪽을 기억해요).
export function placer(view, ctx) {
  let key = null, forced = false;
  const last = {};
  view.listeners.push(() => { if (key && view.leaf && !forced) last[key] = Number(view.slide.dataset.page); });
  return (s, paper, page) => {
    const next = paper ? `${s.handout}|${paper.id}` : null, changed = next !== key, freed = forced && !page;
    if (changed) { key = null; view.swap(next ? leafPages(ctx, s.handout, paper) : null); }
    forced = !!page;
    key = next;
    if (key && (changed || page || freed)) view.show(`${s.handout}-${Math.min(page || last[key] || 1, paper.pages.length)}`);
  };
}
// 모둠원이 각각 몇 쪽을 보는지 쪽 번호 옆에 작게 보여 줘요.
export function pageMates(view, bar, { fb, at, num }) {
  const note = el('span', { class: 'r-mates', hidden: true });
  bar.row.append(note);
  let info = null, stop = null, sent = '';
  const send = () => {
    if (!info || !view.leaf) return;
    const page = Number(view.slide.dataset.page), k = `${info.paper}/${info.group}/${page}`;
    if (k === sent) return;
    sent = k;
    fb.db.set(at(`handoutAt/${info.paper}/${info.group}/${num}`), page).catch(() => { sent = ''; });
  };
  view.listeners.push(send);
  return {
    take(next) {
      if (next?.paper !== info?.paper || next?.group !== info?.group) {
        stop?.(); stop = null; info = next; note.hidden = !next; note.textContent = '';
        if (next) stop = fb.db.onValue(at(`handoutAt/${next.paper}/${next.group}`), (s) => { const list = []; s.forEach((m) => { if (m.key !== num) list.push(`${m.key}번 ${m.val()}쪽`); }); note.textContent = list.join(' · '); }, () => {});
      }
      send();
    },
  };
}

// ---------- 복습 모드: 내 활동지에 이어 쓰고, 지난 모둠 판과 받은 자료를 다시 열어 봐요 ----------
export async function reviewWork(view, ctx, G, bar, penTools) {
  const { fb, who } = G, num = String(who.num), at = (p) => fb.at(`${ctx.course.id}/classes/${who.cls}${p && `/${p}`}`), L = ctx.lesson;
  let pocket = null, offset = 0, sets = {}, papers = {}, pick = '';
  fb.db.onValue(fb.at('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  const state = (slide) => {
    const p = pocket?.slides?.[slide.dataset.id];
    if (!pocket) return '불러오는 중…';
    if (!p) return '수업한 뒤에 쓸 수 있어요';
    if (!p.after) return '보기만 · 수업 중에만 써요';
    return pocket.until && pocket.until <= Date.now() + offset ? '보기만 · 마감됐어요' : '';
  };
  const board = (slide) => {
    if (!slide) return null;
    const id = slide.dataset.id, [kind, key] = pick.split(':');
    if (slide.dataset.type === 'handout') return kind !== 'h' ? null : { path: `handoutInk/${key}/${sets[papers[key].groupSet].of[num]}/${slide.dataset.page}`, write: false };
    if (kind === 'g' && sets[key].used?.[L]?.[id]) return { path: `groupInk/${L}/${id}/${key}/${sets[key].of[num]}`, write: false, word: '보기만 · 모둠 판' };
    if (kindOf(slide) !== 'sheet') return null;
    const word = state(slide);
    return { path: `sheets/${L}/${id}/${num}`, write: !word, word };
  };
  const pad = desk(view, { fb, at, saves: G.saves, board, saving: true });
  answerButton(view, ctx, bar, { fb, at, pad, hide: () => !!pick });
  const goal = () => { const b = board(view.slide); return b?.write ? { strokes: `${b.path}/strokes`, texts: `${b.path}/texts` } : null; };
  const pens = penTools(view, bar, penStore(fb, at, goal, () => view.toast('저장하지 못했어요. 인터넷을 확인해 주세요.')), { tools: ['pen', 'marker', 'eraser', 'text'] });
  const refresh = () => { pens.refresh(); pad.update(); };
  view.listeners.push(refresh);
  fb.db.onValue(at(`pocket/${L}`), (s) => { pocket = s.val() || {}; refresh(); }, () => { pocket = {}; refresh(); });
  setInterval(refresh, 3000); // 마감 시각이 지나면 보기만으로 바꿔요
  G.saves.unshift(async () => pens.close());

  const out = { needBoards: () => null };
  const chooser = el('select', { class: 'r-pick', 'aria-label': '볼 판', hidden: true, onchange: async () => {
    pens.close();
    pick = chooser.value;
    const [kind, key] = pick.split(':');
    if (kind === 'g' && Object.keys(sets[key].used?.[L] || {}).some((id) => /^b/.test(id))) await out.needBoards();
    const paper = kind === 'h' && paperOf(ctx.course, papers[key].assign[sets[papers[key].groupSet].of[num]]);
    const here = view.leaf ? out.from : view.id;
    if (!view.leaf) out.from = view.id;
    view.swap(paper ? leafPages(ctx, key, paper) : null);
    view.show(paper ? `${key}-1` : kind === 'g' && !sets[key].used[L][here] ? Object.keys(sets[key].used[L])[0] : here);
    refresh();
  } });
  bar.row.append(chooser);
  Promise.all([fb.db.get(at('groupSets')), fb.db.get(at('handouts'))]).then(([a, b]) => {
    sets = a.val() || {}; papers = b.val() || {};
    const mine = (set) => sets[set]?.of?.[num];
    const list = [
      ...Object.entries(sets).filter(([k, v]) => mine(k) && v.used?.[L]).map(([k, v]) => [v.made, `g:${k}`, `${mine(k)}모둠 판 · ${day(v.made)}`]),
      ...Object.entries(papers).filter(([, v]) => v.lesson === L && mine(v.groupSet) && paperOf(ctx.course, v.assign?.[mine(v.groupSet)])).map(([k, v]) => [v.made, `h:${k}`, `받은 자료: ${paperOf(ctx.course, v.assign[mine(v.groupSet)]).title}`]),
    ].sort((x, y) => x[0] - y[0]);
    if (!list.length) return;
    chooser.append(el('option', { value: '' }, '내 활동지'), ...list.map(([, v, name]) => el('option', { value: v }, name)));
    chooser.hidden = false;
  }).catch((e) => console.warn(e));
  import('./extras.js').then((x) => x.reviewExtras(view, ctx, { fb, at, bar })).catch((e) => console.warn(e));
  refresh();
  return out;
}

// ---------- 따라 보기(교사만): 그 학생이 사이트에서 보고 있는 화면 ----------
export async function watch(view, ctx, { fb, roomOf }) {
  const cls = ctx.params.get('class'), num = ctx.params.get('num'), at = roomOf(ctx, fb, cls);
  if (!fb.au.currentUser) { view.cover('조작판에서 다시 열어 주세요.'); return; }
  let session = null, seat = null, now = scene(ctx, null, num, {});
  const chip = el('div', { class: 'r-chip' });
  view.root.append(chip);
  const pad = desk(view, { fb, at, board: (slide) => { const b = now.board(slide); return b ? { ...b, write: false } : null; } });
  const place = placer(view, ctx), link = links(fb, at, () => again());
  const again = follow(view, ctx, fb, at, {
    together: () => !view.leaf && (session.together !== false || !!now.spot || !seat?.slide),
    onSession(s) {
      if (!s?.live) { view.cover('수업이 끝났어요.'); return false; }
      if (s.lesson !== ctx.lesson) return undefined;
      session = s;
      view.cover();
      link.take(s);
      now = scene(ctx, s, num, link);
      view.showNames(!!s.names);
      place(s, now.paper, now.spot ? s.spotPage || 1 : Number(seat?.slide?.split('-').pop()) || 1);
      return undefined;
    },
    onShown(s) {
      if (!view.leaf && s.together === false && !now.spot && seat?.slide) view.show(seat.slide);
      const [z, x, y] = (seat?.view || '1,800,450').split(',').map(Number);
      view.look({ z, x, y });
      pad.update();
      const away = !!seat?.away;
      view.root.dataset.focus = !seat ? 'off' : away ? 'away' : 'on';
      chip.textContent = `${num}번 · ${!seat ? '– 끊김' : away ? '! 다른 화면으로 나감' : s.bell ? '선생님을 보세요' : s.wait ? '대기 화면' : '✓ 보는 중'}`;
    },
    onDenied: () => view.cover('이 계정으로는 볼 수 없어요.'),
  });
  view.listeners.push(() => pad.update());
  fb.db.onValue(at(`presence/${num}`), (s) => { seat = Object.values(s.val() || {}).sort((a, b) => b.at - a.at)[0] || null; again(); });
}

// ---------- 모아 보기(교사만): 모든 모둠 판이나 활동지를 작은 화면으로 ----------
function tile(view, { fb, at, names, foot }) {
  const canvas = el('canvas', {}), layer = el('div', { class: 'r-notes' }), mini = el('div', { class: 'r-mini' });
  const frame = el('button', { class: 'r-frame', type: 'button', title: '크게 보기', onclick: () => node.classList.toggle('r-big') }, mini, canvas);
  const node = el('figure', { class: 'r-cell' }, frame, foot);
  let slide = null, copy = null, path = null, stop = null, value = null, timer = 0, fields = [];
  const paint = () => {
    timer = 0;
    const w = frame.clientWidth;
    if (!w || !copy) return;
    mini.style.transform = `scale(${w / 1600})`;
    canvas.width = Math.min(1600, Math.round(w * Math.min(2, devicePixelRatio || 1))); canvas.height = Math.round(canvas.width * 9 / 16);
    const ctx = canvas.getContext('2d'), v = value || {}, k = canvas.width / 1600;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    for (const s of [...Object.values(v.strokes || {}), ...Object.values(v.marks?.strokes || {})]) drawStroke(ctx, { ...s, points: decode(s.pts) }, names());
    layer.replaceChildren(...Object.entries({ ...v.texts, ...v.marks?.texts }).map(([id, d]) => view.noteNode(id, d)));
    for (const [n, first] of fields) { fillCell(n, v.blanks?.[n.dataset.blank] ?? first); squeeze(n); }
    node.classList.toggle('r-blank', !value);
  };
  const later = () => { timer ||= setTimeout(paint, 200); };
  new ResizeObserver(later).observe(frame);
  return {
    node, later,
    show(next, root) {
      if (next !== slide) {
        slide = next; copy = null; mini.replaceChildren();
        if (slide) {
          copy = slide.cloneNode(true);
          copy.classList.remove('r-on'); copy.classList.add('active');
          for (const n of copy.querySelectorAll('[id], [name]')) { n.removeAttribute('id'); n.removeAttribute('name'); }
          for (const n of copy.querySelectorAll('iframe')) if (n.dataset.src || slide.dataset.type !== 'handout') n.remove();
          const src = slide.querySelector('iframe'), f = copy.querySelector('iframe');
          if (f && src) f.src = slide.dataset.src;
          for (const n of copy.querySelectorAll('img')) n.loading = 'eager';
          fields = cells(copy).map((n) => [n, n.innerText || '']);
          mini.append(copy, layer);
        }
      }
      if (root !== path) {
        stop?.(); stop = null; value = null; path = root;
        if (root) stop = fb.db.onValue(at(root), (s) => { value = s.val(); later(); }, () => {});
      }
      later();
    },
    drop() { stop?.(); node.remove(); },
  };
}

export async function grid(view, ctx, { fb, roomOf }) {
  const cls = ctx.params.get('class'), past = ctx.params.has('past'), at = roomOf(ctx, fb, cls), L = ctx.lesson;
  if (!fb.au.currentUser) { view.cover('조작판에서 다시 열어 주세요.'); return; }
  view.show(0);
  const box = el('div', { class: 'r-grid' }), note = el('p', { class: 'r-empty' }), top = el('div', { class: 'r-gridtop' }), area = el('div', { class: 'r-cells' });
  box.append(top, note, area); view.root.append(box);
  const push = (changes) => fb.db.update(at(''), changes).catch((e) => { console.error(e); note.textContent = '저장하지 못했어요.'; });
  let session = null, roster = rosterOf(null), sets = {}, papers = {}, where = {}, chosen = '';
  const tiles = new Map(), leaves = {}, pages = {};
  const link = links(fb, at, () => draw());
  // 무엇을 모아 볼지: { slide 또는 paper, set(편성), 칸 목록 }
  const plan = () => {
    const team = (set, extra) => ({ set, list: Array.from({ length: sets[set]?.count || link.set?.count || 0 }, (_, i) => String(i + 1)), ...extra });
    if (past) {
      const [kind, a, b] = chosen.split('|');
      if (kind === 's') return { slide: a, list: Array.from({ length: roster.count }, (_, i) => String(i + 1)) }; // 지난 글은 빠진 번호 것도 보여요
      if (kind === 'g') return team(b, { slide: a });
      if (kind === 'h') return team(papers[a].groupSet, { paper: a, assign: papers[a].assign });
      return null;
    }
    if (!session?.live || session.lesson !== L) return null;
    if (session.groupSet && !link.set) return null;
    if (session.handout) return link.paper ? team(session.groupSet, { paper: session.handout, assign: link.paper.assign }) : null;
    const slide = view.order.find((s) => s.dataset.id === session.slide), kind = slide && kindOf(slide);
    if (session.groupSet) return /^(sheet|board)$/.test(kind) ? team(session.groupSet, { slide: session.slide }) : null;
    return kind === 'sheet' ? { slide: session.slide, list: roster.nums.map(String) } : null;
  };
  const membersOf = (set, g) => Object.entries((sets[set] || link.set)?.of || {}).filter(([, v]) => String(v) === g).map(([n]) => Number(n)).sort((a, b) => a - b);
  function draw() {
    const p = plan();
    note.hidden = !!p;
    if (!p) note.textContent = past ? '이 차시에는 모아 볼 활동이 아직 없어요.' : session?.groupSet ? '활동지나 빈 판서 장으로 넘기면 모둠 판이 여기에 모여요.' : '활동지로 넘기면 학생들이 쓴 것이 여기에 모여요.';
    const want = new Map((p?.list || []).map((id) => [`${p.set || ''}|${id}`, id]));
    for (const [k, t] of tiles) if (!want.has(k)) { t.drop(); tiles.delete(k); }
    for (const [k, id] of want) {
      let t = tiles.get(k);
      if (!t) {
        const title = el('strong', {}), who = el('small', {}), turn = el('span', { class: 'r-turn', hidden: true }), stage = el('button', { class: 'r-btn', type: 'button', onclick: () => t.present() }, '발표');
        t = tile(view, { fb, at, names: () => (past ? !!t.team : !!session?.names), foot: el('figcaption', {}, title, who, turn, stage) });
        Object.assign(t, { title, who, turn, stage });
        const flip = (d) => { pages[k] = Math.max(1, Math.min(t.count, (pages[k] || t.common || 1) + d)); draw(); };
        t.word = el('b', {});
        turn.append(el('button', { type: 'button', 'aria-label': '이전 쪽', onclick: () => flip(-1) }, '◀'), t.word, el('button', { type: 'button', 'aria-label': '다음 쪽', onclick: () => flip(1) }, '▶'));
        tiles.set(k, t); area.append(t.node);
      }
      t.team = !!p.set;
      const nums = p.set ? membersOf(p.set, id) : [];
      t.title.textContent = p.set ? `${id}모둠` : `${id}번`;
      t.who.textContent = nums.join(', ');
      const spot = p.set ? `g${id}` : id, on = session?.spotlight === spot;
      t.stage.hidden = past; t.stage.textContent = on ? '발표 끝' : '발표'; t.node.classList.toggle('r-lit', !past && on);
      t.present = () => push(on ? { 'session/spotlight': null, 'session/spotBy': null, 'session/spotPage': null } : { 'session/spotlight': spot, 'session/spotBy': null, 'session/spotPage': p.paper ? pages[k] || t.common || 1 : null });
      if (p.paper) {
        const paper = paperOf(ctx.course, p.assign?.[id]);
        t.count = paper?.pages.length || 1;
        const seen = Object.entries(where[p.paper]?.[id] || {}), freq = {};
        for (const [, n] of seen) freq[n] = (freq[n] || 0) + 1;
        t.common = Number(Object.keys(freq).sort((a, b) => freq[b] - freq[a])[0]) || 1;
        const page = Math.min(pages[k] || t.common, t.count);
        t.turn.hidden = !paper || t.count < 2; t.word.textContent = `${page} / ${t.count}`;
        t.who.textContent = paper ? `${paper.title}${past ? '' : ` · ${seen.map(([n, q]) => `${n}번 ${q}쪽`).join(', ')}`}` : '자료 없음';
        leaves[`${p.paper}|${id}`] ??= paper && leafPages(ctx, p.paper, paper).map((n) => { const f = n.querySelector('iframe'); if (f) n.dataset.src = new URL(paper.pages[Number(n.dataset.page) - 1], ctx.base).href; return n; });
        t.show(leaves[`${p.paper}|${id}`]?.[page - 1] || null, `handoutInk/${p.paper}/${id}/${page}`);
      } else {
        t.turn.hidden = true;
        t.show(view.order.find((s) => s.dataset.id === p.slide) || null, p.set ? `groupInk/${L}/${p.slide}/${p.set}/${id}` : `sheets/${L}/${p.slide}/${id}`);
      }
    }
  }
  watchRoster(fb, ctx.course, cls, (r) => { roster = r; draw(); });
  fb.db.onValue(at(`boards/${L}`), (s) => { view.setBoards(s.val()); draw(); });
  if (!past) {
    fb.db.onValue(at('session'), (s) => {
      session = s.val();
      if (session?.live && session.lesson !== L) { location.replace(`${new URL(`lessons/${session.lesson}.html`, ctx.base).href}${location.search}`); return; }
      if (session?.live) link.take(session);
      where = session?.handout ? where : {};
      draw();
      for (const t of tiles.values()) t.later();
    });
    fb.db.onValue(at('handoutAt'), (s) => { where = s.val() || {}; draw(); });
    return;
  }
  const [a, b] = await Promise.all([fb.db.get(at('groupSets')), fb.db.get(at('handouts'))]);
  sets = a.val() || {}; papers = b.val() || {};
  const title = (id) => { const s = view.order.find((x) => x.dataset.id === id); return s ? (s.querySelector('h1, h2, h3')?.textContent.trim() || (/^b/.test(id) ? '빈 판서 장' : id)) : id; };
  const options = [
    ...view.pages.filter((s) => kindOf(s) === 'sheet').map((s) => [`s|${s.dataset.id}`, `개인 활동지 · ${title(s.dataset.id)}`]),
    ...Object.entries(sets).flatMap(([k, v]) => Object.keys(v.used?.[L] || {}).map((id) => [`g|${id}|${k}`, `모둠 판 ${untilText(v.made)} · ${title(id)}`])),
    ...Object.entries(papers).filter(([, v]) => v.lesson === L).map(([k, v]) => [`h|${k}`, `나눠 준 자료 ${untilText(v.made)}`]),
  ];
  const pick = el('select', { 'aria-label': '볼 활동', onchange: () => { chosen = pick.value; draw(); } }, ...options.map(([v, name]) => el('option', { value: v }, name)));
  top.append(el('strong', {}, `${cls}반 · ${bookTitle(lessonInfo(ctx))}`), pick);
  chosen = options[0]?.[0] || '';
  draw();
}
