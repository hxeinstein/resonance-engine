// HI-Science 엔진 자동 시험(슬라이드 목록 ▲/▼). 진짜 차시 파일로 확인해요.
// 실행: node strip.mjs   (준비는 run.mjs와 같아요)
import { check, sleep, context, current, panel, startClass, endClass, login, join, draw, path, HERE, SITE, finish, mkdir } from './setup.mjs';

process.env.LESSON ||= path.join(HERE, '../../시험자료/1-1-01-old.html');
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const until = async (fn, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(50); } return false; };
const openList = (p) => p.getByRole('button', { name: '슬라이드 목록 열기' }).click();
const closeList = (p) => p.getByRole('button', { name: '슬라이드 목록 닫기' }).click();
const box = (p) => p.evaluate(() => {
  const r = (q) => { const b = document.querySelector(q)?.getBoundingClientRect(); return b && b.height ? { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width } : null; };
  const strip = document.querySelector('.r-strip'), s = strip.getBoundingClientRect(), n = strip.querySelector('[aria-current]')?.getBoundingClientRect();
  const all = [...strip.children].map((x) => x.getBoundingClientRect());
  return { stage: r('.r-stage'), tray: r('.r-tray'), strip: r('.r-strip'), bar: r('.r-bar'), count: all.length, rows: new Set(all.map((x) => Math.round(x.top))).size,
    here: strip.querySelector('[aria-current]')?.dataset.to, off: n && Math.round((n.left + n.right) / 2 - (s.left + s.right) / 2), left: strip.scrollLeft, end: strip.scrollLeft >= strip.scrollWidth - strip.clientWidth - 2, w: innerWidth, h: innerHeight };
});
const whole = (b) => b.stage.t >= -1 && b.stage.l >= -1 && b.stage.r <= b.w + 1 && b.stage.b <= b.tray.t + 1 && b.strip.b <= b.bar.t + 1 && b.bar.b <= b.h;
const url = `${SITE}/resonance-sci1/lessons/1-1-01.html`;
const ready = (p, id) => p.waitForFunction((k) => document.querySelector('.r-stage > .slide.r-on')?.dataset.id === k && document.querySelector('.r-list'), id);

// ---------- 화면 크기마다 ----------
const shapes = { '태블릿 1280×800': [1280, 800], 'TV 1920×1080': [1920, 1080], '4:3 1024×768': [1024, 768], '휴대폰 800×360': [800, 360] };
const pages = {};
await Promise.all(Object.entries(shapes).map(async ([name, [width, height]]) => {
  const p = pages[name] = await (await context({ hasTouch: true, isMobile: width < 1900, viewport: { width, height } })).newPage();
  await login(p, 11 + Object.keys(shapes).indexOf(name));
  await p.goto(`${url}#s05`); await ready(p, 's05'); await p.getByRole('button', { name: '우리 반 필기' }).waitFor(); await p.evaluate(() => document.fonts.ready); await sleep(300);
  const a = await box(p); await openList(p); await sleep(600); const b = await box(p);
  check('목록', `${name}: 가로 한 줄이고 슬라이드 전체가 목록 위에 보임`, b.rows === 1 && b.count === 19 && whole(b), `슬라이드 폭 ${Math.round(a.stage.w)} → ${Math.round(b.stage.w)} (${Math.round(b.stage.w / a.stage.w * 100)}%), 목록 높이 ${Math.round(b.strip.b - b.strip.t)}px`);
  check('목록', `${name}: 단추 막대는 같은 자리·크기`, Math.abs(a.bar.t - b.bar.t) < 1 && Math.abs(a.bar.w - b.bar.w) < 1, `${Math.round(a.bar.t)}·${Math.round(a.bar.w)} → ${Math.round(b.bar.t)}·${Math.round(b.bar.w)}`);
  await shot(p, `strip-${width}`);
}));
const tab = pages['태블릿 1280×800'];
check('임시 목록', '파일 안의 임시 목록과 단추는 안 보임', await tab.evaluate(() => ['ov', 'temp-nav'].every((id) => { const n = document.getElementById(id); return !n || getComputedStyle(n).display === 'none'; })));
let b = await box(tab);
check('표시', '지금 장에 테두리가 있고 가운데에 있음', b.here === 's05' && Math.abs(b.off) < 3, `가운데에서 ${b.off}px`);
await tab.locator('.r-thumb[data-to=s08]').tap(); await sleep(700); b = await box(tab);
check('이동', '작은 슬라이드를 누르면 그 장으로 가고 목록은 열려 있음', (await current(tab)) === 's08' && b.here === 's08' && Math.abs(b.off) < 3 && whole(b), `가운데에서 ${b.off}px`);
await tab.keyboard.press('ArrowRight'); await sleep(700); b = await box(tab);
check('표시', '장을 넘기면 목록도 가운데로 따라감', b.here === (await current(tab)) && b.here === 's09' && Math.abs(b.off) < 3, `${b.here}, ${b.off}px`);

