// 차시 첫 화면까지 걸리는 실제 계산 시간을 재요. PC가 바빠도 덜 흔들려요. 실행: node first-cost.mjs [비교할 다른 폴더]
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ channel: 'chrome' });
async function once(root) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await c.route('https://hxeinstein.github.io/**', async (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    return route.fulfill({ contentType: TYPES[path.extname(p)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: await readFile(path.join(root, p)) });
  });
  const page = await c.newPage(), cdp = await c.newCDPSession(page);
  await cdp.send('Performance.enable');
  const used = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value * 1000;
  const from = await used();
  await page.goto('https://hxeinstein.github.io/resonance-sci1/lessons/1-1-01.html', { waitUntil: 'commit' });
  await page.locator('.slide.r-on').waitFor();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const cpu = (await used()) - from, wall = await page.evaluate(() => performance.now());
  await c.close();
  return { cpu, wall };
}
const roots = [['지금', here]];
if (process.argv[2]) roots.push(['비교', path.resolve(process.argv[2])]);
const out = {};
await once(here); // 첫 번째는 크롬이 준비하는 시간이 섞여서 버려요
for (let i = 0; i < 10; i++) for (const [name, root] of roots) (out[name] ??= []).push(await once(root));
const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [name, r] of Object.entries(out)) {
  const cpu = mid(r.map((x) => x.cpu)), max = Math.max(...r.map((x) => x.cpu));
  console.log(`${name}: 계산 ${cpu.toFixed(0)}ms × 6 = ${(cpu * 6).toFixed(0)}ms (가장 긴 것 × 6 = ${(max * 6).toFixed(0)}ms), 느리게 하지 않은 첫 화면 ${mid(r.map((x) => x.wall)).toFixed(0)}ms`);
}
await browser.close();
