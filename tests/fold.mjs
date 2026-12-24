// HI-Science 엔진 자동 시험: 도구 막대 숨기기와 학생 칸 접기. 준비는 run.mjs와 같아요. 실행: node fold.mjs
import { mkdir, path, HERE, check, sleep, db, context, current, panel, startClass, endClass, join, HOME, finish } from './setup.mjs';

await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (page, name) => page.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const { tv, code } = await startClass(4, true);
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
const kid = await (await context()).newPage();
await join(kid, code, 2);

const home = await (await context()).newPage();
await home.goto(HOME); await home.locator('.r-logo').waitFor();
for (const [name, page, word] of [['학생 첫 화면', home, null], ['조작판', panel, '교사 조작판']]) {
  const logo = page.locator('.r-logo'), title = await page.locator('.r-brand h1').innerText();
  check('로고', `${name}에 대표 로고가 보이고 이름이 겹치지 않음`, (await logo.evaluate((i) => i.complete && i.naturalWidth > 0)) && !title.includes('HI-Science') && (!word || title === word), title);
}
await shot(home, 'logo-home');
const fold = panel.locator('.t-fold'), grid = panel.locator('.t-students .t-grid');
await panel.locator('.t-fold', { hasText: '학생 1명 접속' }).waitFor();
check('학생 칸', '처음에는 접혀 있고 접속한 수만 보임', !(await grid.isVisible()), await fold.innerText());
const wide = (await panel.locator('.t-screen').boundingBox()).width;
await shot(panel, 'fold-closed');
await fold.click();
check('학생 칸', '누르면 번호별로 보임', (await grid.isVisible()) && (await panel.locator('.t-seat.on').innerText()).startsWith('2') && (await fold.getAttribute('aria-expanded')) === 'true');
const box = await grid.boundingBox(), size = panel.viewportSize();
check('학생 칸', '펼치면 모든 칸이 스크롤 없이 보임', box.y + box.height <= size.height, `아래 끝 ${Math.round(box.y + box.height)} / ${size.height}`);
await shot(panel, 'fold-open');
await fold.click();
check('학생 칸', '다시 누르면 접히고 미리보기가 커짐', !(await grid.isVisible()) && (await panel.locator('.t-screen').boundingBox()).width === wide);

const inside = panel.frameLocator('.t-screen iframe');
const seen = (where) => where.locator('.r-row1 > :is(button, a):visible').evaluateAll((l) => l.map((b) => b.classList.contains('r-kidsbutton') ? '학생' : b.getAttribute('aria-label') || b.textContent));
for (const [name, where, page] of [['조작판', inside, panel], ['발표 화면', tv, tv]]) {
  const want = ['이전 슬라이드', '1 / 4', '다음 슬라이드', '슬라이드 목록 열기', ...(name === '조작판' ? [] : ['학생']), '도구 열기'].join();
  await where.locator('.r-foldbar').waitFor();
  check(name, '처음에는 넘기기·쪽수·목록·학생·도구 열기만', (await seen(where)).join() === want, (await seen(where)).join(' / '));
  await shot(page, name === '조작판' ? 'bar-panel' : 'bar-tv');
  await where.getByRole('button', { name: '도구 열기' }).click();
  const all = await seen(where), b = await where.locator('.r-bar').boundingBox(), h = await where.locator('.r-foldbar').boundingBox();
  check(name, "'도구 열기'를 누르면 펜·형광펜·메모·글상자·확대가 나옴", ['펜', '형광펜', '메모', '글상자', '확대', '도구 접기'].every((x) => all.includes(x)), all.join(' / '));
  check(name, '도구가 한 줄에 다 들어감', b.height < h.height * 1.6, `막대 ${Math.round(b.height)}px, 단추 ${Math.round(h.height)}px`);
  await shot(page, name === '조작판' ? 'bar-panel-on' : 'bar-tv-on');
  // 쪽수와 단계가 길어도 한 줄이어야 해요
  const long = await where.locator('.r-count').evaluate((n) => { const was = n.textContent; n.textContent = '27 / 28 · 10/12'; const h = n.closest('.r-bar').getBoundingClientRect().height, b = n.getBoundingClientRect().height; n.textContent = was; return h / b; });
  check(name, '쪽수가 길어도 한 줄', long < 1.6, `단추 높이의 ${long.toFixed(2)}배`);
}
const press = (name) => tv.getByRole('button', { name, exact: true }).click();
await press('펜'); await press('굵기 굵게'); await press('색 2'); await press('도구 접기');
check('발표 화면', '접으면 펜을 놓고 색 줄도 사라짐', !(await tv.locator('.r-row2').isVisible()) && await tv.evaluate(() => !document.querySelector('.r-live.r-drawing')));
const from = await current(tv);
await tv.keyboard.press('ArrowRight'); await sleep(800);
const to = await current(tv);
check('발표 화면', '접은 채로도 키보드로 넘기고 학생이 따라옴', to !== from && (await current(kid)) === to, `${from} → ${to}`);
await press('도구 열기'); await press('펜');
check('발표 화면', '다시 열면 고른 색과 굵기가 그대로', (await tv.getByRole('button', { name: '굵기 굵게' }).getAttribute('aria-pressed')) === 'true' && (await tv.getByRole('button', { name: '색 2', exact: true }).getAttribute('aria-pressed')) === 'true');
await tv.reload(); await tv.locator('.slide.r-on').waitFor();
check('발표 화면', '차시를 바꾸거나 새로 고쳐도 열어 둔 그대로', await tv.getByRole('button', { name: '도구 접기' }).isVisible());
await press('도구 접기');

