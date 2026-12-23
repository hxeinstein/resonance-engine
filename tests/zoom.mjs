// HI-Science 엔진 자동 시험(확대/축소). 카드(s06)·빈칸(s07)·산책로(s08)가 있는 진짜 차시 파일로 확인해요.
// 실행: node zoom.mjs   (준비는 run.mjs와 같아요. resonance-sci1 폴더가 옆에 있어야 해요)
import { check, sleep, db, context, current, panel, startClass, endClass, login, join, draw, path, HERE, SITE, finish, mkdir } from './setup.mjs';

process.env.LESSON ||= path.join(HERE, '../../resonance-sci1/lessons/1-1-01.html');
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const until = async (fn, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(50); } return false; };
const view = (p) => p.evaluate(() => { const r = document.querySelector('.r-stage').getBoundingClientRect(), s = r.width / 1600, b = Math.min(innerWidth / 1600, innerHeight / 900); return { z: s / b, s, x: (innerWidth / 2 - r.left) / s, y: (innerHeight / 2 - r.top) / s }; });
const near = (a, b, d = 2) => Math.abs(a.z - b.z) < 0.01 && Math.abs(a.x - b.x) < d && Math.abs(a.y - b.y) < d;
const say = (v) => `${v.z.toFixed(2)}배 (${v.x.toFixed(0)}, ${v.y.toFixed(0)})`;
const button = (p, name) => p.getByRole('button', { name, exact: true }).click();
// 무대 좌표 → 화면 좌표
const onScreen = (v, size, x, y) => [size.width / 2 + (x - v.x) * v.s, size.height / 2 + (y - v.y) * v.s];

