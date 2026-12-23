// 느린 태블릿(CPU 6배 느리게)에서 3단계 기능이 버티는지 재요. 다른 시험과 함께 돌리지 마세요. 실행: node slow.mjs
import { check, sleep, db, context, current, inkPixels, slow, normal, tc, panel, startClass, endClass, join, draw, path, HERE, finish } from './setup.mjs';
process.env.LESSON = path.join(HERE, 'lesson-sheet.html');
const R = 'sci1/classes/7', put = (p, v, m = 'PUT') => db(`${R}/${p}`, m, v), get = async (p) => (await db(`${R}/${p}`)).data;
const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return Date.now() - t; await sleep(20); } return Infinity; };
const tool = (p, name) => p.getByRole('button', { name, exact: true });
await db('sci1/roster/7/count', 'PUT', 20);
const { tv, code } = await startClass(7);
const [kid, mate] = await Promise.all([1, 2].map(async (n) => { const p = await (await context({ hasTouch: true })).newPage(); await join(p, code, n); return p; }));
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await put('session/slide', 's04'); await until(async () => (await current(kid)) === 's04');
await panel.close(); // 재는 동안 다른 창을 줄여요
await slow(kid, '학생 창');
// 화면이 0.1초 넘게 멈춘 시간의 합과 가장 긴 멈춤
const freeze = (p) => p.evaluate(() => { window.__long = []; window.__po?.disconnect(); window.__po = new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => e.duration))); window.__po.observe({ type: 'longtask' }); });
const frozen = (p) => p.evaluate(() => Math.round(Math.max(0, ...window.__long)));

await tool(kid, '펜').click(); await freeze(kid);
await draw(kid, [200, 300, 900, 330], 40); await draw(kid, [200, 400, 900, 430], 40);
const saved = await until(async () => Object.keys((await get('sheets/1-1-01/s04/1/strokes')) || {}).length === 2);
check('활동지', '펜으로 쓰는 동안 화면이 0.3초 넘게 멈추지 않음', (await frozen(kid)) < 300, `가장 긴 멈춤 ${await frozen(kid)}ms, 저장까지 ${saved}ms`);

// 모둠 판에 이미 200획이 있는 상태로 열기
const pts = Array.from({ length: 60 }, (_, i) => `${100 + i * 8},${200 + (i % 9) * 3}`).join(',');
await put('groupSets/m1', { method: 'order', count: 5, of: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, Math.floor(i / 4) + 1])), lesson: '1-1-01', made: Date.now() });
await put('groupInk/1-1-01/s04/m1/1/strokes', Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`k${String(i).padStart(3, '0')}`, { pts, color: '#14213d', width: 4, by: '2' }])));
await tool(kid, '펜').click(); await freeze(kid);
await put('session', { groupSet: 'm1', groupAt: Date.now() }, 'PATCH');
const opened = await until(async () => (await kid.locator('.r-status').innerText()) === '1모둠 활동 중' && (await inkPixels(kid)) > 2000);
check('모둠', '필기 200획이 있는 모둠 판이 2초 안에 열림', opened < 2000, `${opened}ms, 가장 긴 멈춤 ${await frozen(kid)}ms`);
await tool(mate, '펜').click(); await freeze(kid);
const lag = [];
for (let i = 0; i < 4; i++) { const n0 = await inkPixels(kid); await draw(mate, [900, 300 + i * 40, 1200, 310 + i * 40], 10); lag.push(await until(async () => (await inkPixels(kid)) > n0 + 100)); }
check('모둠', '모둠원이 쓴 획이 1초 안에 보임', Math.max(...lag) < 1000, `${lag.join(', ')}ms, 가장 긴 멈춤 ${await frozen(kid)}ms`);

// 자료 나눠 주기
await freeze(kid);
await put('', { 'handouts/h1': { lesson: '1-1-01', groupSet: 'm1', assign: Object.fromEntries([1, 2, 3, 4, 5].map((g) => [g, 'test-a'])), made: Date.now() }, 'session/handout': 'h1' }, 'PATCH');
const given = await until(async () => (await kid.locator('.slide.r-on').getAttribute('data-page')) === '1');
await tool(kid, '다음 슬라이드').click();
const turned = await until(async () => (await kid.locator('.slide.r-on').getAttribute('data-page')) === '2');
check('자료', '나눠 준 자료가 2초 안에 열리고 쪽이 바로 넘어감', given < 2000 && turned < 1000, `열기 ${given}ms, 넘기기 ${turned}ms, 가장 긴 멈춤 ${await frozen(kid)}ms`);

// 발표
await put('session', { handout: null, spotlight: 'g1' }, 'PATCH');
const spot = await until(async () => (await kid.locator('.r-status').innerText()) === '내가 발표하는 중');
check('발표', '발표 화면으로 2초 안에 바뀜', spot < 2000, `${spot}ms`);
await normal(kid);
await finish();
