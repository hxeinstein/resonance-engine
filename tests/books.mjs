// 한 사이트의 두 과목(통합과학1·2): 탭, 파일 이름이 같아도 덮어쓰지 않기, 차시 목록의 과목 이름, 과목별 주머니. 실행: node books.mjs
// 자료는 여기서 만든 가짜예요. 진짜 자료는 쓰지 않아요.
process.env.SHELL_PAGES = '1';
import { mkdir } from 'node:fs/promises';
const { path, SITE, HOME, check, sleep, db, context, tc, panel, startClass, endClass, login, join, finish } = await import('./setup.mjs');
const SHOTS = process.env.SHOTS; if (SHOTS) await mkdir(SHOTS, { recursive: true });
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); };
const until = async (fn, ms = 10000) => { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch { /* 아직 */ } await sleep(120); } return v; };
const S = 'sci1/classes/2', get = async (p) => (await db(p)).data;
const nav = (name) => panel.getByRole('button', { name, exact: true }).click();
const page = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title></head><body>${body}</body></html>`;
const lesson = (title, word) => page(title, `<section class="slide" data-type="normal" data-id="s01"><h1>${word}</h1></section><section class="slide" data-type="sheet" data-id="s02" data-after="true"><h1>${word} 활동지</h1><p>생각을 써 보세요.</p><div class="blank" contenteditable="true" data-blank="s02-a" style="height:90px;font-size:40px"></div></section>`);
const file = (name, html) => ({ name, mimeType: 'text/html', buffer: Buffer.from(html) });
const ONE = lesson('1-1-01 시간과 공간', '시간과 공간'), TWO = lesson('통합과학2 1-1-01 지질 시대의 환경과 생물 변화', '지질 시대');
const GAME = page('방탈출', '<script>window._escape = {};</script>');
const send = async (tab, files) => {
  await panel.getByRole('tab', { name: tab }).click();
  await panel.locator('.t-page .r-msg').evaluate((n) => { n.textContent = ''; });
  await panel.locator('input[type=file][multiple]').setInputFiles(files);
  return until(async () => { const t = await panel.locator('.t-page .r-msg').innerText(); return t && !/올리는 중/.test(t) && t; });
};

// ---------- 조작판: 자료 ----------
await nav('자료');
check('자료', '과목마다 탭이 있음', (await panel.locator('.t-page [role=tab]').allInnerTexts()).join() === '통합과학1,통합과학2');
let said = await send('통합과학1', [file('1-1-01.html', ONE)]);
check('자료', '통합과학1 탭에 올림', said === '올렸어요: 통합과학1 시간과 공간', said);
said = await send('통합과학2', [file('1-1-01.html', TWO), file('1-1-02.html', lesson('1-1-02 생물의 진화', '생물의 진화')), file('1-1 중단원 마무리.html', GAME)]);
check('자료', '이름이 같은 파일이 통합과학2 차시로 올라감', Object.keys(await get('shelf/sci1')).join() === '1-1-01,s2-1-1-01,s2-1-1-02,s2-1-1-esc', said);
check('자료', '통합과학1 자료는 그대로', (await get('materials/sci1/1-1-01')) === ONE && (await get('materials/sci1/s2-1-1-01')) === TWO);
const rows = await panel.locator('.t-item strong').allInnerTexts();
check('자료', '연 탭의 차시만 보이고 번호는 1-1-01처럼 보임', rows.length === 22 && rows[0] === '1-1-01 지질 시대의 환경과 생물 변화', `${rows.length}줄, ${rows[0]}`);
await shot(panel, 'books-1-자료');
said = await send('통합과학2', [file('1-1-01.html', ONE)]);
check('자료', '탭을 잘못 고르면 올리지 않고 알려 줌', /통합과학1 탭에서 올려 주세요/.test(said) && (await get('materials/sci1/s2-1-1-01')) === TWO, said);
said = await send('통합과학1', [file('1-1-01.html', TWO)]);
check('자료', '거꾸로 골라도 막음', /통합과학2 탭에서 올려 주세요/.test(said) && (await get('materials/sci1/1-1-01')) === ONE, said);

// ---------- 조작판: 차시 목록 ----------
await nav('수업'); await panel.getByRole('button', { name: '2반', exact: true }).click();
const pick = panel.getByLabel('차시', { exact: true }), options = await pick.locator('option').allInnerTexts();
check('차시 목록', '과목 이름이 보임', options.join('|') === '통합과학1 1-1-01 시간과 공간|통합과학2 1-1-01 지질 시대의 환경과 생물 변화|통합과학2 1-1-02 생물의 진화|★ 통합과학2 1-1 중단원 방탈출', options.join(' / '));

// ---------- 학생 첫 화면 ----------
const DAY = 864e5, kid = await (await context({ hasTouch: true })).newPage();
await login(kid, 1, { cls: 2 });
const tabs = () => kid.locator('.r-tabs [role=tab]').allInnerTexts(), on = () => kid.locator('.r-tabs [aria-selected=true]').innerText();
check('학생', '탭 차례', (await tabs()).join() === '통합과학1,통합과학2,나의 통통 과학 주머니,문제풀이(준비 중)', (await tabs()).join(' / '));
check('학생', '수업한 적이 없으면 통합과학1부터', (await on()) === '통합과학1');
// 1학기에 통합과학1을 했고, 오늘 통합과학2를 수업해요.
await db(`${S}/opened/1-1-01`, 'PUT', Date.now() - 90 * DAY);
await db(`${S}/pocket/1-1-01`, 'PUT', { slides: { s02: { title: '시간과 공간 활동지', after: true } } });
await db(`${S}/sheets/1-1-01/s02/1/blanks`, 'PUT', { 's02-a': '1학기에 쓴 글' });
await kid.goto('about:blank'); await kid.goto(HOME); await kid.locator('.r-unit a.r-row').first().waitFor();
check('학생', '통합과학1만 수업했으면 통합과학1 탭', (await on()) === '통합과학1');
await pick.selectOption('s2-1-1-01');
const { tv, code } = await startClass(2);
await join(kid, code, 1);
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
check('수업', '통합과학2 자료가 TV와 학생 화면에 열림', !!await until(async () => (await Promise.all([tv, kid].map((p) => p.locator('.slide.r-on h1').first().innerText()))).every((t) => t === '지질 시대')));
await until(async () => (await get(`${S}/opened`))?.['s2-1-1-01']);
await tv.keyboard.press('ArrowRight'); await until(async () => (await get(`${S}/progress/s2-1-1-01`))?.lastSlide === 's02'); // 진도와 날짜는 장을 넘길 때 적혀요
await endClass(tv);
const small = panel.locator('.t-classes button').nth(1);
check('조작판', '반 단추에 과목과 번호', !!await until(async () => /통합과학2\s*1-1-01 \d+\/\d+/.test(await small.innerText())), (await small.innerText()).replace(/\s+/g, ' '));
await panel.setViewportSize({ width: 1366, height: 860 }); await shot(panel, 'books-2-수업');

await kid.waitForURL(`${HOME}**`).catch(() => {}); await kid.goto('about:blank'); await login(kid, 1, { cls: 2 });
check('학생', '요즘 배우는 통합과학2 탭이 먼저 열림', !!await until(async () => (await on()) === '통합과학2'));
await kid.locator('.r-now', { hasText: '지난 시간에 한 것' }).waitFor();
const todo = await kid.locator('.r-now small').allInnerTexts();
check('학생', "'지금 할 일'에 과목 이름", todo.some((t) => t.startsWith('통합과학2 지질')) && todo.includes('통합과학2 · 지난 시간에 한 것'), todo.join(' / '));
await shot(kid, 'books-3-학생');
await kid.getByRole('tab', { name: '통합과학1' }).click();
check('학생', '탭을 누르면 그 과목만 보임', (await kid.locator('.r-unit:visible h2').first().innerText()) === 'Ⅰ. 과학의 기초' && !(await kid.getByText('Ⅰ. 변화와 다양성').isVisible()));

// ---------- 주머니 ----------
await kid.getByRole('tab', { name: '나의 통통 과학 주머니' }).click(); await kid.locator('.r-pocket').first().waitFor();
const heads = await kid.locator('.r-book:visible, .r-unit:visible h2').allInnerTexts();
check('주머니', '과목끼리 모이고 최근 과목이 위', heads.join() === '통합과학2,지질 시대의 환경과 생물 변화,통합과학1,시간과 공간', heads.join(' / '));
await shot(kid, 'books-4-주머니');
await kid.setViewportSize({ width: 384, height: 780 }); await shot(kid, 'books-5-휴대폰');
const wide = await kid.evaluate(() => document.documentElement.scrollWidth - innerWidth);
check('주머니', '휴대폰에서도 옆으로 넘치지 않음', wide <= 0, `${wide}px`);
await kid.goto('about:blank'); await kid.goto(`${HOME}#pocket`); await kid.locator('.r-pocket').first().waitFor(); await sleep(800);
check('주머니', '주머니 주소로 들어오면 주머니가 열린 채로 있음', (await on()) === '나의 통통 과학 주머니');
await kid.setViewportSize({ width: 1280, height: 800 });
await kid.locator('.r-pocket', { hasText: '지질 시대 활동지' }).click();
await kid.locator('.r-save', { hasText: '칸을 눌러 쓰면' }).waitFor();
await kid.locator('.slide.r-on [data-blank]').click(); await kid.keyboard.type('2학기에 쓴 글');
check('주머니', '번호가 같은 두 차시의 글이 따로 저장됨', !!await until(async () => (await get(`${S}/sheets/s2-1-1-01/s02/1/blanks`))?.['s02-a'] === '2학기에 쓴 글') && (await get(`${S}/sheets/1-1-01/s02/1/blanks`))['s02-a'] === '1학기에 쓴 글');