// ---------- 손가락(크롬의 실제 터치 입력) ----------
const pads = new Map();
async function pad(page) {
  if (!pads.has(page)) pads.set(page, await page.context().newCDPSession(page));
  const cdp = pads.get(page);
  return (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
}
async function swipe(page, a, b, steps = 10, mid) {
  const t = await pad(page);
  await t('touchStart', a);
  for (let i = 1; i <= steps; i++) { await t('touchMove', [a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps]); await sleep(16); }
  await mid?.();
  await t('touchEnd'); await sleep(260);
}
async function pinch(page, [cx, cy], from, to, steps = 12, mid) {
  const t = await pad(page), at = (d) => [[cx - d / 2, cy], [cx + d / 2, cy]];
  await t('touchStart', at(from)[0]); await t('touchStart', ...at(from));
  for (let i = 1; i <= steps; i++) { await t('touchMove', ...at(from + (to - from) * i / steps)); await sleep(16); }
  await mid?.();
  await t('touchEnd'); await sleep(260);
}
const tap = (page, x, y) => page.touchscreen.tap(x, y).then(() => sleep(120));

// ---------- 복습 모드(태블릿 크기, 손가락) ----------
const size = { width: 1280, height: 800 };
const tab = await (await context({ hasTouch: true, isMobile: true, viewport: size })).newPage();
await login(tab, 20);
const open = async (id) => { await tab.goto('about:blank'); await tab.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#${id}`); await tab.waitForFunction((k) => document.querySelector('.slide.r-on')?.dataset.id === k && document.querySelector('.r-rate'), id); await sleep(150); };
await open('s01');
check('이어받기', '임시 넘기기가 꺼지고 엔진 단추만 보임', await tab.evaluate(() => getComputedStyle(document.getElementById('temp-nav')).display === 'none' && document.querySelectorAll('.slide.active').length === 1 && document.querySelectorAll('.r-bar').length === 1));
await tap(tab, 1000, 300);
check('이어받기', '1배에서 오른쪽을 누르면 한 장만 넘어감', (await current(tab)) === 's02');
await tap(tab, 200, 300);
check('이어받기', '왼쪽을 누르면 이전 장', (await current(tab)) === 's01');
await tab.keyboard.press('ArrowRight'); await sleep(100);
check('이어받기', '키보드로 한 장만 넘어감', (await current(tab)) === 's02');

await open('s02');
const barBox = () => tab.evaluate(() => { const r = document.querySelector('.r-bar').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); });
const bar0 = await barBox();
await tab.evaluate(() => {
  window.__zoom = []; window.__draws = 0; window.__during = null;
  document.querySelector('.slide.r-on').addEventListener('rs-zoom', (e) => window.__zoom.push(e.detail.scale));
  const c = document.querySelector('.r-ink').getContext('2d'), old = c.clearRect.bind(c); c.clearRect = (...a) => { window.__draws++; old(...a); };
});
let a = await view(tab);
const point = [400, 300], under = [a.x + (point[0] - 640) / a.s, a.y + (point[1] - 400) / a.s];
await pinch(tab, point, 120, 240, 12, async () => { await tab.evaluate(() => { window.__during = { draws: window.__draws, will: getComputedStyle(document.querySelector('.r-world')).willChange, events: window.__zoom.length }; }); });
let b = await view(tab);
const under2 = [b.x + (point[0] - 640) / b.s, b.y + (point[1] - 400) / b.s];
check('손가락', '두 손가락을 벌리면 손가락 사이 지점을 기준으로 커짐', Math.abs(b.z - 2) < 0.03 && Math.hypot(under[0] - under2[0], under[1] - under2[1]) < 3, `${say(b)}, 기준점 어긋남 ${Math.hypot(under[0] - under2[0], under[1] - under2[1]).toFixed(1)}`);
const during = await tab.evaluate(() => window.__during), after = await tab.evaluate(() => ({ draws: window.__draws, will: getComputedStyle(document.querySelector('.r-world')).willChange, zoom: window.__zoom }));
check('성능', '움직이는 동안에는 transform만 바꾸고, 손을 떼면 필기를 다시 그림', during.draws === 0 && after.draws === 1, `그리기 ${during.draws}번 → ${after.draws}번`);
check('선명도', 'will-change는 움직이는 동안만', during.will === 'transform' && after.will === 'auto', `${during.will} → ${after.will}`);
check('선명도', '확대가 끝나면 rs-zoom을 한 번 알림', during.events === 0 && after.zoom.length === 1 && Math.abs(after.zoom[0] - b.z) < 0.01, JSON.stringify(after.zoom));
check('손가락', '브라우저 자체 확대는 안 됨', (await tab.evaluate(() => visualViewport.scale)) === 1);
check('단추', '확대해도 단추는 같은 크기로 제자리', (await barBox()) === bar0 && (await tab.locator('.r-rate').innerText()) === `${Math.round(b.z * 100)}%`, `${bar0}, ${await tab.locator('.r-rate').innerText()}`);
await shot(tab, 'zoom-2x');

await swipe(tab, [900, 420], [600, 380]);
let c = await view(tab);
check('옮기기', '한 손가락으로 끌면 그만큼 옮겨지고 장은 그대로', Math.abs((c.x - b.x) * c.s - 300) < 3 && Math.abs((c.y - b.y) * c.s - 40) < 3 && (await current(tab)) === 's02', `화면에서 ${((c.x - b.x) * c.s).toFixed(0)}px, ${((c.y - b.y) * c.s).toFixed(0)}px`);
for (const [x, y] of [[1150, 300], [100, 300]]) await tap(tab, x, y);
check('옮기기', '확대 중에는 화면 좌우를 눌러도 안 넘어감', (await current(tab)) === 's02' && near(await view(tab), c));
const edges = [];
for (const [p, q] of [[[200, 300], [1200, 300]], [[1200, 300], [100, 300]], [[640, 100], [640, 640]], [[640, 640], [640, 60]]]) {
  for (let i = 0; i < 6; i++) await swipe(tab, p, q, 5);
  edges.push(await tab.evaluate(() => { const r = document.querySelector('.r-stage').getBoundingClientRect(); return Math.round(Math.min(Math.min(innerWidth, r.right) - Math.max(0, r.left), Math.min(innerHeight, r.bottom) - Math.max(0, r.top))); }));
}
check('옮기기', '계속 끌어도 자료가 화면에서 사라지지 않음', edges.every((n) => n > 250) && (await current(tab)) === 's02', `남아 보이는 폭 최소 ${Math.min(...edges)}px`);
await pinch(tab, [640, 400], 600, 100);
check('손가락', '많이 오므려도 1배보다 작아지지 않고 화면에 꼭 맞음', near(await view(tab), { z: 1, x: 800, y: 450 }), say(await view(tab)));
for (let i = 0; i < 4; i++) await pinch(tab, [640, 400], 100, 260);
check('손가락', '4배에서 멈춤', Math.abs((await view(tab)).z - 4) < 0.01, say(await view(tab)));
await tab.keyboard.press('ArrowRight'); await sleep(200);
check('넘기기', '다른 장으로 가면 1배로', (await current(tab)) === 's03' && near(await view(tab), { z: 1, x: 800, y: 450 }));

// ----- s06 카드 끌기: 1·2·4배, 손가락과 마우스 -----
const pc = await (await context({ viewport: size })).newPage();
await login(pc, 21);
await pc.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#s06`);
await pc.waitForFunction(() => document.querySelector('.slide.r-on')?.dataset.id === 's06' && document.querySelector('.r-rate'));
await open('s06');
const cardAt = (p) => p.evaluate(() => {
  const c = [...document.querySelectorAll('#lane-t .cd')].map((n) => ({ n, r: n.getBoundingClientRect() })).filter(({ r }) => r.left > 20 && r.right < innerWidth - 20 && r.top > 0 && r.bottom < innerHeight - 120).sort((x, y) => x.r.left - y.r.left)[0];
  window.__card = c.n; return [c.r.left + c.r.width / 2, c.r.top + c.r.height / 2];
});
const cardX = (p) => p.evaluate(() => { const r = window.__card.getBoundingClientRect(); return r.left + r.width / 2; });
for (const [name, p] of [['손가락', tab], ['마우스', pc]]) for (const want of [1, 2, 4]) {
  await button(p, '화면에 맞춤'); await sleep(250);
  if (want > 1) {
    const lane = await p.evaluate(() => { const r = document.querySelector('#lane-t').getBoundingClientRect(); return [r.left + 260, r.top + r.height / 2]; });
    await p.mouse.move(...lane); await p.keyboard.down('Control');
    await p.mouse.wheel(0, -400 * Math.log(want)); await p.keyboard.up('Control'); await sleep(300);
  }
  const v = await view(p), [x, y] = await cardAt(p), move = 150;
  let mid;
  if (name === '손가락') await swipe(p, [x, y], [x + move, y + 5], 10, async () => { mid = await cardX(p); });
  else { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + move, y + 5, { steps: 10 }); mid = await cardX(p); await p.mouse.up(); await sleep(350); }
  check('① 카드', `${name}, ${want}배: 카드가 손끝을 따라오고 화면은 안 움직임`, Math.abs(v.z - want) < 0.02 && Math.abs(mid - x - move) < 2 && near(await view(p), v) && (await current(p)) === 's06', `${say(v)}, 손끝 ${move}px · 카드 ${(mid - x).toFixed(1)}px`);
  if (want === 2 && name === '손가락') await shot(p, 'zoom-cards');
}
await button(tab, '화면에 맞춤'); await sleep(250);
{
  const [x, y] = await cardAt(tab), t = await pad(tab);
  await t('touchStart', [x, y]); await t('touchMove', [x + 60, y]); await t('touchStart', [x + 60, y], [x + 260, y]);
  await t('touchMove', [x, y], [x + 400, y]); await sleep(50);
  const held = await tab.evaluate(() => document.querySelectorAll('.cd.drag').length);
  await t('touchEnd'); await sleep(260);
  check('① 카드', '카드를 끌다 두 번째 손가락이 닿으면 카드를 놓고 확대', held === 0 && (await view(tab)).z > 1.5, say(await view(tab)));
}
// 다 맞혀 사진이 펼쳐지는 것까지
await tab.evaluate(() => { const s = document.querySelector('[data-id=s06]'); s._sheet.setState({ t: [0, 1, 2, 3, 4, 5, 6, 7], s: [0, 1, 2, 3, 4, 5, 6, 7], photo: false }); });
await button(tab, '화면에 맞춤'); await sleep(250); await button(tab, '순서 확인'); await sleep(200);
check('① 카드', '순서 확인 단추와 사진 펼치기가 그대로 됨', await tab.evaluate(() => document.getElementById('cd-gal').classList.contains('on')));

