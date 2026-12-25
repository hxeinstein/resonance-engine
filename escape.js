// 중단원 방탈출: 화면 전체를 쓰는 게임(window._escape)을 수업과 이어 줘요. 게임 파일은 고치지 않아요.
// 저장 자리: {과목}/classes/{반}/escape/{자료}/
//   state/{번호}  이어 하기 기록   mark/{번호}  진행 숫자(교사 화면용)
//   log/{…}       낸 답(모둠 번호만 적고 학생 번호는 적지 않아요)
//   team/{편성}/{모둠}/  in 접속한 모둠원 · open 연 문제 · votes 낸 답 · solved 함께 푼 답
import { el, connect, attend, doorway, goHome, lessonUrl, lessonInfo, bookTitle, waitScreen, fullButton, sureButton, roomOf } from './engine.js';

const game = () => window._escape;
const rooms = () => (Array.isArray(window.ROOMS) ? window.ROOMS : []); // 문제 이름은 자료에 있으면 쓰고, 없으면 번호로 보여요
const quiz = () => rooms().flatMap((r) => (r.Q || []).map((q) => ({ id: q.id, title: q.t, room: r.t, bonus: !!r.bonus, rows: q.rows || [] })));

// 게임 위에 얹는 층: 대기 화면, 타이머, 집중벨. 비어 있는 곳은 게임이 그대로 눌려요.
function layer() {
  const root = el('div', { class: 'r-esc' });
  let lid = null;
  document.body.append(root);
  return {
    root, listeners: [], toolListeners: [], slide: null, noteLayer: null, view: { z: 1, x: 800 },
    get lid() { return lid; },
    cover(...kids) { lid?.remove(); lid = kids.length ? el('div', { class: 'r-cover' }, ...kids) : null; if (lid) root.append(lid); },
    toast(text, ms = 5000) { const t = el('div', { class: 'r-toast', role: 'status' }, text); root.append(t); if (ms) setTimeout(() => t.remove(), ms); },
  };
}
const freeze = (on) => { for (const n of document.body.children) if (!n.classList.contains('r-esc')) n.inert = on; };

export async function escapeRoom(ctx) {
  const live = ctx.params.get('live'), view = layer();
  if (live === 'tv') return teacher(view, ctx);
  if (live === 'watch') return watch(view, ctx);
  if (live === 'grid') return grid(view, ctx);
  if (ctx.params.has('card')) return undefined;
  const acc = await import('./account.js');
  if (!acc.me(ctx.course)) { view.root.append(el('a', { class: 'r-full', href: ctx.base.href }, '첫 화면으로')); return undefined; } // 교사가 혼자 열어 본 화면
  return play(view, ctx, acc, live === 'student');
}

