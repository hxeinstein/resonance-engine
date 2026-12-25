// 자동 시험 준비: 에뮬레이터, 창, 교사 로그인. 시험마다 데이터베이스 자리(NS)가 달라서 여러 시험을 함께 실행해도 돼요(속도 재는 시험은 따로).
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const SITE = 'https://hxeinstein.github.io';
const AUTH = 'http://127.0.0.1:9099', DB = 'http://127.0.0.1:9000', NS = `demo-resonance-${process.pid}`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const HANDOUTS = [
  { id: 'test-a', title: '암석 자료', pages: ['handouts/test-a/a1.svg', 'handouts/test-a/a2.svg', 'handouts/test-a/a3.svg'] },
  { id: 'test-b', title: '물 자료', pages: ['handouts/test-b/b1.html', 'handouts/test-b/a2.svg'], size: [800, 1130] },
];
const results = [], born = Date.now();
const check = (group, name, ok, detail = '') => { results.push({ group, name, ok, detail }); console.log(`${ok ? '통과' : '실패'} | ${group} | ${name} | ${detail} [${((Date.now() - born) / 1000).toFixed(0)}초]`); };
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
    if (p.includes('/handouts/test-')) file = path.join(HERE, 'handouts', p.split('/').pop()); // 시험용 배부 자료
    const shells = !!process.env.SHELL_PAGES; // 올린 자료 시험(material.mjs)은 진짜 껍데기 쪽을 써요
    if (!shells && p.endsWith('/lessons/1-1-02.html')) file = path.join(HERE, 'lesson-small.html'); // 차시 바꾸기 시험용
    // 시험은 4장짜리 작은 차시로 해요. 진짜 차시로 할 때는 LESSON에 경로를 넣어요(zoom.mjs).
    if (!shells && p.endsWith('/lessons/1-1-01.html')) file = process.env.LESSON || path.join(HERE, 'lesson-small.html');
    if (!existsSync(file)) return route.fulfill({ status: 404, body: '' });
    let body = await readFile(file);
    if (p.endsWith('/course.json')) body = (shells ? String(body) : String(body).replace(/("id": "1-1-0[12]".*?"ready": )false/g, '$1true')).replace('"handouts": []', `"handouts": ${JSON.stringify(HANDOUTS)}`);
    return route.fulfill({ contentType: `${TYPES[path.extname(file)] || 'application/octet-stream'}; charset=utf-8`, body });
  });
  c.setDefaultTimeout(12000);
  c.on('page', (p) => { p.on('console', (m) => { if (process.env.LOG && m.type() === 'error') console.log('[콘솔]', m.text()); }); p.on('pageerror', (e) => errors.push(e.message)); });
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