// ---------- 활동지 글, 다음 차시, 교사로 보는 첫 화면 ----------
await nav('활동지 글'); await panel.locator('.t-page .t-classes').getByRole('button', { name: '2반' }).click();
const books = panel.locator('.t-page select[aria-label="차시"]'); await books.waitFor();
const works = await books.locator('option').allInnerTexts();
check('활동지 글', '차시 칸에 과목 이름', works[0] === '통합과학1 1-1-01 시간과 공간' && works[1] === '통합과학2 1-1-01 지질 시대의 환경과 생물 변화', works.join(' / '));
await panel.getByText('2학기에 쓴 글').waitFor(); await shot(panel, 'books-6-활동지글');
await books.selectOption('1-1-01'); await panel.getByText('1학기에 쓴 글').waitFor();
check('활동지 글', '과목을 바꾸면 그 과목에 쓴 글만', !(await panel.getByText('2학기에 쓴 글').count()));
await db('shelf/sci1/3-3-esc', 'PUT', { name: '3-3 방탈출.html', size: 1, kind: 'escape', pages: 0, sheets: '[]', at: Date.now() });
await db('sci1/classes/6/opened/3-3-esc', 'PUT', Date.now());
await db('sci1/classes/6/session', 'PUT', { live: false, mode: 'escape', lesson: '3-3-esc', at: Date.now() - 36e5, ended: Date.now() });
await nav('수업'); await panel.getByRole('button', { name: '6반', exact: true }).click();
check('다음 차시', '통합과학1을 다 하면 통합과학2 첫 차시가 골라짐', !!await until(async () => (await pick.inputValue()) === 's2-1-1-01'), await panel.locator('.t-last').innerText());
const desk = await tc.newPage(); await desk.goto(HOME); await desk.locator('.r-unit a.r-row').first().waitFor();
check('교사', '교사로 보는 첫 화면에도 과목 탭', (await desk.locator('.r-tabs [role=tab]').allInnerTexts()).join() === '통합과학1,통합과학2,문제풀이(준비 중)');
check('교사', '사이트 이름', (await desk.locator('.r-brand h1').innerText()) === '통합과학' && (await desk.title()) === 'HI-Science · 통합과학', await desk.title());
await finish();
