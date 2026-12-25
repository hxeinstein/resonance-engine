// HI-Science 엔진 자동 시험(1단계 추가 기능): 대기 화면, 함께보기, 여백·확대, 펜 도구, 빈 판서 장, 활동지 저장 구조.
// 준비는 run.mjs와 같아요. 실행: node class.mjs
import { check, sleep, db, authCall, context, slow, normal, current, inkPixels, panel, startClass, endClass, login, join, draw, path, HERE, finish, mkdir } from './setup.mjs';

await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const R = 'sci1/classes/4';
const get = async (p) => (await db(`${R}/${p}`)).data;
const until = async (fn, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(50); } return false; };
const tool = (name) => tv.getByRole('button', { name, exact: true }).click();
const view = (p) => p.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector('.r-world')).transform), s = m.a, b = Math.min(innerWidth / 1600, innerHeight / 900); return { z: s / b, x: (innerWidth / 2 - m.e) / s, y: (innerHeight / 2 - m.f) / s }; });
const near = (a, b) => Math.abs(a.z - b.z) < 0.01 && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
const notes = (p) => p.locator('.r-note').allInnerTexts();
const strokes = async (slide) => Object.values((await get(`ink/1-1-01/${slide}/teacher`)) || {});
const status = (p) => p.locator('.r-status').innerText();

// ---------- 대기 화면 ----------
await panel.getByRole('button', { name: '4반', exact: true }).click();
await db('sci1/roster/4/count', 'PUT', 5);
await panel.getByLabel('수업 공지').fill('교과서 14쪽을 펴 두세요');
const { tv, code } = await startClass(4);
const kids = await Promise.all([1, 2].map(async (n) => { const p = await (await context()).newPage(); await join(p, code, n); return p; }));
await until(async () => (await tv.locator('.r-present .on').count()) === 2);
const wait = (await tv.locator('.r-wait').innerText()).replace(/\s+/g, ' ');
check('대기', '시계·제목·주제·공지·코드가 보임', /\d+:\d\d/.test(wait) && ['시간과 공간', '자연을 시간과 공간의 규모로', '교과서 14쪽', code].every((t) => wait.includes(t)));
check('대기', '접속·미접속 번호', wait.includes('접속 2명 · 미접속 3명') && (await tv.locator('.r-present span').count()) === 5, '5명 중 2명 접속');
const kidWait = await kids[0].locator('.r-cover').innerText();
check('대기', '학생 대기 화면에는 코드·번호 없이 제목과 공지만', kidWait.includes('교과서 14쪽') && !kidWait.includes(code) && !(await kids[0].locator('.r-present').count()) && (await status(kids[0])) === '수업 기다리는 중');
await shot(tv, 'wait-tv'); await shot(kids[0], 'wait-student'); await panel.setViewportSize({ width: 1600, height: 900 }); await shot(panel, 'panel-new');
await panel.getByLabel('수업 공지').fill('필통을 준비하세요'); await panel.getByRole('button', { name: '명단 고치기' }).focus();
check('대기', '공지를 고치면 바로 바뀜', await until(async () => (await tv.locator('.r-notice').innerText()) === '필통을 준비하세요'));
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
check('대기', '수업 화면을 열면 학생도 함께 열리고 TV에 학생 정보가 없음', await until(async () => !(await kids[0].locator('.r-cover').count())) && !(await tv.locator('.r-present').count()));
check('상태', "학생 화면 위쪽에 '선생님 따라보기 중'", (await status(kids[0])) === '선생님 따라보기 중');

