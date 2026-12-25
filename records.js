// 한 반의 한 차시 기록 지우기. 잘못 시작한 수업이나 연습으로 써 본 것을 처음처럼 되돌려요.
// 학생이 쓴 글은 따로 고를 때만 지워요. 지울 것을 먼저 모아 보고(look), 고른 것만 한 번에 지워요(wipe).
import { el } from './engine.js';

const isTeacher = (d) => (d?.by || 't') === 't';

export async function lookRecords(fb, course, c, lesson) {
  const at = (p) => fb.at(`${course.id}/classes/${c}/${p}`), L = lesson;
  const [ink, sheets, groupInk, handouts, handoutInk, sets, marks] = await Promise.all(
    [`ink/${L}`, `sheets/${L}`, `groupInk/${L}`, 'handouts', 'handoutInk', 'groupSets', `escape/${L}/mark`].map((p) => fb.db.get(at(p))));
  const mine = {}, theirs = {}, papers = {}, wrote = new Set();
  const by = (d) => { if (d?.by && d.by !== 't') wrote.add(Number(d.by)); };
  ink.forEach((s) => {
    const root = `ink/${L}/${s.key}`;
    if (s.hasChild('teacher')) mine[`${root}/teacher`] = null;
    if (s.hasChild('shared')) { theirs[`${root}/shared`] = null; s.child('shared').forEach((x) => { by(x.val()); }); }
    s.child('texts').forEach((x) => { (isTeacher(x.val()) ? mine : theirs)[`${root}/texts/${x.key}`] = null; by(x.val()); });
  });
  // 학생 활동지와 모둠 판에 선생님이 덧쓴 것(marks)은 선생님 필기예요.
  sheets.forEach((s) => { s.forEach((n) => {
    if (n.hasChild('marks')) mine[`sheets/${L}/${s.key}/${n.key}/marks`] = null;
    if (['strokes', 'texts', 'blanks'].some((k) => n.hasChild(k))) wrote.add(Number(n.key));
  }); });
  let team = false; // 모둠에서 함께 쓴 글칸은 누가 썼는지 남지 않아요
  const group = (box, path) => {
    if (box.hasChild('marks')) mine[`${path}/marks`] = null;
    for (const k of ['strokes', 'texts']) box.child(k).forEach((x) => { by(x.val()); });
    if (['strokes', 'texts', 'blanks'].some((k) => box.hasChild(k))) { team = true; return true; }
    return false;
  };
  groupInk.forEach((s) => { s.forEach((set) => { set.forEach((g) => { group(g, `groupInk/${L}/${s.key}/${set.key}/${g.key}`); }); }); });
  if (sheets.exists()) theirs[`sheets/${L}`] = null;
  if (groupInk.exists()) theirs[`groupInk/${L}`] = null;
  // 나눠 준 자료: 학생이 쓴 것이 있으면 학생 글과 함께 지워요(자료만 지우면 글이 어디 것인지 알 수 없어요).
  const elsewhere = new Set();
  handouts.forEach((h) => {
    const v = h.val();
    if (v.lesson !== L) { elsewhere.add(v.groupSet); return; }
    let used = false;
    handoutInk.child(h.key).forEach((g) => { g.forEach((p) => { if (group(p, `handoutInk/${h.key}/${g.key}/${p.key}`)) used = true; }); });
    Object.assign(used ? theirs : papers, { [`handouts/${h.key}`]: null, [`handoutInk/${h.key}`]: null, [`handoutAt/${h.key}`]: null });
  });
  // 이 차시에서 만들어 다른 차시에 쓰지 않은 모둠 편성
  sets.forEach((s) => { const v = s.val(); if (v.lesson === L && !elsewhere.has(s.key) && Object.keys(v.used || {}).every((l) => l === L)) theirs[`groupSets/${s.key}`] = null; });
  return { mine, theirs, papers, wrote: [...wrote].filter(Boolean).sort((a, b) => a - b), team, played: marks.exists() ? Object.keys(marks.val()).length : 0 };
}