// 손가락으로 밀기, 휠
const cdp = await tab.context().newCDPSession(tab), y = (b.strip.t + b.strip.b) / 2;
const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, yy], id) => ({ x, y: yy, id })) });
await touch('touchStart', [900, y]); for (let i = 1; i <= 15; i++) { await touch('touchMove', [900 - i * 30, y]); await sleep(16); } await touch('touchEnd'); await sleep(700);
let c = await box(tab);
check('밀기', '손가락으로 밀면 목록만 옆으로 움직이고 장은 그대로', c.left > b.left + 250 && (await current(tab)) === 's09' && Math.abs(c.stage.l - b.stage.l) < 1, `${Math.round(b.left)} → ${Math.round(c.left)}`);
await tab.mouse.move(600, y); await tab.mouse.wheel(0, -300); await sleep(300);
let d = await box(tab);
check('밀기', '마우스 휠로 옆으로 움직임', d.left < c.left - 200 && (await current(tab)) === 's09', `${Math.round(c.left)} → ${Math.round(d.left)}`);

// 작은 그림이 실제로 그려졌는지, 원래 자료를 건드리지 않는지
await tab.mouse.wheel(0, -9000); await sleep(1200);
const made = await tab.evaluate(async () => {
  const s = document.querySelector('.r-strip'); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let x = 0; x <= s.scrollWidth; x += 500) { s.scrollLeft = x; await wait(350); }
  await wait(500);
  const thumbs = [...s.children], ids = [...document.querySelectorAll('[id]')].map((n) => n.id);
  return { empty: thumbs.filter((n) => !n.querySelector('.slide')).map((n) => n.dataset.to), twice: ids.filter((v, i) => ids.indexOf(v) !== i),
    blank: thumbs.filter((n) => n.querySelector('canvas')).filter((n) => { const k = n.querySelector('canvas'), q = k.getContext('2d').getImageData(0, 0, k.width, k.height).data; for (let i = 3; i < q.length; i += 40) if (q[i]) return false; return true; }).map((n) => n.dataset.to) };
});
check('작은 그림', '19장이 모두 그려지고, 움직이는 자료도 첫 장면이 보임', !made.empty.length && !made.blank.length, `빈 장 ${made.empty.join() || '없음'}, 빈 그림판 ${made.blank.join() || '없음'}`);
check('작은 그림', '베낀 장 때문에 같은 id가 생기지 않음', !made.twice.length, made.twice.join() || '없음');
await shot(tab, 'strip-end');
// 베낀 장의 글이 원래 장과 같은 자리에 있는지(줄바꿈이 같아야 해요)
const same = await tab.evaluate(async () => {
  const bad = [], on = document.querySelector('.r-stage > .r-on');
  for (const n of document.querySelectorAll('.r-thumb')) {
    const s = document.querySelector(`.r-stage > [data-id="${n.dataset.to}"]`), c = n.querySelector('.slide');
    if (!c) { bad.push(n.dataset.to); continue; }
    s.style.display = 'block';
    const p = [...s.querySelectorAll('h1, p, b')], q = [...c.querySelectorAll('h1, p, b')];
    if (p.some((x, i) => x.offsetWidth && q[i]?.offsetWidth && (Math.abs(x.offsetHeight - q[i].offsetHeight) > 3 || Math.abs(x.offsetWidth - q[i].offsetWidth) > 3))) bad.push(n.dataset.to);
    s.style.display = '';
  }
  return bad;
});
check('작은 그림', '글 모양과 줄바꿈이 원래 장과 같음', !same.length, same.join() || '19장 모두');