// ----- s07 빈칸 -----
await open('s07');
await pinch(tab, [380, 250], 150, 300);
const s7 = await view(tab);
const blankAt = (name) => tab.evaluate((n) => { const r = document.querySelector(`[data-blank=${n}]`).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
const answer = (name) => tab.evaluate((n) => getComputedStyle(document.querySelector(`[data-blank=${n}] [data-step]`)).visibility === 'visible', name);
await tap(tab, ...(await blankAt('s07-micro')));
check('④ 빈칸', '2배에서 빈칸을 누르면 그 답만 보이고 화면·장은 그대로', (await answer('s07-micro')) && !(await answer('s07-macro')) && near(await view(tab), s7) && (await current(tab)) === 's07', say(s7));
await tap(tab, ...(await blankAt('s07-micro'))); await sleep(300);
check('④ 빈칸', '다시 누르면 숨음', !(await answer('s07-micro')));
await tap(tab, ...(await blankAt('s07-micro')));
await tab.keyboard.press('ArrowRight'); await sleep(300);
check('넘기기', '단계만 넘어갈 때는 배율·위치 그대로, 먼저 연 빈칸은 건너뜀', (await answer('s07-macro')) && (await current(tab)) === 's07' && near(await view(tab), s7), await tab.locator('.r-count').innerText());

// ----- s08 산책로 -----
await open('s08');
{ const r = await tab.evaluate(() => { const b = document.querySelector('#walk-fwd').getBoundingClientRect(); return [b.left + b.width / 2, b.top]; }); await pinch(tab, [r[0] - 40, r[1] - 60], 100, 200); }
const walk = () => tab.evaluate(() => document.querySelector('[data-id=s08]')._anim.getState().v);
const middle = (q) => tab.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; }, q);
let s8 = await view(tab); const v0 = await walk();
const fwd = await middle('#walk-fwd');
{ const t = await pad(tab); await t('touchStart', fwd.slice(0, 2)); await sleep(900); await t('touchMove', [fwd[0] + 4, fwd[1]]); await sleep(100); await t('touchEnd'); await sleep(200); }
const v1 = await walk(); await sleep(300);
check('④ 산책로', '2배에서 걷기 단추를 누르고 있으면 걷고, 떼면 멈춤', v1 > v0 + 0.5 && (await walk()) === v1 && near(await view(tab), s8), `${v0} → ${v1}`);
await button(tab, '화면에 맞춤'); await sleep(250);
{ const r = await middle('#walk-range'); await pinch(tab, [r[0], r[1] - 60], 150, 300); }
s8 = await view(tab);
{
  const rail = await tab.evaluate(() => { const r = document.querySelector('#walk-range').getBoundingClientRect(); return [Math.max(r.left, 40), Math.min(r.right, innerWidth - 40), r.top + r.height / 2, r.left, r.width]; });
  const thumb = await tab.evaluate(() => { const n = document.querySelector('#walk-range'), r = n.getBoundingClientRect(); n.value = 5; n.dispatchEvent(new Event('input')); return r.left + r.width * (5 + 11) / 32.3; });
  await swipe(tab, [thumb, rail[2]], [thumb + 200, rail[2]]);
  const got = await walk(), hope = 5 + 200 / rail[4] * 32.3;
  check('④ 산책로', '2배에서 슬라이더를 끌면 값이 바뀌고 화면은 안 움직임', Math.abs(got - hope) < 1 && near(await view(tab), s8), `5 → ${got} (손끝 자리 ${hope.toFixed(1)})`);
}
await shot(tab, 'zoom-walk');

