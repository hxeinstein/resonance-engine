// 즉석 자료 카드(유튜브·웹앱·다른 차시·배부 자료), 영상 장, 타이머·초시계·집중벨, QR, 이름표 시험. 준비는 run.mjs와 같아요. 실행: node extras.mjs
import { check, sleep, db, context, current, inkPixels, panel, tc, startClass, endClass, login, join, draw, path, HERE, SITE, finish, mkdir } from './setup.mjs';
import { readFile, writeFile } from 'node:fs/promises';
// 작은 차시의 두 번째 장을 유튜브 영상 장으로 바꿔서 써요.
const lesson = path.join(HERE, `.video-${process.pid}.html`);
const source = await readFile(path.join(HERE, 'lesson-small.html'), 'utf8');
await writeFile(lesson, source.replace(/<section([^>]*)data-type="normal"([^>]*)data-id="s02"/, '<section$1data-type="video" data-youtube="https://youtu.be/M7lc1UVf-VE"$2data-id="s02"'));
process.env.LESSON = lesson;
process.on('exit', () => { try { process.getBuiltinModule('fs').unlinkSync(lesson); } catch { /* 이미 없음 */ } });
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const R = 'sci1/classes/4';
const get = async (p) => (await db(`${R}/${p}`)).data;
const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(50); } return false; };
const tool = (p, name) => p.getByRole('button', { name, exact: true });
// 바깥 사이트는 시험용 답으로 대신해요.
const fake = async (c) => {
  await c.route(/^https:\/\/www\.youtube(-nocookie)?\.com\//, (r) => r.fulfill({ contentType: 'text/html', body: '<title>영상</title><body style="background:#222;color:#fff">영상' }));
  await c.route('https://app.example.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<title>웹앱</title><button onclick="this.textContent=\'눌림\'">누르기</button>' }));
};
await fake(tc);
await panel.setViewportSize({ width: 1500, height: 1000 });
const { tv, code } = await startClass(4);
const kids = await Promise.all([1, 2].map(async (n) => { const c = await context({ hasTouch: true }); await fake(c); const p = await c.newPage(); await join(p, code, n); return p; }));
const [a, b] = kids;

check('QR', 'TV 대기 화면에 수업 코드가 든 QR이 보임', await until(() => tv.locator('.r-qr svg path').last().evaluate((n) => n.getBBox().width > 20)));
const { qrSvg } = await import('../qr.js'), same = await tv.locator('.r-qr svg path').last().getAttribute('d').catch(() => ''); check('QR', 'QR 주소에 지금 코드가 들어 있음', !!same && qrSvg(`https://hxeinstein.github.io/resonance-sci1/#c${code}`).includes(same)); await shot(tv, 'wait-qr');
check('QR', '학생 화면에는 QR이 없음', (await a.locator('.r-qr').count()) === 0);
await tv.getByRole('button', { name: '수업 화면 보기' }).click(); await until(async () => (await current(a)) === 's01' && (await a.locator('.r-cover').count()) === 0);

// ---------- 영상 장 ----------
await tv.keyboard.press('ArrowRight');
for (let i = 0; i < 8 && (await current(tv)) !== 's02'; i++) { await sleep(200); if ((await current(tv)) !== 's02') await tv.keyboard.press('ArrowRight'); }
const muted = async (box) => { const all = await a.locator(`${box} iframe`).evaluateAll((l) => l.map((f) => f.src)); return all.length === 1 && all[0].includes('mute=1'); };
check('영상', '함께보기 중에는 TV에서 재생되고 학생 화면은 소리 없는 영상', await until(async () => (await tv.locator('.r-tube iframe').count()) === 1 && await muted('.r-tube')));
check('영상', '조작판 안 작은 화면에서는 재생하지 않음', (await panel.frameLocator('.t-screen > iframe').locator('.r-tube iframe').count()) === 0);
await db(`${R}/session/together`, 'PUT', false);
check('영상', '함께보기를 끄면 학생이 각자 재생', await until(async () => (await a.locator('.r-tube iframe').count()) === 1));
await db(`${R}/session/together`, 'DELETE');
check('영상', '다시 켜면 학생 영상은 닫히고 소리 없는 영상으로 바뀜', await until(() => muted('.r-tube')));
await tv.keyboard.press('ArrowRight');
check('영상', '다른 장으로 가면 TV 영상도 닫힘', await until(async () => (await current(tv)) === 's03' && (await tv.locator('.r-tube iframe').count()) === 0));

