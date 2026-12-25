// 우리 반 명단 시험: 기본 20명, 시트에서 붙여 넣기, 전출 번호 빼기·다시 넣기, 명단에 맞춘 모둠. 준비는 run.mjs와 같아요. 실행: node roster.mjs
import { check, sleep, db, context, panel, startClass, endClass, join, path, HERE, HOME, finish, mkdir } from './setup.mjs';
process.env.LESSON = path.join(HERE, 'lesson-sheet.html');
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(50); } return false; };
const go = (name) => panel.getByRole('navigation', { name: '조작판 화면' }).getByRole('button', { name, exact: true }).click();
const roll = async () => (await db('sci1/roster/8')).data;
const seat = (n) => panel.locator('.t-page .t-seat', { hasText: new RegExp(`^${n}(?!\\d)`) }).first();
await panel.setViewportSize({ width: 1400, height: 1000 });

await panel.getByRole('button', { name: '8반', exact: true }).click(); await panel.getByRole('button', { name: '명단 고치기' }).click();
check('명단', '처음에는 20명', await until(async () => (await panel.locator('.t-page .t-seat').count()) === 20 && (await panel.locator('.t-page h2').first().innerText()).startsWith('8반 20명')));

// 시트에서 복사한 모양: 탭, 머리글, 빈 줄, 학번. 7번과 12번이 없어요.
const names = Array.from({ length: 19 }, (_, i) => i + 1).filter((n) => n !== 7 && n !== 12);
await panel.getByLabel('이름 명단').fill(`번호\t이름\r\n${names.map((n) => `${n === 3 ? '1803' : n}\t비밀이름${n}`).join('\n')}\n`);
check('명단', '붙여 넣은 명단을 읽음', await until(() => panel.getByText('17명을 읽었어요. 번호가 없거나 겹친 1줄은 뺐어요.').isVisible()));
check('명단', '단추를 누르기 전에는 번호도 안 바뀜', (await roll()) === null);
await panel.getByRole('button', { name: '이 명단대로 번호 맞추기' }).click();
check('명단', '없는 번호는 빠진 번호가 됨', await until(async () => { const r = await roll(); return r.count === 19 && JSON.stringify(Object.entries(r.out).filter(([, v]) => v).map(([n]) => n)) === '["7","12"]'; }), JSON.stringify(await roll()));
check('명단', '칸에 이름과 빠짐 표시', await until(async () => (await seat(3).innerText()).includes('비밀이름3') && (await seat(7).innerText()).includes('빠짐')));
await panel.screenshot({ path: path.join(HERE, 'shots/roster.png'), fullPage: true });
check('개인정보', '이름은 데이터베이스 어디에도 없음', !JSON.stringify((await db('')).data).includes('비밀이름'));