// ----- 활동지 칸(수업한 차시의 '수업 뒤에도' 활동지라야 쓸 수 있어요) -----
await db('sci1/classes/1/pocket/1-1-01/slides/s09', 'PUT', { title: '활동지', after: true });
await open('s09'); await tab.waitForFunction(() => document.querySelector('.r-stage [data-blank=s09-small]').isContentEditable);
await pinch(tab, [400, 300], 150, 300);
{
  const v = await view(tab), r = await middle('[data-blank=s09-small]');
  await swipe(tab, [r[0], r[1]], [r[0] + 80, r[1]]);
  check('④ 활동지', '글칸에서 시작한 손가락은 화면을 옮기지 않음', near(await view(tab), v));
  await tap(tab, r[0], r[1]); await tab.keyboard.type('원자 1개'); await tab.keyboard.press('ArrowLeft'); await sleep(100);
  check('④ 활동지', '2배에서 글을 쓰고 화살표를 눌러도 장이 안 넘어감', (await tab.locator('[data-blank=s09-small]').innerText()) === '원자 1개' && (await current(tab)) === 's09');
}

// ---------- 수업: 교사와 학생 ----------
const { tv, code } = await startClass(6);
const shapes = { '16:10 태블릿': size, '4:3 태블릿': { width: 1024, height: 768 }, '가로 휴대폰': { width: 800, height: 360 } };
const kids = await Promise.all(Object.entries(shapes).map(async ([name, vp], i) => { const p = await (await context({ hasTouch: true, isMobile: true, viewport: vp })).newPage(); await join(p, code, i + 1); return { name, vp, p }; }));
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await until(async () => !(await kids[0].p.locator('.r-cover').count()));
const tvb = (name) => button(tv, name);
await tv.keyboard.press('ArrowRight'); await sleep(400);
const inner = async () => (await panel.locator('iframe').elementHandle()).contentFrame();

