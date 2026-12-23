// 31명 접속 시험: TV 1대 + 진짜 학생 창 2개 + 가벼운 학생 연결 28개. 다른 시험과 함께 돌리지 마세요(시간을 재요). 실행: node crowd.mjs
import { check, sleep, db, authCall, context, current, startClass, endClass, join, panel, draw, path, HERE, finish } from './setup.mjs';
process.env.LESSON = path.join(HERE, 'lesson-sheet.html');
const R = 'sci1/classes/5', get = async (p) => (await db(`${R}/${p}`)).data;
const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return Date.now() - t; await sleep(30); } return Infinity; };
const mid = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
await db('sci1/roster/5/count', 'PUT', 30);
const { tv, code } = await startClass(5);
const real = await Promise.all([1, 2].map(async (n) => { const p = await (await context()).newPage(); await join(p, code, n); return p; }));
await tv.getByRole('button', { name: '수업 화면 보기' }).click();

// 가벼운 학생: 한 창에 28개의 따로 된 Firebase 연결을 열어요. 로그인 기록은 시험 준비라서 관리자 권한으로 넣어요.
const crowd = await (await context()).newPage();
await crowd.goto('https://hxeinstein.github.io/resonance-sci1/');
const people = await crowd.evaluate(async () => {
  const S = 'https://www.gstatic.com/firebasejs/13.5.1/', [A, U, D, cfg] = await Promise.all([import(`${S}firebase-app.js`), import(`${S}firebase-auth.js`), import(`${S}firebase-database.js`), import('/resonance-engine/firebase-config.js')]);
  window.__D = D; window.__kids = [];
  return Promise.all(Array.from({ length: 28 }, async (_, i) => {
    const app = A.initializeApp(cfg.firebaseConfig, `kid${i}`), au = U.initializeAuth(app, { persistence: U.inMemoryPersistence });
    U.connectAuthEmulator(au, cfg.emulator.auth, { disableWarnings: true });
    const { user } = await U.signInAnonymously(au), d = D.getDatabase(app);
    D.connectDatabaseEmulator(d, ...cfg.emulator.db);
    window.__kids.push({ num: i + 3, d, uid: user.uid, slides: {}, ink: {} });
    return { num: i + 3, uid: user.uid };
  }));
});
await Promise.all(people.flatMap(({ num, uid }) => [db(`pins/sci1/signin/${uid}`, 'PUT', { sid: `15${String(num).padStart(2, '0')}`, cls: '5', num, at: Date.now(), until: Date.now() + 36e5 }), db(`${R}/members/${uid}`, 'PUT', { num, code })]));
const joined = await crowd.evaluate(async () => Promise.all(window.__kids.map(async (k) => {
  const D = window.__D, at = (p) => D.ref(k.d, `sci1/classes/5/${p}`);
  await D.set(at(`presence/${k.num}/${k.uid}`), { at: D.serverTimestamp(), slide: 's01', view: '' });
  await new Promise((ok, no) => D.onValue(at('session'), (s) => { k.slides[s.val().slide] ??= Date.now(); ok(); }, no));
  for (const s of ['s02', 's04']) for (const who of ['teacher', 'shared']) D.onChildAdded(at(`ink/1-1-01/${s}/${who}`), (x) => { k.ink[x.key] = Date.now(); }, () => {});
  return true;
})).then((l) => l.length, (e) => String(e)));
check('접속', '학생 30명과 TV가 함께 접속', joined === 28 && (await until(async () => (await panel.locator('.t-fold').innerText()).includes('30명'))) < 10000, await panel.locator('.t-fold').innerText());

// ---------- 장 넘기기 ----------
const turns = [];
for (const id of ['s02', 's03', 's04']) {
  const t = Date.now();
  await db(`${R}/session/slide`, 'PUT', id);
  await until(async () => (await crowd.evaluate((s) => window.__kids.every((k) => k.slides[s]), id)) && (await Promise.all([tv, ...real].map(current))).every((x) => x === id));
  turns.push(Math.max(...await crowd.evaluate((s) => window.__kids.map((k) => k.slides[s]), id)) - t);
}
check('속도', '장을 넘기면 30명 모두에게 1초 안에', Math.max(...turns) < 1000, `가장 늦은 연결 ${turns.join(', ')}ms`);

