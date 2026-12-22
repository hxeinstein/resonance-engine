// 공명 엔진 자동 시험: 교사 창 1개(조작판+TV)와 학생 창 여러 개.
// 먼저 켜 두기: firebase emulators:start --only auth,database --project demo-resonance  (tests 폴더에서)
// 실행: node run.mjs
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const SITE = 'https://hxeinstein.github.io';
const AUTH = 'http://127.0.0.1:9099', DB = 'http://127.0.0.1:9000', NS = 'demo-resonance-default-rtdb';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const results = [];
const check = (group, name, ok, detail = '') => { results.push({ group, name, ok, detail }); console.log(`${ok ? '통과' : '실패'} | ${group} | ${name} | ${detail}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const admin = { Authorization: 'Bearer owner' };

const db = async (p, method = 'GET', body, token) => {
  const q = new URLSearchParams({ ns: NS, ...(token ? { auth: token } : {}) });
  const r = await fetch(`${DB}/${p}.json?${q}`, { method, headers: token === undefined ? admin : {}, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
};
const authCall = async (what, body) => (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:${what}?key=demo-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
const google = (email) => authCall('signInWithIdp', { requestUri: 'http://localhost', returnSecureToken: true, postBody: `providerId=google.com&id_token=${encodeURIComponent(JSON.stringify({ sub: email, email, email_verified: true }))}` });

// ---------- 준비: 에뮬레이터 비우고, 실제와 같은 규칙을 시험용 교사 UID로 올리기 ----------
await fetch(`${AUTH}/emulator/v1/projects/demo-resonance/accounts`, { method: 'DELETE', headers: admin });
const teacher = await google('teacher@example.com');
const stranger = await google('stranger@example.com');
const rules = (await readFile(path.join(HERE, '../database.rules.json'), 'utf8')).replace(/auth\.uid === '[^']+'/g, `auth.uid === '${teacher.localId}'`);
const put = await fetch(`${DB}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: admin, body: rules });
if (!put.ok) throw new Error(`규칙 오류: ${await put.text()}`);
await db('', 'PUT', null);

// 2반 지난 수업이 있는 상태로 시작
const config = `export const firebaseConfig = { apiKey: 'demo-key', authDomain: 'demo-resonance.firebaseapp.com', databaseURL: '${DB}/?ns=${NS}', projectId: 'demo-resonance' };\nexport const emulator = { auth: '${AUTH}', db: ['127.0.0.1', 9000] };`;

const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'] });
const errors = [];
async function context(options = {}) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  // 실제 주소 그대로 열되, 내용은 내 폴더의 파일로 답해요.
  await c.route(`${SITE}/**`, async (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (p.endsWith('/firebase-config.js')) return route.fulfill({ contentType: TYPES['.js'], body: config });
    let file = path.join(ROOT, p.endsWith('/') ? `${p}index.html` : p);
    if (!existsSync(file) && p.endsWith('1-1-02.html')) file = path.join(ROOT, 'resonance-sci1/lessons/1-1-01.html'); // 차시 바꾸기 시험용
    if (!existsSync(file)) return route.fulfill({ status: 404, body: '' });
    let body = await readFile(file);
    if (p.endsWith('/course.json')) body = String(body).replace('"18~21", "ready": false', '"18~21", "ready": true');
    return route.fulfill({ contentType: `${TYPES[path.extname(file)] || 'application/octet-stream'}; charset=utf-8`, body });
  });
  c.on('page', (p) => { p.on('pageerror', (e) => errors.push(e.message)); });
  return c;
}
// 창이 여러 개면 크롬의 '6배 느리게'가 덜 걸려요. 같은 계산이 실제로 6배 걸릴 때까지 세기를 올려요.
const work = (page) => page.evaluate(() => { const f = () => { const t = performance.now(); let x = 0; for (let i = 0; i < 8e7; i++) x += Math.sqrt(i); return x && performance.now() - t; }; f(); return Math.min(f(), f()); });
const slowers = new Map();
async function slow(page, name) {
  const cdp = await page.context().newCDPSession(page);
  slowers.set(page, cdp);
  const fast = await work(page);
  let times = 0, rate = 6;
  for (; rate <= 60; rate = Math.ceil(rate * 1.6)) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    times = (await work(page)) / fast;
    if (times >= 6) break;
  }
  check('⑤', `${name}이 실제로 6배 넘게 느려졌는지`, times >= 6, `${times.toFixed(1)}배 (설정값 ${rate})`);
}
const normal = async (page) => { await slowers.get(page).send('Emulation.setCPUThrottlingRate', { rate: 1 }); };
const current = (page) => page.evaluate(() => document.querySelector('.slide.r-on')?.dataset.id);
// 화면이 실제로 바뀐 시각을 창 안에서 기록해요(모든 창이 같은 PC 시계를 써요).
const spy = (page) => page.evaluate(() => {
  window.__seen = {};
  new MutationObserver(() => { const id = document.querySelector('.slide.r-on')?.dataset.id; if (id) window.__seen[id] ??= Date.now(); })
    .observe(document.querySelector('.r-stage'), { subtree: true, attributes: true, attributeFilter: ['class'] });
});
const inkPixels = (page) => page.evaluate(() => {
  const c = document.querySelector('canvas.r-ink'); if (c.hidden) return 0;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
  return n;
});

