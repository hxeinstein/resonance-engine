// 모둠 편성, 모둠 판, 모둠 발표, 자료 나눠 주기, 지난 모둠 판 다시 보기 시험. 준비는 run.mjs와 같아요. 실행: node group.mjs
import { check, sleep, db, context, current, inkPixels, panel, startClass, endClass, login, join, draw, path, HERE, SITE, finish, mkdir, tc } from './setup.mjs';
process.env.LESSON = path.join(HERE, 'lesson-sheet.html');
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const R = 'sci1/classes/6';
const get = async (p) => (await db(`${R}/${p}`)).data;
const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(50); } return false; };
const status = (p) => p.locator('.r-status').innerText();
const tool = (p, name) => p.getByRole('button', { name, exact: true });
const cell = (p, id) => p.locator(`.r-stage [data-blank="${id}"]`);
const count = async (p) => Object.keys((await get(p)) || {}).length;
const tablet = { hasTouch: true, viewport: { width: 1280, height: 800 } };
const teams = async () => Object.fromEntries((await panel.locator('.t-team').allInnerTexts()).map((t) => { const [name, ...n] = t.split(/\s+/); return [name, n.map(Number).filter(Boolean)]; }));

// 편성 규칙은 화면 없이도 확인해요.
const nineteen = await panel.evaluate(async () => { const { split, shuffle } = await import('/resonance-engine/teacher-tools.js'); const list = Array.from({ length: 19 }, (_, i) => i + 1); return { order: split(list, 4), random: split(shuffle(list), 4), again: split(shuffle(list), 4) }; });
const sizes = (of) => [1, 2, 3, 4].map((g) => Object.values(of).filter((v) => v === g).length).join();
check('편성', '19명 4모둠 번호순: 1~5, 6~10, 11~15, 16~19', sizes(nineteen.order) === '5,5,5,4' && nineteen.order[5] === 1 && nineteen.order[6] === 2 && nineteen.order[16] === 4);
check('편성', '랜덤은 고르게, 할 때마다 다르게', sizes(nineteen.random) === '5,5,5,4' && Object.keys(nineteen.random).length === 19 && JSON.stringify(nineteen.random) !== JSON.stringify(nineteen.again));

await db('sci1/roster/6/count', 'PUT', 7);
await panel.setViewportSize({ width: 1500, height: 1000 });
const { tv, code } = await startClass(6);
const kids = await Promise.all([1, 2, 4].map(async (n) => { const p = await (await context(tablet)).newPage(); await join(p, code, n); return p; }));
const [a, b, d] = kids;
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await db(`${R}/session/slide`, 'PUT', 's04'); await until(async () => (await current(a)) === 's04');
await tool(a, '펜').click(); await draw(a, [200, 600, 400, 610]); await tool(a, '펜').click(); // 내 활동지에 쓴 것
await until(async () => (await count('sheets/1-1-01/s04/1/strokes')) === 1);

// ---------- 편성 ----------
await panel.locator('.t-tab', { hasText: '모둠' }).click();
await tool(panel, '−').click(); await tool(panel, '번호순').click();
let t = await teams();
check('편성', '명단의 모든 번호를 나눔(접속과 상관없이)', t['1모둠'].join() === '1,2,3' && t['2모둠'].join() === '4,5' && t['3모둠'].join() === '6,7', JSON.stringify(t));
await panel.locator('.t-chip', { hasText: /^3$/ }).click(); await panel.locator('.t-team', { hasText: '3모둠' }).click();
check('편성', '번호를 누르고 모둠을 눌러 옮김', (await teams())['3모둠'].join() === '3,6,7');
await panel.locator('.t-chip', { hasText: /^3$/ }).dragTo(panel.locator('.t-team', { hasText: '1모둠' }));
check('편성', '끌어다 놓아 옮김', await until(async () => (await teams())['1모둠'].join() === '1,2,3'));
await tool(panel, '직접').click();
t = await teams(); await tool(panel, '모둠 활동 시작').click();
check('편성', '직접: 안 정한 번호가 있으면 시작하지 않고 알려 줌', t['안'].length === 7 && (await panel.locator('.r-msg').innerText()).includes('아직 모둠이 없는 번호') && !(await get('session/groupSet')));
await tool(panel, '번호순').click(); await shot(panel, 'group-plan');
await tool(panel, '모둠 활동 시작').click();
check('모둠', '학생 화면이 모둠 판으로 바뀜', await until(async () => (await status(a)) === '1모둠 활동 중' && (await status(d)) === '2모둠 활동 중' && (await inkPixels(a)) === 0));

