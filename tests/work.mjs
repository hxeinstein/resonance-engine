// 활동지 펜 필기, 발표(띄우기), 쓰기 권한, 전체 발표, 따라 보기, 모아 보기 시험. 준비는 run.mjs와 같아요. 실행: node work.mjs
import { check, sleep, db, authCall, context, current, inkPixels, panel, startClass, endClass, login, join, draw, path, HERE, SITE, finish, mkdir } from './setup.mjs';
process.env.LESSON = path.join(HERE, 'lesson-sheet.html');
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const R = 'sci1/classes/3', S = 'sheets/1-1-01/s04';
const get = async (p) => (await db(`${R}/${p}`)).data;
const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(50); } return false; };
const status = (p) => p.locator('.r-status').innerText();
const tool = (p, name) => p.getByRole('button', { name, exact: true });
const cell = (p, id) => p.locator(`.r-stage [data-blank="${id}"]`);
const count = async (p) => Object.keys((await get(p)) || {}).length;
const tablet = { hasTouch: true, viewport: { width: 1280, height: 800 } };
const act = (name) => panel.locator('.t-act').getByRole('button', { name, exact: true }).click();
const seat = async (n) => { const s = panel.locator('.t-seat').nth(n - 1); if ((await s.getAttribute('aria-pressed')) !== 'true') await s.click(); };

await db('sci1/roster/3/count', 'PUT', 6);
await panel.setViewportSize({ width: 1500, height: 1000 });
const { tv, code } = await startClass(3);
const kids = await Promise.all([1, 2, 3, 4].map(async (n) => { const p = await (await context(tablet)).newPage(); await join(p, code, n); return p; }));
const [a, b, c, d] = kids;
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await until(async () => (await current(a)) === 's01');
check('펜', '설명 장에서는 학생 화면에 펜이 없음', !(await tool(a, '펜').isVisible()));

// ---------- 활동지 펜 필기 ----------
await db(`${R}/session/slide`, 'PUT', 's04'); await until(async () => (await current(a)) === 's04');
check('활동지', '활동지로 넘기면 모든 학생에게 펜·글상자가 나옴', await until(async () => (await Promise.all(kids.map(async (k) => (await tool(k, '펜').isVisible()) && (await tool(k, '글상자').isVisible())))).every(Boolean)));
await tool(a, '펜').click(); await draw(a, [200, 300, 600, 320]);
await tool(b, '펜').click(); await draw(b, [300, 400, 500, 420]); await draw(b, [300, 460, 500, 470]);
check('활동지', '쓴 획이 학생마다 따로 저장됨', await until(async () => (await count(`${S}/1/strokes`)) === 1 && (await count(`${S}/2/strokes`)) === 2));
check('활동지', '남이 쓴 것은 내 화면에 안 보임', (await inkPixels(a)) > 0 && (await inkPixels(c)) === 0 && (await inkPixels(tv)) === 0);
await tool(a, '글상자').click(); await a.mouse.click(700, 250); await a.keyboard.type('내 생각'); await tool(a, '글상자').click();
check('활동지', '글상자도 내 활동지에 저장됨', await until(async () => Object.values(await get(`${S}/1/texts`)).some((t) => t.text === '내 생각')));
await tool(a, '되돌리기').click();
check('활동지', '되돌리기가 됨', await until(async () => !(await get(`${S}/1/texts`))));
await tool(a, '다시하기').click(); await tool(a, '펜').click(); await tool(a, '펜').click();
await cell(a, 's04-order').click(); await a.keyboard.type('하루, 1년');
check('활동지', '펜을 놓으면 글칸도 그대로 쓸 수 있음', await until(async () => (await get(`${S}/1/blanks/s04-order`)) === '하루, 1년'));
await shot(a, 'sheet-pen');

