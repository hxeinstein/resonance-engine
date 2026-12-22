// 실제 사이트에서 집중 표시와 움직이는 자료를 확인해요. 쓰는 법: node live-focus.mjs 수업코드
// 1번은 25초 동안 다른 앱으로 나간 것처럼 하고, 2번은 그대로 봐요. '수업 끝'을 누르거나 3분이 지나면 끝나요.
import { chromium } from 'playwright';
const [code] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const pages = await Promise.all([1, 2].map(async (num) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    let out = false;
    Object.defineProperty(document, 'hidden', { get: () => out });
    window.__go = (v) => { out = v; document.dispatchEvent(new Event('visibilitychange')); };
  });
  await page.goto('https://hxeinstein.github.io/resonance-sci1/');
  await page.getByRole('button', { name: '수업 들어가기' }).click();
  await page.locator('.r-join input').fill(code);
  await page.getByRole('button', { name: '다음' }).click();
  await page.locator('.r-nums button', { hasText: new RegExp(`^${num}$`) }).click();
  await page.getByRole('button', { name: '들어가기', exact: true }).click();
  await page.waitForURL(/live=student/);
  await page.locator('.slide.r-on').waitFor();
  return page;
}));
await pages[0].evaluate(() => window.__go(true));
console.log('READY', Date.now(), '1번 나감');
const from = Date.now();
let back = false, old = '';
while (Date.now() - from < 180000 && !pages[1].url().includes('ink=1')) {
  if (!back && Date.now() - from > 25000) { back = true; await pages[0].evaluate(() => window.__go(false)); console.log('1번 돌아옴', Date.now()); }
  try {
    const s = await pages[1].evaluate(() => { const e = document.querySelector('.slide.r-on'); return { id: e.dataset.id, ...e._anim?.getState(), now: Date.now() }; });
    // 재생 중이면 '0초였던 시각'으로 바꿔서 교사 화면과 견줘요.
    const line = `${s.id} ${s.playing ? `재생, 0초였던 시각 ${Math.round((s.now - s.t * 1000) / 100) * 100}` : s.t === undefined ? '' : `멈춤 t=${s.t.toFixed(3)}`}`;
    if (line !== old) console.log(line);
    old = line;
  } catch { /* 화면이 바뀌는 중 */ }
  await sleep(300);
}
console.log('화면 오류', errors.length, errors.join(' / '));
await browser.close();