// ---------- 모둠 판 ----------
await tool(a, '펜').click(); await draw(a, [200, 300, 600, 320]);
await tool(b, '펜').click(); await draw(b, [200, 400, 600, 420]);
check('모둠', '모둠원끼리 바로 같이 보임', await until(async () => { const [x, y] = [await inkPixels(a), await inkPixels(b)]; return x > 0 && Math.abs(x - y) < x * 0.03; }));
check('모둠', '다른 모둠과 TV에는 안 보임', (await inkPixels(d)) === 0 && (await inkPixels(tv)) === 0);
const set = await get('session/groupSet'), G = `groupInk/1-1-01/s04/${set}`;
check('모둠', '획마다 쓴 번호가 남음', Object.values(await get(`${G}/1/strokes`)).map((s) => s.by).sort().join() === '1,2');
await tool(a, '펜').click(); await cell(a, 's04-order').click(); await a.keyboard.type('심장, 하루');
check('모둠', '글칸도 함께 씀', await until(async () => (await cell(b, 's04-order').innerText()) === '심장, 하루') && (await cell(d, 's04-order').innerText()) === '');
await tool(b, '펜').click(); await cell(b, 's04-order').click(); await b.keyboard.press('Control+End'); await b.keyboard.type(', 지구');
check('모둠', '모둠원이 이어서 고침', await until(async () => (await cell(a, 's04-order').innerText()) === '심장, 하루, 지구'));
await tool(b, '지우개').click(); await b.mouse.move(400, 250); await b.mouse.down(); await b.mouse.move(400, 460, { steps: 15 }); await b.mouse.up(); await sleep(400);
check('모둠', '지우개는 자기가 쓴 것만 지움', Object.values(await get(`${G}/1/strokes`)).map((s) => s.by).join() === '1');
await tool(b, '지우개').click();
const ink0 = await inkPixels(a); await tool(panel, '항상 이름 보기').click();
check('모둠', '항상 이름 보기: 획에 번호가 붙음', await until(async () => (await inkPixels(a)) > ink0 + 200)); await shot(a, 'group-board');
await tool(panel, '모둠 판 모아 보기').click();
const grid = panel.frameLocator('.t-lens iframe');
check('모아 보기', '모든 모둠 판이 격자로', await until(async () => (await grid.locator('.r-cell').count()) === 3 && (await grid.locator('.r-cell').first().innerText()).includes('1, 2, 3') && (await grid.locator('.r-cell').first().locator('[data-blank="s04-order"]').innerText()) === '심장, 하루, 지구'));
await sleep(500); await shot(panel, 'group-grid');