// ---------- 교사 창 ----------
const tc = await context();
const panel = await tc.newPage();
await panel.goto(`${SITE}/resonance-engine/teacher.html`);
await panel.getByRole('button', { name: '구글 계정으로 로그인' }).waitFor();
// 구글 창은 자동화할 수 없어서, 에뮬레이터의 가짜 구글 로그인으로 대신해요.
const signIn = (page, email) => page.evaluate(async (mail) => {
  const { connect } = await import('/resonance-engine/engine.js');
  const fb = await connect('teacher');
  await fb.auth.signInWithCredential(fb.au, fb.auth.GoogleAuthProvider.credential(JSON.stringify({ sub: mail, email: mail, email_verified: true })));
}, email);
await signIn(panel, 'stranger@example.com');
await panel.getByText('이 계정은 교사 계정이 아니에요').waitFor();
check('④', '다른 구글 계정은 조작판에 못 들어감', true, '안내가 나오고 로그아웃됨');
await signIn(panel, 'teacher@example.com');

async function startClass(n) {
  await panel.getByRole('button', { name: `${n}반`, exact: true }).click();
  const [tv] = await Promise.all([tc.waitForEvent('page'), panel.getByRole('button', { name: '수업 시작' }).click()]);
  await tv.locator('.r-cover b').waitFor();
  const code = await tv.locator('.r-cover b').innerText();
  return { tv, code };
}
async function endClass(tv) {
  await panel.getByRole('button', { name: '수업 끝' }).click();
  await panel.getByRole('button', { name: '정말 끝낼까요?' }).click();
  await panel.getByRole('button', { name: '수업 시작' }).waitFor();
  await tv.close();
}
async function typeCode(page, code) {
  await page.goto(`${SITE}/resonance-sci1/`);
  await page.getByRole('button', { name: '수업 들어가기' }).click();
  await page.locator('.r-join input').fill(code);
  await page.getByRole('button', { name: '다음' }).click();
}
async function join(page, code, num) {
  await typeCode(page, code);
  await page.locator('.r-nums button', { hasText: new RegExp(`^${num}$`) }).click();
  await page.getByRole('button', { name: '들어가기', exact: true }).click();
  await page.waitForURL(/live=student/);
  await page.locator('.slide.r-on').waitFor();
  await page.locator('.r-cover').waitFor({ state: 'detached' });
}
async function draw(tv, [x0, y0, x1, y1], steps = 25) {
  await tv.mouse.move(x0, y0); await tv.mouse.down();
  for (let i = 1; i <= steps; i++) await tv.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps + 30 * Math.sin(i / 3));
  await tv.mouse.up();
}