// ---------- 자료 더하기 ----------
await panel.locator('.t-tab', { hasText: '자료' }).click();
const box = panel.locator('.t-box:visible'), url = panel.getByLabel('주소', { exact: true }), add = async (u, t = '') => { await url.fill(u); await panel.getByLabel('자료 이름').fill(t); await box.getByRole('button', { name: '더하기' }).click(); };
const item = (t) => box.locator('.t-item', { hasText: t });
await add('http://app.example.com/x'); await until(async () => (await panel.locator('.r-msg').innerText()).includes('https'));
check('자료', 'https가 아닌 주소는 넣지 않음', !(await get('extras')));
await url.fill('javascript:alert(1)'); await url.evaluate((n) => n.form.requestSubmit()); await sleep(300);
check('자료', '이상한 주소도 넣지 않음', !(await get('extras')));
await add('app.example.com/sim', '물질 실험'); await item('물질 실험').waitFor();
await add('https://www.youtube.com/watch?v=M7lc1UVf-VE', '별 영상'); await item('별 영상').waitFor();
await panel.getByLabel('차시나 배부 자료 더하기').selectOption({ label: '배부 자료: 암석 자료' }); await item('암석 자료').waitFor();
await panel.getByLabel('차시나 배부 자료 더하기').selectOption({ label: '차시: 통합과학1 기본량과 단위' }); await item('기본량과 단위').waitFor();
await item('물질 실험').getByRole('button', { name: '띄우기', exact: true }).click();
const app = (p) => p.frameLocator('.r-window iframe').locator('button');
check('카드', '웹앱이 TV와 학생 화면에 함께 뜸', await until(async () => (await Promise.all([tv, a, b].map((p) => app(p).innerText()))).every((t) => t === '누르기')));
await app(a).click();
check('카드', '학생이 자기 화면에서 만질 수 있음', (await app(a).innerText()) === '눌림' && (await app(b).innerText()) === '누르기');
const place = (p) => p.locator('.r-window').evaluate((n) => [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight].join());
const p0 = await place(a), head = await tv.locator('.r-head strong').boundingBox(), grip = async () => tv.locator('.r-grip').boundingBox();
await tv.mouse.move(head.x + 5, head.y + 8); await tv.mouse.down(); await tv.mouse.move(head.x + 105, head.y + 58, { steps: 6 }); await tv.mouse.up();
const g = await grip(); await tv.mouse.move(g.x + 8, g.y + 8); await tv.mouse.down(); await tv.mouse.move(g.x - 190, g.y - 90, { steps: 6 }); await tv.mouse.up();
check('카드', '선생님이 옮기고 크기를 바꾸면 학생도 같은 자리', await until(async () => (await place(a)) !== p0 && (await place(a)) === (await place(tv))), await place(tv));
check('카드', '옮겨도 하던 것이 그대로', (await app(a).innerText()) === '눌림'); await shot(tv, 'card-tv'); await shot(a, 'card-kid');
await item('물질 실험').getByRole('button', { name: '새 창 단추로 바꾸기' }).click();
check('카드', '안 열리는 사이트는 새 창 단추로', await until(async () => { const l = a.locator('.r-window a.r-btn'); return (await l.getAttribute('href')) === 'https://app.example.com/sim' && (await l.getAttribute('rel')).includes('noopener'); }));
await item('별 영상').getByRole('button', { name: '띄우기', exact: true }).click();
check('카드', '유튜브 카드도 소리는 TV에서만', await until(async () => (await tv.locator('.r-window iframe').count()) === 1 && await muted('.r-window'))); await shot(a, 'card-tube');
await item('암석 자료').getByRole('button', { name: '띄우기', exact: true }).click();
check('카드', '배부 자료 카드는 각자 쪽을 넘김', await until(async () => (await a.locator('.r-window img').getAttribute('src')).includes('a1.svg')));
await a.locator('.r-window').getByLabel('다음 쪽').click();
check('카드', '한 학생이 넘겨도 다른 화면은 그대로', (await a.locator('.r-window img').getAttribute('src')).includes('a2.svg') && (await b.locator('.r-window img').getAttribute('src')).includes('a1.svg')); await shot(a, 'card-paper');
await item('기본량과 단위').getByRole('button', { name: '띄우기', exact: true }).click();
check('카드', '다른 차시도 카드로 열림(로그인을 다시 묻지 않음)', await until(async () => (await a.frameLocator('.r-window iframe').locator('.slide.r-on').count()) === 1 && (await tv.frameLocator('.r-window iframe').locator('.slide.r-on').count()) === 1, 9000)); await shot(a, 'card-lesson');
await tv.getByLabel('자료 닫기').click();
check('카드', '닫으면 모두 닫힘', await until(async () => (await Promise.all([tv, a, b].map((p) => p.locator('.r-window').count()))).every((n) => n === 0) && !(await get('session/card'))));
await item('기본량과 단위').getByRole('button', { name: '빼기' }).click();
check('자료', '목록에서 뺌', await until(async () => Object.keys(await get('extras/1-1-01')).length === 3)); await shot(panel, 'extras-panel');