// 목록이 열린 채로 확대·카드
await tab.locator('.r-thumb[data-to=s06]').scrollIntoViewIfNeeded(); await tab.locator('.r-thumb[data-to=s06]').tap(); await sleep(700);
const card = await tab.evaluate(() => { const n = [...document.querySelectorAll('.r-stage #lane-t .cd')].map((x) => ({ x, r: x.getBoundingClientRect() })).sort((p, q) => p.r.left - q.r.left)[1]; window.__c = n.x; return [n.r.left + n.r.width / 2, n.r.top + n.r.height / 2]; });
await touch('touchStart', card); for (let i = 1; i <= 10; i++) { await touch('touchMove', [card[0] + i * 12, card[1]]); await sleep(16); }
const moved = await tab.evaluate(() => { const r = window.__c.getBoundingClientRect(); return r.left + r.width / 2; }); await touch('touchEnd'); await sleep(300);
check('함께 쓰기', '목록이 열려 있어도 카드가 손끝을 따라옴', Math.abs(moved - card[0] - 120) < 2, `손끝 120px · 카드 ${(moved - card[0]).toFixed(1)}px`);
await touch('touchStart', [500, 250]); await touch('touchStart', [500, 250], [600, 250]); for (let i = 1; i <= 10; i++) { await touch('touchMove', [500 - i * 5, 250], [600 + i * 5, 250]); await sleep(16); } await touch('touchEnd'); await sleep(400);
const z = await box(tab);
check('함께 쓰기', '목록이 열린 채로 두 손가락 확대가 되고 목록은 그대로', z.stage.w > 1.8 * b.stage.w && Math.abs(z.strip.t - b.strip.t) < 1, `${(z.stage.w / b.stage.w).toFixed(2)}배`);
await closeList(tab); await tab.getByRole('button', { name: '화면에 맞춤' }).tap(); await sleep(400); d = await box(tab);
check('닫기', '▼를 누르면 닫히고 슬라이드가 원래 크기로', !d.tray && Math.abs(d.stage.w - 1280) < 1);

// 느린 기기: 처음 여는 순간
const slow = await (await context({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 800 } })).newPage();
await login(slow, 19);
await slow.goto(`${url}#s01`); await ready(slow, 's01'); await sleep(1200);
const brake = await slow.context().newCDPSession(slow); await brake.send('Emulation.setCPUThrottlingRate', { rate: 6 });
await slow.evaluate(() => { window.__f = []; let l = performance.now(); const t = (n) => { window.__f.push(n - l); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t); });
await slow.evaluate(() => document.querySelector('.r-list').addEventListener('click', (e) => { const t = e.timeStamp; requestAnimationFrame(() => setTimeout(() => { window.__open = performance.now() - t; })); }));
const t0 = Date.now(); await openList(slow); await slow.waitForFunction(() => window.__open); const opened = Math.round(await slow.evaluate(() => window.__open));
await slow.waitForFunction(() => { const s = document.querySelector('.r-strip').getBoundingClientRect(); return [...document.querySelectorAll('.r-thumb')].filter((n) => { const r = n.getBoundingClientRect(); return r.left < s.right && r.right > s.left; }).every((n) => n.querySelector('.slide')); });
const filled = Date.now() - t0; await sleep(1500);
const jank = await slow.evaluate(() => window.__f.sort((p, q) => q - p).slice(0, 4).map(Math.round));
check('느린 기기', '6배 느리게: 목록이 바로 열리고 오래 멈추지 않음', opened < 1000 && jank[0] < 700, `누른 뒤 열린 화면까지 ${opened}ms, 보이는 그림 다 나옴 ${filled}ms, 긴 멈춤 ${jank.join(', ')}ms`);

