// 확대·옮기기 속도만 따로 여러 번 재요(6배 느리게). 실행: node zoom-speed.mjs (TRACE=1이면 무엇이 시간을 썼는지도 보여 줘요)
import { sleep, context, login, path, HERE, SITE } from './setup.mjs';
process.env.LESSON ||= path.join(HERE, '../../resonance-sci1/lessons/1-1-01.html');

const page = await (await context({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 800 } })).newPage();
await login(page, 20);
const cdp = await page.context().newCDPSession(page);
const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const frames = async (work) => {
  await page.evaluate(() => { window.__f = []; let l = performance.now(); const t = (n) => { window.__f.push(n - l); l = n; window.__r = requestAnimationFrame(t); }; window.__r = requestAnimationFrame(t); });
  await work();
  return page.evaluate(() => { cancelAnimationFrame(window.__r); const x = window.__f.slice(1).sort((p, q) => p - q); return `가운데값 ${Math.round(x[x.length >> 1])} · 95% ${Math.round(x[Math.floor(x.length * 0.95)])} · 최대 ${Math.round(x.at(-1))}ms (${x.length}장면)`; });
};
// 어떤 일이 시간을 썼는지: 크롬 기록에서 이름별로 더해요.
const trace = async (work) => {
  const all = [], got = (e) => all.push(...e.value);
  cdp.on('Tracing.dataCollected', got);
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'viz'] } });
  const line = await frames(work);
  const done = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok));
  await cdp.send('Tracing.end'); await done; cdp.off('Tracing.dataCollected', got);
  const sum = new Map();
  for (const e of all) if (e.ph === 'X' && e.dur) { const v = sum.get(e.name) || [0, 0, 0]; v[0] += e.dur / 1000; v[1]++; v[2] = Math.max(v[2], e.dur / 1000); sum.set(e.name, v); }
  return line + '\n' + [...sum].sort((a, b) => b[1][0] - a[1][0]).slice(0, 16).map(([k, v]) => `     ${k}: 합 ${v[0].toFixed(0)}ms, ${v[1]}번, 최대 ${v[2].toFixed(0)}ms`).join('\n');
};
for (const id of (process.env.PAGES || 's02,s05,s06,s08').split(',')) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.goto('about:blank');
  await page.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#${id}`);
  await page.waitForFunction((k) => document.querySelector('.slide.r-on')?.dataset.id === k && document.querySelector('.r-rate'), id);
  await sleep(1500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  console.log(id, '가만히 둠    ', await frames(() => sleep(1500)));
  for (let n = 1; n <= 3; n++) {
    console.log(id, `벌리기 ${n}회째 `, await (n === 3 && process.env.TRACE ? trace : frames)(async () => {
      await touch('touchStart', [440, 350]); await touch('touchStart', [440, 350], [560, 350]);
      for (let i = 1; i <= 60; i++) { await touch('touchMove', [440 - i * 1.7, 350], [560 + i * 1.7, 350]); await sleep(16); }
    }));
    console.log(id, `손 뗀 뒤 ${n}회째`, await frames(async () => { await touch('touchEnd'); await sleep(600); }));
    console.log(id, `옮기기 ${n}회째 `, await frames(async () => {
      await touch('touchStart', [900, 120]);
      for (let i = 1; i <= 60; i++) { await touch('touchMove', [900 - i * 6, 120 + i * 2]); await sleep(16); }
      await touch('touchEnd');
    }));
    await page.getByRole('button', { name: '화면에 맞춤' }).tap(); await sleep(600);
  }
}
process.exit(0);
