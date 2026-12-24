// 새 수업자료 하나를 올리기 전에 확인해요: 올리기 → 잠금 → 교사·학생 화면 맞추기 → 저장 → 수업 뒤.
// 실행: node check-material.mjs "자료 파일 경로"   (에뮬레이터를 먼저 켜요: emulators.ps1)
// 자료 파일과 화면 사진은 이 저장소에 두지 않아요. SHOTS에 저장소 밖의 폴더를 넣으면 사진을 남겨요.
process.env.SHELL_PAGES = '1';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
const FILE = process.argv[2] && resolve(process.argv[2]);
if (!FILE || !existsSync(FILE)) { console.log('자료 파일 경로를 넣어 주세요.'); process.exit(2); }
const { path, SITE, check, sleep, db, context, panel, startClass, endClass, login, join, HOME, finish } = await import('./setup.mjs');
const until = async (fn, ms = 12000) => { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch { /* 아직 */ } await sleep(150); } return v; };
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) }); };
const S = 'sci1/classes/2';

// ---------- 올리기 ----------
await panel.getByRole('button', { name: '자료', exact: true }).click();
await panel.locator('input[type=file][multiple]').setInputFiles([FILE]);
const said = await until(async () => { const t = await panel.locator('main.t-page .r-msg').innerText(); return t && !/올리는 중/.test(t) && t; }, 60000);
const shelf = (await db('shelf/sci1')).data || {}, id = Object.keys(shelf)[0], info = shelf[id];
check('자료', '파일이 차시를 스스로 찾아 올라감', !!id, id ? `${id} · ${info.pages}장 · ${(info.size / 1e6).toFixed(1)}MB` : said);
if (!id) await finish();
const game = info.kind === 'escape', url = `${SITE}/resonance-sci1/lessons/${id}.html`;
const locked = async (page) => { await page.goto(url); return until(() => page.evaluate(() => (document.body.innerText.includes('아직 수업에서 열지 않은 자료예요') ? '잠김' : (window._escape || document.querySelector('.slide.r-on')) && !document.querySelector('.r-first') ? '열림' : ''))); };

// ---------- 수업 전 ----------
const home = await (await context()).newPage();
await login(home, 5, { cls: 2 });
check('잠금', '수업 전에는 학생이 열 수 없음', (await locked(home)) === '잠김');

