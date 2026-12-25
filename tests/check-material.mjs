// 새 수업자료 하나를 올리기 전에 확인해요: 올리기 → 잠금 → 교사·학생 화면 맞추기 → 저장 → 수업 뒤.
// 실행: node check-material.mjs "자료 파일 경로"   (에뮬레이터를 먼저 켜요: emulators.ps1)
// 자료 파일과 화면 사진은 이 저장소에 두지 않아요. SHOTS에 저장소 밖의 폴더를 넣으면 사진을 남겨요.
process.env.SHELL_PAGES = '1';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const FILE = process.argv[2] && resolve(process.argv[2]);
if (!FILE || !existsSync(FILE)) { console.log('자료 파일 경로를 넣어 주세요.'); process.exit(2); }
const { path, SITE, check, sleep, db, context, panel, startClass, endClass, login, join, HOME, finish } = await import('./setup.mjs');
const until = async (fn, ms = 12000) => { const end = Date.now() + ms; let v; while (Date.now() < end) { try { v = await fn(); if (v) return v; } catch { /* 아직 */ } await sleep(150); } return v; };
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) }); };
const S = 'sci1/classes/2';

// ---------- 올리기 ----------
await panel.getByRole('button', { name: '자료', exact: true }).click();
// 과목 탭: 자료 폴더 이름(통합과학1, 통합과학2)으로 골라요. 폴더 이름이 다르면 BOOK에 적어요.
const BOOK = process.env.BOOK || /통합과학\d/.exec(path.dirname(FILE).normalize('NFC'))?.[0];
if (BOOK) await panel.getByRole('tab', { name: BOOK }).click();
await panel.locator('input[type=file][multiple]').setInputFiles([FILE]);
const said = await until(async () => { const t = await panel.locator('main.t-page .r-msg').innerText(); return t && !/올리는 중/.test(t) && t; }, 60000);
const shelf = (await db('shelf/sci1')).data || {}, id = Object.keys(shelf)[0], info = shelf[id];
check('자료', '파일이 차시를 스스로 찾아 올라감', !!id, id ? `${id} · ${info.pages}장 · ${(info.size / 1e6).toFixed(1)}MB` : said);
if (!id) await finish();
if (BOOK) check('자료', `${BOOK} 탭의 차시로 올라감`, JSON.parse(await readFile(new URL('../../resonance-sci1/course.json', import.meta.url), 'utf8')).units.find((u) => u.lessons.some((l) => l.id === id))?.book === BOOK, said);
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
  // 비밀 창고: 1모둠 4명이 함께 풀어요. 문제마다 오답 한 번, 정답 한 번.
  const team = [kid];
  for (let n = 2; n <= 4; n++) { const k = await (await context({ hasTouch: true })).newPage(); await login(k, n, { code }); await k.waitForFunction(() => window._escape && !document.querySelector('.r-cover')); team.push(k); }
  await db(`${S}/groupSets/mtest`, 'PUT', { method: 'free', count: 1, of: { 1: 1, 2: 1, 3: 1, 4: 1 }, lesson: id, made: Date.now() });
  await db(`${S}/session/groupSet`, 'PUT', 'mtest'); await db(`${S}/session/groupAt`, 'PUT', Date.now());
  const every = (fn, arg) => until(async () => (await Promise.all(team.map((k) => k.evaluate(fn, arg)))).every(Boolean));
  check('모둠', '접속한 모둠원 4명이 모두 같은 차례', !!await every(() => window.GR?.members.join() === '1201,1202,1203,1204'));
  for (const k of team) await k.evaluate(() => { const s = _escape.getState(); s.ch = 0; s.met = 1; s.room = ROOMS.length - 2; for (const r of ROOMS) if (!r.bonus) for (const q of r.Q) s.rec[q.id] = { wrong: {}, tries: 1, hints: 0, ms: 0, done: true, skip: false, draft: null }; _escape.setState(s); });
  const vault = await kid.evaluate(() => ROOMS.filter((r) => r.bonus).flatMap((r) => r.Q).map((q) => ({ id: q.id, a: [q.a].flat() })));
  const choose = async (k, list) => { const b = k.locator('#pz .pick'); for (let i = 0; i < await b.count(); i++) if ((await b.nth(i).getAttribute('aria-pressed') === 'true') !== list.includes(i)) await b.nth(i).click(); await k.locator('#go').click(); };
  const logs = async (q) => Object.values((await db(`${S}/escape/${id}/log`)).data || {}).filter((x) => x.q === q), stuck = [];
  for (const [i, q] of vault.entries()) {
    try {
      await kid.evaluate((x) => { _escape.open(x); document.dispatchEvent(new CustomEvent('escape:open', { detail: { id: x } })); }, q.id);
      if (!await every(() => document.getElementById('mod').classList.contains('on') && document.querySelectorAll('#pz .pick').length > 1)) throw new Error('모둠원 화면에 안 열림');
      if (!i) await shot(team[1], `${id}-비밀창고`);
      const miss = q.a.length > 1 ? q.a.slice(0, 1) : [0, 1];
      for (const k of team.slice(0, 3)) await choose(k, miss);
      await sleep(1200);
      if ((await logs(q.id)).length) throw new Error('3명만 냈는데 채점됨');
      await choose(team[3], miss);
      if (!await until(async () => (await logs(q.id)).length === 1)) throw new Error('같은 오답이 한 번으로 안 셈');
      await sleep(2500);
      for (const k of team) await choose(k, q.a);
      if (!await every((x) => !!_escape.getState().rec[x]?.done, q.id)) throw new Error('같은 정답을 내도 안 열림');
      await sleep(4500); // 낸 답은 4초 뒤에 거둬요
    } catch (e) { stuck.push(`${q.id}: ${e.message.split('\n')[0]}`); break; }
  }
  check('모둠', `비밀 창고 ${vault.length}문제: 3명은 안 되고, 4명이 같은 정답이면 열림`, !stuck.length, stuck.join(' / '));
  await db(`${S}/session/finish`, 'PUT', true);
  check('방탈출', "'끝내기'를 누르면 모두 정답표", !!await every(() => document.getElementById('rv').classList.contains('on')));
  await shot(kid, `${id}-정답표`);
  await db(`${S}/session/finish`, 'PUT', null);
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
    // 선생님도 TV에서 이 장의 모든 칸을 채울 수 있어야 해요.
    const spots = tv.locator('.slide.r-on [data-blank]'), stuck = [];
    for (const c of s.cells) {
      const n = tv.locator(`.slide.r-on [data-blank="${c.id}"]`);
      // 단추로 칸을 바꿔 보여 주는 장(가설마다 다른 칸)은 그 칸이 나올 때까지 단추를 눌러요.
      for (const b of await tv.locator('.slide.r-on button').all()) { if (await n.isVisible()) break; await b.click({ timeout: 1500 }).catch(() => {}); }
      try { await n.click({ timeout: 2500 }); if (!c.tick) await tv.keyboard.type('답'); } catch { stuck.push(c.id); }
    }
    const kept = async () => (await db(`${S}/extras/answers/${id}/${s.id}/blanks`)).data || {};
    await until(async () => { const k = await kept(); return s.cells.every((c) => k[c.id]); }, 6000);
    const got = await kept(), none = s.cells.filter((c) => !got[c.id]).map((c) => c.id);
    check('선생님 답', `${s.id}: TV에서 모든 칸을 채우고 저장됨`, !none.length && !stuck.length && (await now(tv)).id === s.id, none.concat(stuck).join(' ') || `${await spots.count()}칸`);
  }
  const tubes = slides.flatMap((s) => s.tubes.map((t) => `${s.id} ${t.yt} ${t.s || 0}~${t.e || '끝'}`));
  console.log(`유튜브(실제 사이트에서 눈으로 확인): ${tubes.join(' / ') || '없음'}`);
}
check('잠금', '수업 화면을 보여 주면 그 반에 열림', !!await until(async () => Object.keys((await db(`${S}/opened`)).data || {}).includes(id)));