// ---------- 학생 ----------
async function play(view, ctx, acc, live) {
  if (live && !acc.me(ctx.course).code) { location.replace(`${ctx.base.href}#join`); return; }
  view.cover('방탈출을 여는 중이에요…');
  const G = await acc.guard(ctx.course, { live, leave: goHome(ctx.base), warn: (text) => { if (text) view.toast(text, 50e3); } });
  if (!G) return;
  const { fb, uid, who } = G, num = String(who.num), sid = acc.sidOf(who.cls, who.num), L = ctx.lesson, at = roomOf(ctx, fb, who.cls), E = game();
  const bonus = new Set(quiz().filter((q) => q.bonus).map((q) => q.id));

  // ----- 이어 하기 -----
  E.setStudent(sid);
  const old = (await fb.db.get(at(`escape/${L}/state/${num}`))).val();
  if (old) E.setState(JSON.parse(old));
  let saved = old || '', shape = '', marked = '', last = 0;
  const same = (s) => JSON.stringify({ ...s, x: 0, z: 0, ms: 0 }); // 걷기만 한 것은 가끔 저장해요
  const save = async (now = false) => {
    const s = E.getState(), json = JSON.stringify(s), look = same(s);
    if (json === saved || (!now && look === shape && Date.now() - last < 15e3)) return;
    const done = Object.entries(s.rec || {}).filter(([, r]) => r.done).map(([id]) => id), mark = { done: done.filter((id) => !bonus.has(id)).length, bonus: done.filter((id) => bonus.has(id)).length, end: !!s.end };
    last = Date.now(); shape = look;
    try {
      await fb.db.update(at(`escape/${L}`), { [`state/${num}`]: json, ...(JSON.stringify(mark) !== marked && { [`mark/${num}`]: mark }) });
      saved = json; marked = JSON.stringify(mark);
    } catch (e) { console.warn(e); shape = ''; }
  };
  setInterval(save, 3000);
  const soon = () => setTimeout(() => save(true), 60);
  document.addEventListener('escape:end', soon);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });
  G.saves.push(() => save(true));

  const full = fullButton();
  view.root.append(el('div', { class: 'r-escbar' }, live ? null : el('a', { class: 'r-full', href: ctx.base.href }, '첫 화면으로'), full));
  if (!live) { document.addEventListener('escape:answer', soon); view.cover(); return; }

  // ----- 모둠: 비밀 창고의 답을 서로 이어 줘요 -----
  const { onValue, set, remove } = fb.db, quietly = (p) => p.catch((e) => console.warn(e));
  let team = null;
  const mate = (n) => acc.sidOf(who.cls, n), present = () => team?.members.length > 1 && team.members.includes(num);
  // 모둠이 이미 푼 문제는, 끊겼다 돌아온 학생에게도 같은 답을 넣어 줘요. 혼자 남아 막히지 않게요.
  const catchUp = () => { if (present()) for (const [q, a] of Object.entries(team.solved)) if (!E.getState().rec[q]?.done) for (const n of team.members) E.vote({ id: q, who: mate(n), ans: a }); };
  const relay = () => {
    const now = team.votes, before = team.heard;
    team.heard = {};
    for (const n of team.members) {
      if (n === num) continue;
      team.heard[n] = now[n] || {};
      const was = before[n] || {};
      for (const q of new Set([...Object.keys(was), ...Object.keys(team.heard[n])])) {
        const v = team.heard[n][q];
        if (v ? v.n !== was[q]?.n : true) E.vote({ id: q, who: mate(n), ans: v ? v.a : null });
      }
    }
  };
  const join = (setId, g) => {
    if ((team?.set || null) === (setId || null) && (team?.g || '') === (g || '')) return;
    if (team) { team.stops.forEach((s) => s()); quietly(remove(at(`${team.path}/in/${num}/${uid}`))); quietly(remove(at(`${team.path}/votes/${num}`))); }
    team = null;
    E.setGroup({ me: sid, members: [] });
    if (!g) return;
    const path = `escape/${L}/team/${setId}/${g}`, t = team = { set: setId, g, path, members: [], votes: {}, heard: {}, solved: {}, mine: {}, stops: [] };
    const seat = at(`${path}/in/${num}/${uid}`), mineAt = at(`${path}/votes/${num}`);
    t.stops.push(
      onValue(fb.at('.info/connected'), async (s) => { if (!s.val() || team !== t) return; try { await fb.db.onDisconnect(seat).remove(); await fb.db.onDisconnect(mineAt).remove(); if (team === t) await set(seat, true); } catch (e) { console.warn(e); } }),
      onValue(at(`${path}/in`), (s) => {
        const list = []; s.forEach((m) => { list.push(m.key); });
        t.members = list.sort((a, b) => a - b); // 모둠원 모두에게 같은 차례
        E.setGroup({ me: sid, members: t.members.map(mate) });
        relay(); catchUp();
      }),
      onValue(at(`${path}/votes`), (s) => { t.votes = {}; s.forEach((m) => { t.votes[m.key] = m.val(); }); relay(); }),
      onValue(at(`${path}/solved`), (s) => { t.solved = s.val() || {}; catchUp(); }),
      onValue(at(`${path}/open`), (s) => { const v = s.val(); if (v && v.by !== num) E.open(v.id); }),
    );
  };
  document.addEventListener('escape:open', (e) => { if (present()) quietly(set(at(`${team.path}/open`), { id: e.detail.id, by: num, n: Date.now() })); });
  document.addEventListener('escape:vote', ({ detail: { id, ans } }) => {
    if (!team) return;
    if (ans === null || ans === undefined) { delete team.mine[id]; quietly(remove(at(`${team.path}/votes/${num}/${id}`))); return; }
    const v = team.mine[id] = { a: String(ans), n: Date.now() };
    quietly(set(at(`${team.path}/votes/${num}/${id}`), v));
  });
  document.addEventListener('escape:answer', ({ detail: { id, ok, wrong, lead } }) => {
    soon();
    const t = team, v = t?.mine[id], shared = !!v || !!t?.solved[id];
    if (v) {
      if (ok) quietly(set(at(`${t.path}/solved/${id}`), v.a));
      setTimeout(() => { if (t.mine[id] === v) { delete t.mine[id]; quietly(remove(at(`${t.path}/votes/${num}/${id}`))); } }, 4000); // 모두 받은 뒤에 거둬요
    }
    if (!lead) return;
    // 비밀 창고의 정답은 모둠마다 한 번만 적혀요(같은 자리에는 두 번 못 써요).
    const key = shared && ok ? `${t.set}-${t.g}-${id}` : fb.db.push(at(`escape/${L}/log`)).key;
    const said = JSON.stringify((wrong || []).slice(0, 8).map(([row, text]) => [String(row).slice(0, 10), String(text).slice(0, 60)]));
    quietly(set(at(`escape/${L}/log/${key}`), { q: id, ok: !!ok, wrong: said, g: Number(t?.g) || 0, at: fb.db.serverTimestamp() }));
  });

  // ----- 수업 따라가기 -----
  const aids = (await import('./extras.js')).classAids(view, ctx, { fb, at });
  let waiting = null, ending = false, set0 = null, stopSet = null, finished = false;
  const leave = () => { if (ending) return; ending = true; view.cover('수업이 끝났어요. 저장하고 로그아웃하는 중이에요…'); G.logout('ended'); };
  onValue(at('session'), (snap) => {
    const s = snap.val();
    if (!s?.live || s.code !== who.code) { leave(); return; }
    if (s.lesson !== L) { save(true).finally(() => location.replace(lessonUrl(ctx.base, s.lesson, location.search))); return; }
    const key = s.wait ? `w|${s.notice || ''}` : '';
    if (key !== waiting) { waiting = key; view.cover(...(key ? waitScreen(ctx, s, el('small', {}, '곧 수업을 시작해요')) : [])); }
    aids.take({ ...s, card: null, tube: null });
    if (s.finish && !E.getState().end) E.finish();
    if (!s.finish && finished && E.getState().end) { E.setState({ ...E.getState(), end: false }); soon(); } // 선생님이 끝내기를 취소했어요
    finished = !!s.finish;
    if (set0 !== (s.groupSet || null)) {
      set0 = s.groupSet || null;
      stopSet?.(); stopSet = null;
      if (set0) { const id = set0; stopSet = onValue(at(`groupSets/${id}/of/${num}`), (x) => join(id, x.val() ? String(x.val()) : '')); } else join(null, '');
    }
  }, leave);
  attend(fb, at, num, uid);
}