// pick: { mine, lock, papers, theirs } 무엇을 지울지
export async function wipeRecords(fb, course, c, lesson, pick) {
  const at = (p = '') => fb.at(`${course.id}/classes/${c}${p}`);
  const session = (await fb.db.get(at('/session'))).val();
  if (session?.live && session.lesson === lesson) throw new Error('live');
  const found = await lookRecords(fb, course, c, lesson), changes = {};
  if (pick.mine) {
    Object.assign(changes, found.mine, { [`extras/answers/${lesson}`]: null, [`boards/${lesson}`]: null, [`progress/${lesson}`]: null });
    if (session?.lesson === lesson) changes['session/slide'] = null;
  }
  if (pick.papers) Object.assign(changes, found.papers, { [`escape/${lesson}`]: null });
  if (pick.lock) Object.assign(changes, { [`opened/${lesson}`]: null, [`pocket/${lesson}`]: null });
  if (pick.theirs) Object.assign(changes, found.theirs);
  // 위 자리를 통째로 지우면 그 아래 자리는 함께 적을 수 없어요.
  const keys = Object.keys(changes), small = Object.fromEntries(keys.filter((k) => !keys.some((p) => p !== k && k.startsWith(`${p}/`))).map((k) => [k, null]));
  await fb.db.update(at(), small);
}

// '활동지 글'에서 펼치는 칸. sure(단추 글, 다시 물을 글, 할 일): 두 번 눌러야 되는 단추
export function wipeCard({ fb, course, cls, lesson, name, sure, done, fail }) {
  const game = lesson.endsWith('-esc'), box = (text, on) => { const i = el('input', { type: 'checkbox' }); i.checked = on; return { i, row: el('label', { class: 't-tick' }, i, el('span', {}, text)) }; };
  const mine = box('내 필기, 글칸에 쓴 답, 글상자, 메모, 판서 장, 마지막으로 본 쪽', true), lock = box('자료를 다시 잠그기(이 반 학생이 못 열게)', true);
  const papers = box(game ? '방탈출 기록(푼 문제와 오답 통계)' : '나눠 준 자료', true), theirs = box('학생이 쓴 글과 이 차시에서 만든 모둠 편성', false);
  const word = el('p', {}, '학생이 쓴 글이 있는지 보는 중이에요…'), note = el('p', { class: 't-hint' });
  const go = sure('지우기', '정말 지울까요?', async () => {
    const pick = { mine: mine.i.checked, lock: lock.i.checked, papers: papers.i.checked, theirs: theirs.i.checked };
    if (!Object.values(pick).some(Boolean)) { note.textContent = '지울 것을 하나 이상 골라 주세요.'; return; }
    go.disabled = true;
    try { await wipeRecords(fb, course, cls, lesson, pick); done(); } catch (e) {
      go.disabled = false;
      if (e.message === 'live') note.textContent = '지금 이 차시로 수업 중이에요. 차시를 바꾸거나 수업을 끝낸 뒤에 지워 주세요.'; else fail(e);
    }
  }, 'r-danger');
  go.disabled = true;
  const hint = () => { note.textContent = lock.i.checked && !theirs.i.checked && !theirs.row.hidden ? '학생이 쓴 글은 남지만, 자료를 잠그면 다시 수업할 때까지 학생은 볼 수 없어요. 선생님은 여기서 계속 볼 수 있어요.' : ''; };
  for (const x of [lock, theirs]) x.i.addEventListener('change', hint);
  lookRecords(fb, course, cls, lesson).then((f) => {
    const any = f.wrote.length || f.team;
    word.textContent = [any ? `학생이 쓴 글이 있어요: ${f.wrote.length ? `${f.wrote.length}명 (${f.wrote.join(', ')}번)` : '모둠 판'}` : '학생이 쓴 글은 없어요.', f.played ? `방탈출을 한 학생 ${f.played}명` : ''].filter(Boolean).join(' · ');
    theirs.row.hidden = !Object.keys(f.theirs).length;
    go.disabled = false; hint();
  }).catch(fail);
  return el('section', { class: 't-card t-wipe' }, el('h2', {}, '기록 지우기'), el('p', {}, el('b', {}, `${cls}반 · ${name}`), ' 기록을 지워요. 되돌릴 수 없어요.'), word,
    mine.row, lock.row, papers.row, theirs.row, note, el('div', { class: 't-row' }, go), el('p', { class: 't-hint' }, "수업에 더한 자료(유튜브·웹앱)와 학생 암호는 그대로 남아요. 암호는 '명단·암호'에서 번호마다 초기화할 수 있어요."));
}