// ---------- 발표 화면의 학생 창 ----------
const R = 'sci1/classes/4', get = async (p) => (await db(`${R}/${p}`)).data;
const until = async (fn, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(80); } return false; };
const kids = tv.locator('.r-kidsbutton'), pane = tv.locator('.r-kids'), seat = (n) => pane.locator('.r-kid').nth(n - 1);
await until(async () => (await kids.innerText()).trim() === '1');
check('학생 창', '단추에 접속한 수', (await kids.innerText()).trim() === '1', await kids.getAttribute('title'));
await kids.click();
check('학생 창', '번호 20개, 접속한 번호만 초록', (await pane.locator('.r-kid:visible').count()) === 20 && (await pane.locator('.r-kid.on').allInnerTexts()).join() === '2', await pane.locator('strong').first().innerText());
const text = await pane.innerText();
check('학생 창', '이름과 나간 횟수는 없음', !/\d+회|\d+번 나|[가-힣] 학생/.test(text));
const a = await pane.boundingBox(); check('학생 창', '화면 안에 다 들어감', a.x >= 0 && a.y >= 0 && a.x + a.width <= 1280 && a.y + a.height <= 800, JSON.stringify(a));
await shot(tv, 'kids-tv');
await db(`${R}/session/slide`, 'PUT', 's01'); await until(async () => (await current(tv)) === 's01');
await seat(2).click(); await pane.getByRole('button', { name: '발표 시키기' }).click();
check('학생 창', '활동지가 아니면 발표 대신 안내', await tv.getByText('활동지 장으로 넘긴 뒤에').isVisible());
await pane.getByRole('button', { name: '쓰기 권한 주기' }).click();
check('학생 창', '쓰기 권한 주기와 거두기', await until(async () => (await get('permissions/2')) === 's01'));
await shot(tv, 'kids-one');
await pane.getByRole('button', { name: '쓰기 권한 거두기' }).click(); await until(async () => !(await get('permissions/2')));
await pane.getByRole('button', { name: '전체 발표시키기' }).click();
check('학생 창', '전체 발표시키기', await until(async () => (await get('session/allWrite')) === 's01'));
await pane.getByRole('button', { name: '전체 발표 끝내기' }).click();
await pane.getByRole('button', { name: '함께보기 켜짐' }).click();
check('학생 창', '함께보기 끄기', await until(async () => (await get('session/together')) === false));
await pane.getByRole('button', { name: '함께보기 꺼짐' }).click(); await until(async () => (await get('session/together')) === null);
const sheet = await tv.evaluate(() => document.querySelector('.r-stage > [data-type="sheet"]')?.dataset.id);
await db(`${R}/session/slide`, 'PUT', sheet); await until(async () => (await get('session/mode')) === 'sheet' && (await current(tv)) === sheet);
if (!(await pane.getByRole('button', { name: '발표 시키기' }).isVisible())) await seat(2).click();
await pane.getByRole('button', { name: '발표 시키기' }).click();
check('학생 창', '활동지에서 발표를 시키면 창이 닫히고 그 학생 활동지가 뜸', await until(async () => (await get('session/spotlight')) === '2' && !(await pane.isVisible())));
const uid = Object.keys(await get('presence/2'))[0];
await db(`${R}/presence/2/${uid}/away`, 'PUT', Date.now() - 6000); await kids.click();
check('학생 창', '5초 넘게 나가면 빨강', await until(async () => (await pane.locator('.r-kid.away').allInnerTexts()).join() === '2', 3000));
await shot(tv, 'kids-away');
check('학생', '학생 화면에는 도구 접기와 학생 단추가 없음', (await kid.locator('.r-foldbar, .r-kidsbutton').count()) === 0);
await endClass(tv);
await finish();
