// 실제 사이트에서 학생 화면 2개가 무엇을 보고 있는지 바뀔 때마다 적어요. 쓰는 법: node live-class.mjs 수업코드
// 대기 화면·함께보기·확대·필기·글상자·판서 장을 조작판에서 해 보면서 봐요. 수업이 끝나면 복습 화면까지 보고 끝나요(길어도 5분).
import { chromium } from 'playwright';
const [code] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [], from = Date.now(), at = () => new Date().toISOString().slice(11, 23);
const pages = await Promise.all([1, 2].map(async (num) => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('https://hxeinstein.github.io/resonance-sci1/');
  await page.getByRole('button', { name: '수업 들어가기' }).click();
  await page.locator('.r-join input').fill(code);
  await page.getByRole('button', { name: '다음' }).click();
  await page.locator('.r-nums button', { hasText: new RegExp(`^${num}$`) }).click();
  await page.getByRole('button', { name: '들어가기', exact: true }).click();
  await page.waitForURL(/live=student/);
  await page.waitForFunction(() => document.querySelector('.r-status')?.textContent);
  return page;
}));
console.log('READY', at());
const old = ['', ''];
let ended = 0;
while (Date.now() - from < 300000 && (!ended || Date.now() - ended < 6000)) {
  await Promise.all(pages.map(async (page, i) => {
    try {
      const line = await page.evaluate(() => {
        const q = (s) => document.querySelector(s), c = q('canvas.r-ink');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0;
        for (let k = 3; k < d.length; k += 16) if (d[k]) ink++;
        const m = new DOMMatrix(getComputedStyle(q('.r-world')).transform);
        return [q('.slide.r-on')?.dataset.id, q('.r-status')?.textContent || '복습', q('.r-cover') ? `덮개[${q('.r-cover').innerText.replace(/\s+/g, ' ')}]` : '',
          `확대 ${(m.a / Math.min(innerWidth / 1600, innerHeight / 900)).toFixed(2)}`, `필기 ${c.hidden ? 0 : ink}`, `글 ${[...document.querySelectorAll('.r-note')].map((n) => n.textContent).join('|')}`,
          q('.r-bar') && !q('.r-bar').hidden ? `막대 ${q('.r-count').textContent}` : '막대 없음'].join(' · ');
      });
      if (line !== old[i]) console.log(at(), `학생${i + 1}`, line);
      old[i] = line;
      if (page.url().includes('ink=1')) ended ||= Date.now();
    } catch { /* 화면이 바뀌는 중 */ }
  }));
  await sleep(150);
}
console.log('화면 오류', errors.length, errors.join(' / '));
await browser.close();