// ---------- 발표(띄우기) ----------
await panel.locator('.t-fold').click();
check('조작판', '인원수만큼만 칸이 보임', (await panel.locator('.t-seat:visible').count()) === 6);
await seat(1); await shot(panel, 'seat-act'); await act('발표');
// 선생님이 덧쓴 자리(가로 900~1100)에 필기가 보이는지
const marked = (p) => p.evaluate(() => { const c = document.querySelector('canvas.r-ink'), k = c.width / innerWidth, d = c.getContext('2d').getImageData(900 * k, 260 * k, 200 * k, 100 * k).data; return d.some((v, i) => i % 4 === 3 && v); });
const sees = async (p) => (await inkPixels(p)) > 0 && (await cell(p, 's04-order').innerText()) === '하루, 1년' && (await p.locator('.r-note').allInnerTexts()).includes('내 생각');
check('발표', 'TV와 모든 학생 화면이 1번 활동지로 바뀜', await until(async () => (await Promise.all([tv, b, c, d].map(sees))).every(Boolean)));
check('발표', '학생 화면 글자: 발표하는 학생과 보는 학생', (await status(a)) === '내가 발표하는 중' && (await status(b)) === '1번 발표 보는 중');
check('발표', '보는 학생은 쓸 수 없음', !(await tool(b, '펜').isVisible()) && (await cell(b, 's04-order').getAttribute('contenteditable')) === 'false');
await shot(tv, 'spot-tv'); await shot(b, 'spot-kid');
const before = await inkPixels(b), t0 = Date.now();
await tool(a, '펜').click(); await draw(a, [200, 500, 900, 520], 10);
check('발표', '발표 학생이 이어 쓰면 바로 모두에게 보임', await until(async () => (await inkPixels(b)) > before + 500 && (await inkPixels(tv)) > 0), `${Date.now() - t0}ms`);
await tool(a, '펜').click(); await cell(a, 's04-order').click(); await a.keyboard.press('End'); await a.keyboard.type(', 백 년');
check('발표', '글칸에 이어 쓴 글도 보임', await until(async () => (await cell(tv, 's04-order').innerText()).endsWith('백 년')));
await tool(tv, '펜').click(); await draw(tv, [900, 300, 1100, 320]);
check('발표', '선생님은 그 위에 따로 써지고 학생 글은 그대로', await until(async () => (await count(`${S}/1/marks/strokes`)) === 1) && (await count(`${S}/1/strokes`)) === 2 && !(await get('ink/1-1-01/s04/teacher')));
await tool(tv, '지우개').click(); await tv.mouse.move(300, 250); await tv.mouse.down(); await tv.mouse.move(300, 560, { steps: 15 }); await tv.mouse.up(); await sleep(300);
check('발표', '선생님 지우개로 학생 필기는 안 지워짐', (await count(`${S}/1/strokes`)) === 2);
await tool(tv, '지우개').click();
await tv.locator('.r-spot').click();
check('발표', '끝내면 각자 자기 활동지로 돌아가고 내용이 그대로', await until(async () => (await inkPixels(c)) === 0 && (await inkPixels(b)) > 0 && (await cell(b, 's04-order').innerText()) !== '하루, 1년, 백 년' && (await tool(b, '펜').isVisible())) && (await inkPixels(tv)) === 0);
check('발표', '선생님이 덧쓴 것은 그 학생에게 남음', await until(async () => (await status(a)) === '선생님 따라보기 중') && (await marked(a)) && !(await marked(b)));

// ---------- 따라 보기와 모아 보기 ----------
await seat(2); await act('따라 보기');
const watch = panel.frameLocator('.t-lens iframe');
check('따라 보기', '그 학생이 보는 장과 필기, 초록 테두리', await until(async () => (await watch.locator('.r-chip').innerText()).startsWith('2번 · ✓') && (await watch.locator('.r-view').getAttribute('data-focus')) === 'on' && (await inkPixels(await (await panel.locator('.t-lens iframe').elementHandle()).contentFrame())) > 0));
await tool(b, '확대').click(); await tool(b, '확대').click();
check('따라 보기', '학생이 확대하면 같은 곳이 보임', await until(async () => (await watch.locator('.r-world').evaluate((n) => new DOMMatrix(getComputedStyle(n).transform).a / Math.min(innerWidth / 1600, innerHeight / 900))) > 1.5));
await b.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
check('따라 보기', '학생이 나가면 빨강', await until(async () => (await watch.locator('.r-view').getAttribute('data-focus')) === 'away'));
await b.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
await shot(panel, 'watch'); await act('따라 보기 끝');
await panel.getByRole('button', { name: '모아 보기', exact: true }).click();
const grid = panel.frameLocator('.t-lens iframe');
check('모아 보기', '모든 학생 활동지가 작은 화면으로', await until(async () => (await grid.locator('.r-cell').count()) === 6 && (await grid.locator('.r-cell').first().locator('[data-blank="s04-order"]').innerText()) === '하루, 1년, 백 년'));
await sleep(600); await shot(panel, 'gather');
await grid.locator('.r-cell').nth(1).getByRole('button', { name: '발표' }).click();
check('모아 보기', '여기서도 발표시킬 수 있음', await until(async () => (await status(a)) === '2번 발표 보는 중'));
await tv.keyboard.press('ArrowRight');
check('발표', '장을 넘기면 발표가 저절로 끝남', await until(async () => !(await get('session/spotlight')) && (await current(a)) === (await current(tv))));
await panel.locator('.t-lens').getByRole('button', { name: '닫기' }).click();

