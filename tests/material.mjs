// 올린 자료 시험: 자료 올리기 → 로그인 뒤 받기 → 교사·학생 화면 맞추기 → 유튜브 → 방탈출 모둠.
// 진짜 자료로만 해요. 자료는 이 저장소에 두지 않아요: MATERIALS=폴더 (안에 1-1-01.html, 1-1-02.html, 1-1 방탈출.html)
process.env.SHELL_PAGES = '1';
import { existsSync, readdirSync } from 'node:fs';
const { path, SITE, check, sleep, db, context, tc, panel, startClass, endClass, login, join, HOME, finish } = await import('./setup.mjs');
const DIR = process.env.MATERIALS || 'G:/내 드라이브/수업자료/통합과학1';
if (!existsSync(DIR)) { console.log('자료 폴더가 없어서 건너뛰어요. MATERIALS에 폴더를 넣어 주세요.'); process.exit(0); }
const SHOTS = process.env.SHOTS; // 화면 사진은 저장소 밖의 폴더에만 남겨요
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };
const until = async (fn, ms = 12000) => { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch { /* 아직 */ } await sleep(150); } return v; };
const S = 'sci1/classes/2', session = async (k = '') => (await db(`${S}/session${k && `/${k}`}`)).data;
const only = process.env.ONLY?.split(',') || ['store', '1-1-01', '1-1-02', 'tube', 'escape', 'lock'], first = only.includes('1-1-02') && !only.includes('1-1-01') ? '1-1-02' : '1-1-01'; // ONLY=tube 처럼 나눠서 함께 돌릴 수 있어요;

// ---------- 자료 올리기 ----------
await panel.getByRole('button', { name: '자료', exact: true }).click();
const files = ['1-1-01.html', '1-1-02.html', readdirSync(DIR).find((f) => /^1-1 .*(방탈출|마무리).*\.html$/.test(f.normalize('NFC')))].map((f) => path.join(DIR, f));
await panel.locator('input[type=file][multiple]').setInputFiles(files);
await panel.getByText(/올렸어요:/).waitFor({ timeout: 60000 });
const shelf = (await db('shelf/sci1')).data;
check('자료', '세 파일이 차시를 스스로 찾아 올라감', Object.keys(shelf).join() === '1-1-01,1-1-02,1-1-esc', Object.entries(shelf).map(([k, v]) => `${k} ${v.pages}장 활동지 ${JSON.parse(v.sheets).length}`).join(' / '));
await shot(panel, '01-자료올리기');
await panel.getByRole('button', { name: '수업', exact: true }).click();
await panel.getByRole('button', { name: '2반', exact: true }).click();
const picks = await panel.getByLabel('차시', { exact: true }).locator('option').allInnerTexts();
check('자료', '차시 목록이 1-1-01, 1-1-02, 방탈출 차례', /1-1-01/.test(picks[0]) && /1-1-02/.test(picks[1]) && /방탈출/.test(picks[2]) && picks.length === 3, picks.join(' / '));

// 로그인하지 않으면 못 받아요
const anon = await (await context()).newPage();
await anon.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html`);
await anon.locator('.r-login').waitFor();
check('자료', '로그인 전에는 자료가 화면에 없음', await anon.evaluate(() => !document.querySelector('section.slide') && document.body.innerHTML.length < 20000));
const anonRead = await anon.evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); const fb = await connect('student'); if (!fb.au.currentUser) await fb.auth.signInAnonymously(fb.au); const out = []; for (const p of ['materials/sci1/1-1-01', 'shelf/sci1']) try { await fb.db.get(fb.at(p)); out.push('읽힘'); } catch { out.push('막힘'); } try { await fb.db.set(fb.at('materials/sci1/1-1-01'), 'x'); out.push('써짐'); } catch { out.push('막힘'); } return out.join(); });
check('자료', '로그인 안 한 기기는 읽기·쓰기 모두 막힘', anonRead === '막힘,막힘,막힘', anonRead);
await anon.context().close();

// 유튜브는 자동 시험 브라우저에 본편을 내주지 않아서, 진짜 재생기와 같은 신호를 주고받는 가짜 재생기로 시험해요.
// 진짜 유튜브는 올린 뒤에 실제 사이트에서 눈으로 확인해요. 광고: 시점과 길이가 광고의 것이고 상태는 -1 (진짜에서 본 그대로)
const fakeTube = (adSec, lag) => `<!doctype html><meta charset="utf-8"><body style="background:#123;color:#fff;font:40px sans-serif"><div id="v"></div><script>
const q = new URLSearchParams(location.search), id = location.pathname.split('/').pop(), LEN = { yJrsZ5Y72RU: 702, rUrNAUcAGiQ: 141, GJ6ExqyyhJM: 294 }[id] || Number(q.get('len')) || 0;
const SHUT = id === '-5JNbvKXk4o'; // 영상 주인이 막은 영상인 것처럼(진짜에서 본 그대로: onError 150, 상태 -1, 길이 0)
const P = window.P = { t: Number(q.get('start')) || 0, len: LEN || 294, state: 3, rate: 1, muted: q.get('mute') === '1', ad: ${adSec}, adT: 0, orders: [] };
let last = performance.now(), hold = 0, to = null;
const send = (event, info) => to && parent.postMessage(JSON.stringify({ event, info, id: 1 }), to);
const state = () => (P.ad > 0 ? -1 : P.state);
setTimeout(() => { if (P.state === 3) P.state = 1; }, ${lag});
setInterval(() => { const n = performance.now(), d = (n - last) / 1000; last = n; if (P.ad > 0) { P.ad -= d; P.adT += d; } else if (P.state === 1) P.t += d * P.rate; if (hold && n > hold) { hold = 0; P.state = 1; } if (P.t >= P.len) P.state = 0;
  v.textContent = (P.ad > 0 ? '광고 ' : '본편 ') + P.t.toFixed(1); }, 50);