// 각자 확대가 기본
await pinch(kids[0].p, [500, 300], 100, 250);
check('각자 확대', '학생이 확대해도 교사와 다른 학생은 그대로', (await view(kids[0].p)).z > 2 && (await view(tv)).z === 1 && (await view(kids[1].p)).z === 1, `학생 1 ${say(await view(kids[0].p))}`);
await tv.mouse.move(400, 300); await tv.keyboard.down('Control'); await tv.mouse.wheel(0, -280); await tv.keyboard.up('Control'); await sleep(500);
const t1 = await view(tv);
check('각자 확대', "'확대 같이 보기'가 꺼져 있으면 교사가 확대해도 학생은 그대로", t1.z > 1.9 && (await view(kids[1].p)).z === 1 && (await view(kids[0].p)).z > 2, `교사 ${say(t1)}`);
const under3 = [t1.x + (400 - 640) / t1.s, t1.y + (300 - 400) / t1.s];
check('PC', 'Ctrl+휠은 마우스 자리를 기준으로 커짐', Math.hypot(under3[0] - (800 + (400 - 640) / 0.8), under3[1] - (450 + (300 - 400) / 0.8)) < 2);
check('듀얼 모니터', '발표 화면은 스위치와 상관없이 교사 확대를 따라감', await until(async () => near(await view(await inner()), t1)), `조작판 안 화면 ${say(await view(await inner()))}`);
await kids[0].p.getByRole('button', { name: '화면에 맞춤' }).tap(); await sleep(200);