// ---------- 모둠 ----------
await go('수업');
const { tv, code } = await startClass(8);
check('대기', 'TV 번호판에도 빠진 번호가 없음', await until(async () => (await tv.locator('.r-present span').count()) === 17 && !(await tv.locator('.r-present span').allInnerTexts()).includes('7')));
check('개인정보', 'TV 화면에는 이름이 없음', !(await tv.locator('body').innerText()).includes('비밀이름'));
const five = await (await context({ hasTouch: true })).newPage(); await join(five, code, 5);
check('개인정보', '학생 화면에는 이름이 없음', !(await five.locator('body').innerText()).includes('비밀이름'));
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await panel.locator('.t-tab', { hasText: '모둠' }).click();
const chips = async () => (await panel.locator('.t-chip').allInnerTexts()).map((t) => Number.parseInt(t, 10)).sort((a, b) => a - b);
check('모둠', '명단에 있는 17명만 나뉨', await until(async () => JSON.stringify(await chips()) === JSON.stringify(names)));
await panel.bringToFront(); // 뒤에 있는 창은 크롬이 화면을 1초에 한 번만 그려요
const tap = await panel.evaluate(async () => { const b = [...document.querySelectorAll('.t-box button')].find((x) => x.textContent === '+'), t = performance.now(); b.click(); const js = performance.now() - t; await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); return [Math.round(js), Math.round(performance.now() - t)]; });
check('모둠', '모둠 수 단추가 바로 바뀜', tap[1] < 200, `계산 ${tap[0]}ms, 화면까지 ${tap[1]}ms`);
for (let i = 0; i < 20; i++) await panel.getByRole('button', { name: '+', exact: true }).click();
check('모둠', '모둠 수는 명단 인원까지만', (await panel.locator('.t-count').innerText()) === '17모둠');
await go('명단·암호'); await seat(9).click(); await panel.getByRole('button', { name: '명단에서 빼기(전출)' }).click();
check('전출', '한 번 더 물어봄', !(await roll()).out[9]);
await panel.getByRole('button', { name: '정말 뺄까요?' }).click(); await until(async () => (await roll()).out[9] === true);
await go('수업');
check('전출', '짜 두던 모둠도 16명으로 다시 맞춰짐', await until(async () => (await panel.locator('.t-count').innerText()) === '16모둠' && !(await chips()).includes(9) && (await chips()).length === 16));
for (let i = 0; i < 12; i++) await panel.getByRole('button', { name: '−', exact: true }).click();
await panel.getByRole('button', { name: '모둠 활동 시작' }).click();
check('모둠', '시작한 편성에 빠진 번호가 없음', await until(async () => { const [s] = Object.values((await db('sci1/classes/8/groupSets')).data); const n = Object.entries(s.of).filter(([, g]) => g).map(([k]) => k); return s.count === 4 && n.length === 16 && !n.includes('9') && !n.includes('7'); }));

// ---------- 빠진 번호의 로그인 ----------
await go('명단·암호');
const pin = async (n) => {
  const p = await (await context({ hasTouch: true })).newPage(); await p.goto(HOME);
  await p.getByLabel('학번').fill(`18${String(n).padStart(2, '0')}`); await p.getByRole('button', { name: '다음' }).click();
  await p.getByLabel('수업 코드').fill(code); await p.getByLabel('새 암호').fill('5937'); await p.getByLabel('한 번 더').fill('5937'); await p.getByRole('button', { name: '암호 정하기' }).click(); return p;
};
const nine = await pin(9);
check('전출', '빠진 번호는 암호를 정할 수 없음', await until(() => nine.getByText('우리 반에 없는 번호').isVisible()));
await seat(9).click(); await panel.getByRole('button', { name: '다시 넣기' }).click(); await until(async () => !(await roll()).out[9]);
const back = await pin(9);
check('전출', '다시 넣으면 들어올 수 있음', await until(async () => (await back.locator('.r-chip').innerText()).startsWith('8반 9번')));
await seat(5).click(); await panel.getByRole('button', { name: '명단에서 빼기(전출)' }).click(); await panel.getByRole('button', { name: '정말 뺄까요?' }).click(); await until(async () => (await roll()).out[5] === true);
await go('수업'); await endClass(tv); await go('명단·암호'); await five.locator('.r-login').waitFor();
await five.getByLabel('학번').fill('1805'); await five.getByRole('button', { name: '다음' }).click();
await five.getByLabel('암호', { exact: true }).fill('5937'); await five.getByRole('button', { name: '로그인', exact: true }).click();
check('전출', '암호가 있던 학생도 빠지면 로그인할 수 없음', await until(() => five.getByText('번 틀렸어요').isVisible()) && !(await five.locator('.r-tabs').count()));
await panel.getByLabel('마지막 번호').selectOption('22');
check('명단', '전입생이 오면 마지막 번호를 늘림', await until(async () => (await roll()).count === 22 && (await panel.locator('.t-page .t-seat').count()) === 22));
await panel.getByLabel('이름 명단').fill('');
check('개인정보', '칸을 비우면 이 컴퓨터에서도 이름이 지워짐', !(await panel.evaluate(() => JSON.stringify({ ...localStorage }))).includes('비밀이름'));
await finish();