// ---------- 모둠 발표 ----------
await grid.locator('.r-cell').first().getByRole('button', { name: '발표' }).click();
check('발표', '모든 학생과 TV가 그 모둠 판으로 바뀜', await until(async () => (await inkPixels(d)) > 0 && (await inkPixels(tv)) > 0 && (await cell(d, 's04-order').innerText()) === '심장, 하루, 지구' && (await status(d)) === '1모둠 발표 보는 중' && (await status(b)) === '내가 발표하는 중'));
check('발표', '보는 모둠은 쓸 수 없음', !(await tool(d, '펜').isVisible()) && (await tool(b, '펜').isVisible())); await shot(tv, 'group-spot');
await tool(b, '펜').click(); const p0 = await inkPixels(d); await draw(b, [200, 520, 800, 530], 10);
check('발표', '발표 모둠이 쓰는 대로 모두에게', await until(async () => (await inkPixels(d)) > p0 + 300)); await tool(b, '펜').click();
await grid.locator('.r-cell').first().getByRole('button', { name: '발표 끝' }).click();
check('발표', '끝내면 모두 자기 모둠 판으로', await until(async () => (await status(d)) === '2모둠 활동 중' && (await inkPixels(d)) === 0));
await panel.locator('.t-lens').getByRole('button', { name: '닫기' }).click();
await panel.locator('.t-fold').click(); await panel.locator('.t-seat').nth(1).click(); await panel.locator('.t-act').getByRole('button', { name: '발표' }).click();
check('발표', '모둠의 한 학생만 발표: 그 학생만 씀', await until(async () => (await status(d)) === '1모둠 2번 발표 보는 중' && (await tool(b, '펜').isVisible()) && !(await tool(a, '펜').isVisible())));
await panel.locator('.t-act').getByRole('button', { name: '발표 끝' }).click(); await until(async () => (await status(d)) === '2모둠 활동 중');

// 옮기기, 늦게 들어온 학생
await panel.locator('.t-tab', { hasText: '모둠' }).click();
await panel.locator('.t-chip', { hasText: /^4$/ }).click(); await panel.locator('.t-team', { hasText: '1모둠' }).click();
check('편성', '활동 중에 다른 모둠으로 옮기면 바로 그 판으로', await until(async () => (await status(d)) === '1모둠 활동 중' && (await inkPixels(d)) > 0));
const late = await (await context(tablet)).newPage(); await join(late, code, 6);
check('편성', '늦게 들어와도 정해진 모둠 판으로', await until(async () => (await status(late)) === '3모둠 활동 중'));

// ---------- 규칙 ----------
const who = (p) => p.evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); return (await connect('student')).au.currentUser.getIdToken(); });
const tok1 = await who(a), tok6 = await who(late), ink = (by) => ({ pts: '1,1,2,2', color: '#000000', width: 4, by });
const blocked = async (list) => { for (const [name, p, body, tk, m = 'PUT'] of list) { const r = (await db(`${R}/${p}`, m, body, tk)).status; check('규칙', `막힘: ${name}`, r === 401, `응답 ${r}`); } };
const s1 = Object.keys(await get(`${G}/1/strokes`))[0];
await blocked([
  ['다른 모둠 판 읽기', `${G}/1`, undefined, tok6, 'GET'], ['다른 모둠 판에 쓰기', `${G}/1/strokes/x`, ink('6'), tok6], ['다른 모둠 글칸 쓰기', `${G}/1/blanks/s04-order`, '몰래', tok6],
  ['모둠원 이름으로 쓰기', `${G}/1/strokes/x`, ink('2'), tok1], ['스스로 모둠 바꾸기', `groupSets/${set}/of/6`, 1, tok6], ['스스로 모둠 끝내기', 'session/groupSet', null, tok1], ['남이 쓴 획 지우기', `${G}/1/strokes/${s1}`, null, await who(d)],
]);