// ---------- 수업 ----------
const { tv, code } = await startClass(6);
const kid = await (await context({ hasTouch: true, isMobile: true, viewport: { width: 1280, height: 800 } })).newPage();
await join(kid, code, 1);
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
await until(async () => !(await kid.locator('.r-cover').count()));
check('학생', '선생님을 따라보는 중에는 목록 단추가 없음', !(await kid.locator('.r-list').isVisible()));
await openList(tv); await sleep(500);
await tv.locator('.r-thumb[data-to=s04]').click();
check('수업', '교사가 목록에서 누르면 학생도 그 장으로', await until(async () => (await current(kid)) === 's04' && (await current(tv)) === 's04'));
check('수업', '학생 화면에는 교사의 목록이 안 나옴', !(await box(kid)).tray);
await tv.getByRole('button', { name: '펜', exact: true }).click(); await sleep(400);
b = await box(tv);
check('수업', '펜 색 줄이 나와도 슬라이드와 목록이 안 가려짐', whole(b));
const at = (x, y0) => [b.stage.l + x * b.stage.w / 1600, b.stage.t + y0 * b.stage.w / 1600];
await draw(tv, [...at(400, 860), ...at(700, 870)], 15); await sleep(500);
await shot(tv, 'strip-pen');
const ink = (p) => p.evaluate(() => { const k = document.querySelector('canvas.r-ink'), q = k.getContext('2d').getImageData(0, 0, k.width, k.height).data, r = document.querySelector('.r-stage').getBoundingClientRect(), f = k.getBoundingClientRect().width / k.width; let x0 = 1e9, y0 = 1e9; for (let i = 3, n = 0; i < q.length; i += 4, n++) if (q[i] > 100) { x0 = Math.min(x0, n % k.width); y0 = Math.min(y0, (n / k.width) | 0); } return [(x0 * f - r.left) / r.width * 1600, (y0 * f - r.top) / r.width * 1600]; });
const [i1, i2] = [await ink(tv), await ink(kid)];
check('필기', '목록이 열린 화면에서 쓴 필기가 학생 화면에서도 같은 자리', Math.hypot(i1[0] - i2[0], i1[1] - i2[1]) < 4 && Math.abs(i1[0] - 396) < 6, `교사 ${i1.map(Math.round)} · 학생 ${i2.map(Math.round)}`);
await tv.getByRole('button', { name: '펜', exact: true }).click();
await tv.getByRole('button', { name: '빈 판서 장 끼우기' }).click();
check('수업', '빈 판서 장을 끼우면 목록에도 생기고 가운데로', await until(async () => { const v = await box(tv); return v.count === 20 && v.here === (await current(tv)) && Math.abs(v.off) < 3; }));
await panel.getByRole('switch', { name: /^함께보기/ }).click();
await until(() => kid.locator('.r-list').isVisible());
await openList(kid); await sleep(400); await kid.locator('.r-thumb[data-to=s02]').tap(); await sleep(400);
check('학생', '함께보기를 끄면 학생도 목록으로 자기 화면만 옮김', (await current(kid)) === 's02' && (await current(tv)) !== 's02');
await panel.getByRole('switch', { name: /^함께보기/ }).click();
check('학생', '다시 켜면 목록이 닫히고 선생님 장으로', await until(async () => !(await box(kid)).tray && (await current(kid)) === (await current(tv))));
await endClass(tv);
await finish();