// ---------- 교사: 발표 화면(TV)은 게임, 조작판 안은 진행표 ----------
async function teacher(view, ctx) {
  const cls = ctx.params.get('class'), inPanel = ctx.params.has('panel'), L = ctx.lesson, fb = await connect('teacher'), at = roomOf(ctx, fb, cls), E = game();
  const push = (changes) => fb.db.update(at(''), changes).catch((e) => { console.error(e); view.toast('저장하지 못했어요. 교사 계정으로 로그인했는지 확인해 주세요.'); });
  const panelUrl = new URL(`teacher.html?course=${ctx.base.pathname.split('/').filter(Boolean).pop()}`, import.meta.url).href;
  const back = () => (inPanel ? null : el('a', { class: 'r-btn', href: panelUrl }, '조작판으로 가기'));
  const door = doorway(ctx, fb, cls, { inPanel, push, back });
  const aids = (await import('./extras.js')).classAids(view, ctx, { fb, at, teacher: true, quiet: true, push });
  const stats = el('div', { class: 'r-escboard', hidden: true });
  view.root.append(stats);
  if (inPanel) { freeze(true); stats.hidden = false; }
  let session = null, lid = null, finished = false, kids = null;
  const desk = board(stats, ctx, fb, at, { push, tools: inPanel, session: () => session });
  if (!inPanel) {
    kids = (await import('./seats.js')).tvStudents({ fb, at, course: ctx.course, cls, push, say: (t) => view.toast(t) });
    view.root.append(el('div', { class: 'r-escbar' }, back(), kids.button, fullButton(), kids.box));
    // 발표 화면의 소리 고르기는 이 컴퓨터가 기억해요.
    document.getElementById('snd')?.addEventListener('click', () => setTimeout(() => { try { localStorage.setItem('resonance.sound.escape', localStorage.getItem('escape-sound')); } catch { /* 저장이 막힌 브라우저 */ } }));
  }
  fb.db.onValue(at('session'), (snap) => {
    const s = session = snap.val();
    aids.take(s && { ...s, card: null, tube: null }); kids?.take(s);
    if (!s?.live) { lid = 'end'; door.stop(); view.cover('수업이 끝났어요.', el('small', {}, '조작판에서 수업을 시작하면 이어서 열려요.'), back()); return; }
    if (s.lesson !== L) { location.replace(lessonUrl(ctx.base, s.lesson, location.search)); return; }
    if (s.mode !== 'escape') push({ 'session/mode': 'escape' });
    const key = door.key(s);
    if (key !== lid) { lid = key; door.show(view, s); }
    if (!inPanel) {
      stats.hidden = s.escView !== 'stats';
      if (s.finish && !finished) E.finish();
      if (!s.finish && finished) E.setState({ ...E.getState(), end: false });
      finished = !!s.finish;
    }
    desk.draw();
  }, () => view.cover('이 계정으로는 수업을 조작할 수 없어요.', back()));
}

