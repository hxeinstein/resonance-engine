// HI-Science 엔진 자동 시험(2단계): 집중 표시와 움직이는 자료 맞추기.
// 준비는 run.mjs와 같아요. 실행: node focus.mjs
import { check, sleep, db, authCall, context, slow, normal, current, panel, startClass, endClass, login, join, path, HERE, finish } from './setup.mjs';

const { tv, code } = await startClass(3);
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
const told = []; // 안내 문구는 6초 뒤 사라져서, 들어오자마자 확인해요
const students = await Promise.all([1, 2, 3, 3].map(async (num) => {
  const page = await (await context()).newPage();
  // 자동 시험 창은 늘 '보이는 창'이라서, 앱을 바꾼 상황을 흉내 내요.
  await page.addInitScript(() => {
    let out = null; // null: 보는 중, 'hidden': 다른 앱·탭, 'blur': 다른 창
    Object.defineProperty(document, 'hidden', { get: () => out === 'hidden' });
    Object.defineProperty(document, 'visibilityState', { get: () => (out === 'hidden' ? 'hidden' : 'visible') });
    document.hasFocus = () => out === null;
    window.__go = (to) => {
      const was = out; out = to;
      if (to === 'hidden' || was === 'hidden') document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event(to ? 'blur' : 'focus'));
    };
  });
  await join(page, code, num);
  told.push(await page.getByText('선생님 화면에 빨간 표시가 켜져요').waitFor({ timeout: 3000 }).then(() => true, () => false));
  return page;
}));
const seat = (n) => panel.locator('.t-seat').nth(n - 1);
const cls = (n) => seat(n).getAttribute('class');
const waitCls = async (n, want, timeout = 9000) => { const t = Date.now(); while (Date.now() - t < timeout) { if ((await cls(n)).split(' ').includes(want)) return Date.now() - t; await sleep(50); } return Infinity; };

check('안내', '들어오면 빨간 표시가 있다고 학생에게 알려 줌', told.length === 4 && told.every(Boolean), `학생 창 ${told.filter(Boolean).length}개`);
check('집중', '들어온 학생은 초록', (await waitCls(1, 'on')) < 9000 && (await waitCls(2, 'on')) < 9000);

// 잠깐(3초) 나갔다 오면 그대로 초록
await students[0].evaluate(() => window.__go('hidden'));
await sleep(3000);
await students[0].evaluate(() => window.__go(null));
let red = false;
for (let i = 0; i < 40; i++) { red ||= (await cls(1)).includes('away'); await sleep(100); }
check('집중', '3초 나갔다 오면 표시하지 않음', !red);

// 5초 넘게 나가면 빨강
const [a, b] = await Promise.all([[students[0], 1, 'hidden'], [students[1], 2, 'blur']].map(async ([p, n, how]) => { await p.evaluate((h) => window.__go(h), how); return waitCls(n, 'away'); }));
check('집중', '다른 앱으로 가면 5초 뒤 빨강', a >= 4500 && a < 7000, `${(a / 1000).toFixed(1)}초`);
check('집중', '다른 창을 누르고 있어도 5초 뒤 빨강', b >= 4500 && b < 7000, `${(b / 1000).toFixed(1)}초`);
await students[2].evaluate(() => window.__go('hidden'));
await sleep(6500);
check('집중', '같은 번호 두 대 중 한 대만 나가면 빨강 아님', !(await cls(3)).includes('away'));
await panel.screenshot({ path: path.join(HERE, 'shots/focus.png') });
await students[0].evaluate(() => window.__go(null));
const back = await waitCls(1, 'on');
check('집중', '돌아오면 바로 초록', back < 2000, `${(back / 1000).toFixed(1)}초`);
const note = (await seat(1).innerText()).replace(/\s+/g, ' ');
check('집중', '나간 횟수와 시간을 칸에 작게', /1회 \d+초/.test(note), note);
await students[1].context().close();
const gone = await waitCls(2, 'gone');
check('집중', '접속이 끊기면 회색', gone < 5000, `${(gone / 1000).toFixed(1)}초`);

// 저장되는 것과 규칙
const saved = (await db('sci1/classes/3/presence')).data;
check('저장', 'DB에는 번호·접속 시각·나간 시각·보고 있는 장과 위치만', Object.values(saved).filter(Boolean).flatMap((d) => Object.values(d)).every((d) => Object.keys(d).every((k) => ['at', 'away', 'slide', 'view'].includes(k))));
const tok = await students[0].evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); return (await connect('student')).au.currentUser.getIdToken(); });
const uid = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url')).user_id;
const anon = await authCall('signUp', { returnSecureToken: true });
for (const [name, p, body, t] of [
  ['학생이 다른 번호를 나간 것으로 쓰기', `presence/2/${uid}`, { at: 1, away: 1 }, tok],
  ['학생이 다른 내용 끼워 쓰기', `presence/1/${uid}`, { at: 1, site: 'x' }, tok],
  ['학생이 움직이는 자료 조작하기', 'session/anim', { slide: 's03' }, tok],
  ['들어오지 않은 사람이 접속 표시 쓰기', `presence/1/${anon.localId}`, { at: 1 }, anon.idToken],
]) { const r = await db(`sci1/classes/3/${p}`, 'PUT', body, t); check('규칙', `막힘: ${name}`, r.status === 401, `응답 ${r.status}`); }