// ---------- 교사 필기 ----------
await db(`${R}/session/slide`, 'PUT', 's02'); await until(async () => (await current(tv)) === 's02');
await tv.getByRole('button', { name: '펜', exact: true }).click();
const lags = [];
for (let i = 0; i < 5; i++) {
  await draw(tv, [200, 200 + i * 60, 700, 210 + i * 60], 12);
  const up = Date.now();
  await until(async () => crowd.evaluate((n) => window.__kids.every((k) => Object.keys(k.ink).length >= n), i + 1));
  lags.push(Math.max(...await crowd.evaluate(() => window.__kids.map((k) => Math.max(...Object.values(k.ink))))) - up);
}
check('속도', '교사가 쓴 획이 30명 모두에게 1초 안에', Math.max(...lags) < 1000, `중간 ${mid(lags)}ms, 가장 늦은 것 ${Math.max(...lags)}ms`);

// ---------- 모두 한꺼번에 쓰기 ----------
await db(`${R}/session/allWrite`, 'PUT', 's02');
const write = (kind, times) => crowd.evaluate(async ([type, n]) => {
  const D = window.__D, pts = Array.from({ length: 60 }, (_, i) => `${100 + i * 5},${200 + (i % 9)}`).join(','), t = Date.now(), late = [];
  const each = await Promise.allSettled(window.__kids.flatMap((k) => Array.from({ length: n }, async (_, i) => {
    await new Promise((r) => { setTimeout(r, i * 250); });
    const from = Date.now(), mine = { pts, color: '#7a3cc2', width: 5 };
    if (type === 'shared') await D.push(D.ref(k.d, 'sci1/classes/5/ink/1-1-01/s02/shared'), { ...mine, by: String(k.num) });
    else { await D.push(D.ref(k.d, `sci1/classes/5/sheets/1-1-01/s04/${k.num}/strokes`), mine); await D.set(D.ref(k.d, `sci1/classes/5/sheets/1-1-01/s04/${k.num}/blanks/s04-order`), `${k.num}번이 쓴 글 ${i}`); }
    late.push(Date.now() - from);
  })));
  return { ok: each.filter((e) => e.status === 'fulfilled').length, all: each.length, late: Math.max(...late), took: Date.now() - t };
}, [kind, times]);
const s = await write('shared', 8);
check('한꺼번에', '전체 발표: 28명이 8획씩 써도 모두 저장', s.ok === s.all && Object.keys(await get('ink/1-1-01/s02/shared')).length === 28 * 8, `${s.ok}/${s.all}획, 가장 늦은 저장 ${s.late}ms`);
const seen = await until(async () => crowd.evaluate((n) => window.__kids.every((k) => Object.keys(k.ink).length >= n), 5 + 28 * 8));
check('한꺼번에', '모든 학생 연결이 모든 획을 받음', seen < 10000, `${seen}ms`);
const drawn = await until(async () => (await Promise.all([tv, ...real].map((p) => p.evaluate(() => { const c = document.querySelector('canvas.r-ink'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 2; i < d.length; i += 4) if (d[i] === 194 && d[i + 1] === 255) n++; return n; })))).every((n) => n > 100));
check('한꺼번에', 'TV와 학생 창에도 그려짐', drawn < 10000);
await db(`${R}/session`, 'PATCH', { slide: 's04', allWrite: null });
await until(async () => (await current(tv)) === 's04');
const w = await write('sheet', 8), sheets = await get('sheets/1-1-01/s04');
check('한꺼번에', '활동지: 28명이 동시에 써도 각자 자리에 모두 저장', w.ok === w.all && people.every(({ num }) => Object.keys(sheets[num].strokes).length === 8 && sheets[num].blanks['s04-order'] === `${num}번이 쓴 글 7`), `${w.ok}/${w.all}번, 가장 늦은 저장 ${w.late}ms`);
const t = Date.now(); await db(`${R}/session/slide`, 'PUT', 's05');
const after = await until(async () => (await Promise.all([tv, ...real].map(current))).every((x) => x === 's05'));
check('속도', '모두 쓴 뒤에도 장이 바로 넘어감', after < 1500, `${Date.now() - t}ms`);

// ---------- 끊겼다가 다시 잇기 ----------
const back = await crowd.evaluate(async () => {
  const D = window.__D;
  for (const k of window.__kids) D.goOffline(k.d);
  await new Promise((r) => { setTimeout(r, 500); });
  const jobs = window.__kids.map((k) => D.push(D.ref(k.d, `sci1/classes/5/sheets/1-1-01/s05/${k.num}/strokes`), { pts: '1,1,2,2', color: '#000000', width: 4 }));
  const t = Date.now();
  for (const k of window.__kids) D.goOnline(k.d);
  await Promise.all(jobs);
  return Date.now() - t;
});
check('다시 잇기', '28명이 한꺼번에 끊겼다 이어져도 쓴 것이 저장됨', Object.values(await get('sheets/1-1-01/s05')).filter(Boolean).length === 28, `${back}ms`);
await endClass(tv);
await finish();
