// 기록 지우기, 차시를 바꿀 때 묻기, 차시 선택 칸의 방탈출 통계, 휴대폰 학생 화면. 준비는 run.mjs와 같아요. 실행: node wipe.mjs
import { check, sleep, db, context, panel, startClass, endClass, join, current, draw, path, HERE, HOME, finish, mkdir } from './setup.mjs';
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const R = 'sci1/classes/3', get = async (p) => (await db(`${R}/${p}`)).data;
const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; /* 차시가 바뀌며 쪽이 새로 열리는 중일 수 있어요 */ await sleep(80); } return false; };
const nav = (name) => panel.getByRole('button', { name, exact: true }).click();
await db('shelf/sci1/1-1-esc', 'PUT', { name: '1-1 방탈출.html', size: 1, kind: 'escape', pages: 0, sheets: '[]', at: Date.now() });

// ---------- 휴대폰 ----------
const phone = await (await context({ hasTouch: true, isMobile: true, viewport: { width: 384, height: 780 }, deviceScaleFactor: 2 })).newPage();
await phone.goto(HOME); const field = phone.getByLabel('학번'); await field.waitFor();
const skin = await phone.locator('.r-login .r-field').evaluate((n) => { const s = getComputedStyle(n), a = n.getBoundingClientRect(), b = n.closest('.r-login').getBoundingClientRect(); return { bg: s.backgroundImage, border: s.borderTopWidth, inside: a.right <= b.right && a.left >= b.left }; });
check('휴대폰', '학번 칸에 색판 무늬가 없고 카드 안에 다 들어감', skin.bg === 'none' && skin.border === '0px' && skin.inside, JSON.stringify(skin));
await shot(phone, 'phone-login');
await panel.setViewportSize({ width: 1600, height: 900 });
const { tv, code } = await startClass(3);
const kid = await (await context()).newPage();
await Promise.all([join(phone, code, 1), join(kid, code, 2)]);
await shot(phone, 'phone-code');
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await until(async () => !(await phone.locator('.r-cover').count()));
const layer = await phone.evaluate(() => { const l = document.querySelector('.r-live'); return { shown: getComputedStyle(l).display, fast: l.getContext('2d').getContextAttributes().desynchronized, note: getComputedStyle(document.querySelector('.r-turnnote')).display, y: document.querySelector('.r-turnnote').getBoundingClientRect().top - document.querySelector('.r-stage').getBoundingClientRect().bottom }; });
check('휴대폰', '펜을 안 쓰면 슬라이드 위에 그림판이 없음', layer.shown === 'none' && layer.fast === false, JSON.stringify(layer));
check('휴대폰', '세우면 슬라이드 아래에 가로 안내', layer.note === 'block' && layer.y > 0 && layer.y < 60, `${Math.round(layer.y)}px 아래`);
await shot(phone, 'phone-tall');
await phone.setViewportSize({ width: 780, height: 384 }); await sleep(300);
check('휴대폰', '가로로 돌리면 안내가 사라짐', !(await phone.locator('.r-turnnote').isVisible()));
await shot(phone, 'phone-wide');

// ---------- 기록 만들기 ----------
await tv.getByRole('button', { name: '펜', exact: true }).click(); await draw(tv, [400, 250, 800, 260]);
check('준비', '선생님 필기 저장', await until(async () => Object.keys((await get('ink/1-1-01')) || {}).length === 1));
await tv.getByRole('button', { name: '펜', exact: true }).click();
await tv.getByRole('button', { name: '빈 판서 장 끼우기' }).click(); await until(async () => !!(await get('boards/1-1-01')));
const slide = (await get('pocket/1-1-01/slides')) && Object.keys(await get('pocket/1-1-01/slides'))[0];
await db(`${R}/sheets/1-1-01/${slide}/2/blanks`, 'PUT', { 'x-1': '학생이 쓴 글' });
await db(`${R}/sheets/1-1-01/${slide}/2/marks/strokes/m1`, 'PUT', { pts: '1,1', color: '#ff0000', width: 5 });
await db(`${R}/ink/1-1-01/s01/texts/k1`, 'PUT', { x: 1, y: 1, text: '학생 글상자', by: '2', size: 32, color: '#000000' });
await db(`${R}/handouts/hEmpty`, 'PUT', { lesson: '1-1-01', groupSet: 'm1', assign: { 1: 'test-a' }, made: 1 });
await db(`${R}/handouts/hOther`, 'PUT', { lesson: '1-1-02', groupSet: 'm2', assign: { 1: 'test-a' }, made: 1 });
await db(`${R}/groupSets/m1`, 'PUT', { method: 'free', count: 1, of: { 1: 1 }, lesson: '1-1-01', made: 1 });
await db(`${R}/groupSets/m2`, 'PUT', { method: 'free', count: 1, of: { 1: 1 }, lesson: '1-1-01', made: 1 });
await db(`${R}/ink/1-1-02/s02/teacher/z`, 'PUT', { pts: '1,1', color: '#ff0000', width: 5 });
await db('sci1/classes/5/ink/1-1-01/s01/teacher/z', 'PUT', { pts: '1,1', color: '#ff0000', width: 5 });
check('준비', '자료가 이 반에 열림', await until(async () => !!(await get('opened/1-1-01'))));

