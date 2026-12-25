// 교사 조작판의 수업 중 도구: 학생(권한·발표·따라 보기), 모둠, 자료, 수업 도구. 단추를 누를 때만 펼쳐져요.
import { el, allLessons, bookTitle } from './engine.js';
import { endGroups, since } from './work.js';
import { readNames, parseNames } from './roster.js';
import { youtubeId, clockText, clockDone, ring } from './extras.js';
import { studentActs } from './seats.js';

const btn = (text, onclick, kind = '') => el('button', { class: `r-btn ${kind}`, type: 'button', onclick }, text);
const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
const numbers = (n) => Array.from({ length: n }, (_, i) => i + 1);
const newId = (head) => `${head}${Date.now().toString(36)}`;
const dayTime = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

// 모둠 나누기: 남는 인원은 앞 모둠부터 한 명씩 더해요.
export function split(list, count) {
  const of = {}, small = Math.floor(list.length / count), extra = list.length % count;
  let i = 0;
  for (let g = 1; g <= count; g++) for (let k = 0; k < small + (g <= extra ? 1 : 0); k++) of[list[i++]] = g;
  return of;
}
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const plain = (of) => Object.fromEntries(Object.entries(of || {}).filter(([, v]) => v != null)); // 번호만 있는 가지는 배열로 올 수 있어요