// 펜: 2배에서 쓰고 1배와 다른 크기에서 자리 비교
await tvb('화면에 맞춤'); await sleep(300);
await tv.mouse.move(640, 400); await tv.keyboard.down('Control'); await tv.mouse.wheel(0, -400 * Math.log(2)); await tv.keyboard.up('Control'); await sleep(400);
const w2 = await view(tv);
await tvb('펜');
await draw(tv, onScreenLine([600, 350, 900, 420], w2), 25); await sleep(500);
function onScreenLine([x0, y0, x1, y1], v) { return [...onScreen(v, size, x0, y0), ...onScreen(v, size, x1, y1)]; }
const saved = Object.values((await db('sci1/classes/6/ink/1-1-01/s02/teacher')).data || {})[0], first = saved.pts.split(',').map(Number);
// 화면에 보이는 필기의 테두리를 무대 좌표로 되돌려 재요.
const inkBox = (p) => p.evaluate(() => {
  const c = document.querySelector('canvas.r-ink'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, k = innerWidth / c.width;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 100) { const x = n % c.width, y = (n / c.width) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const r = document.querySelector('.r-stage').getBoundingClientRect(), s = r.width / 1600;
  return [(x0 * k - r.left) / s, (y0 * k - r.top) / s, ((x1 + 1) * k - r.left) / s, ((y1 + 1) * k - r.top) / s].map((v) => Math.round(v * 10) / 10);
});
const off = (m, n) => Math.max(...m.map((v, i) => Math.abs(v - n[i])));
const box2 = await inkBox(tv);
check('② 필기', '2배에서 쓴 획이 무대 좌표로 저장됨', Math.abs(first[0] - 600) <= 2 && Math.abs(first[1] - 350) <= 2 && saved.width === 8, `시작 ${first[0]}, ${first[1]}`);
await tvb('펜'); await tvb('화면에 맞춤'); await sleep(400);
const boxes = [['교사 1배', await inkBox(tv)]];
for (const k of kids) boxes.push([k.name, await inkBox(k.p)]);
await pinch(kids[1].p, [512, 330], 100, 350); boxes.push(['4:3 태블릿 확대', await inkBox(kids[1].p)]);
check('② 필기', '1배와 다른 화면 크기에서도 같은 자리', boxes.every(([, x]) => off(x, box2) <= 4), boxes.map(([n, x]) => `${n} ${off(x, box2).toFixed(1)}`).join(', ') + ' (1600 기준 어긋남)');
await kids[1].p.getByRole('button', { name: '화면에 맞춤' }).tap(); await sleep(200);

// 펜 모드에서 두 손가락
const count = async () => Object.keys((await db('sci1/classes/6/ink/1-1-01/s02/teacher')).data || {}).length;
await tvb('펜');
const livePixels = () => tv.evaluate(() => { const c = document.querySelector('.r-live'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
{
  const t = await pad(tv), n0 = await count();
  await t('touchStart', [400, 300]); await t('touchMove', [450, 310]); await t('touchMove', [500, 320]);
  const drew = await livePixels();
  await t('touchStart', [500, 320], [700, 320]);
  const gone = await livePixels();
  for (let i = 1; i <= 8; i++) { await t('touchMove', [500 - i * 15, 320], [700 + i * 15, 320]); await sleep(16); }
  await t('touchEnd'); await sleep(400);
  const v = await view(tv);
  check('펜 모드', '쓰다가 두 번째 손가락이 닿으면 획이 사라지고 확대됨', drew > 0 && gone === 0 && (await livePixels()) === 0 && (await count()) === n0 && v.z > 1.8, `그리던 점 ${drew}px → ${gone}px, 저장된 획 ${n0}개 그대로, ${say(v)}`);
  await swipe(tv, [500, 300], [700, 340]);
  check('펜 모드', '한 손가락은 필기(화면은 안 움직임)', (await count()) === n0 + 1 && near(await view(tv), v));
  await tvb('지우개');
  await t('touchStart', [600, 280]); await t('touchMove', [600, 330]); await t('touchMove', [600, 360]); await sleep(200);
  const less = await count();
  await t('touchStart', [600, 360], [750, 360]); await t('touchMove', [580, 360], [780, 360]); await t('touchEnd'); await sleep(400);
  check('펜 모드', '지우다가 두 손가락이 되면 지운 획이 되살아남', less < n0 + 1 && (await count()) === n0 + 1, `${n0 + 1} → ${less} → ${await count()}`);
  await tvb('지우개');
}

// 같이 보기
await tvb('화면에 맞춤'); await sleep(300);
await panel.getByRole('switch', { name: /확대 같이 보기/ }).click();
await until(async () => !(await kids[0].p.locator('.r-bar').isVisible()));
await tv.evaluate(() => { window.__t = []; });
const stamps = kids[2].p.evaluate(() => new Promise((ok) => { const out = []; const o = new MutationObserver(() => out.push(performance.now())); o.observe(document.querySelector('.r-world'), { attributes: true, attributeFilter: ['style'] }); setTimeout(() => { o.disconnect(); ok(out); }, 3500); }));
await pinch(tv, [900, 300], 120, 300, 60);
await swipe(tv, [700, 400], [520, 460], 30); await sleep(500);
const lead = await view(tv);
const sees = async ({ p, vp }) => { const v = await view(p), h = [vp.width / 2 / v.s, vp.height / 2 / v.s], f = [800 / lead.z, 450 / lead.z]; return { v, all: lead.x - f[0] >= v.x - h[0] - 2 && lead.x + f[0] <= v.x + h[0] + 2 && Math.max(0, lead.y - f[1]) >= v.y - h[1] - 2 && Math.min(900, lead.y + f[1]) <= v.y + h[1] + 2 }; };
const seen = []; for (const k of kids) seen.push([k.name, await sees(k)]);
check('⑤ 같이 보기', '화면 비율이 달라도 교사가 보는 부분이 모두 보임', lead.z > 2 && seen.every(([, s]) => s.all && Math.abs(s.v.z - lead.z) < 0.01 && Math.abs(s.v.x - lead.x) < 2), `교사 ${say(lead)} / ${seen.map(([n, s]) => `${n} ${say(s.v)}`).join(' / ')}`);
const st = await stamps, gaps = st.slice(1).map((v, i) => v - st[i]).filter((v) => v < 600);
check('⑤ 같이 보기', '0.1~0.2초 간격으로 받고 마지막 자리까지 정확히 맞음', gaps.length > 4 && Math.abs(gaps.sort((x, y) => x - y)[gaps.length >> 1] - 130) < 60, `가운데값 ${gaps[gaps.length >> 1]?.toFixed(0)}ms, ${st.length}번`);
await shot(tv, 'zoom-tv'); for (const [i, k] of kids.entries()) await shot(k.p, `zoom-kid${i}`);
await pinch(kids[0].p, [500, 300], 300, 100);
check('⑤ 같이 보기', '켜진 동안 학생 손가락으로는 안 바뀜', near(await view(kids[0].p), seen[0][1].v));
await tv.keyboard.press('ArrowRight'); await sleep(500);
check('넘기기', '다른 장으로 넘기면 모두 1배로', (await current(kids[0].p)) === (await current(tv)) && (await view(tv)).z === 1 && (await view(kids[0].p)).z === 1, await current(tv));
await tv.keyboard.press('ArrowRight'); await sleep(400);
check('넘기기', '단계(답 보이기)가 학생에게도 같이 보임', await kids[0].p.evaluate(() => document.querySelector('.slide.r-on [data-step="1"]').classList.contains('rs-on')) && (await current(tv)) === 's03');
await tv.locator('.r-zoomjoint').click();
await until(async () => kids[0].p.locator('.r-bar').isVisible());
await pinch(kids[0].p, [500, 300], 100, 250);
check('⑤ 같이 보기', '끄면 다시 각자 확대', (await view(kids[0].p)).z > 2 && (await view(tv)).z === 1);

// 빈칸을 교사가 누르면 학생에게도
for (let i = 0; i < 40 && (await current(tv)) !== 's07'; i++) { await tv.keyboard.press('ArrowRight'); await sleep(130); }
await tv.locator('.slide.r-on [data-blank=s07-macro]').click();
check('④ 빈칸', '교사가 누른 빈칸 답이 학생에게도 보임', await until(async () => kids[0].p.evaluate(() => document.querySelector('[data-blank=s07-macro] [data-step]').classList.contains('rs-open'))));
await tv.keyboard.press('ArrowRight'); await tv.keyboard.press('ArrowRight'); await sleep(200);
for (let i = 0; i < 5 && (await current(tv)) !== 's08'; i++) { await tv.keyboard.press('ArrowRight'); await sleep(200); }
await until(async () => (await current(kids[1].p)) === 's08');
{ const r = await kids[1].p.evaluate(() => { const b = document.querySelector('#walk-fwd').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }), t = await pad(kids[1].p); await t('touchStart', r); await sleep(700); await t('touchEnd'); await sleep(100); }
check('④ 산책로', '수업 중에도 학생이 각자 걸음(교사·다른 학생은 그대로)', (await kids[1].p.evaluate(() => document.querySelector('[data-id=s08]')._anim.getState().v)) > -10.6 && (await kids[0].p.evaluate(() => document.querySelector('[data-id=s08]')._anim.getState().v)) === -11);

// ---------- 느린 기기 ----------
await open('s05');
// 6배로 고정해요. slow()는 PC가 바쁘면 12배 넘게까지 느리게 만들어서 결과가 들쭉날쭉했어요.
const brake = await tab.context().newCDPSession(tab);
await brake.send('Emulation.setCPUThrottlingRate', { rate: 6 });
await tab.evaluate(() => { window.__f = []; let l = performance.now(); const t = (n) => { window.__f.push(n - l); l = n; window.__r = requestAnimationFrame(t); }; window.__r = requestAnimationFrame(t); });
await pinch(tab, [500, 350], 120, 330, 60); await swipe(tab, [900, 420], [500, 300], 60);
const f = await tab.evaluate(() => { cancelAnimationFrame(window.__r); const x = window.__f.slice(1).sort((p, q) => p - q); return [x[x.length >> 1], x[Math.floor(x.length * 0.95)], x.at(-1)].map(Math.round); });
check('느린 기기', '6배 느리게: 확대·옮기기 중 화면 갱신', f[1] <= 60, `가운데값 ${f[0]}ms, 95% ${f[1]}ms, 최대 ${f[2]}ms`);
await brake.send('Emulation.setCPUThrottlingRate', { rate: 1 });

await endClass(tv);
const left = (await db('sci1/classes/6/session')).data;
check('저장', '끝나면 배율·단계·같이 보기 상태가 지워짐', !['view', 'step', 'open', 'zoomTogether'].some((k) => k in left));
await finish();