setInterval(() => SHUT ? send('infoDelivery', { currentTime: 0, playerState: -1, duration: 0 }) : send('infoDelivery', { currentTime: P.ad > 0 ? P.adT : P.t, playerState: state(), duration: P.len, muted: P.muted, playbackRate: P.rate, progressState: { current: P.ad > 0 ? P.adT : P.t, duration: P.ad > 0 ? ${adSec} : P.len } }), 250);
addEventListener('message', (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.event === 'listening') { if (!to) { to = e.origin; send('onReady'); if (SHUT) setTimeout(() => send('onError', 150), 600); } return; } if (m.event !== 'command') return; P.orders.push(m.func); const a = m.args || [];
  if (m.func === 'seekTo') { P.t = a[0]; P.state = 3; hold = performance.now() + ${lag}; } if (m.func === 'pauseVideo') { P.state = 2; hold = 0; } if (m.func === 'playVideo') P.state = 1; if (m.func === 'mute') P.muted = true; if (m.func === 'unMute') P.muted = false; if (m.func === 'setPlaybackRate') P.rate = a[0]; });
<\/script>`;
const tubeRoute = (c, adSec, lag) => c.route('https://www.youtube.com/embed/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: fakeTube(adSec, lag) }));
const kids = [];
// ---------- 수업 전 잠금 ----------
const ALL = ['1-1-01', '1-1-02', '1-1-esc'];
const reads = (page) => page.evaluate(async (ids) => { const { connect } = await import('/resonance-engine/engine.js'); const fb = await connect('student'), out = []; for (const id of ids) try { out.push((await fb.db.get(fb.at(`materials/sci1/${id}`))).exists() ? 'O' : '-'); } catch { out.push('X'); } return out.join(''); }, ALL);
const openedNow = async () => Object.keys((await db(`${S}/opened`)).data || {}).sort().join();
const visit = async (page, id) => { await page.goto(`${SITE}/resonance-sci1/lessons/${id}.html`); return until(() => page.evaluate(() => (document.body.innerText.includes('아직 수업에서 열지 않은 자료예요') ? '잠김' : (window._escape || document.querySelector('.slide.r-on')) && !document.querySelector('.r-first') ? '열림' : ''))); };
let early, other;
if (only.includes('lock')) {
  early = await (await context()).newPage(); other = await (await context()).newPage();
  await login(early, 5, { cls: 2 }); await login(other, 1, { cls: 3 });
  await early.getByText('수업 뒤에 열려요').first().waitFor({ state: 'attached' }); // 열린 자료가 없는 단원은 접혀 있어요
  check('잠금', '수업 전: 첫 화면에 이름만 보이고 누를 수 없음', (await early.getByText('수업 뒤에 열려요').count()) === 3 && !(await early.locator('.r-unit a.r-row').count()));
  await shot(early, 'lock-1-수업전');
  check('잠금', '수업 전: 데이터베이스가 세 자료 모두 거절', (await reads(early)) === 'XXX', await reads(early));
  const mark = await early.evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); const fb = await connect('student'); try { await fb.db.set(fb.at('sci1/classes/2/opened/1-1-esc'), 1); return '써짐'; } catch { return '막힘'; } });
  check('잠금', '학생이 스스로 열림 표시를 쓰지 못함', mark === '막힘', mark);
  const v = []; for (const id of ALL) v.push(await visit(early, id));
  check('잠금', '수업 전: 주소로 바로 들어가도 잠김 안내', v.every((x) => x === '잠김'), v.join());
  await shot(early, 'lock-2-주소로');
}
for (let i = 0; i < 4; i++) { const c = await context({ viewport: { width: 1280, height: 800 }, hasTouch: true }); if (only.includes('tube')) await tubeRoute(c, [9, 0, 0, 0][i], [900, 300, 1500, 300][i]); kids.push(await c.newPage()); }
if (only.includes('tube')) await tubeRoute(tc, 3, 400);
const pick = (id) => panel.getByLabel('차시', { exact: true }).selectOption(id);
await pick(first);
const { tv, code } = await startClass(2);
await tv.setViewportSize({ width: 1600, height: 900 });
await Promise.all(kids.map((k, i) => join(k, code, i + 1)));
if (only.includes('lock')) check('잠금', '대기 화면만 띄웠을 때는 열린 표시가 없음', (await openedNow()) === '', await openedNow());
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
const now = (page) => page.evaluate(() => { const s = document.querySelector('.slide.r-on'); return s && { id: s.dataset.id, on: s.querySelectorAll('.rs-on').length, open: s.querySelectorAll('.rs-open').length, state: JSON.stringify(s._anim?.getState?.() ?? null), blanks: s.querySelectorAll('.box').length }; });
const goSlide = async (id, step = null) => { await db(S, 'PATCH', { 'session/slide': id, 'session/step': step, 'session/open': null, 'session/anim': null, 'session/tube': null, 'session/tubeAsk': null }); await until(async () => (await now(tv))?.id === id && (await now(kids[0]))?.id === id); await sleep(250); };

if (only.some((x) => x.startsWith('1-1'))) {
  check('차시', '학생 화면 소리 꺼짐, 교사 화면 소리 켜짐', (await kids[0].evaluate(() => SOUND.mode())) === 2 && (await tv.evaluate(() => SOUND.mode())) === 0);
  const mini = await until(() => panel.frames().find((f) => /panel=1/.test(f.url())));
  check('차시', '조작판 안의 작은 화면도 소리 꺼짐', await until(async () => (await mini.evaluate(() => window.SOUND?.mode())) === 2));
  await tv.locator('.r-sound').click();
  check('차시', '소리 단추를 누르면 바뀜', (await tv.evaluate(() => SOUND.mode())) === 1, await tv.locator('.r-sound').getAttribute('title'));
  await tv.locator('.r-sound').click(); await tv.locator('.r-sound').click();
  for (const p of [tv, kids[0]]) check('차시', '임시 넘기기·목록·글꼴 연결이 보이지 않음', await p.evaluate(() => getComputedStyle(document.getElementById('temp-nav')).display === 'none' && !document.querySelector('link[href*="jsdelivr"]') && document.querySelector('.r-stage').getBoundingClientRect().width > 500));
  for (const id of ['1-1-01', '1-1-02'].filter((x) => only.includes(x))) {
    if (id !== first) { await pick(id); for (const p of [tv, ...kids]) { await p.waitForURL(new RegExp(id)); await p.locator('.slide.r-on').waitFor(); } await sleep(800); }
    const slides = await tv.evaluate(() => [...document.querySelectorAll('section.slide')].map((s) => ({ id: s.dataset.id, type: s.dataset.type, steps: +s.dataset.steps || 0, solo: 'solo' in s.dataset, box: !!s.querySelector('.box [data-step]') })));
    const wrong = [];
    for (const s of slides) {
      await goSlide(s.id);
      if (s.steps) {
        await db(`${S}/session/step`, 'PUT', s.steps);
        if (!await until(async () => { const [a, b] = [await now(tv), await now(kids[0])]; return a.on === b.on && a.on > 0; }, 4000)) wrong.push(`${s.id} 단계`);
      }
    }
    check('차시', `${id}: 모든 장(${slides.length})과 단계가 교사·학생 같음`, !wrong.length, wrong.join(', '));
    const badge = await tv.evaluate(() => document.querySelector('.r-stage > .slide:has(.stp)')?.dataset.id);
    if (badge) {
      await kids[1].setViewportSize({ width: 1280, height: 720 }); await goSlide(badge); await sleep(400);
      const hits = (page) => page.evaluate(() => { const a = document.querySelector('.r-stage > .r-on .stp').getBoundingClientRect(); return [...document.querySelectorAll('.r-chip, .r-corner > *')].filter((n) => { const b = n.getBoundingClientRect(); return b.width && b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top; }).map((n) => n.textContent); });
      const both = [...await hits(tv), ...await hits(kids[1])];
      check('차시', `${id}: 위쪽 표시가 자료의 이야기 표를 가리지 않음(16:9 TV와 태블릿)`, !both.length, both.join(', ') || badge);
      await shot(tv, `${id}-이야기표-교사`); await shot(kids[1], `${id}-이야기표-학생`);
      await kids[1].setViewportSize({ width: 1280, height: 800 });
    }
    const boxed = slides.find((s) => s.box);
    if (boxed) {
      await goSlide(boxed.id);
      await tv.locator('.slide.r-on .box:has([data-step])').first().click();
      check('차시', `${id}: 빈칸 하나를 누르면 학생 화면도 그 칸만 열림`, await until(async () => (await now(kids[0])).open === 1 && (await now(tv)).open === 1), boxed.id);
      await shot(tv, `${id}-빈칸-교사`); await shot(kids[0], `${id}-빈칸-학생`);
    }
    // 실험: 화면 안의 단추·막대·그림판을 두루 눌러 보고 상태가 같은지
    for (const s of slides.filter((x) => x.type === 'anim')) {
      await goSlide(s.id);
      const before = (await now(tv)).state;
      const target = tv.locator('.slide.r-on');
      for (const b of (await target.locator('button:visible, .cd:visible').all()).slice(0, 5)) { await b.click({ timeout: 1500 }).catch(() => {}); await sleep(200); }
      for (const r of (await target.locator('input[type=range]:visible').all()).slice(0, 2)) await r.evaluate((n) => { n.value = +n.min + (n.max - n.min) * 0.4; n.dispatchEvent(new Event('input', { bubbles: true })); }).catch(() => {});
      const c = target.locator('canvas:visible').first();
      if (await c.count()) { const q = await c.boundingBox(); await tv.mouse.move(q.x + q.width * 0.35, q.y + q.height * 0.5); await tv.mouse.down(); for (let i = 1; i <= 8; i++) { await tv.mouse.move(q.x + q.width * (0.35 + i * 0.04), q.y + q.height * (0.5 + i * 0.02)); await sleep(40); } await tv.mouse.up(); }
      // 차례대로 해야 되는 실험은 끝까지 해 봐요(스스로 움직인 결과도 학생에게 가는지)
      const steps = target.locator('[data-do]:visible');
      if (id === '1-1-01' && s.id === 's26') { const q = await c.boundingBox(); await tv.mouse.move(q.x + q.width * 0.66, q.y + q.height * 0.85); await tv.mouse.down(); await tv.mouse.move(q.x + q.width * 0.697, q.y + q.height * 0.85, { steps: 6 }); await tv.mouse.up(); for (const w of [500, 2600, 4400]) { await steps.first().click().catch(() => {}); await sleep(w); } }
      await sleep(1500); await until(async () => (await now(tv)).state === (await now(kids[0])).state, 3000);
      const a = await now(tv), b = await now(kids[0]), near = (x, y) => { const f = (o) => JSON.stringify(o, (k, v) => (k === 'v' || k === 't' ? undefined : v)); return f(JSON.parse(x)) === f(JSON.parse(y)); };
      if (s.solo) check('실험', `${id} ${s.id}: 각자 조작하는 장은 학생 화면을 건드리지 않음`, a.state === before || a.state !== b.state);
      else check('실험', `${id} ${s.id}: 학생 화면이 교사 화면과 같음`, near(a.state, b.state), a.state === before ? '(교사 상태가 안 바뀜)' : '바뀐 상태 확인');
      await shot(tv, `${id}-${s.id}-교사`); await shot(kids[0], `${id}-${s.id}-학생`);
    }
    const sheets = JSON.parse(shelf[id].sheets).filter((x) => x.cells.length);
    await goSlide(sheets[0].id);
    const cell = kids[0].locator('.slide.r-on [data-blank][contenteditable]:not([contenteditable=false])').first();
    await cell.click(); await kids[0].keyboard.type('시험 답');
    check('차시', `${id}: 활동지에 쓰면 저장됨`, await until(async () => Object.values((await db(`${S}/sheets/${id}/${sheets[0].id}/1/blanks`)).data || {}).includes('시험 답')));
    const pocket = (await db(`${S}/pocket/${id}/slides`)).data;
    check('차시', `${id}: 맨 뒤 통통 주머니 장만 '수업 뒤에도'로 들어감`, Object.keys(pocket).filter((k) => pocket[k].after).join() === Object.keys(pocket).sort().at(-1), Object.entries(pocket).map(([k, v]) => `${k}${v.after ? '(뒤에도)' : ''}`).join(' '));
  }
}

if (only.includes('tube')) {
  await pick('1-1-02'); for (const p of [tv, ...kids]) { await p.waitForURL(/1-1-02/); await p.locator('.slide.r-on').waitFor(); } await sleep(800);
  await goSlide('s27');
  await shot(kids[0], 'yt-0-학생-재생전');
  check('유튜브', '재생 전에는 학생 화면에도 영상 카드가 그대로 보임', await kids[0].evaluate(() => !document.querySelector('.r-tube, .r-mirror') && document.querySelectorAll('.slide.r-on a.yt').length > 0));
  const links = await tv.evaluate(() => [...document.querySelectorAll('.slide.r-on a.yt')].map((a) => ({ ...a.dataset })));
  const n = Math.max(0, links.findIndex((a) => a.e)), stop = Number(links[n].e) || 0;
  await tv.locator('.slide.r-on a.yt').nth(n).click();
  const inside = async (page, sel) => (await page.locator(sel).elementHandle()).contentFrame();
  const peek = async (page) => (await inside(page, page === tv ? '.ytbox iframe' : '.r-mirror iframe')).evaluate(() => ({ t: P.t, state: P.ad > 0 ? 'ad' : P.state, muted: P.muted, rate: P.rate, at: performance.timeOrigin + performance.now() }));
  const gapOf = async (kid) => { const [a, b] = await Promise.all([peek(tv), peek(kid)]); return b.t - a.t - (b.at - a.at) / 1000; };
  await until(async () => (await peek(kids[0])).state === 'ad');
  check('유튜브', 'TV 광고 중에는 학생 화면이 앞서 나가지 않음', (await session('tube')).play === false || (await peek(tv)).state === 1);
  const tube = await until(async () => { const x = await session('tube'); return x?.play && x; });
  check('유튜브', 'TV: 화면 안에서 재생(새 창 없음)', !!tube && tc.pages().every((p) => !/youtube/.test(p.url())), JSON.stringify(tube) + ' ' + JSON.stringify(links[n]));
  check('유튜브', '학생에게만 광고가 나와도 끝나면 TV 자리로 감', !!await until(async () => (await peek(kids[0])).state === 1 && Math.abs(await gapOf(kids[0])) < 1, 25000), `${(await gapOf(kids[0])).toFixed(2)}초`);
  await sleep(5000);
  const gaps = await Promise.all(kids.map(gapOf));
  check('유튜브', '학생 4명 모두 TV와 0.5초 안쪽', gaps.every((g) => Math.abs(g) < 0.5), gaps.map((g) => g.toFixed(2)).join(', '));
  check('유튜브', '소리는 TV만', !(await peek(tv)).muted && (await Promise.all(kids.map(peek))).every((x) => x.muted));
  await shot(tv, 'yt-1-교사'); await shot(kids[0], 'yt-1-학생');
  await (await inside(kids[0], '.r-mirror iframe')).evaluate(() => { P.t -= 6; });
  check('유튜브', '6초 뒤처져도 다시 맞춰짐', !!await until(async () => Math.abs(await gapOf(kids[0])) < 0.5, 9000), `${(await gapOf(kids[0])).toFixed(2)}초`);
  await (await inside(tv, '.ytbox iframe')).evaluate(() => { P.t -= 15; });
  check('유튜브', 'TV에서 자리를 옮기면 학생도 따라감', !!await until(async () => Math.abs(await gapOf(kids[1])) < 0.5, 9000), `${(await gapOf(kids[1])).toFixed(2)}초`);
  if (stop) {
    await (await inside(tv, '.ytbox iframe')).evaluate((x) => { P.t = x - 3; }, stop);
    const ended = await until(() => tv.evaluate(() => !document.querySelector('.yte').hidden), 9000);
    const halt = await until(async () => (await Promise.all([tv, ...kids].map(peek))).every((x) => x.state === 2), 6000);
    const [e, f] = await Promise.all([peek(tv), peek(kids[0])]);
    check('유튜브', '정한 시각에 TV와 학생 모두 멈춤', ended && halt && Math.abs(f.t - e.t) < 1, `정한 시각 ${stop}초, TV ${e.t.toFixed(1)}초, 학생 ${f.t.toFixed(1)}초`);
  } else check('유튜브', '멈출 시각이 있는 단추가 이 장에 없음', false, JSON.stringify(links));
  await tv.locator('.ytbox .ytx').click();
  check('유튜브', 'TV에서 닫으면 학생 화면도 닫힘', await until(async () => !(await kids[0].locator('.r-mirror').count()) && !await session('tube')));
  const mini = panel.frames().find((f) => /panel=1/.test(f.url()));
  await mini.locator('.slide.r-on a.yt').first().click();
  check('유튜브', '조작판에서 누르면 TV에서 재생되고, 조작판에는 안 나옴', !!await until(async () => (await tv.locator('.ytbox').count()) === 1) && !(await mini.locator('.ytbox').count()));
  await mini.getByRole('button', { name: '영상 닫기' }).click();
  check('유튜브', '조작판에서 닫기', await until(async () => !(await tv.locator('.ytbox').count())));
  await db(`${S}/session/together`, 'PUT', false); await sleep(600);
  await kids[1].locator('.slide.r-on a.yt').first().click();
  check('유튜브', '함께보기를 끄면 학생이 스스로 재생', !!await until(async () => (await kids[1].locator('.ytbox').count()) === 1) && (await session('tube')) == null);
  await db(`${S}/session/together`, 'PUT', null);
  check('유튜브', '함께보기를 켜면 혼자 보던 영상은 닫힘', await until(async () => !(await kids[1].locator('.ytbox').count())));
  // 영상 주인이 다른 사이트에서 재생을 막은 영상
  await goSlide('s04');
  await tv.locator('.slide.r-on a.yt').first().click();
  check('막힌 영상', 'TV에 어떻게 보면 되는지 알려 줌', !!await until(() => tv.getByText("'유튜브에서 보기'를 눌러 주세요").count()));
  await shot(tv, 'yt-2-막힘-교사');
  check('막힌 영상', '학생 화면에는 오류 화면 대신 안내만', !!await until(async () => (await kids[0].getByText('이 영상은 TV로 함께 봐요').count()) && !(await kids[0].locator('.r-mirror').count())));
  await shot(kids[0], 'yt-2-막힘-학생');
  const shutPanel = panel.frames().find((f) => /panel=1/.test(f.url()));
  check('막힌 영상', '조작판에도 알려 주고 재생 단추는 숨김', !!await until(async () => /막힌 영상이에요/.test(await shutPanel.locator('.r-remote').innerText())) && !(await shutPanel.getByRole('button', { name: '재생하기' }).count()));
  await shutPanel.getByRole('button', { name: '영상 닫기' }).click();
  check('막힌 영상', '닫으면 모두 원래대로', !!await until(async () => !(await tv.locator('.ytbox').count()) && !await session('tube')));
}

if (only.includes('escape')) {
  // 1~3번은 1모둠, 4번은 2모둠으로 시작했다가 4번을 1모둠으로 옮겨요
  await db(`${S}/groupSets/mtest`, 'PUT', { method: 'free', count: 2, of: { 1: 1, 2: 1, 3: 1, 4: 2 }, lesson: '1-1-esc', made: Date.now() });
  await pick('1-1-esc');
  for (const p of [tv, ...kids]) { await p.waitForURL(/1-1-esc/); await p.waitForFunction(() => window._escape); }
  await db(`${S}/session/groupSet`, 'PUT', 'mtest'); await db(`${S}/session/groupAt`, 'PUT', Date.now());
  await until(() => kids[0].evaluate(() => !document.querySelector('.r-cover')));
  check('방탈출', '학생 화면 소리 꺼짐, TV는 켜짐', (await kids[0].evaluate(() => window.SM)) === 2 && (await tv.evaluate(() => window.SM)) !== 2);
  check('방탈출', "머리 위 번호가 '1번'", (await kids[0].evaluate(() => window.LAB)) === '1번', await kids[0].evaluate(() => window.LAB));
  const members = (k) => k.evaluate(() => window.GR?.members.join());
  check('방탈출', '접속한 모둠원만, 모두 같은 차례', !!await until(async () => (await members(kids[0])) === '1201,1202,1203' && (await members(kids[2])) === '1201,1202,1203'), await members(kids[0]));
  await db(`${S}/groupSets/mtest/of/4`, 'PUT', 1);
  check('방탈출', '모둠을 옮기면 바로 4명', !!await until(async () => (await members(kids[3])) === '1201,1202,1203,1204' && (await members(kids[0])) === '1201,1202,1203,1204'), await members(kids[3]));
  // 앞 방을 모두 푼 상태로 만들어 비밀 창고로
  for (const k of kids) await k.evaluate(() => { const s = _escape.getState(); s.ch = 0; s.met = 1; s.room = ROOMS.length - 2; for (const r of ROOMS) if (!r.bonus) for (const q of r.Q) s.rec[q.id] = { wrong: {}, tries: 1, hints: 0, ms: 0, done: true, skip: false, draft: null }; _escape.setState(s); });
  const vault = await kids[0].evaluate(() => ROOMS.find((r) => r.bonus).Q.map((q) => ({ id: q.id, a: q.a, n: q.o?.length })));
  await kids[0].evaluate((id) => _escape.open(id), vault[0].id);
  await kids[0].evaluate((id) => document.dispatchEvent(new CustomEvent('escape:open', { detail: { id } })), vault[0].id);
  const opened = (k) => k.evaluate(() => document.getElementById('mod').classList.contains('on') && document.getElementById('pt').textContent);
  check('방탈출', '한 명이 열면 모둠 4명 화면에 같은 문제가 열림', !!await until(async () => { const t = await Promise.all(kids.map(opened)); return t.every((x) => x && x === t[0]); }), String(await opened(kids[3])));
  await shot(kids[1], 'esc-1-비밀창고');
  const right = await kids[0].evaluate((id) => { const q = ROOMS.flatMap((r) => r.Q).find((x) => x.id === id); return JSON.stringify(q, (k, v) => (typeof v === 'string' && v.length > 120 ? v.slice(0, 40) : v)); }, vault[0].id);
  if (process.env.LOG) console.log(right);
  // 사람처럼 눌러요: 보기를 하나 고르고 확인
  const choose = async (k, list) => { const b = k.locator('#pz .pick'); for (let i = 0; i < await b.count(); i++) if ((await b.nth(i).getAttribute('aria-pressed') === 'true') !== list.includes(i)) await b.nth(i).click(); await k.locator('#go').click(); };
  const done = (k) => k.evaluate((id) => !!_escape.getState().rec[id]?.done, vault[0].id);
  const answer = [vault[0].a].flat(), miss = answer.length > 1 ? answer.slice(0, 1) : [0, 1];
  for (let i = 0; i < 3; i++) await choose(kids[i], miss);
  await sleep(1500);
  check('방탈출', '3명만 내면 아직 채점하지 않음', !(await done(kids[0])) && !Object.keys((await db(`${S}/escape/1-1-esc/log`)).data || {}).length, await kids[0].evaluate(() => document.getElementById('msg').textContent));
  await choose(kids[3], miss);
  const log = await until(async () => { const l = Object.values((await db(`${S}/escape/1-1-esc/log`)).data || {}); return l.length && l; });
  await sleep(2500);
  const logs = Object.values((await db(`${S}/escape/1-1-esc/log`)).data || {});
  check('방탈출', '4명이 같은 오답을 내면 함께 채점되고, 통계에는 한 번만 셈', !!log && logs.length === 1 && !logs[0].ok && logs[0].g === 1, JSON.stringify(logs));
  check('방탈출', '통계 기록에 학생 번호가 없음', logs.every((x) => Object.keys(x).sort().join() === 'at,g,ok,q,wrong'));
  for (const k of kids) await choose(k, answer);
  check('방탈출', '4명이 같은 정답을 내야 열림', !!await until(async () => (await Promise.all(kids.map(done))).every(Boolean)), (await Promise.all(kids.map(done))).join());
  await sleep(2500);
  // 이어 하기
  await kids[1].reload(); await kids[1].waitForFunction(() => window._escape && !document.querySelector('.r-cover'));
  check('방탈출', '다시 열어도 이어 하기', await until(async () => await done(kids[1])));
  const lens = await tc.newPage(); await lens.goto(`${SITE}/resonance-sci1/lessons/1-1-esc.html?live=grid&class=2`);
  await lens.locator('.r-esclog section').waitFor(); await sleep(600);
  const words = await lens.locator('.r-escboard').innerText();
  check('방탈출', '오답 통계: 문제마다 틀린 답과 비율, 모둠 이름만', /틀린 답 1번 \(50%\)/.test(words) && /1모둠/.test(words) && !/120\d|[1-4]번 학생/.test(words), words.replace(/\n/g, ' ').slice(0, 200));
  await shot(lens, 'esc-2-통계'); await lens.close();
  await db(`${S}/session/finish`, 'PUT', true);
  check('방탈출', "'끝내기'를 누르면 모두 정답표", !!await until(async () => (await Promise.all(kids.map((k) => k.evaluate(() => document.getElementById('rv').classList.contains('on'))))).every(Boolean)));
  await shot(kids[0], 'esc-3-정답표');
  await db(`${S}/session/finish`, 'PUT', null);
  check('방탈출', '끝내기를 취소하면 이어서 함', !!await until(async () => !(await kids[0].evaluate(() => document.getElementById('rv').classList.contains('on')))));
  await kids[3].context().close(); kids.pop();
  check('방탈출', '한 명이 나가면 남은 3명으로 바뀜', !!await until(async () => (await members(kids[0])) === '1201,1202,1203', 90000), await members(kids[0]));
  const spy = await kids[0].evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); const fb = await connect('student'), out = {}; for (const p of ['state/2', 'log', 'mark']) try { await fb.db.get(fb.at(`sci1/classes/2/escape/1-1-esc/${p}`)); out[p] = '읽힘'; } catch { out[p] = '막힘'; } return JSON.stringify(out); });
  check('방탈출', '학생은 다른 학생 기록과 통계를 못 읽음', !/읽힘/.test(spy), spy);
}
if (only.includes('lock')) {
  check('잠금', '수업 화면을 보여 주면 그 자료만 열림', !!await until(async () => (await openedNow()).split(',').includes(first)), await openedNow());
  if (!(await openedNow()).includes('esc')) {
    check('잠금', '1-1-01 수업 중: 다음 차시와 방탈출은 거절', (await reads(kids[0])) === 'OXX', await reads(kids[0]));
    await pick('1-1-esc'); for (const p of [tv, ...kids]) { await p.waitForURL(/1-1-esc/); await p.waitForFunction(() => window._escape); }
    check('잠금', '방탈출 수업을 열면 학생 모두에게 열림', !!await until(async () => (await openedNow()) === '1-1-01,1-1-esc'), await openedNow());
  }
}
await endClass(tv);
await Promise.all(kids.map((k) => k.waitForURL(HOME + '**').catch(() => {})));
await sleep(1500);
if (only.includes('lock')) {
  await db(`${S}/session/ended`, 'PUT', Date.now() - 61e3); // 끝난 뒤 1분의 마저 저장이 아니라, 주머니 쓰기로 되는지 봐요
  check('잠금', '수업 뒤: 수업한 자료만 받음', (await reads(early)) === 'OXO', await reads(early));
  const v = []; for (const id of ALL) v.push(await visit(early, id));
  check('잠금', '수업 뒤: 1-1-01과 방탈출은 열리고 안 한 1-1-02는 잠김', v.join() === '열림,잠김,열림', v.join());
  check('잠금', '수업하지 않은 다른 반은 여전히 거절', (await reads(other)) === 'XXX', await reads(other));
  await early.goto(HOME); await early.locator('.r-unit a.r-row').first().waitFor();
  check('잠금', '수업 뒤: 첫 화면에서 수업한 것만 누를 수 있음', (await early.locator('.r-unit a.r-row').count()) === 2 && (await early.getByText('수업 뒤에 열려요').count()) === 1);
  await early.getByRole('tab', { name: '나의 통통 과학 주머니' }).click(); await early.locator('.r-pocket').first().waitFor();
  const words = await early.locator('.r-pocket em').allInnerTexts();
  check('주머니', '수업 뒤: 통통 주머니 장만 쓸 수 있고 나머지는 보기만', words.length > 1 && words.filter((x) => /쓸 수 있음/.test(x)).length === 1 && words.filter((x) => /보기만/.test(x)).length === words.length - 1, words.join(' / '));
  await shot(early, 'lock-3-주머니');
  const sheetIds = JSON.parse(shelf['1-1-01'].sheets).filter((x) => x.after && x.cells.length).map((x) => x.id), bad = [];
  for (const id of sheetIds) {
    await early.goto('about:blank'); await early.goto(`${SITE}/resonance-sci1/lessons/1-1-01.html#${id}`);
    const cell = early.locator('.slide.r-on [data-blank][contenteditable]:not([contenteditable=false])').first();
    await cell.click(); await early.keyboard.type('집에서 고침');
    if (!await until(async () => JSON.stringify((await db(`${S}/sheets/1-1-01/${id}/5/blanks`)).data || {}).includes('집에서 고침'))) bad.push(id);
  }
  check('주머니', '수업 뒤: 통통 주머니 장에 고친 글이 저장됨', sheetIds.length === 1 && !bad.length, bad.join() || sheetIds.join());
  await db(`${S}/pocket/1-1-01/until`, 'PUT', Date.now() - 1000); await sleep(500);
  const late = await early.evaluate(async (id) => { const { connect } = await import('/resonance-engine/engine.js'); const fb = await connect('student'); try { await fb.db.set(fb.at(`sci1/classes/2/sheets/1-1-01/${id}/5/blanks/${id}-late`), 'x'); return '써짐'; } catch { return '막힘'; } }, sheetIds[0]);
  check('주머니', '선생님이 마감하면 더 못 고침', late === '막힘', late);
}
if (only.includes('store')) {
  for (const id of ALL) await db(`${S}/opened/${id}`, 'PUT', Date.now()); // 세 자료를 모두 수업한 반
  await db(`${S}/pocket/1-1-02/slides`, 'PUT', Object.fromEntries(JSON.parse(shelf['1-1-02'].sheets).map((x) => [x.id, { title: x.title, after: !!x.after }]))); // 수업을 시작하면 조작판이 넣는 것과 같아요
  const home = await (await context({ hasTouch: true })).newPage();
  await login(home, 1);
  await home.locator('.r-unit .r-row', { hasText: '방탈출' }).first().waitFor();
  await until(async () => (await home.locator('.r-unit a.r-row').count()) === 3);
  const rows = await home.locator('.r-unit a.r-row strong').allInnerTexts();
  check('자료', '학생 첫 화면: 1-1-01, 1-1-02, 방탈출 차례', rows.length === 3 && /방탈출/.test(rows[2]), rows.join(' / '));
  await shot(home, 'home');
  await home.goto(`${SITE}/resonance-sci1/lessons/1-1-02.html#s26`);
  await home.locator('.slide.r-on').waitFor();
  const open = () => home.locator('.slide.r-on [data-blank][contenteditable]:not([contenteditable=false])').count(), other = JSON.parse(shelf['1-1-02'].sheets).find((x) => !x.after && x.cells.length).id;
  check('차시', '집에서: 정한 장에서 열리고 통통 주머니 장은 쓸 수 있음', (await now(home)).id === 's26' && !!await until(async () => /칸을 눌러 쓰면/.test(await home.locator('.r-save').innerText()) && await open()));
  await home.goto('about:blank'); await home.goto(`${SITE}/resonance-sci1/lessons/1-1-02.html#${other}`); await home.locator('.slide.r-on').waitFor();
  check('차시', '집에서: 나머지 활동지는 보기만', (await now(home)).id === other && !!await until(async () => /수업 중에만 써요/.test(await home.locator('.r-save').innerText())) && !(await open()), other);
  check('차시', '집에서도 소리는 꺼진 채 시작', (await home.evaluate(() => SOUND.mode())) === 2);
  await home.goto(`${SITE}/resonance-sci1/lessons/1-2-01.html`);
  check('자료', '아직 안 올린 차시는 열리지 않고 안내가 나옴', await until(() => home.getByText('아직 수업에서 열지 않은 자료예요').count()));
}
await finish();