// ---------- 자료 나눠 주기 ----------
await tool(panel, '모둠마다 다르게').click(); await panel.getByLabel('2모둠 자료').selectOption('test-b'); await panel.getByLabel('3모둠 자료').selectOption('test-b');
await shot(panel, 'handout-plan'); await tool(panel, '배부').click();
const leaf = (p) => p.evaluate(() => document.querySelector('.slide.r-on')?.dataset);
check('자료', '모둠마다 다른 자료가 열림', await until(async () => (await leaf(a)).page === '1' && (await a.locator('.slide.r-on img').getAttribute('src')).includes('a1.svg') && (await late.frameLocator('.slide.r-on iframe').locator('h1').innerText()) === '물의 순환'));
check('자료', '쪽 번호와 넘기기 단추', (await a.locator('.r-count').innerText()) === '1 / 3' && (await tool(a, '다음 슬라이드').isVisible()));
await tool(a, '다음 슬라이드').click();
check('자료', '모둠원이 몇 쪽을 보는지 보임', await until(async () => (await b.locator('.r-mates').innerText()).includes('1번 2쪽')), await b.locator('.r-mates').innerText());
await a.locator('.r-count').click(); await a.locator('.r-go').fill('3'); await a.keyboard.press('Enter');
check('자료', '쪽 번호를 써서 바로 감', await until(async () => (await leaf(a)).page === '3'));
await b.locator('.r-count').click(); await b.locator('.r-go').fill('3'); await b.keyboard.press('Enter'); await until(async () => (await leaf(b)).page === '3');
await tool(a, '펜').click(); await draw(a, [500, 300, 700, 320]);
check('자료', '자료 위에 함께 쓰고 쪽마다 따로 저장', await until(async () => (await inkPixels(b)) > 0) && (await inkPixels(d)) === 0 && (await count(`handoutInk/${await get('session/handout')}/1/3/strokes`)) === 1);
await tv.keyboard.press('ArrowLeft'); await sleep(500);
check('자료', '선생님이 슬라이드를 넘겨도 학생은 자료에 그대로', (await leaf(a)).page === '3' && (await current(tv)) === 's03');
await shot(a, 'handout-kid');
await panel.getByLabel('쪽 번호').fill('2'); await tool(panel, '보내기').click();
check('자료', '모두 2쪽으로', await until(async () => (await Promise.all([a, b, d, late].map(async (p) => (await leaf(p)).page))).every((x) => x === '2')));
await tool(panel, '모둠 판 모아 보기').click();
check('자료', '모아 보기에 모둠별 자료와 보고 있는 쪽', await until(async () => (await grid.locator('.r-cell').first().innerText()).includes('암석 자료 · 1번 2쪽')));
await grid.locator('.r-cell').first().getByLabel('다음 쪽').click(); await sleep(500); await shot(panel, 'handout-grid');
await grid.locator('.r-cell').first().getByRole('button', { name: '발표' }).click();
check('자료', '발표하면 TV와 모두에게 그 모둠 자료와 필기', await until(async () => (await leaf(tv)).page === '3' && (await leaf(late)).page === '3' && (await inkPixels(late)) > 0 && (await inkPixels(tv)) > 0));
await tv.keyboard.press('ArrowLeft');
check('자료', '발표 중에는 선생님이 넘기는 쪽을 함께 봄', await until(async () => (await leaf(late)).page === '2' && (await leaf(a)).page === '2'));
await tv.locator('.r-spot').click();
check('자료', '발표가 끝나면 자기 자료로', await until(async () => (await late.locator('.slide.r-on h1').count()) === 0 && (await late.locator('.slide.r-on').getAttribute('data-page')) === '2' && (await late.locator('.slide.r-on img').getAttribute('src')).includes('a2.svg') && (await status(late)) === '3모둠 활동 중'));
await blocked([['다른 모둠 자료 필기 읽기', `handoutInk/${await get('session/handout')}/1/3`, undefined, tok6, 'GET'], ['다른 모둠 자료에 쓰기', `handoutInk/${await get('session/handout')}/1/3/strokes/x`, ink('6'), tok6], ['남의 쪽 번호 쓰기', `handoutAt/${await get('session/handout')}/3/7`, 1, tok6]]);
await tool(panel, '자료 거두기').click();
check('자료', '거두면 모두 차시로 돌아옴', await until(async () => (await Promise.all([a, b, d, late, tv].map(current))).every((x) => x === 's03')));

