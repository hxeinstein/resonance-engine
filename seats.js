// 학생 한 명에게 하는 일(쓰기 권한·발표)과, 발표 화면(TV)의 학생 창. 조작판(teacher-tools.js)도 같은 규칙을 써요.
import { el } from './engine.js';
import { SEATS, rosterOf, watchRoster } from './roster.js';

export const AWAY = 5000; // 다른 앱·탭으로 간 지 이만큼(ms) 지나면 빨간 표시
const MAX = 3; // 쓰기 권한을 한 번에 받을 수 있는 학생 수

// 같은 번호 기기가 여러 대면 모두 나갔을 때만 나간 것으로 봐요. 나간 시각(안 나갔으면 0)
export const goneAt = (devices) => (devices.length && devices.every((d) => d.away) ? Math.max(...devices.map((d) => d.away)) : 0);

// now(): { session, list(접속) }. perms(), sets(): 쓰기 권한과 모둠 편성. push(바꿀 것), say(알릴 말)
export function studentActs({ now, perms, sets, push, say }) {
  const holders = () => Object.keys(perms()).filter((n) => perms()[n] && perms()[n] === now().session?.slide).map(Number);
  const spotOf = (n) => {
    const { session } = now(), g = session.groupSet && sets()[session.groupSet]?.of?.[n];
    return g ? { spot: `g${g}`, by: String(n) } : { spot: String(n), by: null };
  };
  const isSpot = (n) => { const s = now().session, x = spotOf(n); return !!s.spotlight && s.spotlight === x.spot && (s.spotBy || null) === x.by; };
  return {
    holders, isSpot,
    everyone: () => { const s = now().session; return !!s?.allWrite && s.allWrite === s.slide; },
    toggleEvery() { const s = now().session; return push({ 'session/allWrite': s.allWrite === s.slide ? null : s.slide }); },
    async toggleWrite(n) {
      const { session } = now();
      if (perms()[n] === session.slide) { await push({ [`permissions/${n}`]: null }); return; }
      if (holders().length >= MAX) { say(`쓰기 권한은 한 번에 ${MAX}명까지예요. 먼저 한 명을 거둬 주세요.`); return; }
      if (session.handout) { say('자료를 나눠 준 동안에는 권한을 줄 수 없어요. 모둠 자료에 쓰고 있어요.'); return; }
      await push({ [`permissions/${n}`]: session.slide });
    },
    // 발표를 시작했으면 true
    async present(n) {
      const { session, list } = now(), x = spotOf(n);
      if (isSpot(n)) { await push({ 'session/spotlight': null, 'session/spotBy': null, 'session/spotPage': null }); return false; }
      if (!session.handout && !(session.mode === 'sheet' || (session.mode === 'board' && x.by))) { say('활동지 장으로 넘긴 뒤에 발표를 눌러 주세요.'); return false; }
      const page = session.handout ? Number(Object.values(list[n] || {})[0]?.slide?.split('-').pop()) || 1 : null;
      await push({ 'session/spotlight': x.spot, 'session/spotBy': x.by, 'session/spotPage': page });
      return true;
    },
  };
}

