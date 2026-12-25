// 선생님이 활동지에 쓰기: TV와 조작판의 글칸, 손글씨, 학생의 '선생님 답 보기', 반마다 따로, '열어 보기' 연습. 준비는 run.mjs와 같아요. 실행: node answers.mjs
import { check, sleep, db, context, current, inkPixels, panel, tc, startClass, endClass, login, join, draw, path, HERE, SITE, finish, mkdir } from './setup.mjs';
process.env.LESSON = path.join(HERE, 'lesson-sheet.html');
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const until = async (fn, ms = 7000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(60); } return false; };
const R = 'sci1/classes/3', A = `${R}/extras/answers/1-1-01`, get = async (p) => (await db(p)).data;
const cell = (p, id) => p.locator(`.r-stage [data-blank="${id}"]`), tool = (p, name) => p.getByRole('button', { name, exact: true });
const locked = async (p, id) => (await cell(p, id).getAttribute('contenteditable')) === 'false';

const { tv, code } = await startClass(3);
const kid = await (await context({ hasTouch: true })).newPage(); await join(kid, code, 1);
await tool(tv, '수업 화면 보기').click();
await db(`${R}/session/slide`, 'PUT', 's04'); await until(async () => (await current(kid)) === 's04' && (await current(tv)) === 's04');
await until(async () => !(await locked(kid, 's04-order')) && !(await locked(tv, 's04-order')));
await cell(kid, 's04-order').click(); await kid.keyboard.type('내 답'); await until(async () => !!(await get(`${R}/sheets/1-1-01/s04/1/blanks`)));
check('학생', '선생님이 쓰기 전에는 단추가 없음', !(await tool(kid, '선생님 답 보기').isVisible()));

// ---------- TV ----------
await cell(tv, 's04-order').click(); await tv.keyboard.type('심장, 하루'); await tv.keyboard.press('ArrowLeft');
await cell(tv, 's04-why').fill('10만 배'); await cell(tv, 's04-done').check();
check('TV', '글칸, 여러 줄 칸, 체크 칸이 저장됨', await until(async () => { const b = await get(`${A}/s04/blanks`); return b?.['s04-order'] === '심장, 하루' && b['s04-why'] === '10만 배' && b['s04-done'] === '1'; }), JSON.stringify(await get(`${A}/s04/blanks`)));
await cell(tv, 's04-order').click(); await tv.mouse.click(1150, 700); await sleep(500);
check('TV', '쓰다가 칸 밖을 눌러도 장이 안 넘어감', (await current(tv)) === 's04');
const box = await cell(tv, 's04-order').boundingBox();
await tool(tv, '펜').click(); await draw(tv, [box.x + 300, box.y + 20, box.x + 500, box.y + 24]);
check('TV', '글칸 위에 손글씨', await until(async () => Object.keys((await get(`${R}/ink/1-1-01/s04/teacher`)) || {}).length === 1) && (await inkPixels(tv)) > 0);
check('학생', '선생님 손글씨는 바로 보임', await until(async () => (await inkPixels(kid)) > 0));
await tool(tv, '펜').click(); await shot(tv, 'answer-tv');
const mini = panel.frames().find((f) => /panel=1/.test(f.url()));
check('조작판', '조작판 화면에도 같은 답', await until(async () => (await cell(mini, 's04-order').innerText()) === '심장, 하루'));

// ---------- 학생 ----------
check('학생', '내 글은 그대로', (await cell(kid, 's04-order').innerText()) === '내 답' && !(await cell(kid, 's04-done').isChecked()));
await tool(kid, '선생님 답 보기').click();
check('학생', '누르면 선생님 답이 보이고, 그동안은 못 고침', await until(async () => (await cell(kid, 's04-order').innerText()) === '심장, 하루' && (await cell(kid, 's04-why').inputValue()) === '10만 배' && await cell(kid, 's04-done').isChecked()) && await locked(kid, 's04-order') && await cell(kid, 's04-why').isDisabled());
await shot(kid, 'answer-kid');
await cell(tv, 's04-why').fill('10만 배쯤');
check('학생', '보는 동안 고치면 바로 바뀜', await until(async () => (await cell(kid, 's04-why').inputValue()) === '10만 배쯤'));
await tool(kid, '내 글로 돌아가기').click();
check('학생', '돌아오면 내 글이 그대로이고 이어 쓸 수 있음', await until(async () => (await cell(kid, 's04-order').innerText()) === '내 답' && (await cell(kid, 's04-why').inputValue()) === '' && !(await cell(kid, 's04-done').isChecked()) && !(await locked(kid, 's04-order'))));
await cell(kid, 's04-order').click(); await kid.keyboard.press('End'); await kid.keyboard.type(' 더');
check('학생', '선생님 답은 내 활동지에 섞여 저장되지 않음', await until(async () => JSON.stringify(await get(`${R}/sheets/1-1-01/s04/1/blanks`)) === '{"s04-order":"내 답 더"}'), JSON.stringify(await get(`${R}/sheets/1-1-01/s04/1/blanks`)));
// 글칸 바로 위에 펜으로 쓰기
const spot = await cell(kid, 's04-order').boundingBox();
await tool(kid, '펜').click(); await draw(kid, [spot.x + 200, spot.y + 15, spot.x + 420, spot.y + 20]);
check('학생', '글칸 위에 손글씨가 써지고 저장됨', await until(async () => Object.keys((await get(`${R}/sheets/1-1-01/s04/1/strokes`)) || {}).length === 1));
await tool(kid, '펜').click();