// ---------- 확대와 여백(확대 같이 보기를 켜고) ----------
await panel.getByRole('switch', { name: /확대 같이 보기/ }).click(); await sleep(300);
await tool('확대'); await tool('확대'); await sleep(500);
let a = await view(tv);
check('확대', '교사가 확대하면 학생도 같은 곳을 같은 크기로', a.z > 1.5 && near(a, await view(kids[0])), `${a.z.toFixed(2)}배`);
await tool('손(끌어서 옮기기)');
await tv.mouse.move(700, 300); await tv.mouse.down(); await tv.mouse.move(500, 250, { steps: 8 }); await tv.mouse.up(); await sleep(500);
const b = await view(tv);
check('확대', '손 도구로 옮기면 학생도 따라감', b.x > a.x + 100 && near(b, await view(kids[0])), `가로 ${a.x.toFixed(0)} → ${b.x.toFixed(0)}`);
check('확대', '조작판의 작은 화면도 같은 곳', await until(async () => near(b, await view(await (await panel.locator('iframe').elementHandle()).contentFrame()))));
await tool('화면에 맞춤'); await sleep(400);
check('확대', '맞춤을 누르면 모두 처음 크기로', near(await view(tv), { z: 1, x: 800, y: 450 }) && near(await view(kids[0]), { z: 1, x: 800, y: 450 }));
check('여백', '1배에서는 축소가 안 눌림', await tv.getByRole('button', { name: '축소', exact: true }).isDisabled());
const pull = async (x0, x1) => { if ((await tv.getByRole('button', { name: '손(끌어서 옮기기)' }).getAttribute('aria-pressed')) !== 'true') await tool('손(끌어서 옮기기)'); await tv.mouse.move(x0, 300); await tv.mouse.down(); await tv.mouse.move(x1, 300, { steps: 6 }); await tv.mouse.up(); await sleep(400); };
await pull(300, 900);
a = await view(tv);
check('여백', '1배에서 손 도구로 끌면 여백이 나오고 학생도 같음', a.z === 1 && Math.abs(a.x - 50) < 3 && near(a, await view(kids[0])), `가로 가운데 ${a.x.toFixed(0)}`);
await tool('펜'); await draw(tv, [60, 350, 200, 360]);
await pull(1100, 100); await pull(1100, 900);
await tool('펜'); await draw(tv, [1100, 350, 1230, 360]); await sleep(400);
const xs = (await strokes('s01')).map((s) => Number(s.pts.split(',')[0]));
check('여백', '왼쪽·오른쪽 여백에 쓴 필기가 저장되고 학생에게 보임', xs.some((x) => x < 0 && x >= -800) && xs.some((x) => x > 1600 && x <= 2400) && (await inkPixels(kids[0])) > 0, `시작 가로 ${xs.join(', ')}`);
await shot(tv, 'margin'); await shot(kids[0], 'margin-student');
await tool('화면에 맞춤'); await sleep(300);