// now(): { cls, session, nums(명단에 있는 번호), list(접속), offset }. seats: 학생 칸 단추 30개
// screen: 발표 화면 미리보기 자리. 모아 보기와 따라 보기는 이 자리를 덮어서 크게 보여요.
export function classTools({ fb, course, base, room, now, say, guard, left, screen, seatBox, seatFold, seats }) {
  const push = (changes) => fb.db.update(room(now().cls), changes);
  const live = () => !!now().session?.live;
  let perms = {}, sets = {}, papers = {}, extras = {}, where = {}, stops = [], shownLesson = null, stopExtras = null;

  // ---------- 펼치는 단추 ----------
  const boxes = [['학생', seatBox, seatFold]];
  const row = el('div', { class: 't-tabs' }, seatFold);
  const show = (box) => {
    for (const [, b, k] of boxes) { b.hidden = b !== box || !b.hidden; k.setAttribute('aria-expanded', String(!b.hidden)); k.fold?.(b.hidden); }
    left.classList.toggle('t-open', boxes.some(([, b]) => !b.hidden));
    draw();
  };
  seatFold.onclick = () => show(seatBox);
  const add = (name) => { const box = el('div', { class: 't-box', hidden: true }), b = el('button', { class: 't-tab', type: 'button', 'aria-expanded': 'false', onclick: () => show(box) }, name); boxes.push([name, box, b]); row.append(b); box.tab = b; return box; };
  const groupBox = add('모둠'), extraBox = add('자료'), toolBox = add('수업 도구');

  // 모아 보기('all')와 따라 보기(번호)는 볼 때만 열어요. 안 볼 때는 접속도 쓰지 않아요.
  let looking = null;
  const lens = el('div', { class: 't-lens', hidden: true }), lensName = el('strong', {}), lensHole = el('div', { class: 't-hole' });
  const lensOut = el('a', { class: 'r-btn', target: '_blank', rel: 'noopener' }, '새 창으로 크게');
  lens.append(el('div', { class: 't-lenstop' }, lensName, lensOut, btn('닫기', () => look(null))), lensHole);
  screen.append(lens);
  const look = (what) => { looking = looking === what ? null : what; draw(); };
  const drawLens = () => {
    const { cls, session } = now();
    if (!live()) looking = null;
    const src = looking ? new URL(`lessons/${session.lesson}.html?class=${cls}&${looking === 'all' ? 'live=grid' : `live=watch&num=${looking}`}`, base).href : '';
    if (lens.src === src) return;
    lens.src = src; lens.hidden = !src; lensOut.href = src || '#';
    left.classList.toggle('t-look', !!src); // 보는 동안에는 화면을 크게
    lensName.textContent = looking === 'all' ? '모아 보기' : `${looking}번이 보고 있는 화면`;
    lensHole.replaceChildren(...(src ? [el('iframe', { title: lensName.textContent, src })] : []));
  };

  // ---------- 학생: 권한, 발표, 따라 보기 ----------
  let picked = null;
  const { holders, isSpot, toggleWrite, present, toggleEvery, everyone } = studentActs({ now, perms: () => perms, sets: () => sets, push, say });
  const who = el('strong', {}), allow = btn('쓰기 권한 주기', guard(() => toggleWrite(picked))), stage = btn('발표', guard(() => present(picked))), follow = btn('따라 보기', () => look(picked));
  const act = el('div', { class: 't-act', hidden: true }, who, allow, stage, follow);
  const every = btn('전체 발표시키기', guard(toggleEvery));
  const gather = btn('모아 보기', () => look('all'));
  seatBox.append(el('div', { class: 't-row t-short' }, every, gather, act));
  // 이름은 '명단·암호' 화면에서 이 컴퓨터에만 적어 둔 것이에요.
  let nick = {};
  function drawNames() {
    nick = now().cls ? parseNames(readNames(course, now().cls), now().cls) : {};
    seats.forEach((s, i) => { s.nick.textContent = nick[i + 1] || ''; s.nick.hidden = !nick[i + 1]; });
    drawnTeams = '';
  }
  seats.forEach((s, i) => { s.addEventListener('click', () => { picked = picked === i + 1 ? null : i + 1; draw(); }); });
  function drawStudents() {
    const { session } = now(), has = holders();
    seats.forEach((s, i) => {
      const n = i + 1, mark = isSpot(n) ? '발표' : has.includes(n) ? '쓰기' : '';
      if (s.mark.textContent !== mark) s.mark.textContent = mark;
      s.mark.hidden = !mark;
      pressed(s, picked === n);
    });
    act.hidden = !picked;
    if (picked) {
      who.textContent = `${picked}번${nick[picked] ? ` ${nick[picked]}` : ''}`;
      allow.textContent = has.includes(picked) ? '쓰기 권한 거두기' : '쓰기 권한 주기'; pressed(allow, has.includes(picked));
      stage.textContent = isSpot(picked) ? '발표 끝' : '발표'; pressed(stage, isSpot(picked));
      follow.textContent = looking === picked ? '따라 보기 끝' : '따라 보기'; pressed(follow, looking === picked);
    }
    allow.hidden = stage.hidden = every.hidden = session.mode === 'escape'; // 방탈출에는 쓰기와 발표가 없어요
    const all = everyone();
    every.textContent = all ? '전체 발표 끝내기' : '전체 발표시키기'; pressed(every, all);
    pressed(gather, looking === 'all');
  }

  // ---------- 활동지를 누가 썼는지 ----------
  // 개인 활동지를 하는 동안에만 그 장의 글을 이어 받아서, 학생 칸 아래에 쓴 만큼 줄을 채워요. 글 내용은 여기에 보이지 않아요.
  let sheet = null;
  function watchSheet() {
    const { cls, session } = now(), on = live() && session.mode === 'sheet' && !session.groupSet && !session.wait, key = on ? `${cls}|${session.lesson}|${session.slide}` : '';
    if ((sheet?.key || '') === key) return;
    sheet?.stop(); sheet = null;
    if (!on) return;
    const info = JSON.parse(allLessons(course).find((l) => l.id === session.lesson)?.info?.sheets || '[]').find((x) => x.id === session.slide), texts = info?.cells.filter((c) => !c.tick);
    const s = sheet = { key, total: texts ? texts.length : 1, of: {}, stop: () => {} };
    s.stop = fb.db.onValue(room(cls, `sheets/${session.lesson}/${session.slide}`), (x) => {
      s.of = {};
      x.forEach((m) => { const n = Object.keys(m.child('blanks').val() || {}).length, hand = m.child('strokes').exists() || m.child('texts').exists(); if (n || hand) s.of[m.key] = { n, hand }; });
    }, () => {});
  }
  // 쓰는 칸이 없는 활동(카드 놓기 등)에서는 누가 펜으로 쓰기 전까지 보여 주지 않아요.
  const wrote = () => (sheet && (sheet.total || Object.keys(sheet.of).length) ? sheet : null);

  // ---------- 모둠 ----------
  let draft = null, held = null;
  const memo = { file: {}, same: true };
  const active = () => now().session?.groupSet || null;
  const make = (method, count) => { const { nums } = now(); return { method, count, of: method === 'free' ? {} : split(method === 'random' ? shuffle(nums) : nums, count), from: null, roll: nums.join() }; };
  const inRoll = (of) => Object.fromEntries(Object.entries(plain(of)).filter(([n]) => now().nums.includes(Number(n)))); // 지난 편성에서 빠진 번호는 빼고 보여요
  const move = (n, g) => guard(async () => {
    held = null;
    if (active()) await push({ [`groupSets/${active()}/of/${n}`]: g }); else { if (g) draft.of[n] = g; else delete draft.of[n]; draft.from = null; draw(); }
  });
  const teams = (of, count) => {
    const chip = (n) => {
      const c = el('button', { class: 't-chip', type: 'button', draggable: 'true', 'aria-pressed': String(held === n), onclick: (e) => { if (held && of[held] !== of[n]) return; /* 다른 모둠의 번호를 눌러도 그 모둠으로 옮겨요 */ e.stopPropagation(); held = held === n ? null : n; draw(); } }, String(n), nick[n] ? el('i', {}, nick[n]) : null);
      c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', String(n)); });
      return c;
    };
    const zone = (g, title, list) => {
      const z = el('div', { class: `t-team${held ? ' t-drop' : ''}`, onclick: () => { if (held) move(held, g)(); } }, el('b', {}, title), el('div', {}, ...list.map(chip)));
      z.addEventListener('dragover', (e) => e.preventDefault());
      z.addEventListener('drop', (e) => { e.preventDefault(); const n = Number(e.dataTransfer.getData('text/plain')); if (n) move(n, g)(); });
      return z;
    };
    const pool = now().nums.filter((n) => !of[n]);
    return el('div', { class: 't-teams' }, ...(pool.length ? [zone(null, '안 정한 번호', pool)] : []), ...numbers(count).map((g) => zone(g, `${g}모둠`, Object.keys(of).filter((n) => of[n] === g).map(Number))));
  };
  const startTeams = guard(async () => {
    const pool = now().nums.filter((n) => !draft.of[n]);
    if (pool.length) { say(`아직 모둠이 없는 번호가 있어요: ${pool.join(', ')}`); return; }
    const id = draft.from || newId('m');
    await push({
      ...(draft.from ? {} : { [`groupSets/${id}`]: { method: draft.method, count: draft.count, of: draft.of, lesson: now().session.lesson, made: fb.db.serverTimestamp() } }),
      'session/groupSet': id, 'session/groupAt': fb.db.serverTimestamp(), 'session/groupLast': null, 'session/groupEnd': null, 'session/handout': null, 'session/allPage': null,
      'session/spotlight': null, 'session/spotBy': null, 'session/spotPage': null,
    });
    draft = null;
  });
  let ending = 0;
  const elapsed = el('span', { class: 't-time' }), teamTop = groupBox;
  let drawnTeams = '';
  function drawTeams() {
    const { session, nums, offset } = now(), size = Math.max(1, nums.length), id = active(), set = id && sets[id];
    if (!id && draft && draft.roll !== nums.join()) draft = draft.from ? { ...draft, of: inRoll(draft.of), roll: nums.join() } : make(draft.method, Math.min(draft.count, size)); // 명단이 바뀌면 다시 나눠요
    if (!id && !draft) draft = make('order', Math.min(4, size));
    if (!id && draft.count > size) draft = make(draft.method, size);
    elapsed.textContent = id ? since(session.groupAt, offset) : '';
    const key = JSON.stringify([id, set, draft, held, nums, session.names, session.handout, session.mode, memo, Object.keys(sets), ending > 0, looking]);
    if (key === drawnTeams || teamTop.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    drawnTeams = key;
    if (id && !set) return;
    if (id) {
      const of = inRoll(set.of), files = course.handouts || [];
      const end = btn(ending ? '정말 끝낼까요?' : '모둠 종료', guard(async () => {
        if (!ending) { ending = setTimeout(() => { ending = 0; draw(); }, 3000); draw(); return; }
        clearTimeout(ending); ending = 0;
        await push(endGroups(session, fb));
      }), 'r-danger');
      const jump = el('input', { inputmode: 'numeric', maxlength: '3', value: '1', 'aria-label': '쪽 번호' });
      teamTop.replaceChildren(
        el('div', { class: 't-tools' }, el('strong', {}, `모둠 활동 중 `, elapsed), (() => { const b = btn('모둠 판 모아 보기', () => look('all')); pressed(b, looking === 'all'); return b; })(), end, (() => { const b = btn(session.names ? '이름 보기 켜짐' : '항상 이름 보기', guard(() => push({ 'session/names': session.names ? null : true }))); pressed(b, !!session.names); return b; })()),
        session.mode === 'escape' ? el('p', { class: 't-hint' }, '비밀 창고는 접속한 모둠원이 모두 같은 답을 내야 열려요.') : session.handout || /^(sheet|board)$/.test(session.mode) ? '' : el('p', { class: 't-hint' }, '활동지나 빈 판서 장으로 넘기면 모둠 판이 열려요. 자료를 나눠 주면 바로 그 자료가 열려요.'),
        teams(of, set.count),
        el('section', { class: 't-give' }, el('h3', {}, '자료 나눠 주기'), ...(!files.length ? [el('p', { class: 't-hint' }, '준비된 배부 자료가 없어요. 과목 저장소의 handouts 폴더에 넣은 자료가 여기에 나와요.')]
          : session.handout ? [el('div', { class: 't-tools' }, el('span', {}, '나눠 준 자료를 보는 중이에요.'), el('label', {}, '모두 ', jump, '쪽으로'), btn('보내기', guard(() => push({ 'session/allPage': `${Date.now()}:${Math.max(1, Number(jump.value) || 1)}` }))), btn('자료 거두기', guard(() => push({ 'session/handout': null, 'session/allPage': null, 'session/spotlight': null, 'session/spotBy': null, 'session/spotPage': null }))))]
            : [give(files, set.count)])));
      return;
    }
    const past = Object.entries(sets).sort((a, b) => b[1].made - a[1].made).slice(0, 20);
    const count = el('span', { class: 't-count' }, `${draft.count}모둠`), step = (d) => { draft = make(draft.method, Math.max(1, Math.min(size, draft.count + d))); draw(); };
    teamTop.replaceChildren(
      el('div', { class: 't-tools' }, btn('−', () => step(-1)), count, btn('+', () => step(1)),
        ...[['random', '랜덤'], ['order', '번호순'], ['free', '직접']].map(([m, name]) => { const b = btn(name, () => { draft = make(m, draft.count); draw(); }); pressed(b, draft.method === m); return b; }),
        past.length ? el('select', { 'aria-label': '지난 편성 다시 쓰기', onchange: (e) => { const v = sets[e.target.value]; if (!v) return; draft = { method: v.method, count: v.count, of: inRoll(v.of), from: e.target.value, roll: now().nums.join() }; draw(); } },
          el('option', { value: '' }, '지난 편성 다시 쓰기'), ...past.map(([k, v]) => { const o = el('option', { value: k }, `${dayTime(v.made)} · ${v.count}모둠 · ${{ random: '랜덤', order: '번호순', free: '직접' }[v.method]}`); o.selected = draft.from === k; return o; })) : null),
      teams(draft.of, draft.count),
      el('p', { class: 't-hint' }, '번호를 끌어다 놓거나, 번호를 누른 뒤 옮길 모둠을 누르세요. 접속하지 않은 학생도 미리 정해져요.'),
      el('div', { class: 't-row' }, btn('모둠 활동 시작', startTeams, 'r-primary')));
  }
  // 모든 모둠에 같은 자료를 주거나 모둠마다 골라서 줘요.
  function give(files, count) {
    const pick = (g) => { const s = el('select', { 'aria-label': g ? `${g}모둠 자료` : '모든 모둠 자료', onchange: () => { memo.file[g] = s.value; draw(); } }, ...files.map((f) => el('option', { value: f.id }, f.title))); s.value = memo.file[g] ?? files[0].id; return s; };
    const mode = (same, name) => { const b = btn(name, () => { memo.same = same; draw(); }); pressed(b, memo.same === same); return b; };
    return el('div', { class: 't-tools' }, mode(true, '모두 같은 자료'), mode(false, '모둠마다 다르게'),
      ...(memo.same ? [pick(0)] : numbers(count).map((g) => el('label', {}, `${g}모둠 `, pick(g)))),
      btn('배부', guard(async () => {
        const id = newId('h'), one = memo.file[0] ?? files[0].id;
        await push({
          [`handouts/${id}`]: { lesson: now().session.lesson, groupSet: active(), assign: Object.fromEntries(numbers(count).map((g) => [g, memo.same ? one : memo.file[g] ?? files[0].id])), made: fb.db.serverTimestamp() },
          'session/handout': id, 'session/allPage': null, 'session/spotlight': null, 'session/spotBy': null, 'session/spotPage': null, 'session/allWrite': null, permissions: null,
        });
      }), 'r-primary'));
  }

  // ---------- 자료 즉석 추가 ----------
  const url = el('input', { type: 'url', 'aria-label': '주소', placeholder: '유튜브나 웹앱 주소(https://…)' }), title = el('input', { type: 'text', maxlength: '60', 'aria-label': '자료 이름', placeholder: '이름(안 써도 돼요)' });
  const addItem = async (item) => { const id = newId('x'); await push({ [`extras/${now().session.lesson}/${id}`]: { ...item, at: fb.db.serverTimestamp() } }); return id; };
  const extraList = el('div', { class: 't-list' });
  let ready = [];
  const listReady = () => [...allLessons(course).filter((l) => l.ready && l.kind !== 'escape').map((l) => ['lesson', l.id, `차시: ${bookTitle(l)}`]), ...(course.handouts || []).map((h) => ['handout', h.id, `배부 자료: ${h.title}`])];
  const readyPick = el('select', { 'aria-label': '차시나 배부 자료 더하기', onchange: guard(async () => { const r = ready[Number(readyPick.value)]; readyPick.value = ''; if (r) await addItem({ kind: r[0], ref: r[1], title: r[2] }); }) });
  const restock = () => { ready = listReady(); readyPick.replaceChildren(el('option', { value: '' }, '다른 차시·배부 자료 더하기'), ...ready.map((r, i) => el('option', { value: String(i) }, r[2]))); };
  restock();
  extraBox.append(el('form', { class: 't-tools', novalidate: '', onsubmit: (e) => { e.preventDefault(); guard(async () => {
    const raw = url.value.trim(), full = /^[a-z]+:/i.test(raw) ? raw : `https://${raw}`;
    let u; try { u = new URL(full); } catch { say('주소를 다시 확인해 주세요.'); return; }
    if (u.protocol !== 'https:' || !u.hostname.includes('.')) { say('https로 시작하는 주소만 넣을 수 있어요.'); return; }
    const name = title.value;
    url.value = title.value = ''; // 저장을 기다리는 동안 적은 다음 주소가 지워지지 않게 먼저 비워요
    try { await addItem({ kind: youtubeId(u.href) ? 'youtube' : 'web', url: u.href, title: name.trim() || (youtubeId(u.href) ? '유튜브 영상' : u.hostname) }); } catch (err) { if (!url.value) { url.value = raw; title.value = name; } throw err; }
  })(); } }, url, title, el('button', { class: 'r-btn r-primary', type: 'submit' }, '더하기')), el('div', { class: 't-tools' }, readyPick), extraList);
  let drawnExtras = '';
  function drawExtras() {
    const { session } = now(), L = session.lesson, key = JSON.stringify([extras, session.card]);
    if (key === drawnExtras) return;
    drawnExtras = key;
    const items = Object.entries(extras).sort((a, b) => a[1].at - b[1].at);
    extraList.replaceChildren(...(items.length ? items.map(([id, x]) => {
      const on = session.card === id, open = btn(on ? '내리기' : '띄우기', guard(() => push({ 'session/card': on ? null : id, 'session/cardBox': null })), on ? '' : 'r-primary');
      return el('div', { class: `t-item${on ? ' on' : ''}` }, el('span', {}, el('strong', {}, x.title), el('small', {}, x.url || (x.kind === 'lesson' ? '다른 차시' : '배부 자료'))), open,
        x.kind === 'web' ? btn(x.link ? '화면 안에 띄우기' : '새 창 단추로 바꾸기', guard(() => push({ [`extras/${L}/${id}/link`]: x.link ? null : true }))) : null,
        btn('빼기', guard(() => push({ [`extras/${L}/${id}`]: null, ...(on && { 'session/card': null, 'session/cardBox': null }) }))));
    }) : [el('p', { class: 't-hint' }, '이 차시에 더한 자료가 없어요. 더한 자료는 이 반에 남아서 다음 시간에도 쓸 수 있어요.')]));
  }

  // ---------- 수업 도구 ----------
  const setClock = (c) => guard(() => push({ 'session/clock': c }))();
  const minutes = el('input', { inputmode: 'numeric', maxlength: '3', value: '5', 'aria-label': '분' });
  const start = (m) => setClock({ kind: 'timer', end: Date.now() + now().offset + m * 60e3 });
  const face = el('div', { class: 't-code t-face' });
  const hold = btn('멈춤', () => {
    const c = now().session.clock, t = Date.now() + now().offset;
    if (!c) return;
    if (c.kind === 'timer') setClock(c.end ? { kind: 'timer', left: Math.max(0, c.end - t) } : { kind: 'timer', end: t + c.left });
    else setClock(c.start ? { kind: 'watch', spent: t - c.start } : { kind: 'watch', start: t - c.spent });
  });
  const off = btn('끄기', () => setClock(null));
  const bell = btn('집중벨', guard(async () => { const on = now().session.bell; if (!on) ring(2); await push({ 'session/bell': on ? null : fb.db.serverTimestamp() }); }), 'r-primary');
  toolBox.append(el('div', { class: 't-tools' }, el('strong', {}, '타이머'), ...[1, 3, 5, 10].map((m) => btn(`${m}분`, () => start(m))), minutes, btn('분 시작', () => { const m = Number(minutes.value); if (m > 0) start(m); })),
    el('div', { class: 't-tools' }, el('strong', {}, '초시계'), btn('초시계 시작', () => setClock({ kind: 'watch', start: Date.now() + now().offset })), face, hold, off),
    el('div', { class: 't-tools' }, el('strong', {}, '집중벨'), bell, el('span', { class: 't-hint' }, "소리가 나고, 모든 학생 화면에 '선생님을 보세요'가 떠요. 다시 누르면 돌아가요.")));
  let rang = null;
  function drawTools() {
    const { session, offset } = now(), c = live() && session.clock, t = Date.now() + offset;
    if (c && clockDone(c, t) && rang !== c.end) { rang = c.end; if (t - c.end < 5000) ring(3); }
    if (toolBox.hidden) return;
    face.textContent = c ? clockText(c, t) : ''; face.hidden = hold.hidden = off.hidden = !c;
    if (c) hold.textContent = c.end || c.start ? '멈춤' : '이어서';
    bell.textContent = session?.bell ? '집중벨 끄기' : '집중벨'; pressed(bell, !!session?.bell);
  }
  setInterval(() => { drawTools(); if (!groupBox.hidden && active()) elapsed.textContent = since(now().session.groupAt, now().offset); }, 500);

  // ---------- 그리기 ----------
  function draw() {
    const { session, cls } = now();
    row.hidden = !live();
    drawLens(); watchSheet();
    if (!live()) { for (const [, b, k] of boxes) if (b !== seatBox) { b.hidden = true; k.setAttribute('aria-expanded', 'false'); } return; }
    if (shownLesson !== `${cls}|${session.lesson}`) {
      shownLesson = `${cls}|${session.lesson}`; extras = {}; stopExtras?.();
      stopExtras = fb.db.onValue(room(cls, `extras/${session.lesson}`), (s) => { extras = s.val() || {}; draw(); });
    }
    groupBox.tab.classList.toggle('t-hot', !!active()); extraBox.tab.classList.toggle('t-hot', !!session.card); toolBox.tab.classList.toggle('t-hot', !!session.clock || !!session.bell);
    if (!seatBox.hidden) drawStudents();
    if (!groupBox.hidden) drawTeams();
    if (!extraBox.hidden) drawExtras();
    drawTools();
  }
  return {
    row, boxes: [groupBox, extraBox, toolBox], draw, drawNames, restock, wrote,
    choose(c) {
      stops.forEach((s) => s()); stopExtras?.(); stopExtras = null; shownLesson = null;
      perms = {}; sets = {}; draft = null; held = null; picked = null; looking = null; drawnTeams = drawnExtras = '';
      stops = [
        fb.db.onValue(room(c, 'permissions'), (s) => { perms = plain(s.val()); draw(); }),
        fb.db.onValue(room(c, 'groupSets'), (s) => { sets = s.val() || {}; draw(); }),
      ];
      drawNames();
    },
    // 새 창에서 여는 자료를 보는 동안에는 나간 것으로 세지 않아요.
    linked: () => { const x = extras[now().session?.card]; return !!x?.link; },
  };
}