// ---------- 수업 뒤 ----------
await endClass(tv); await kid.waitForURL(`${HOME}**`).catch(() => {});
check('잠금', '수업 뒤에는 그 반 학생이 열 수 있음', (await locked(home)) === '열림');
if (game) {
  const order = JSON.parse(await readFile(new URL('../../resonance-sci1/course.json', import.meta.url), 'utf8')).units.flatMap((u) => u.lessons.map((l) => l.id)), next = order[order.indexOf(id) + 1];
  if (next) await db(`shelf/sci1/${next}`, 'PUT', { name: `${next}.html`, size: 1, kind: 'lesson', pages: 1, sheets: '[]', at: Date.now() }); // 다음 차시가 올라와 있는 것처럼
  const picked = () => panel.getByLabel('차시', { exact: true }).inputValue();
  check('조작판', next ? `방탈출 뒤에는 다음 차시(${next})가 골라져 있음` : '마지막 방탈출 뒤에는 그대로', !!await until(async () => (await picked()) === (next || id)), `${await picked()} · ${await panel.locator('.t-last').innerText()}`);
  const button = panel.locator('.t-classes button').nth(1);
  check('조작판', '반 단추에 방탈출을 한 날짜가 나옴', !!await until(async () => /★방탈출 \d+\/\d+/.test(await button.innerText())), (await button.innerText()).replace(/\s+/g, ' '));
}
// 휴대폰에서는 글칸이 작아서 큰 창이 떠야 쓸 수 있어요. 활동지마다 첫 칸을 써 봐요.
if (!game) {
  await home.setViewportSize({ width: 800, height: 360 });
  const all = JSON.parse(info.sheets).filter((x) => x.cells.length), papers = all.filter((x) => x.after), bad = [], open = [];
  for (const s of all.filter((x) => !x.after)) {
    await home.goto('about:blank'); await home.goto(`${url}#${s.id}`);
    if (!await until(async () => /수업 중에만 써요/.test(await home.locator('.r-save').innerText()), 8000) || await home.locator('.slide.r-on [data-blank][contenteditable]:not([contenteditable=false]), .slide.r-on textarea[data-blank]:enabled').count()) open.push(s.id);
  }
  check('수업 뒤', '나머지 활동지는 열리지만 보기만', !open.length, open.join(', ') || `${all.length - papers.length}장`);
  for (const s of papers) {
    await home.goto('about:blank'); await home.goto(`${url}#${s.id}`);
    try {
      await home.locator('.r-save', { hasText: '칸을 눌러 쓰면' }).waitFor(); // 쓴 글을 불러오기 전에 누르면 아직 못 써요
      await home.locator('.slide.r-on [data-blank][contenteditable]:not([contenteditable=false]), .slide.r-on textarea[data-blank]:enabled').first().click();
      await home.locator('.r-write textarea').fill('휴대폰 답', { timeout: 4000 }); await home.getByRole('button', { name: '다 썼어요' }).click();
      if (!await until(async () => JSON.stringify((await db(`${S}/sheets/${id}/${s.id}/5/blanks`)).data || {}).includes('휴대폰 답'), 6000)) bad.push(`${s.id} 저장`);
    } catch { bad.push(`${s.id} 큰 창`); }
  }
  check('휴대폰', '집에서 휴대폰으로 통통 주머니 장에 쓰면 큰 창이 뜨고 저장됨', !!papers.length && !bad.length, bad.join(', ') || papers.map((x) => x.id).join(' '));
}
await finish();