// ---------- 수업 중 ----------
await panel.getByRole('button', { name: '수업', exact: true }).click();
await panel.getByRole('button', { name: '2반', exact: true }).click();
await panel.getByLabel('차시', { exact: true }).selectOption(id);
const { tv, code } = await startClass(2), kid = await (await context({ hasTouch: true })).newPage();
await tv.setViewportSize({ width: 1600, height: 900 });
if (game) {
  await login(kid, 1, { code });
  await kid.waitForFunction(() => window._escape); await tv.waitForFunction(() => window._escape);
  await tv.getByRole('button', { name: '수업 화면 보기' }).click();
  check('방탈출', '학생 화면이 열리고 소리가 꺼짐', !!await until(() => kid.evaluate(() => !document.querySelector('.r-cover') && window.SM === 2)));
  check('방탈출', '비밀 창고와 문제 목록을 엔진이 읽음', await kid.evaluate(() => Array.isArray(window.ROOMS) && ROOMS.some((r) => r.bonus) && ROOMS.flatMap((r) => r.Q).every((q) => q.id)));
  check('방탈출', '저장과 불러오기가 같음', await kid.evaluate(() => { const a = JSON.stringify(_escape.getState()); _escape.setState(JSON.parse(a)); return Object.keys(JSON.parse(a)).join() === Object.keys(_escape.getState()).join(); }));
  await shot(tv, `${id}-교사`); await shot(kid, `${id}-학생`);
} else {
  await join(kid, code, 1);
  await tv.getByRole('button', { name: '수업 화면 보기' }).click();
  const now = (page) => page.evaluate(() => { const s = document.querySelector('.slide.r-on'); return s && { id: s.dataset.id, on: s.querySelectorAll('.rs-on').length, open: s.querySelectorAll('.rs-open').length, state: JSON.stringify(s._anim?.getState?.() ?? null) }; });
  const go = async (sid) => { await db(S, 'PATCH', { 'session/slide': sid, 'session/step': null, 'session/open': null, 'session/anim': null }); const ok = await until(async () => (await now(tv))?.id === sid && (await now(kid))?.id === sid, 5000); await sleep(200); return ok; };
  await until(async () => await now(kid));
  check('소리', '학생 화면은 꺼짐, TV는 켜짐', (await kid.evaluate(() => window.SOUND?.mode())) === 2 && (await tv.evaluate(() => window.SOUND?.mode())) === 0);
  const slides = await tv.evaluate(() => [...document.querySelectorAll('section.slide')].map((s) => ({ id: s.dataset.id, type: s.dataset.type, steps: +s.dataset.steps || 0, solo: 'solo' in s.dataset, api: !!s._anim?.getState, box: !!s.querySelector('.box [data-step]'), tubes: [...s.querySelectorAll('a.yt')].map((a) => a.dataset) })));
  const wrong = [];
  for (const s of slides) {
    if (!await go(s.id)) { wrong.push(`${s.id} 넘기기`); continue; }
    if (!s.steps) continue;
    await db(`${S}/session/step`, 'PUT', s.steps);
    if (!await until(async () => { const [a, b] = [await now(tv), await now(kid)]; return a.on === b.on && a.on > 0; }, 4000)) wrong.push(`${s.id} 단계`);
  }
  check('화면', `모든 장(${slides.length})과 단계가 교사·학생 같음`, !wrong.length, wrong.join(', '));
  const boxed = slides.find((s) => s.box);
  if (boxed) { await go(boxed.id); await tv.locator('.slide.r-on .box:has([data-step])').first().click(); check('화면', '빈칸을 누르면 학생 화면도 그 칸만 열림', await until(async () => (await now(kid)).open === 1 && (await now(tv)).open === 1), boxed.id); }
  for (const s of slides.filter((x) => x.type === 'anim')) {
    await go(s.id);
    const before = (await now(tv)).state, area = tv.locator('.slide.r-on');
    for (const b of (await area.locator('button:visible, .cd:visible').all()).slice(0, 5)) { await b.click({ timeout: 1500 }).catch(() => {}); await sleep(200); }
    for (const r of (await area.locator('input[type=range]:visible').all()).slice(0, 2)) await r.evaluate((n) => { n.value = +n.min + (n.max - n.min) * 0.4; n.dispatchEvent(new Event('input', { bubbles: true })); }).catch(() => {});
    const same = (x, y) => { const f = (o) => JSON.stringify(JSON.parse(o), (k, v) => (k === 'v' || k === 't' ? undefined : v)); return f(x) === f(y); };
    await sleep(1200); await until(async () => same((await now(tv)).state, (await now(kid)).state), 3000);
    const a = await now(tv), b = await now(kid);
    if (s.solo) check('실험', `${s.id}: 각자 조작하는 장`, s.api, s.api ? '' : '상태를 읽는 기능(_anim)이 없음');
    else check('실험', `${s.id}: 학생 화면이 교사 화면과 같음`, s.api && same(a.state, b.state), !s.api ? '상태를 읽는 기능(_anim)이 없음' : a.state === before ? '눌러도 상태가 안 바뀜: 눈으로 확인' : '바뀐 상태 확인');
    await shot(tv, `${id}-${s.id}-교사`); await shot(kid, `${id}-${s.id}-학생`);
  }
  const sheets = JSON.parse(info.sheets).filter((x) => x.cells.length);
  for (const s of sheets) {
    await go(s.id);
    await kid.locator('.slide.r-on [data-blank][contenteditable]:not([contenteditable=false]), .slide.r-on textarea[data-blank]:enabled').first().click(); await kid.keyboard.type('시험 답');
    check('활동지', `${s.id}: 쓰면 저장됨`, await until(async () => JSON.stringify((await db(`${S}/sheets/${id}/${s.id}/1/blanks`)).data || {}).includes('시험 답')), `${s.cells.length}칸`);
  }
  const tubes = slides.flatMap((s) => s.tubes.map((t) => `${s.id} ${t.yt} ${t.s || 0}~${t.e || '끝'}`));
  console.log(`유튜브(실제 사이트에서 눈으로 확인): ${tubes.join(' / ') || '없음'}`);
}
check('잠금', '수업 화면을 보여 주면 그 반에 열림', !!await until(async () => Object.keys((await db(`${S}/opened`)).data || {}).includes(id)));

// ---------- 수업 뒤 ----------
await endClass(tv); await kid.waitForURL(`${HOME}**`).catch(() => {});
check('잠금', '수업 뒤에는 그 반 학생이 열 수 있음', (await locked(home)) === '열림');
await finish();