// ---------- 발표 화면의 학생 단추와 창 ----------
// 반 전체가 보는 화면이라 이름과 나간 횟수는 보여 주지 않아요.
export function tvStudents({ fb, at, course, cls, push, say }) {
  let session = null, list = {}, perms = {}, sets = {}, roster = rosterOf(null), offset = 0, picked = null, linked = false, card = null, stopCard = null;
  const acts = studentActs({ now: () => ({ session, list }), perms: () => perms, sets: () => sets, push, say });
  const count = el('b', {});
  const button = el('button', { class: 'r-kidsbutton', type: 'button', 'aria-expanded': 'false', onclick: () => open(box.hidden) }, el('span', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c.6-4 3.2-6 6.5-6s5.900 2 6.500 6M16 4.800a3.600 3.600 0 0 1 0 6.400M18 14.500c2 .9 3.200 2.700 3.500 5.500"/></svg>' }), count);
  const act = (text, fn) => el('button', { type: 'button', onclick: fn }, text);
  const word = el('strong', {}), who = el('strong', {});
  const seats = Array.from({ length: SEATS }, (_, i) => el('button', { type: 'button', class: 'r-kid', onclick: () => { picked = picked === i + 1 ? null : i + 1; draw(); } }, String(i + 1)));
  const stage = act('', async () => { if (await acts.present(picked)) open(false); }), allow = act('', () => acts.toggleWrite(picked));
  const every = act('', () => acts.toggleEvery()), joint = act('', () => push({ 'session/together': session?.together === false ? null : false }));
  const one = el('div', { class: 'r-kidsrow' }, who, stage, allow), all = el('div', { class: 'r-kidsrow' }, every, joint);
  const box = el('div', { class: 'r-kids', role: 'group', 'aria-label': '학생', hidden: true },
    el('div', { class: 'r-kidstop' }, word, el('button', { type: 'button', 'aria-label': '학생 창 닫기', onclick: () => open(false) }, '✕')),
    el('div', { class: 'r-kidsgrid' }, ...seats), el('small', {}, '초록 보는 중 · 빨강 5초 넘게 나감 · 회색 미접속'), one, all);
  function open(on) { box.hidden = !on; picked = null; button.setAttribute('aria-expanded', String(on)); draw(); }
  const set = (node, text, on) => { if (node.textContent !== text) node.textContent = text; if (on !== undefined) node.setAttribute('aria-pressed', String(on)); };
  function draw() {
    const now = Date.now() + offset, live = !!session?.live;
    let on = 0, out = 0, off = 0;
    seats.forEach((seat, i) => {
      const n = i + 1, devices = Object.values(list[n] || {}), gone = goneAt(devices), red = !!gone && now - gone >= AWAY && !linked, mine = roster.nums.includes(n);
      if (devices.length) on++; else if (mine) off++;
      if (red) out++;
      seat.hidden = !mine && !devices.length;
      const look = `r-kid${red ? ' away' : devices.length ? ' on' : ''}`;
      if (seat.className !== look) seat.className = look;
      seat.setAttribute('aria-pressed', String(picked === n));
      seat.setAttribute('aria-label', `${n}번 ${red ? '나감' : devices.length ? '보는 중' : '미접속'}`);
    });
    set(count, String(on));
    button.title = `학생 ${on}명 접속`; button.setAttribute('aria-label', button.title);
    if (box.hidden || !live) return;
    set(word, `접속 ${on}명 · 나감 ${out}명 · 미접속 ${off}명`);
    const game = session.mode === 'escape'; // 방탈출에는 쓰기와 발표가 없어요
    one.hidden = !picked || game; all.hidden = game;
    if (picked) {
      set(who, `${picked}번`);
      set(stage, acts.isSpot(picked) ? '발표 끝내기' : '발표 시키기', acts.isSpot(picked));
      const has = acts.holders().includes(picked);
      set(allow, has ? '쓰기 권한 거두기' : '쓰기 권한 주기', has);
    }
    set(every, acts.everyone() ? '전체 발표 끝내기' : '전체 발표시키기', acts.everyone());
    set(joint, session.together === false ? '함께보기 꺼짐' : '함께보기 켜짐', session.together !== false);
  }
  const hear = (path, take) => fb.db.onValue(at(path), (s) => { take(s.val() || {}); draw(); }, () => {});
  hear('presence', (v) => { list = v; }); hear('permissions', (v) => { perms = v; }); hear('groupSets', (v) => { sets = v; });
  watchRoster(fb, course, cls, (r) => { roster = r; draw(); }, () => {});
  fb.db.onValue(fb.at('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  setInterval(() => { if (!box.hidden) draw(); }, 1000);
  draw();
  return {
    button, box, close: () => open(false),
    take(s) {
      session = s;
      // 새 창에서 여는 자료를 보는 동안에는 나간 것으로 세지 않아요.
      const want = s?.live && s.card ? `extras/${s.lesson}/${s.card}/link` : null;
      if (want !== card) { card = want; stopCard?.(); stopCard = null; linked = false; if (want) stopCard = fb.db.onValue(at(want), (x) => { linked = !!x.val(); draw(); }, () => {}); }
      if (!s?.live && !box.hidden) open(false); else draw();
    },
  };
}