// 모둠별 진행과 오답 통계. 학생 번호는 보여 주지 않고 모둠 이름만 보여요.
function board(box, ctx, fb, at, { push, tools = false, past = false, session = () => null }) {
  const L = ctx.lesson, list = quiz(), main = list.filter((q) => !q.bonus).length, extra = list.length - main;
  let marks = {}, logs = [], seats = {}, set = null, setId = null, stopSet = null;
  const top = el('div', { class: 'r-esctop' }), word = el('strong', {}), rows = el('div', { class: 'r-escteams' }), body = el('div', { class: 'r-esclog' });
  const end = sureButton('방탈출 끝내고 정답 보여 주기', '정말 끝낼까요?', () => push({ 'session/finish': true })), again = el('button', { type: 'button', onclick: () => push({ 'session/finish': null }) }, '끝내기 취소');
  const show = el('button', { type: 'button', onclick: () => push({ 'session/escView': session()?.escView === 'stats' ? null : 'stats' }) });
  const wipe = sureButton('오답 기록 비우기', '이 반의 기록을 비울까요?', () => push({ [`escape/${L}/log`]: null }));
  top.append(word, ...(tools ? [end, again, show] : []), ...(past || tools ? [wipe] : []));
  box.replaceChildren(top, rows, body);
  const groupName = (g) => (Number(g) ? `${g}모둠` : '모둠 없음');
  const draw = () => {
    const s = session();
    word.textContent = past ? `${ctx.params.get('class')}반 · ${bookTitle(lessonInfo(ctx))} 오답 통계` : s?.finish ? '정답을 보여 주는 중' : '방탈출 하는 중';
    end.hidden = !!s?.finish; again.hidden = !s?.finish;
    show.textContent = s?.escView === 'stats' ? 'TV에서 통계 내리기' : 'TV에 오답 통계 띄우기'; show.setAttribute('aria-pressed', s?.escView === 'stats');
    if (!past && (s?.groupSet || null) !== setId) {
      setId = s?.groupSet || null; set = null; stopSet?.(); stopSet = null;
      if (setId) stopSet = fb.db.onValue(at(`groupSets/${setId}`), (x) => { set = x.val(); draw(); });
    }
    const here = (n) => Object.keys(seats[n] || {}).length > 0;
    const nums = [...new Set([...Object.keys(marks), ...Object.keys(seats)])].filter((n) => here(n)), teams = {};
    for (const n of nums) (teams[set?.of?.[n] || 0] ??= []).push(n);
    rows.hidden = past;
    rows.replaceChildren(...Object.entries(teams).sort(([a], [b]) => (Number(a) || 99) - (Number(b) || 99)).map(([g, who]) => {
      const m = who.map((n) => marks[n] || { done: 0, bonus: 0 }), mean = m.reduce((a, x) => a + x.done, 0) / who.length, best = Math.max(...m.map((x) => x.bonus));
      return el('div', { class: 'r-escteam' }, el('b', {}, set ? groupName(g) : '반 전체'), el('span', {}, `접속 ${who.length}명`), el('i', {}, el('u', { style: `width:${main ? Math.round((mean / main) * 100) : 0}%` })), el('span', {}, `푼 문제 평균 ${Math.round(mean * 10) / 10}/${main || '?'}`), el('span', {}, extra ? `비밀 창고 ${best}/${extra}` : ''));
    }), ...(nums.length || past ? [] : [el('p', {}, '아직 들어온 학생이 없어요.')]));
    const by = new Map();
    for (const x of logs) { if (!by.has(x.q)) by.set(x.q, []); by.get(x.q).push(x); }
    const order = [...list, ...[...by.keys()].filter((id) => !list.some((q) => q.id === id)).map((id) => ({ id, title: id, rows: [] }))].filter((q) => by.has(q.id));
    body.replaceChildren(...order.map((q) => {
      const all = by.get(q.id), bad = all.filter((x) => !x.ok), said = new Map();
      for (const x of bad) for (const [row, text] of JSON.parse(x.wrong || '[]')) { const k = `${row}|${text}`, w = said.get(k) || { row, text, n: 0, teams: new Set() }; w.n++; w.teams.add(x.g); said.set(k, w); }
      const rate = Math.round((bad.length / all.length) * 100);
      return el('section', {}, el('h3', {}, q.title, el('small', {}, q.room || '')), el('p', {}, `낸 답 ${all.length}번 중 틀린 답 ${bad.length}번 (${rate}%)`), el('i', {}, el('u', { style: `width:${rate}%` })),
        ...[...said.values()].sort((a, b) => b.n - a.n).map((w) => { const row = q.rows.length > 1 && q.rows.find((r) => (r.id || '') === w.row); return el('div', { class: 'r-escwrong' }, el('b', {}, w.text), row ? el('small', {}, String(row.q).replace(/<[^>]+>/g, ' ')) : null, el('span', {}, `${w.n}번 · ${Math.round((w.n / all.length) * 100)}%`), el('span', {}, [...w.teams].sort((a, b) => a - b).map(groupName).join(', '))); }));
    }), ...(order.length ? [] : [el('p', {}, '아직 낸 답이 없어요. 답을 내면 문제마다 틀린 답과 비율이 여기에 모여요.')]));
  };
  let timer = 0;
  const later = () => { timer ||= setTimeout(() => { timer = 0; draw(); }, 400); };
  fb.db.onValue(at(`escape/${L}/log`), (s) => { logs = []; s.forEach((x) => { logs.push(x.val()); }); later(); });
  if (!past) {
    fb.db.onValue(at(`escape/${L}/mark`), (s) => { marks = {}; s.forEach((x) => { marks[x.key] = x.val(); }); later(); });
    fb.db.onValue(at('presence'), (s) => { seats = {}; s.forEach((x) => { seats[x.key] = x.val(); }); later(); });
  }
  draw();
  return { draw };
}

