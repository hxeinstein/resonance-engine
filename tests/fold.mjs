// HI-Science 엔진 자동 시험: 도구 막대 숨기기와 학생 칸 접기. 준비는 run.mjs와 같아요. 실행: node fold.mjs
import { mkdir, path, HERE, check, sleep, context, current, panel, startClass, endClass, join, HOME, finish } from './setup.mjs';

await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (page, name) => page.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const { tv, code } = await startClass(4);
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
for (const [name, where, page] of [['조작판', inside, panel], ['발표 화면', tv, tv]]) {
  const bar = where.locator('.r-bar'), show = where.getByRole('button', { name: '도구 보이기' });
  const hide = where.getByRole('button', { name: '도구 막대 숨기기' });
  check(name, '처음에는 도구 막대가 보임', (await bar.isVisible()) && !(await show.isVisible()));
  const b = await bar.boundingBox(), h = await hide.boundingBox();
  check(name, '도구가 한 줄에 다 들어감', b.height < h.height * 1.6, `막대 ${Math.round(b.height)}px, 단추 ${Math.round(h.height)}px`);
  await shot(page, name === '조작판' ? 'bar-panel-on' : 'bar-tv-on');
  await hide.click();
  check(name, "'숨기기'를 누르면 막대가 사라짐", !(await bar.isVisible()) && (await show.isVisible()));
  await shot(page, name === '조작판' ? 'bar-panel' : 'bar-tv');
}
const from = await current(tv);
await tv.keyboard.press('ArrowRight'); await sleep(800);
const to = await current(tv);
check('발표 화면', '숨긴 채로도 키보드로 넘기고 학생이 따라옴', to !== from && (await current(kid)) === to, `${from} → ${to}`);
await tv.reload(); await tv.locator('.slide.r-on').waitFor(); await tv.getByRole('button', { name: '도구 보이기' }).waitFor();
check('발표 화면', '새로 고쳐도 숨긴 그대로', !(await tv.locator('.r-bar').isVisible()));
await tv.getByRole('button', { name: '도구 보이기' }).click();
check('발표 화면', "'도구 보이기'를 누르면 다시 나옴", await tv.locator('.r-bar').isVisible());
check('조작판', '발표 화면에서 다시 꺼내도 조작판은 숨긴 그대로', !(await inside.locator('.r-bar').isVisible()));
check('학생', '학생 화면에는 숨기기 단추가 없음', (await kid.getByRole('button', { name: '도구 막대 숨기기' }).count()) === 0);
await endClass(tv);
await finish();