// ---------- 수업 중에는 그 차시를 못 지움 ----------
await nav('활동지 글'); await panel.getByRole('button', { name: '기록 지우기' }).click();
await panel.getByText('학생이 쓴 글이 있어요: 1명 (2번)').waitFor();
await shot(panel, 'wipe-card');
const ticks = await panel.locator('.t-wipe input').evaluateAll((l) => l.map((i) => i.checked).join());
check('기록', '학생 글만 체크가 풀려 있음', ticks === 'true,true,true,false', ticks);
const wipe = async () => { await panel.locator('.t-wipe').getByRole('button', { name: '지우기' }).click(); await panel.getByRole('button', { name: '정말 지울까요?' }).click(); };
await wipe(); await panel.getByText('지금 이 차시로 수업 중이에요').waitFor();
check('기록', '수업 중인 차시는 지우지 않고 알려 줌', !!(await get('ink/1-1-01')) && !!(await get('opened/1-1-01')));

// ---------- 차시를 바꾸면 물어봄 ----------
await panel.getByRole('button', { name: '수업', exact: true }).click();
const pick = panel.getByLabel('차시', { exact: true });
await pick.selectOption('1-1-02');
await panel.getByText(/방금 통합과학1 1-1-01.*지우고 다시 잠글까요/).waitFor(); await shot(panel, 'wipe-ask');
check('차시 바꾸기', '수업은 바로 바뀌고 조작판에서만 물어봄', await until(async () => (await get('session/lesson')) === '1-1-02') && !(await tv.getByText('다시 잠글까요').count()));
check('차시 바꾸기', '새 차시의 활동지도 학생 주머니에 들어감', await until(async () => !!(await get('pocket/1-1-02'))) && !(await panel.getByText('주머니에 넣지 못했어요').count()));
await panel.getByRole('button', { name: '남기기' }).click();
check('차시 바꾸기', "'남기기'를 누르면 그대로 남음", !(await panel.locator('.t-ask').isVisible()) && !!(await get('opened/1-1-01')) && !!(await get('ink/1-1-01')));
await until(async () => !!(await get('opened/1-1-02')));
await pick.selectOption('1-1-01'); await panel.getByText(/방금 통합과학1 1-1-02/).waitFor(); await pick.selectOption('1-1-02');
await panel.getByText(/방금 통합과학1 1-1-01/).waitFor();
await panel.getByRole('button', { name: '지우고 잠그기' }).click(); await panel.getByRole('button', { name: '정말 지울까요?' }).click();
check('차시 바꾸기', "'지우고 잠그기': 다시 잠기고 선생님 필기와 판서 장이 사라짐", await until(async () => !(await get('opened/1-1-01'))) && !(await get('boards/1-1-01')) && !(await get('progress/1-1-01')) && !(await get('pocket/1-1-01')));
const ink = JSON.stringify(await get('ink/1-1-01')), sheet = await get(`sheets/1-1-01/${slide}/2`);
check('차시 바꾸기', '학생이 쓴 글은 남고, 덧쓴 선생님 필기만 사라짐', ink.includes('학생 글상자') && !ink.includes('teacher') && sheet.blanks['x-1'] === '학생이 쓴 글' && !sheet.marks, ink.slice(0, 120));
check('차시 바꾸기', '학생이 안 쓴 배부 자료만 지우고 다른 차시 것은 남김', !(await get('handouts/hEmpty')) && !!(await get('handouts/hOther')) && !!(await get('groupSets/m1')));
check('차시 바꾸기', '다른 차시와 다른 반 필기는 그대로', !!(await get('ink/1-1-02/s02/teacher/z')) && !!(await db('sci1/classes/5/ink/1-1-01/s01/teacher/z')).data);
await pick.selectOption('1-1-01');
check('차시 바꾸기', '지운 차시를 다시 수업하면 또 열림', await until(async () => !!(await get('opened/1-1-01'))) && await until(async () => (await current(kid)) === 's01'));
await until(async () => !!(await get('pocket/1-1-01')));
await endClass(tv);