// 모아 보기 자리에는 진행과 통계를, 지난 수업(past)은 통계만 보여요.
async function grid(view, ctx) {
  const fb = await connect('teacher'), at = roomOf(ctx, fb, ctx.params.get('class')), past = ctx.params.has('past');
  const push = (changes) => fb.db.update(at(''), changes).catch((e) => { console.error(e); view.toast('저장하지 못했어요.'); });
  const box = el('div', { class: 'r-escboard' });
  let session = null;
  view.root.append(box); freeze(true);
  const desk = board(box, ctx, fb, at, { push, past, session: () => session });
  if (!past) fb.db.onValue(at('session'), (s) => { session = s.val(); if (session?.live && session.lesson !== ctx.lesson) location.replace(lessonUrl(ctx.base, session.lesson, location.search)); else desk.draw(); });
}

// 따라 보기: 그 학생이 저장한 화면을 이어서 보여요. 교사가 눌러도 학생 화면은 바뀌지 않아요.
async function watch(view, ctx) {
  const fb = await connect('teacher'), cls = ctx.params.get('class'), num = ctx.params.get('num'), at = roomOf(ctx, fb, cls);
  const chip = el('div', { class: 'r-chip' }, `${num}번`);
  view.root.append(chip); freeze(true);
  view.cover('이 학생은 아직 시작하지 않았어요.');
  fb.db.onValue(at(`escape/${ctx.lesson}/state/${num}`), (s) => { if (!s.val()) return; view.cover(); game().setState(JSON.parse(s.val())); });
  fb.db.onValue(at('session'), (s) => { const v = s.val(); if (v?.live && v.lesson !== ctx.lesson) location.replace(lessonUrl(ctx.base, v.lesson, location.search)); });
}