// ---------- 쓰기 권한 ----------
await db(`${R}/session/slide`, 'PUT', 's02'); await until(async () => (await current(c)) === 's02');
await seat(3); await act('쓰기 권한 주기');
check('권한', '받은 학생에게만 펜이 나옴', await until(async () => await tool(c, '펜').isVisible()) && !(await tool(d, '펜').isVisible()) && (await status(c)) === '모두에게 보이게 쓰는 중');
await tool(c, '펜').click(); await draw(c, [300, 300, 700, 320]);
check('권한', '쓴 획이 TV와 모든 학생에게 보임', await until(async () => (await inkPixels(tv)) > 0 && (await inkPixels(a)) > 0 && (await inkPixels(d)) > 0));
const st = Object.values(await get('ink/1-1-01/s02/shared'))[0];
check('권한', '학생 필기는 다른 색이고 번호가 남음', st.by === '3' && st.color === '#7a3cc2', `${st.color}, ${st.by}번`);
await tool(tv, '펜').click(); await draw(tv, [300, 500, 700, 520]); await until(async () => (await count('ink/1-1-01/s02/teacher')) === 1);
await tool(c, '지우개').click(); await c.mouse.move(500, 250); await c.mouse.down(); await c.mouse.move(500, 560, { steps: 20 }); await c.mouse.up(); await sleep(400);
check('권한', '학생 지우개는 자기 것만 지움', !(await get('ink/1-1-01/s02/shared')) && (await count('ink/1-1-01/s02/teacher')) === 1);
await tool(c, '되돌리기').click(); await shot(c, 'permit');
for (const n of [1, 2]) { await seat(n); await act('쓰기 권한 주기'); await until(async () => (await get(`permissions/${n}`)) === 's02'); }
await seat(4); await act('쓰기 권한 주기');
check('권한', '한 번에 세 명까지', await until(async () => (await panel.locator('.r-msg').innerText()).includes('3명까지')) && !(await get('permissions/4')));
await seat(1); await act('쓰기 권한 거두기');
check('권한', '다시 누르면 거둬짐', await until(async () => !(await tool(a, '펜').isVisible())));
await tv.keyboard.press('ArrowRight');
check('권한', '장을 넘기면 모두 거둬짐', await until(async () => !(await get('permissions')) && !(await tool(c, '펜').isVisible())));
await tv.keyboard.press('ArrowLeft'); await sleep(500);
check('권한', '그 장으로 돌아와도 다시 생기지 않음', !(await tool(c, '펜').isVisible()));
await panel.getByRole('button', { name: '전체 발표시키기' }).click();
check('전체 발표', '반 전체가 한꺼번에 쓸 수 있음', await until(async () => (await Promise.all(kids.map((k) => tool(k, '펜').isVisible()))).every(Boolean)));
await tool(d, '글상자').click(); await d.mouse.click(600, 400); await d.keyboard.type('넷째 의견'); await tool(d, '글상자').click();
check('전체 발표', '쓴 글이 모두에게 보임', await until(async () => (await tv.locator('.r-note').allInnerTexts()).includes('넷째 의견') && (await a.locator('.r-note').allInnerTexts()).includes('넷째 의견')));

