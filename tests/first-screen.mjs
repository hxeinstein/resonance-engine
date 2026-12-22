// 차시 첫 화면이 뜨는 시간(복습 모드, 창 1개). 에뮬레이터 없이 돌아가요. 실행: node first-screen.mjs
// 지금 파일 그대로와 글꼴이 없을 때를 번갈아 재요.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ channel: 'chrome' });
const work = (page) => page.evaluate(() => { const f = () => { const t = performance.now(); let x = 0; for (let i = 0; i < 4e7; i++) x += Math.sqrt(i); return x && performance.now() - t; }; f(); return Math.min(f(), f()); });
async function once(kind) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await c.route('https://hxeinstein.github.io/**', async (route) => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (kind === '글꼴 없이' && p.includes('/fonts/')) return route.fulfill({ status: 404, body: '' });
    const body = await readFile(path.join(ROOT, p));
    return route.fulfill({ contentType: TYPES[path.extname(p)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body });
  });
  const page = await c.newPage(), cdp = await c.newCDPSession(page);
  const fast = await work(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const times = (await work(page)) / fast, t = Date.now();
  await page.goto('https://hxeinstein.github.io/resonance-sci1/lessons/1-1-01.html', { waitUntil: 'commit' });
  await page.locator('.slide.r-on').waitFor();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const ms = Date.now() - t;
  await page.evaluate(() => document.fonts.ready);
  const all = Date.now() - t;
  await c.close();
  return { ms, all, times };
}
const out = {};
for (let i = 0; i < 4; i++) for (const kind of ['지금', '글꼴 없이']) (out[kind] ??= []).push(await once(kind));
const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [kind, r] of Object.entries(out)) console.log(`${kind}: 첫 화면 가운데값 ${mid(r.map((x) => x.ms))}ms (최대 ${Math.max(...r.map((x) => x.ms))}ms), 글꼴까지 ${mid(r.map((x) => x.all))}ms, 느려진 정도 ${mid(r.map((x) => x.times)).toFixed(1)}배`);
await browser.close();