// ---------- 수업 도구 ----------
await panel.locator('.t-tab', { hasText: '수업 도구' }).click();
const clock = (p) => p.locator('.r-timer').innerText();
const secs = async (p) => { const [m, s] = (await clock(p)).match(/(\d+):(\d+)/).slice(1).map(Number); return m * 60 + s; };
await tool(panel, '3분').click();
check('타이머', 'TV와 학생에게 같은 시간이 보임', await until(async () => (await clock(tv)).startsWith('남은 시간 ') && Math.abs((await secs(tv)) - (await secs(a))) <= 1 && (await secs(a)) >= 170)); await shot(tv, 'timer-tv');
await tool(panel, '멈춤').click(); await sleep(500); const held = await secs(a); await sleep(1600);
check('타이머', '멈추면 시간이 그대로', (await secs(a)) === held); await tool(panel, '이어서').click();
check('타이머', '이어서 흘러감', await until(async () => (await secs(a)) < held));
await db(`${R}/session/clock`, 'PUT', { kind: 'timer', end: Date.now() + 1500 });
check('타이머', '끝나면 0:00과 끝난 표시', await until(async () => (await clock(tv)).endsWith('0:00') && (await tv.locator('.r-timer.r-done').count()) === 1));
await tool(panel, '초시계 시작').click();
check('초시계', '올라감', await until(async () => (await clock(a)).startsWith('초시계') && (await secs(a)) >= 2)); await tool(panel, '끄기').click();
check('수업 도구', '끄면 사라짐', await until(async () => !(await a.locator('.r-timer').isVisible()) && !(await tv.locator('.r-timer').isVisible())));
await tool(panel, '집중벨').click();
check('집중벨', "학생 화면만 '선생님을 보세요'로 덮임", await until(async () => (await a.locator('.r-bell').innerText()) === '선생님을 보세요') && (await tv.locator('.r-bell').count()) === 0); await shot(a, 'bell');
await tool(panel, '집중벨 끄기').click();
check('집중벨', '끄면 하던 화면으로', await until(async () => (await a.locator('.r-bell').count()) === 0)); await shot(panel, 'tools-panel');

// ---------- 이름표 ----------
const goTo = (name) => panel.getByRole('navigation', { name: '조작판 화면' }).getByRole('button', { name, exact: true }).click();
await goTo('명단·암호'); await panel.getByLabel('이름 명단').fill('1 가나다\n2. 라마바'); await goTo('수업'); await panel.locator('.t-fold').click();
check('이름표', '학생 칸에 이름이 보임', (await panel.locator('.t-seat').nth(1).innerText()).includes('라마바'));
check('이름표', '인터넷에는 저장하지 않음', !JSON.stringify((await db('')).data).includes('라마바'));

// ---------- 규칙과 수업 뒤 ----------
const tok = await a.evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); return (await connect('student')).au.currentUser.getIdToken(); });
for (const [name, p, body] of [['학생이 자료 더하기', 'extras/1-1-01/x', { kind: 'web', url: 'https://bad.example.com', title: 'x', at: 1 }], ['학생이 카드 띄우기', 'session/card', 'x'], ['학생이 집중벨', 'session/bell', 1], ['학생이 타이머', 'session/clock', { kind: 'timer', end: 1 }]]) { const r = (await db(`${R}/${p}`, 'PUT', body, tok)).status; check('규칙', `막힘: ${name}`, r === 401, `응답 ${r}`); }
await endClass(tv);
await a.locator('.r-login').waitFor(); await login(a, 1); await a.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#s02`);
check('집에서', '영상 장은 학생 화면에서 바로 재생', await until(async () => (await a.locator('.r-tube iframe').count()) === 1));
const pick = a.getByLabel('수업에서 본 자료'); await pick.waitFor(); await pick.selectOption({ label: '별 영상' });
check('집에서', '수업에서 본 자료를 다시 열 수 있음', await until(async () => (await a.locator('.r-window iframe').getAttribute('src')).includes('M7lc1UVf-VE')));
await finish();