// ---------- 규칙 ----------
const who = (p) => p.evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); return (await connect('student')).au.currentUser.getIdToken(); });
const tok = await who(a), tok4 = await who(d), anon = (await authCall('signUp', { returnSecureToken: true })).idToken;
const ink = (by) => ({ pts: '1,1,2,2', color: '#000000', width: 4, ...(by && { by }) }), put = async (p, body, t) => (await db(`${R}/${p}`, 'PUT', body, t)).status;
check('규칙', '전체 발표 중에는 자기 번호로 쓸 수 있음', (await put('ink/1-1-01/s02/shared/x1', ink('1'), tok)) === 200);
const text4 = Object.keys(await get('ink/1-1-01/s02/texts'))[0], teach = Object.keys(await get('ink/1-1-01/s02/teacher'))[0];
const blocked = async (list) => { for (const [name, p, body, t = tok, m = 'PUT'] of list) { const r = (await db(`${R}/${p}`, m, body, t)).status; check('규칙', `막힘: ${name}`, r === 401, `응답 ${r}`); } };
await blocked([
  ['남의 번호로 쓰기', 'ink/1-1-01/s02/shared/x2', ink('4')], ['번호 없이 쓰기', 'ink/1-1-01/s02/shared/x3', ink()], ['남의 획 지우기', 'ink/1-1-01/s02/shared/x1', null, tok4],
  ['남의 글 고치기', `ink/1-1-01/s02/texts/${text4}`, { x: 1, y: 1, text: 'a', size: 32, color: '#000000', by: '1' }], ['교사 필기 지우기', `ink/1-1-01/s02/teacher/${teach}`, null],
  ['다른 장에 쓰기', 'ink/1-1-01/s03/shared/x', ink('1')], ['스스로 권한 주기', 'permissions/1', 's02'], ['스스로 발표하기', 'session/spotlight', '1'], ['전체 권한 켜기', 'session/allWrite', 's02'],
  ['남의 활동지 읽기', `${S}/2`, undefined, tok, 'GET'], ['내 활동지에 선생님 필기 흉내 내기', `${S}/1/marks/strokes/x`, ink()], ['들어오지 않은 사람이 쓰기', 'ink/1-1-01/s02/shared/x4', ink('1'), anon],
]);
await db(`${R}/session/allWrite`, 'PUT', null);
await blocked([['권한이 끝난 뒤 쓰기', 'ink/1-1-01/s02/shared/x5', ink('1')], ['권한이 끝난 뒤 내 획 지우기', 'ink/1-1-01/s02/shared/x1', null]]);
await db(`${R}/session`, 'PATCH', { slide: 's04', spotlight: '2' });
check('규칙', '발표 중인 활동지는 그동안만 볼 수 있음', (await db(`${R}/${S}/2`, 'GET', undefined, tok)).status === 200 && (await db(`${R}/${S}/3`, 'GET', undefined, tok)).status === 401);
await blocked([['발표 중인 남의 활동지에 쓰기', `${S}/2/strokes/x`, ink()], ['발표 중이어도 밖에서 읽기', `${S}/2`, undefined, anon, 'GET']]);

// ---------- 수업 뒤 ----------
await db(`${R}/session/spotlight`, 'PUT', null);
await endClass(tv);
check('저장', '끝나면 발표·권한 상태가 지워짐', ((s) => !['spotlight', 'allWrite', 'mode'].some((k) => k in s))(await get('session')) && !(await get('permissions')));
await a.locator('.r-login').waitFor(); await login(a, 1);
await a.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#s04`);
check('집에서', '내 펜 필기와 선생님이 덧쓴 것이 보임', await until(async () => (await inkPixels(a)) > 0 && (await a.locator('.r-note').allInnerTexts()).includes('내 생각')));
check('집에서', '수업 뒤에도 쓰는 활동지면 펜으로 이어 쓸 수 있음', await until(() => tool(a, '펜').isVisible()));
const n = await count(`${S}/1/strokes`);
await tool(a, '펜').click(); await draw(a, [200, 600, 500, 610]);
check('집에서', '이어 쓴 획이 저장됨', await until(async () => (await count(`${S}/1/strokes`)) === n + 1));
await db(`${R}/pocket/1-1-01/until`, 'PUT', Date.now() - 1000);
check('집에서', '마감되면 펜이 사라짐', await until(async () => !(await tool(a, '펜').isVisible())));
await finish();