// ---------- 수업 뒤: 학생 글까지 지우기 ----------
await nav('활동지 글');
const lessons = panel.locator('.t-page select[aria-label="차시"]'); await lessons.waitFor();
const names = await lessons.locator('option').allInnerTexts();
check('차시 선택', '차시 차례대로, 방탈출도 같은 칸에 있음', /1-1-01/.test(names[0]) && /1-1-02/.test(names[1]) && names.some((x) => /★.*방탈출/.test(x)), names.join(' / '));
check('차시 선택', '처음에는 활동지가 있는 마지막 차시', /^1-1-0/.test(await lessons.inputValue()), await lessons.inputValue());
await lessons.selectOption('1-1-esc');
const link = panel.getByRole('link', { name: '오답 통계 보기' }); await link.waitFor(); await shot(panel, 'stats-pick');
check('차시 선택', '방탈출을 고르면 오답 통계 단추만', (await link.getAttribute('href')).includes('1-1-esc.html?live=grid&class=3&past=1') && !(await panel.getByRole('button', { name: '복사' }).count()) && !(await panel.getByRole('link', { name: /펜 필기/ }).count()));
await lessons.selectOption('1-1-01'); await panel.getByRole('button', { name: '기록 지우기' }).click();
await panel.getByText('학생이 쓴 글이 있어요: 1명 (2번)').waitFor();
await panel.getByLabel(/학생이 쓴 글과/).check(); await wipe();
await panel.getByText('기록을 지웠어요').waitFor();
const left = await Promise.all(['sheets/1-1-01', 'ink/1-1-01', 'pocket/1-1-01', 'opened/1-1-01', 'session/slide', 'groupSets/m1'].map(get));
check('기록', '학생 글까지 고르면 그 차시는 처음처럼 됨', left.every((x) => x === null), JSON.stringify(left).slice(0, 160));
check('기록', '다른 차시가 쓰는 모둠 편성은 남김', !!(await get('groupSets/m2')) && !!(await get('handouts/hOther')));

// ---------- 방탈출 뒤에 고르는 차시 ----------
await db('shelf/sci1/1-2-01', 'PUT', { name: '1-2-01.html', size: 1, kind: 'lesson', pages: 1, sheets: '[]', at: Date.now() });
await db('sci1/classes/6/session', 'PUT', { live: false, mode: 'escape', lesson: '1-1-esc', at: Date.now() - 36e5, ended: Date.now() });
await panel.getByRole('button', { name: '수업', exact: true }).click(); await panel.getByRole('button', { name: '6반', exact: true }).click();
const chosen = (id) => until(async () => (await pick.inputValue()) === id), said = () => panel.locator('.t-last').innerText();
await panel.getByText(/지난 수업: ★/).waitFor(); await sleep(400);
check('다음 차시', '방탈출 대기 화면만 띄우고 끝냈으면 방탈출 그대로', await chosen('1-1-esc') && !/다음 차시/.test(await said()), await said());
await db('sci1/classes/6/opened/1-1-esc', 'PUT', Date.now());
check('다음 차시', '방탈출을 학생에게 보여 줬으면 다음 차시', await chosen('1-2-01') && /다음 차시를 골라 뒀어요/.test(await said()), await said());
await pick.selectOption('1-1-esc'); await db('sci1/classes/6/opened/1-1-01', 'PUT', Date.now()); await sleep(500);
check('다음 차시', '선생님이 직접 고른 차시는 바꾸지 않음', (await pick.inputValue()) === '1-1-esc');
await finish();