let { tv, code } = await startClass(1);
check('기능', "'수업 시작' 때 TV에 4자리 코드가 크게", /^\d{4}$/.test(code), `코드 ${code}`);
await mkdir(path.join(HERE, 'shots'), { recursive: true });
await tv.screenshot({ path: path.join(HERE, 'shots/tv-code.png') });

const students = [];
const contexts = [];
for (let i = 0; i < 4; i++) { const c = await context(); contexts.push(c); students.push(await c.newPage()); }
await Promise.all(students.slice(0, 3).map((p, i) => join(p, code, i + 1)));
check('기능', '코드와 번호로 학생 3명 입장', true, '1·2·3번');
await join(students[3], code, 3); // 같은 번호 두 번째 기기
await panel.locator('.t-seat.dup').waitFor();
check('기능', '같은 번호 두 기기를 조작판에 표시', (await panel.locator('.t-seat.dup').innerText()).includes('중복 2대'), '3번 칸 "중복 2대"');
await panel.screenshot({ path: path.join(HERE, 'shots/panel.png') });
const before = await current(students[0]);
await students[0].keyboard.press('ArrowRight');
await sleep(300);
check('기능', '학생은 수업 중에 혼자 못 넘김', (await current(students[0])) === before && (await students[0].locator('.r-bar').count()) === 0, '화살표 무시, 넘기기 버튼 없음');

// ---------- ① 넘기기 1초 ----------
async function flips(label, group) {
  await Promise.all(students.map(spy));
  await tv.evaluate(() => { window.__sent = {}; addEventListener('keydown', () => { window.__press = Date.now(); }, true); });
  const lags = [];
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']) {
    await Promise.all(students.map((p) => p.evaluate(() => { window.__seen = {}; })));
    await tv.keyboard.press(key);
    await sleep(60);
    const id = await current(tv), t0 = await tv.evaluate(() => window.__press);
    for (const p of students) {
      await p.waitForFunction((want) => window.__seen[want], id, { timeout: 5000 });
      lags.push((await p.evaluate((want) => window.__seen[want], id)) - t0);
    }
    await sleep(150);
  }
  lags.sort((a, b) => a - b);
  check(group, label, lags.at(-1) < 1000, `${lags.length}번 측정, 가운데값 ${lags[lags.length >> 1]}ms, 최대 ${lags.at(-1)}ms`);
}
await tv.keyboard.press('ArrowRight'); await sleep(300); await tv.keyboard.press('ArrowLeft'); await sleep(300);
await flips('넘기기가 학생 창 4개에 1초 안에', '①');

// ---------- ② 반별 필기 ----------
await tv.keyboard.press('ArrowRight'); // s02
await tv.getByRole('button', { name: '펜', exact: true }).click();
await draw(tv, [300, 500, 700, 520]);
await draw(tv, [300, 580, 700, 600]);
await sleep(500);
const saved = (await db('sci1/classes/1/ink/1-1-01/s02/teacher')).data || {};
const one = Object.values(saved)[0];
check('②', '필기가 1반·차시·슬라이드 칸에 획 단위로 저장', Object.keys(saved).length === 2 && one.pts.split(',').every((v) => /^-?\d+$/.test(v)), `2획, 한 획 ${one.pts.length}글자(점 ${one.pts.split(',').length / 2}개)`);
const tvInk = await inkPixels(tv);
check('②', '학생 화면에도 같은 필기', (await Promise.all(students.map(inkPixels))).every((n) => Math.abs(n - tvInk) < tvInk * 0.05), `교사 ${tvInk}px, 학생 ${await inkPixels(students[0])}px`);
await students[0].screenshot({ path: path.join(HERE, 'shots/student-ink.png') });

await tv.getByRole('button', { name: '지우개' }).click();
await tv.mouse.move(500, 480); await tv.mouse.down(); await tv.mouse.move(500, 548, { steps: 8 }); await tv.mouse.up();
await sleep(400);
check('기능', '지우개는 획 하나만 지움', Object.keys((await db('sci1/classes/1/ink/1-1-01/s02/teacher')).data || {}).length === 1, '2획 → 1획');