let klass = 1;
async function startClass(n, plain = false) {
  klass = n;
  await panel.getByRole('button', { name: `${n}반`, exact: true }).click();
  // 도구 막대는 접힌 채 시작해요. plain이 아니면 펜까지 모두 펼쳐 둬요.
  if (!plain) await panel.evaluate((c) => sessionStorage.setItem(`resonance.tools.panel.${c}`, '1'), n);
  const [tv] = await Promise.all([tc.waitForEvent('page'), panel.getByRole('button', { name: '수업 시작' }).click()]);
  await tv.locator('.r-cover b').waitFor();
  const code = await tv.locator('.r-cover b').innerText();
  if (!plain) await tv.evaluate(() => document.querySelector('.r-folded .r-foldbar')?.click());
  if (!plain) await panel.getByRole('button', { name: '더 보기' }).click(); // 함께보기, 차시, 공지는 접혀 있어요
  return { tv, code };
}
async function endClass(tv) {
  await panel.getByRole('button', { name: '수업 끝' }).click();
  await panel.getByRole('button', { name: '정말 끝낼까요?' }).click();
  await panel.getByRole('button', { name: '수업 시작' }).waitFor();
  await tv.close();
}
// 학생 로그인. 암호를 안 정한 번호면 수업 코드(없으면 선생님이 연 일회용 번호)로 정해요.
const PIN = '5937', HOME = `${SITE}/resonance-sci1/`;
const sidOf = (cls, num) => `1${cls}${String(num).padStart(2, '0')}`;
async function login(page, num, { cls = klass, code, pin = PIN, again = 0 } = {}) {
  if (again > 5) throw new Error(num + '번이 로그인하지 못해요. 반 인원수 안의 번호인지 확인해요.');
  if (page.url() !== HOME) await page.goto(HOME);
  await page.locator('.r-login, .r-tabs').first().waitFor();
  if (await page.locator('.r-tabs').count()) return;
  const sid = sidOf(cls, num);
  if (!code && (await db(`pins/sci1/pinset/${cls}/${num}`)).data !== true) { code = '730518'; await db(`pins/sci1/open/${sid}`, 'PUT', { code, until: Date.now() + 6e5 }); }
  await page.getByLabel('학번').fill(sid);
  await page.getByRole('button', { name: '다음' }).click();
  const known = page.getByLabel('암호', { exact: true });
  await known.or(page.getByLabel('수업 코드')).waitFor();
  if (await known.count()) {
    await page.getByLabel('암호', { exact: true }).fill(pin);
    await page.getByRole('button', { name: '로그인' }).click();
  } else {
    await page.getByLabel('수업 코드').fill(code);
    await page.getByLabel('새 암호').fill(pin);
    await page.getByLabel('한 번 더').fill(pin);
    await page.getByRole('button', { name: '암호 정하기' }).click();
  }
  const lost = page.getByText('지금 수업 코드가 아니거나'); // 두 기기가 같은 번호를 동시에 처음 정하면 하나는 거절돼요
  await Promise.race([page.waitForURL(/live=student/), page.locator('.r-tabs').waitFor(), lost.waitFor()]);
  if (await lost.count()) { await page.goto('about:blank'); return login(page, num, { cls, code, pin, again: again + 1 }); }
}
async function typeCode(page, code) {
  // 우리 반 수업 중이면 첫 화면 맨 위에 코드 칸이 저절로 나와요. 아니면 '수업 들어가기' 단추로 코드 창을 열어요.
  const card = page.locator('.r-now-class input');
  if (await card.waitFor({ timeout: 2500 }).then(() => true, () => false)) { await card.fill(code); await page.getByRole('button', { name: '수업에 들어가기' }).click(); return; }
  await page.getByRole('button', { name: '수업 들어가기' }).click();
  await page.locator('.r-join input').fill(code);
  await page.getByRole('button', { name: '들어가기', exact: true }).click();
}
async function join(page, code, num) {
  await login(page, num, { code });
  if (!/live=student/.test(page.url())) await typeCode(page, code);
  await page.waitForURL(/live=student/);
  await page.locator('.slide.r-on').waitFor();
  await page.waitForFunction(() => document.querySelector('.r-status')?.textContent); // 대기 화면이거나 수업 화면
}
async function draw(tv, [x0, y0, x1, y1], steps = 25) {
  await tv.mouse.move(x0, y0); await tv.mouse.down();
  for (let i = 1; i <= steps; i++) await tv.mouse.move(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps + 30 * Math.sin(i / 3));
  await tv.mouse.up();
}

export async function finish() {
  check('기타', '화면 스크립트 오류 없음', errors.length === 0, errors.slice(0, 3).join(' / ') || '0건');
  await Promise.race([browser.close(), sleep(4000)]); // 창 닫기가 늘어질 때가 있어요. 끝낼 때 남은 창도 함께 닫혀요
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n합계 ${results.length}개 중 ${results.length - bad}개 통과`);
  process.exit(bad ? 1 : 0);
}
export { mkdir, path, HERE, SITE, DB, check, sleep, db, authCall, stranger, browser, errors, context, slow, normal, current, spy, inkPixels, tc, panel, startClass, endClass, login, typeCode, join, draw, HOME, PIN };