// ---------- 움직이는 자료 ----------
const kids = [students[0], students[3]];
await tv.keyboard.press('ArrowRight'); await sleep(200); await tv.keyboard.press('ArrowRight');
for (const p of [tv, ...kids]) await p.waitForFunction(() => document.querySelector('.slide.r-on')?.dataset.id === 's03');
const state = (p) => p.evaluate(() => ({ ...document.querySelector('.slide.r-on')._anim.getState(), now: Date.now() }));
// 모든 창이 같은 PC 시계를 써서, 읽은 시각의 차이를 빼면 장면이 얼마나 어긋났는지 나와요.
const gap = async (p) => { const [x, y] = await Promise.all([state(tv), state(p)]); return { x, y, ms: Math.abs((y.t - x.t) * 1000 - (x.playing ? y.now - x.now : 0)) }; };
const press = (name) => tv.locator('.slide.r-on').getByRole('button', { name }).click();
await press('재생'); await sleep(1500);
let g = await Promise.all(kids.map(gap));
check('자료', '재생을 누르면 학생 화면도 같은 시점으로 재생', g.every((k) => k.y.playing && k.ms < 300), `어긋남 최대 ${Math.max(...g.map((k) => k.ms)).toFixed(0)}ms`);
await students[0].mouse.click(1000, 110); await students[0].mouse.click(1090, 110); await sleep(300);
check('자료', '학생은 수업 중에 직접 조작 못 함', (await state(students[0])).playing);
const late = await (await context()).newPage();
await join(late, code, 9); await sleep(800);
const l = await gap(late);
check('자료', '재생 중에 늦게 들어와도 같은 시점', l.y.playing && l.ms < 300, `어긋남 ${l.ms.toFixed(0)}ms`);
await press('멈춤'); await sleep(500);
g = await Promise.all([...kids, late].map(gap));
check('자료', '멈춤을 누르면 같은 장면에서 멈춤', g.every((k) => !k.y.playing && k.ms < 1), `어긋남 최대 ${Math.max(...g.map((k) => k.ms)).toFixed(0)}ms`);
await press('처음으로'); await sleep(500);
check('자료', '처음으로', (await Promise.all([tv, ...kids].map(state))).every((s) => s.t === 0 && !s.playing));

// 조작판 안의 작은 화면에서 눌러도 TV와 학생이 따라감
await panel.frameLocator('iframe').locator('.slide.r-on').getByRole('button', { name: '재생' }).click(); await sleep(700);
check('자료', '조작판의 작은 화면에서 재생해도 TV와 학생이 따라감', (await Promise.all([tv, ...kids].map(state))).every((s) => s.playing));

// 느린 기기
await slow(students[0], '학생 창');
await press('처음으로'); await sleep(300); await press('재생');
await students[0].evaluate(() => { window.__n = 0; const c = () => { window.__n++; requestAnimationFrame(c); }; requestAnimationFrame(c); });
await sleep(3500);
const k = await gap(students[0]), fps = (await students[0].evaluate(() => window.__n)) / 3.5;
check('자료', 'CPU 6배 느리게: 움직임이 이어지고 시점도 맞음', k.y.playing && fps > 20 && k.ms < 300, `1초에 ${fps.toFixed(0)}장, 어긋남 ${k.ms.toFixed(0)}ms`);
await normal(students[0]);
// 아주 무거운 자료 흉내: 한 장 그리는 데 0.2초
await students[3].evaluate(() => { const c = () => { const t = performance.now(); while (performance.now() - t < 200); window.__h = requestAnimationFrame(c); }; c(); });
await press('처음으로'); await sleep(300); await press('재생'); await sleep(5000);
check('자료', '너무 무거우면 그 학생 화면만 멈추고 안내', !(await state(students[3])).playing && (await students[3].getByText('TV로 봐 주세요').isVisible()) && (await state(students[0])).playing);
await students[3].evaluate(() => cancelAnimationFrame(window.__h));

// 끝
await endClass(tv);
await students[0].locator('.r-login').waitFor(); await login(students[0], 1);
await students[0].goto('https://hxeinstein.github.io/resonance-sci1/lessons/1-1-01.html#s03');
await students[0].locator('.r-bar').waitFor(); await sleep(500);
await students[0].locator('.slide.r-on').getByRole('button', { name: '재생' }).click(); await sleep(300);
check('자료', '복습 모드에서는 학생이 직접 조작', (await current(students[0])) === 's03' && (await state(students[0])).playing);
const left = (await db('sci1/classes/3')).data;
check('저장', '수업이 끝나면 접속·집중 기록이 지워짐', !left.presence && !left.session.anim);
const font = await students[0].evaluate(async () => { await document.fonts.ready; return [getComputedStyle(document.querySelector('.slide.r-on h2')).fontFamily.split(',')[0], [...document.fonts].filter((f) => f.status === 'loaded').length]; });
check('글꼴', '차시 화면이 엔진의 Pretendard를 씀', font[0].includes('Pretendard Variable') && font[1] > 0, `필요한 조각 ${font[1]}개만 받음`);
await finish();