// ---------- ④ 보안 규칙: 직접 써 보기 ----------
const anon = await authCall('signUp', { returnSecureToken: true });
const memberTok = await students[0].evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); return (await connect('student')).au.currentUser.getIdToken(); });
const memberUid = JSON.parse(Buffer.from(memberTok.split('.')[1], 'base64url')).user_id;
const S = 'sci1/classes/1';
const stroke = { pts: '1,1,2,2', color: '#000000', width: 4 };
const tries = [
  ['로그인 안 한 사람이 슬라이드 바꾸기', `${S}/session/slide`, 's04', ''],
  ['수업 중인 학생이 슬라이드 바꾸기', `${S}/session/slide`, 's04', memberTok],
  ['다른 구글 계정이 슬라이드 바꾸기', `${S}/session/slide`, 's04', stranger.idToken],
  ['학생이 수업 코드 만들기', 'sci1/codes/9999', { cls: '1', at: 1 }, memberTok],
  ['학생이 교사 필기 쓰기', `${S}/ink/1-1-01/s02/teacher/x`, stroke, memberTok],
  ['학생이 다른 번호 자리에 접속 표시', `${S}/presence/9/${memberUid}`, { at: 1 }, memberTok],
  ['학생이 남의 기기 칸 쓰기', `${S}/members/other`, { num: 1, code }, memberTok],
  ['번호 31로 들어오기', `${S}/members/${anon.localId}`, { num: 31, code }, anon.idToken],
  ['이름을 함께 저장하기', `${S}/members/${anon.localId}`, { num: 5, code, name: 'x' }, anon.idToken],
];
for (const [name, p, body, tok] of tries) { const r = await db(p, 'PUT', body, tok); check('④', `막힘: ${name}`, r.status === 401, `응답 ${r.status}`); }
for (const [name, p, tok] of [['학생이 수업 코드 목록 보기', 'sci1/codes', memberTok], ['들어오지 않은 사람이 1반 필기 보기', `${S}/ink`, anon.idToken], ['들어오지 않은 사람이 수업 상태 보기', `${S}/session`, anon.idToken], ['학생이 접속 명단 보기', `${S}/presence`, memberTok]]) {
  const r = await db(p, 'GET', undefined, tok); check('④', `막힘: ${name}`, r.status === 401, `응답 ${r.status}`);
}