// ---------- 끝내기와 다시 쓰기 ----------
await tv.keyboard.press('ArrowRight'); await until(async () => (await current(a)) === 's04');
await cell(a, 's04-why').click(); await a.keyboard.type('마지막까지 쓴 글');
await tool(panel, '모둠 종료').click(); await tool(panel, '정말 끝낼까요?').click();
check('끝내기', '모두 자기 활동지로 돌아감', await until(async () => (await status(a)) === '선생님 따라보기 중' && (await inkPixels(a)) > 0));
check('끝내기', '끝낼 때 쓰던 글도 모둠 판에 저장됨', await until(async () => (await get(`${G}/1/blanks/s04-why`)) === '마지막까지 쓴 글') && !(await get('sheets/1-1-01/s04/1/blanks/s04-why')));
await panel.getByLabel('지난 편성 다시 쓰기').selectOption(set); await tool(panel, '모둠 활동 시작').click();
check('편성', '지난 편성을 다시 쓰면 그 판에 이어서', await until(async () => (await cell(b, 's04-why').inputValue()) === '마지막까지 쓴 글') && (await count('groupSets')) === 1);
await tv.locator('.r-team').click(); await tv.getByRole('button', { name: '모둠 활동을 끝낼까요?' }).click();
check('끝내기', '발표 화면에서도 끝낼 수 있음', await until(async () => !(await get('session/groupSet'))));
await endClass(tv);

// ---------- 수업 뒤 ----------
await a.locator('.r-login').waitFor(); await login(a, 1);
await a.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#s04`);
const pick = a.getByLabel('볼 판'); await pick.waitFor();
await pick.selectOption({ index: 1 });
check('다시 보기', '학생이 지난 모둠 판을 다시 봄(보기만)', await until(async () => (await cell(a, 's04-order').innerText()) === '심장, 하루, 지구' && (await inkPixels(a)) > 0 && !(await tool(a, '펜').isVisible()))); await shot(a, 'group-review');
await pick.selectOption({ index: 2 }); await tool(a, '다음 슬라이드').click(); await tool(a, '다음 슬라이드').click();
check('다시 보기', '받은 자료와 필기도 다시 봄', await until(async () => (await leaf(a)).page === '3' && (await inkPixels(a)) > 0));
await pick.selectOption({ index: 0 });
check('다시 보기', '내 활동지로 돌아옴', await until(async () => (await current(a)) === 's04' && (await cell(a, 's04-order').innerText()) === ''));
const past = await tc.newPage(); await past.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html?live=grid&class=6&past=1`);
await past.getByLabel('볼 활동').waitFor(); await past.getByLabel('볼 활동').selectOption({ label: (await past.getByLabel('볼 활동').locator('option').allInnerTexts()).find((x) => x.startsWith('모둠 판')) });
check('다시 보기', '교사는 수업 뒤에 모든 모둠 판을 봄', await until(async () => (await past.locator('.r-cell').count()) === 3 && (await past.locator('.r-cell').first().locator('[data-blank="s04-order"]').innerText()) === '심장, 하루, 지구')); await sleep(400); await shot(past, 'group-past');
await panel.getByRole('button', { name: '활동지 글', exact: true }).click(); await panel.locator('main:visible .t-classes').getByRole('button', { name: '6반' }).click();
const page = panel.locator('main:visible .t-card', { hasText: '(모둠 판' });
check('활동지 글', '모둠 판 글이 모둠원 모두의 기록으로 보임', await until(async () => { const x = await page.first().innerText(); return x.includes('심장, 하루, 지구') && /쓴 번호 4명\s+1, 2, 3, 4/.test(x) && x.includes('펜으로 씀'); }), (await page.first().innerText().catch(() => '')).split('\n').slice(0, 3).join(' '));
check('활동지 글', '나눠 준 자료에 쓴 것도 보임', await panel.locator('main:visible .t-card', { hasText: '나눠 준 자료' }).first().innerText().then((x) => x.includes('[암석 자료]'), () => false)); await shot(panel, 'group-works');
await finish();
