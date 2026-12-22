// 실제 사이트에 학생 창 4개로 들어가 봐요. 쓰는 법: node live-students.mjs 수업코드
// 교사가 '수업 끝'을 누르면(또는 4분이 지나면) 결과를 찍고 끝나요.
import { chromium } from 'playwright';
const [code] = process.argv.slice(2);
const HOME = 'https://hxeinstein.github.io/resonance-sci1/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const typeCode = async (page, value) => {
  await page.goto(HOME);
  await page.getByRole('button', { name: '수업 들어가기' }).click();
  await page.locator('.r-join input').fill(value);
  await page.getByRole('button', { name: '다음' }).click();
};
const refused = async (value) => {
  const c = await browser.newContext(); const page = await c.newPage();
  await typeCode(page, value);
  await page.locator('.r-msg', { hasText: '지금 쓰는 수업 코드가 아니에요' }).waitFor({ timeout: 15000 });
  await c.close(); return '입장 안 됨';
};
console.log('틀린 코드 0123:', await refused('0123'));
const errors = [];
const pages = await Promise.all([1, 2, 3, 3].map(async (num) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await typeCode(page, code);
  await page.locator('.r-nums button', { hasText: new RegExp(`^${num}$`) }).click();
  await page.getByRole('button', { name: '들어가기', exact: true }).click();
  await page.waitForURL(/live=student/);
  await page.locator('.slide.r-on').waitFor();
  await page.evaluate(() => {
    window.__seen = [];
    const id = () => document.querySelector('.slide.r-on')?.dataset.id;
    let old = id();
    new MutationObserver(() => { if (id() && id() !== old) window.__seen.push([old = id(), Date.now()]); }).observe(document.querySelector('.r-stage'), { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  return page;
}));
await pages[0].keyboard.press('ArrowRight'); await sleep(800);
console.log('학생 혼자 넘기기:', await pages[0].evaluate(() => (window.__seen.length ? '넘어감!' : '안 넘어감')));
console.log('READY');
const ink = () => { const c = document.querySelector('canvas.r-ink'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
let last = [];
for (const until = Date.now() + 240000; Date.now() < until; await sleep(300)) {
  if (pages[0].url().includes('ink=1')) break;
  try { last = await Promise.all(pages.map((p) => p.evaluate(`({ seen: window.__seen, ink: (${ink})() })`))); } catch { /* 화면이 바뀌는 중 */ }
}
console.log('SEEN', JSON.stringify(last));
await sleep(2500);
console.log('끝난 뒤 주소:', pages.map((p) => p.url().replace(HOME, '')).join(' , '));
console.log('끝난 코드:', await refused(code));
console.log('화면 오류:', errors.length, errors.join(' / '));
await browser.close();