// ---------- 발표 중 ----------
await db(`${R}/session/spotlight`, 'PUT', '1');
check('발표', 'TV에는 그 학생 글이 보이고 글칸은 잠김, 선생님 답은 그대로 남음', await until(async () => (await cell(tv, 's04-order').innerText()) === '내 답 더' && await locked(tv, 's04-order')) && (await get(`${A}/s04/blanks/s04-order`)) === '심장, 하루');
await db(`${R}/session/spotlight`, 'PUT', null);
check('발표', '끝나면 선생님 답과 손글씨가 돌아옴', await until(async () => (await cell(tv, 's04-order').innerText()) === '심장, 하루' && !(await locked(tv, 's04-order'))) && (await inkPixels(tv)) > 0);

// ---------- 규칙 ----------
const tok = await kid.evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); return (await connect('student')).au.currentUser.getIdToken(); });
check('규칙', '학생은 선생님 답을 고칠 수 없고, 다른 반 답은 못 봄', (await db(`${A}/s04/blanks/s04-order`, 'PUT', 'x', tok)).status === 401 && (await db('sci1/classes/4/extras/answers/1-1-01', 'GET', undefined, tok)).status === 401);
await endClass(tv);

// ---------- 수업 뒤와 다른 반 ----------
await kid.locator('.r-login').waitFor(); await login(kid, 1);
await kid.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#s04`);
await until(async () => (await cell(kid, 's04-order').innerText()) === '내 답 더');
await tool(kid, '선생님 답 보기').click();
check('수업 뒤', '집에서도 선생님 답을 볼 수 있음', await until(async () => (await cell(kid, 's04-order').innerText()) === '심장, 하루'));
const next = await startClass(4);
await tool(next.tv, '수업 화면 보기').click(); await db('sci1/classes/4/session/slide', 'PUT', 's04'); await until(async () => !(await locked(next.tv, 's04-order')));
check('다른 반', '다른 반 TV에서는 빈칸으로 시작', (await cell(next.tv, 's04-order').innerText()).trim() === '');
await endClass(next.tv);

// ---------- 열어 보기(연습) ----------
const before = JSON.stringify(await get('sci1'));
const look = await tc.newPage(); await look.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#s04`); await tool(look, '펜').waitFor();
await cell(look, 's04-order').click(); await look.keyboard.type('연습'); await cell(look, 's05-sum').waitFor({ state: 'attached' }); await cell(look, 's04-done').check();
await tool(look, '펜').click(); await draw(look, [300, 500, 700, 520]);
const inked = await inkPixels(look);
await tool(look, '글상자').click(); await look.mouse.click(800, 300); await look.keyboard.type('연습 글상자'); await tool(look, '글상자').click();
check('열어 보기', '글칸, 체크, 펜, 글상자를 모두 쓸 수 있음', (await cell(look, 's04-order').innerText()) === '연습' && inked > 0 && (await look.locator('.r-note').allInnerTexts()).includes('연습 글상자'));
await tool(look, '되돌리기').click(); await tool(look, '되돌리기').click();
check('열어 보기', '되돌리기가 됨', !(await look.locator('.r-note').count()) && (await inkPixels(look)) === 0);
await shot(look, 'answer-try'); await sleep(1500);
check('열어 보기', '아무것도 저장하지 않음', JSON.stringify(await get('sci1')) === before);

// ---------- 기록 지우기 ----------
await panel.getByRole('button', { name: '3반', exact: true }).click(); await panel.getByRole('button', { name: '활동지 글', exact: true }).click();
await panel.getByRole('button', { name: '3반', exact: true }).click(); await panel.getByRole('button', { name: '기록 지우기' }).click();
await panel.locator('.t-wipe').getByRole('button', { name: '지우기' }).click(); await panel.getByRole('button', { name: '정말 지울까요?' }).click(); await panel.getByText('기록을 지웠어요').waitFor();
check('기록 지우기', '선생님 답은 지워지고 학생 글은 남음', !(await get(A)) && (await get(`${R}/sheets/1-1-01/s04/1/blanks/s04-order`)) === '내 답 더');
await finish();