// ---------- ③ 코드 ----------
const noCode = await db(`${S}/members/${anon.localId}`, 'PUT', { num: 5, code: 'none' }, anon.idToken);
const blank = await db(`${S}/members/${anon.localId}`, 'PUT', { num: 5 }, anon.idToken);
check('③', '코드 없이 / 틀린 코드로 직접 쓰기', noCode.status === 401 && blank.status === 401, `응답 ${blank.status} / ${noCode.status}`);
const lone = await (await context()).newPage();
await typeCode(lone, code === '1234' ? '4321' : '1234');
await lone.getByText('지금 쓰는 수업 코드가 아니에요').waitFor();
check('③', '틀린 코드로 입장 시도', true, '번호 화면으로 안 넘어감');
await lone.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html?live=student`);
await lone.waitForURL(/#join/);
check('③', '코드 없이 수업 주소로 바로 열기', true, '코드 입력 화면으로 돌아감');

// ---------- 차시 바꾸기 ----------
await panel.locator('select').selectOption('1-1-02');
await Promise.all([tv, students[0]].map((p) => p.waitForURL(/1-1-02/)));
check('기능', '차시를 바꾸면 TV와 학생이 함께 이동', true, '1-1-01 → 1-1-02');
await panel.locator('select').selectOption('1-1-01');
await Promise.all([tv, ...students].map((p) => p.waitForURL(/1-1-01/)));
await tv.waitForFunction(() => document.querySelector('.slide.r-on')?.dataset.id === 's02');
await tv.keyboard.press('ArrowRight'); await sleep(300); // s03에서 끝내기

// ---------- 수업 끝 ----------
const old = code;
await endClass(tv);
await Promise.all(students.map((p) => p.waitForURL((u) => !u.search.includes('live'))));
await students[0].locator('.r-bar').waitFor();
await students[0].keyboard.press('ArrowLeft');
await sleep(800);
check('기능', '끝내면 학생은 복습 모드(혼자 넘기기 + 우리 반 필기)', (await current(students[0])) === 's02' && (await inkPixels(students[0])) > 0, 's03 → s02로 직접 넘김, 필기 보임');
const left = await db('sci1/codes');
check('③', '끝나면 코드가 지워짐', left.data === null && !(await db(`${S}/session/code`)).data, '두 곳 모두 없음');
await typeCode(lone, old);
await lone.getByText('지금 쓰는 수업 코드가 아니에요').waitFor();
const dead = await db(`${S}/members/${anon.localId}`, 'PUT', { num: 5, code: old }, anon.idToken);
check('③', '끝난 코드로는 입장 불가', dead.status === 401, `화면 안내 + 직접 쓰기 응답 ${dead.status}`);

// ---------- 2반 ----------
({ tv, code } = await startClass(2));
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await tv.keyboard.press('ArrowRight'); await sleep(500);
await join(students[0], code, 7);
await sleep(500);
check('②', '1반 필기가 2반에는 안 보임', (await current(tv)) === 's02' && (await inkPixels(tv)) === 0 && (await inkPixels(students[0])) === 0, '같은 슬라이드 s02, 필기 0px');
await tv.getByRole('button', { name: '펜', exact: true }).click();
await draw(tv, [900, 300, 1100, 320]); await sleep(300);
await endClass(tv);

// ---------- 1반 다시 ----------
({ tv, code } = await startClass(1));
check('기능', '마지막 슬라이드에서 이어서 열림', (await current(tv)) === 's03', '끝낸 곳 s03');
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await tv.keyboard.press('ArrowLeft'); await sleep(500);
await Promise.all(students.map((p, i) => join(p, code, i + 1)));
await sleep(500);
const again = await Promise.all([tv, ...students].map(inkPixels));
const count = Object.keys((await db(`${S}/ink/1-1-01/s02/teacher`)).data).length;
check('②', '1반에 다시 들어가면 필기가 그대로', again.every((n) => n > 0) && count === 1, `1획 그대로, ${again[0]}px`);

// ---------- ⑤ CPU 6배 느리게 ----------
await slow(students[0], '학생 창');
await tv.keyboard.press('ArrowLeft'); await sleep(500);
await flips('CPU 6배 느리게: 넘기기 전달', '⑤');
await tv.keyboard.press('ArrowRight'); await sleep(600);
// 그 슬라이드에 필기가 많은 상태(60획)에서 재요.
const many = {};
for (let i = 0; i < 60; i++) many[`-t${String(i).padStart(3, '0')}`] = { pts: `${100 + i * 20},${120 + (i % 12) * 50}${',7,4,9,-5'.repeat(12)}`, color: '#1f4fd8', width: 6 };
await db(`${S}/ink/1-1-01/s02/teacher`, 'PATCH', many);
await sleep(1000);
const frames = (page) => page.evaluate(() => { window.__f = []; let l = performance.now(); const t = (n) => { window.__f.push(n - l); l = n; window.__r = requestAnimationFrame(t); }; window.__r = requestAnimationFrame(t); });
const stop = (page) => page.evaluate(() => { cancelAnimationFrame(window.__r); const f = window.__f.slice(1).sort((a, b) => a - b); return { mid: f[f.length >> 1], p95: f[Math.floor(f.length * 0.95)], max: f.at(-1), n: f.length }; });
await tv.getByRole('button', { name: '펜', exact: true }).click();
await tv.evaluate(() => { window.__up = 0; addEventListener('pointerup', () => { window.__up = Date.now(); }, true); });
await students[0].evaluate(() => {
  const proto = CanvasRenderingContext2D.prototype, old = proto.stroke; window.__drawn = 0;
  proto.stroke = function () { old.call(this); window.__drawn = Date.now(); };
});
await normal(students[0]);
await slow(tv, '교사 창');
await frames(tv);
const lag = [];
for (let i = 0; i < 6; i++) {
  await draw(tv, [200, 200 + i * 70, 1000, 220 + i * 70], 40);
  await sleep(700);
  lag.push((await students[0].evaluate(() => window.__drawn)) - (await tv.evaluate(() => window.__up)));
}
const f = await stop(tv);
check('⑤', 'CPU 6배 느리게: 펜으로 쓰는 동안 화면 갱신', f.p95 <= 50, `가운데값 ${f.mid.toFixed(0)}ms, 95% ${f.p95.toFixed(0)}ms, 최대 ${f.max.toFixed(0)}ms`);
check('⑤', 'CPU 6배 느리게: 한 획이 학생에게 도착', Math.max(...lag) < 1000 && Math.min(...lag) >= 0, `6획, 최대 ${Math.max(...lag)}ms`);
await normal(tv);
await slow(students[0], '학생 창');
const flipCost = await students[0].evaluate(async () => {
  const t = performance.now();
  document.querySelector('.r-ink'); await new Promise((r) => requestAnimationFrame(r));
  return performance.now() - t;
});
await frames(students[0]);
for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft']) { await tv.keyboard.press(k); await sleep(400); }
const g = await stop(students[0]);
check('⑤', 'CPU 6배 느리게: 66획 슬라이드를 넘길 때 학생 화면', g.max < 200, `가장 긴 멈춤 ${g.max.toFixed(0)}ms (대기 프레임 ${flipCost.toFixed(0)}ms)`);

// 짧은 작업은 느리게 하기가 덜 걸릴 수 있어서, 실제 계산 시간을 재고 6을 곱해 봐요.
async function cost(page, times, act) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.send('Performance.enable');
  const used = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value * 1000;
  const from = await used();
  for (let i = 0; i < times; i++) await act(i);
  return (await used()) - from;
}
const flip = await cost(students[1], 6, async (i) => { await tv.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowRight'); await sleep(300); }) / 6 * 6;
check('⑤', '실제 계산 시간 × 6: 학생이 한 번 넘길 때', flip < 200, `${flip.toFixed(0)}ms`);
const pen = await cost(tv, 3, async (i) => { await draw(tv, [200, 250 + i * 60, 1000, 270 + i * 60], 40); }) / (3 * 40) * 6;
check('⑤', '실제 계산 시간 × 6: 펜이 한 번 움직일 때', pen < 16, `${pen.toFixed(1)}ms (16ms보다 짧으면 안 끊겨요)`);

// 첫 화면 열림
const cold = await (await context()).newPage();
await normal(students[0]);
await cold.goto('about:blank');
await slow(cold, '새 창');
const t0 = Date.now();
await cold.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html`);
await cold.locator('.slide.r-on').waitFor();
check('⑤', 'CPU 6배 느리게: 차시 첫 화면(복습)', Date.now() - t0 < 3000, `${Date.now() - t0}ms (인터넷 전송 시간 빼고)`);
for (const k of ['s01', 's02', 's03', 's04']) { await cold.screenshot({ path: path.join(HERE, `shots/${k}.png`) }); await cold.keyboard.press('ArrowRight'); await sleep(250); }
await cold.goto(`${SITE}/resonance-sci1/`); await cold.locator('.r-unit').first().waitFor();
await cold.screenshot({ path: path.join(HERE, 'shots/home.png'), fullPage: true });
await tv.screenshot({ path: path.join(HERE, 'shots/tv-pen.png') });

check('기타', '화면 스크립트 오류 없음', errors.length === 0, errors.slice(0, 3).join(' / ') || '0건');
await browser.close();
const bad = results.filter((r) => !r.ok).length;
console.log(`\n합계 ${results.length}개 중 ${results.length - bad}개 통과`);
process.exit(bad ? 1 : 0);