// ---------- 펜 도구 ----------
await tv.keyboard.press('ArrowRight'); await sleep(300);
check('확대', '장을 넘기면 다시 맞춤', near(await view(kids[0]), { z: 1, x: 800, y: 450 }));
await tool('굵기 굵게'); await tool('점선'); await draw(tv, [200, 200, 600, 210]);
await tool('점선'); await tool('굵기 가늘게'); await draw(tv, [200, 300, 600, 310]);
await tool('형광펜'); await tool('색 2'); await draw(tv, [200, 400, 600, 410]); await sleep(400);
let s = await strokes('s02');
check('펜', '점선·굵기·형광펜이 저장됨', s.length === 3 && s[0].dash && s[0].width === 16 && !s[1].dash && s[1].width === 4 && s[2].hi === true && s[2].color === '#5dea2f', s.map((k) => `${k.hi ? '형광 ' : ''}${k.dash ? '점선 ' : ''}${k.width}`).join(' / '));
const p1 = await inkPixels(tv), p2 = await inkPixels(kids[0]);
check('펜', '형광펜 기본색은 형광색 네 가지, 펜 색과 따로 기억', (await tv.locator('.r-color[aria-pressed=true]').first().getAttribute('title')) === '연두' && (await tv.locator('.r-row2 .r-color .r-dot').evaluateAll((l) => l.slice(0, 4).map((n) => n.style.background))).join('|') === 'rgb(255, 229, 0)|rgb(93, 234, 47)|rgb(255, 95, 183)|rgb(47, 200, 255)');
check('펜', '학생 화면에도 똑같이', Math.abs(p1 - p2) < p1 * 0.05, `${p1} / ${p2}px`);
await tool('되돌리기'); await sleep(300);
check('되돌리기', '마지막 획이 사라짐', (await strokes('s02')).length === 2);
await tool('다시하기'); await sleep(300);
check('되돌리기', '다시하기로 돌아옴', (await strokes('s02')).length === 3);
// 모든 색 고르기와 지우개 크기
await tool('모든 색'); const field = tv.locator('.r-shade'), fb = await field.boundingBox();
await tv.locator('.r-hue').evaluate((n) => { n.value = 280; n.dispatchEvent(new Event('input', { bubbles: true })); });
await tv.mouse.click(fb.x + fb.width * 0.9, fb.y + fb.height * 0.3); await shot(tv, 'palette-marker');
await draw(tv, [900, 150, 1100, 160]); await sleep(400);
const wild = (await strokes('s02')).at(-1).color;
check('펜', '무지개에서 고른 색으로 칠해지고, 쓰기 시작하면 색판이 닫힘', /^#[0-9a-f]{6}$/.test(wild) && wild !== '#5dea2f' && !(await field.isVisible()), wild);
await tool('되돌리기'); await tool('펜'); await sleep(200);
check('펜', '펜은 원래 고른 색 그대로', (await tv.locator('.r-color[aria-label="색 1"]').getAttribute('aria-pressed')) === 'true');
await tool('지우개'); await shot(tv, 'eraser');
check('지우개', '크기 세 가지와 전체 지우기가 보임', (await tv.locator('.r-row2 button:visible').count()) === 4);
const rubAt = async (y) => { await tv.mouse.move(400, y); await tv.mouse.down(); await tv.mouse.move(430, y, { steps: 4 }); await tv.mouse.up(); await sleep(400); return (await strokes('s02')).length; };
await tool('작게 지우기'); const small = await rubAt(245);
await tool('크게 지우기'); const big = await rubAt(245);
check('지우개', '같은 자리에서 작게는 안 닿고 크게는 지움', small === 3 && big < 3, `작게 ${small}획 남음, 크게 ${big}획 남음`);
await tool('되돌리기'); await tool('보통 지우기'); await tool('지우개');
await tool('지우개'); await tv.mouse.move(400, 180); await tv.mouse.down(); await tv.mouse.move(400, 440, { steps: 20 }); await tv.mouse.up(); await sleep(300);
check('되돌리기', '지우개로 지운 세 획을 한 번에 되돌림', (await strokes('s02')).length === 0 && (await tool('되돌리기'), await sleep(300), (await strokes('s02')).length === 3));

await tool('글상자'); await tv.mouse.click(700, 200); await tv.keyboard.type('가속도 = 속도 변화'); await tv.keyboard.press('Enter'); await tv.keyboard.type('둘째 줄');
check('글상자', '쓰는 동안에도 학생에게 보임', await until(async () => (await notes(kids[0])).some((t) => t.includes('둘째 줄')), 2500));
await tv.mouse.click(700, 600); await sleep(300); // 다른 곳을 눌러 끝내기
check('글상자', '다른 곳을 누르면 끝나고 새 글상자는 안 생김', (await notes(tv)).length === 1 && (await notes(kids[0])).join() === '가속도 = 속도 변화\n둘째 줄');
await tool('메모'); await tv.mouse.click(1000, 200); await tv.keyboard.type('숙제: 17쪽'); await tool('메모'); await sleep(300);
check('메모', '포스트잇 메모가 학생에게도 보임', (await kids[0].locator('.r-memo').innerText()) === '숙제: 17쪽');
await shot(tv, 'tools'); await shot(kids[0], 'tools-student');
await tool('글상자');
const n0 = Object.values(await get('ink/1-1-01/s02/texts')).find((t) => t.memo);
await tv.mouse.move(1060, 260); await tv.mouse.down(); await tv.mouse.move(1000, 330, { steps: 6 }); await tv.mouse.up(); await sleep(300);
const n1 = Object.values(await get('ink/1-1-01/s02/texts')).find((t) => t.memo);
check('메모', '끌어서 옮기기', n1.x < n0.x && n1.y > n0.y && n1.text === n0.text, `${n0.x},${n0.y} → ${n1.x},${n1.y}`);
await tv.mouse.click(740, 215); await tv.keyboard.press('Control+A'); await tv.keyboard.press('Backspace'); await tv.mouse.click(700, 600); await sleep(300);
check('글상자', '글을 다 지우면 글상자도 사라짐', (await notes(kids[0])).length === 1);
await tool('되돌리기'); await sleep(300);
check('글상자', '지운 글상자를 되돌림', (await notes(kids[0])).length === 2);
await tool('글상자');

// ---------- 빈 판서 장 ----------
await tool('빈 판서 장 끼우기');
await until(async () => /^b/.test(await current(kids[0])));
const board = await current(tv);
check('판서 장', '지금 장 바로 뒤에 끼워지고 학생도 이동', /^b/.test(board) && (await current(kids[0])) === board && (await tv.locator('.r-count').innerText()) === '3 / 5');
await tool('펜'); await draw(tv, [300, 300, 800, 320]); await sleep(300);
await tv.keyboard.press('ArrowRight'); await sleep(300);
check('판서 장', '다음으로 넘기면 원래 다음 장', (await current(kids[0])) === 's03');
await tv.keyboard.press('ArrowLeft'); await sleep(300);
const late = await (await context()).newPage(); await join(late, code, 3); await sleep(500);
check('판서 장', '늦게 들어온 학생도 판서 장과 필기를 봄', (await current(late)) === board && (await inkPixels(late)) > 0);

// ---------- 함께보기 끄기 ----------
await panel.getByRole('switch', { name: /^함께보기/ }).click();
await until(async () => (await status(kids[0])) === '스스로 보는 중');
await kids[0].keyboard.press('ArrowRight'); await sleep(200);
check('함께보기', '끄면 학생이 스스로 넘김', (await current(kids[0])) === 's03' && (await kids[0].getByRole('button', { name: '다음 슬라이드' }).isVisible()) && (await current(tv)) === board && (await current(kids[1])) === board);
await kids[0].locator('.slide.r-on').getByRole('button', { name: '재생' }).click(); await sleep(200);
check('함께보기', '끄면 움직이는 자료도 직접 조작', await kids[0].evaluate(() => document.querySelector('.slide.r-on')._anim.getState().playing));
await tv.keyboard.press('ArrowLeft'); await sleep(400);
check('함께보기', '꺼진 동안 교사가 넘겨도 학생은 그대로', (await current(tv)) === 's02' && (await current(kids[0])) === 's03');
await shot(kids[0], 'alone');
await tv.locator('.r-joint').click();
check('함께보기', '발표 화면에서 다시 켜면 모두 교사 화면으로', await until(async () => (await current(kids[0])) === 's02' && (await current(kids[1])) === 's02' && !(await kids[0].getByRole('button', { name: '다음 슬라이드' }).isVisible())));

// ---------- 규칙 ----------
const who = (p) => p.evaluate(async () => { const { connect } = await import('/resonance-engine/engine.js'); return (await connect('student')).au.currentUser.getIdToken(); });
const tok = await who(kids[0]), tok2 = await who(kids[1]), anon = await authCall('signUp', { returnSecureToken: true });
const st = { pts: '1,1,2,2', color: '#000000', width: 4 };
const put = async (p, body, t) => (await db(`${R}/${p}`, 'PUT', body, t)).status;
for (const [name, p, body, t] of [
  ['학생이 함께보기 끄기', 'session/together', false, tok], ['학생이 확대 바꾸기', 'session/view', { z: 2, x: 1, y: 1 }, tok],
  ['학생이 판서 장 끼우기', 'boards/1-1-01/bx', { after: 's01', at: 1 }, tok], ['학생이 교사 글상자 쓰기', 'ink/1-1-01/s02/texts/x', { x: 1, y: 1, text: 'a', size: 32, color: '#000000' }, tok],
  ['학생이 남의 활동지 빈칸 쓰기', 'sheets/1-1-01/s04/2/blanks/s04-why', '몰래', tok], ['학생이 남의 활동지 필기 쓰기', 'sheets/1-1-01/s04/2/strokes/x', st, tok],
  ['다른 슬라이드 이름의 빈칸 쓰기', 'sheets/1-1-01/s04/1/blanks/s02-why', 'a', tok], ['지금 수업이 아닌 차시에 쓰기', 'sheets/1-1-02/s04/1/blanks/s04-why', 'a', tok],
  ['활동지에 정하지 않은 내용 쓰기', 'sheets/1-1-01/s04/1/name', '홍길동', tok], ['들어오지 않은 사람이 활동지 쓰기', 'sheets/1-1-01/s04/1/blanks/s04-why', 'a', anon.idToken],
]) { const r = await put(p, body, t); check('규칙', `막힘: ${name}`, r === 401, `응답 ${r}`); }
const mine = 'sheets/1-1-01/s04/1';
check('활동지', '학생은 자기 번호 칸에 빈칸 글과 필기를 저장', (await put(`${mine}/blanks/s04-why`, '세포가 10만 배', tok)) === 200 && (await put(`${mine}/strokes/a`, st, tok)) === 200);
check('활동지', '다른 학생은 내 활동지를 못 봄', (await db(`${R}/${mine}`, 'GET', undefined, tok2)).status === 401);

// ---------- 느린 기기 ----------
await tool('형광펜');
await slow(tv, '교사 창');
await tv.evaluate(() => { window.__f = []; let l = performance.now(); const t = (n) => { window.__f.push(n - l); l = n; window.__r = requestAnimationFrame(t); }; window.__r = requestAnimationFrame(t); });
for (let i = 0; i < 3; i++) { await draw(tv, [200, 250 + i * 80, 1000, 260 + i * 80], 60); await sleep(200); }
const f = await tv.evaluate(() => { cancelAnimationFrame(window.__r); const x = window.__f.slice(1).sort((p, q) => p - q); return x[Math.floor(x.length * 0.95)]; });
check('느린 기기', '6배 느리게: 형광펜으로 쓰는 동안 화면 갱신', f <= 60, `95% ${f.toFixed(0)}ms`);
await normal(tv);
await slow(kids[0], '학생 창');
await kids[0].evaluate(() => { window.__f = []; let l = performance.now(); const t = (n) => { window.__f.push(n - l); l = n; window.__r = requestAnimationFrame(t); }; window.__r = requestAnimationFrame(t); });
for (let i = 0; i < 4; i++) { await tool(i % 2 ? '축소' : '확대'); await sleep(300); }
const z = await kids[0].evaluate(() => { cancelAnimationFrame(window.__r); return window.__f.slice(1).sort((p, q) => q - p).slice(0, 4).map(Math.round); });
check('느린 기기', '6배 느리게: 확대할 때 학생 화면의 가장 긴 멈춤', z[0] < 200, `긴 순서로 ${z.join(', ')}ms`);
await normal(kids[0]);

// ---------- 판서 장 빼기, 수업 끝, 다시 시작 ----------
await tv.keyboard.press('ArrowRight'); await sleep(300);
await tool('빈 판서 장 끼우기'); await until(async () => (await current(tv)) !== board && /^b/.test(await current(tv)));
const second = await current(tv);
await tool('이 장 빼기'); await tv.getByRole('button', { name: '필기까지 지울까요?' }).click();
check('판서 장', '두 번 눌러 빼면 앞 장으로 돌아감', await until(async () => (await current(tv)) === board && (await current(kids[0])) === board) && !(await get(`boards/1-1-01/${second}`)));
await endClass(tv);
await kids[0].locator('.r-login').waitFor(); await login(kids[0], 1);
await kids[0].goto(`https://hxeinstein.github.io/resonance-sci1/lessons/1-1-01.html?ink=1#${board}`); const t0 = Date.now();
check('복습', '수업 뒤 우리 반 필기·글상자·판서 장을 다시 봄', await until(async () => (await current(kids[0])) === board && (await inkPixels(kids[0])) > 0, 10000), `불러오는 데 ${((Date.now() - t0) / 1000).toFixed(1)}초`);
await kids[0].keyboard.press('ArrowLeft'); await sleep(300);
check('복습', '글상자와 메모도 보임', (await notes(kids[0])).length === 2);
await kids[0].getByRole('button', { name: '우리 반 필기' }).click(); await sleep(200);
check('복습', '우리 반 필기를 끄면 판서 장도 빠짐', (await kids[0].locator('.r-count').innerText()).endsWith('/ 4'));
const left = await get('session');
check('저장', '끝나면 대기·공지·확대·함께보기 상태가 지워짐', !['wait', 'notice', 'view', 'together', 'zoomTogether', 'code', 'anim'].some((k) => k in left));
check('활동지', '수업이 끝나도 활동지 기록이 남고 본인은 볼 수 있음', (await db(`${R}/${mine}`, 'GET', undefined, tok)).data?.blanks?.['s04-why'] === '세포가 10만 배');
await db(`${R}/session/ended`, 'PUT', Date.now() - 61e3); // 끝나고 1분은 쓰던 글을 마저 저장할 수 있어요
check('규칙', '막힘: 수업이 끝난 뒤 통통 주머니가 아닌 활동지 고치기', (await put(`${mine}/blanks/s04-why`, '몰래', tok)) === 401);
await db(`${R}/pocket/${mine.split('/')[1]}/slides/s04/after`, 'PUT', true); // 통통 주머니 장이라면
check('규칙', '수업이 끝난 뒤에도 통통 주머니 장은 고칠 수 있음', (await put(`${mine}/blanks/s04-why`, '바꿈', tok)) === 200);
const due = `${R}/pocket/${mine.split('/')[1]}/until`;
await db(due, 'PUT', Date.now() - 1000);
check('규칙', '막힘: 마감한 뒤 활동지 고치기', (await put(`${mine}/blanks/s04-why`, '또 바꿈', tok)) === 401);
await db(due, 'PUT', null);
const again = await startClass(4);
await again.tv.getByRole('button', { name: '수업 화면 보기' }).click(); await sleep(500);
check('판서 장', '다음 시간에 같은 반을 열면 판서 장에서 이어짐', (await current(again.tv)) === board && (await inkPixels(again.tv)) > 0);
await endClass(again.tv);
const other = await startClass(5);
await other.tv.getByRole('button', { name: '수업 화면 보기' }).click(); await sleep(400);
check('판서 장', '다른 반에는 안 보임', (await other.tv.locator('.r-count').innerText()).endsWith('/ 4'));
await endClass(other.tv);
await finish();
