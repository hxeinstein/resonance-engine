// 학생 로그인, 활동지 자동 저장, 나의 통통 과학 주머니, 교사의 암호·글 화면 시험(진짜 화면으로).
// 준비는 run.mjs와 같아요. 실행: node students.mjs
import { check, sleep, db, context, current, panel, startClass, endClass, login, typeCode, join, path, HERE, SITE, HOME, finish, mkdir, tc } from './setup.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
process.env.LESSON = path.join(HERE, 'lesson-sheet.html');
await mkdir(path.join(HERE, 'shots'), { recursive: true });
const shot = (p, name) => p.screenshot({ path: path.join(HERE, `shots/${name}.png`) });
const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await sleep(50); } return false; };
const tablet = { hasTouch: true, isMobile: true, viewport: { width: 1280, height: 800 } }, phone = { hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } };
const fresh = async (o = tablet) => (await context(o)).newPage();
const S = 'sci1/classes/2', LESSON = `${SITE}/resonance-sci1/lessons/1-1-01.html`;
const text = async (num, cell, slide = 's04') => (await db(`${S}/sheets/1-1-01/${slide}/${num}/blanks/${cell}`)).data;
const cell = (p, id) => p.locator(`.r-stage [data-blank="${id}"]`);
const badge = (p) => p.locator('.r-save').innerText();
const says = (p, t) => p.getByText(t).first().waitFor({ timeout: 6000 }).then(() => true, () => false);

// ---------- 로그인하지 않으면 자료를 못 봄 ----------
const a = await fresh();
await a.goto(HOME); await a.locator('.r-login').waitFor();
check('자료', '첫 화면에 차시 목록 대신 로그인이 나옴', !(await a.locator('.r-row').count()));
await shot(a, 'login');
await a.goto(`${LESSON}#s02`);
check('자료', '차시 주소를 바로 열어도 로그인이 덮고 있음', await until(() => a.locator('.r-cover .r-login').isVisible()));
await shot(a, 'login-lesson');

// ---------- 첫 암호 ----------
await panel.getByRole('button', { name: '2반', exact: true }).click(); check('명단', '따로 정하지 않은 반은 20명', await says(panel, '20명')); await db('sci1/roster/2/count', 'PUT', 20); await panel.evaluate(() => localStorage.setItem('resonance.sci1.names.2', '1 옛이름'));
const { tv, code } = await startClass(2);
await a.goto(HOME);
const sid = async (p, v) => { await p.getByLabel('학번').fill(v); await p.getByRole('button', { name: '다음' }).click(); };
await sid(a, '2203');
check('첫 암호', '없는 학번은 안내', await says(a, '학번 네 자리를 다시 확인해 주세요'));
await sid(a, '1203'); await a.getByText('처음이네요').waitFor(); await shot(a, 'login-new');
const make = async (p, c, x, y = x) => { await p.getByLabel('수업 코드').fill(c); await p.getByLabel('새 암호').fill(x); await p.getByLabel('한 번 더').fill(y); await p.getByRole('button', { name: '암호 정하기' }).click(); };
for (const bad of ['0000', '1234', '9876', '1212']) { await make(a, code, bad); check('첫 암호', `쉬운 암호 ${bad} 거절`, await says(a, /쓸 수 없어요/)); await a.getByRole('button', { name: '뒤로' }).click(); await sid(a, '1203'); await a.getByText('처음이네요').waitFor(); }
await make(a, code, '1203'); check('첫 암호', '내 학번은 거절', await says(a, '내 학번은 암호로 쓸 수 없어요'));
await make(a, code, '5937', '5938'); check('첫 암호', '두 번 넣은 암호가 다르면 거절', await says(a, '두 암호가 달라요'));
await make(a, code === '4444' ? '5555' : '4444', '5937'); check('첫 암호', '수업 코드가 틀리면 거절', await says(a, '지금 수업 코드가 아니거나'));
await make(a, code, '5937'); await a.waitForURL(/live=student/); await a.locator('.r-chip').waitFor();
check('첫 암호', '정하면 번호를 고르지 않고 바로 수업으로', (await a.locator('.r-chip').innerText()).startsWith('2반 3번'));
const raw = JSON.stringify((await db('pins')).data);
check('보안', '저장된 것에 암호가 그대로 없음', !raw.includes('"5937"') && /"1203":"[0-9a-f]{64}"/.test(raw));
const over = await fresh(); await over.goto(HOME); await sid(over, '1225'); await make(over, code, '5937');
check('첫 암호', '인원수(20명)를 넘는 번호는 거절', await says(over, '우리 반에 없는 번호'));

// ---------- 활동지 쓰기 ----------
const b = await fresh(); await join(b, code, 4);
await tv.getByRole('button', { name: '수업 화면 보기' }).click();
const show = async (id) => { for (let i = 0; i < 12 && (await current(tv)) !== id; i++) { await tv.keyboard.press('ArrowRight'); await sleep(200); } await until(async () => (await current(a)) === id); };
await show('s04'); await until(async () => (await cell(a, 's04-order').getAttribute('contenteditable')) !== 'false');
await cell(a, 's04-order').click(); await a.keyboard.type('심장, 하루'); await a.keyboard.press('Enter'); await a.keyboard.type('지구의 나이');
const t0 = Date.now(); await until(async () => (await text(3, 's04-order')) === '심장, 하루\n지구의 나이');
check('활동지', '저장 단추 없이 저절로 저장', (await text(3, 's04-order')) === '심장, 하루\n지구의 나이', `다 쓰고 ${((Date.now() - t0) / 1000).toFixed(1)}초 뒤`);
check('활동지', "'저장됨'이 보임", await until(async () => (await badge(a)).includes('저장됨')));
await cell(a, 's04-done').check(); await cell(a, 's04-why').fill('10만 배');
check('활동지', '체크 칸과 여러 줄 칸도 저장', await until(async () => (await text(3, 's04-done')) === '1' && (await text(3, 's04-why')) === '10만 배'));
await shot(a, 'sheet-live');
check('활동지', '친구 화면에는 내 글이 안 보임', (await cell(b, 's04-order').innerText()).trim() === '');
await cell(b, 's04-order').click(); await b.keyboard.type('넷째 학생 =1+1');
await cell(a, 's04-why').focus(); await a.keyboard.press('End'); await a.keyboard.type(' 크다');
await tv.keyboard.press('ArrowRight'); await sleep(900); // 쓰는 도중에 선생님이 다음 장으로 넘김
check('활동지', '쓰다가 장이 넘어가도 저장', (await text(3, 's04-why')) === '10만 배 크다' && (await text(4, 's04-order')) === '넷째 학생 =1+1');
await until(async () => (await cell(a, 's05-sum').getAttribute('contenteditable')) !== 'false');
await cell(a, 's05-sum').click(); await a.keyboard.type('마지막 순간');
await endClass(tv); // 저장을 기다리지 않고 바로 수업 끝
check('수업 끝', '쓰던 글까지 저장하고 자동 로그아웃', await until(() => a.locator('.r-login').isVisible(), 9000) && (await text(3, 's05-sum', 's05')) === '마지막 순간' && (await a.getByText('수업이 끝나서 로그아웃했어요').isVisible()));
await shot(a, 'logout');
check('수업 끝', '서버의 로그인 기록도 지워짐', await until(async () => !(await db('pins/sci1/signin')).data));
await a.goto(LESSON);
check('수업 끝', '다음 사람은 로그인 없이 자료를 못 봄', await until(() => a.locator('.r-cover .r-login').isVisible()));

// ---------- 집에서 휴대폰으로 ----------
const h = await fresh(phone);
await login(h, 3);
await h.getByRole('tab', { name: '나의 통통 과학 주머니' }).click(); await h.locator('.r-pocket').first().waitFor();
const list = (await h.locator('.r-pocket').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
check('주머니', '통통 주머니 장은 쓸 수 있고, 나머지 활동지는 보기만', list.length === 2 && /규모 정하기 3칸 썼어요 쓸 수 있음$/.test(list[0]) && /보기만 · 수업 중에만 써요$/.test(list[1]), list.join(' / '));
check('주머니', '휴대폰에서 가로로 넘치지 않음', await h.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await shot(h, 'pocket');
await h.locator('.r-pocket').first().click(); await h.waitForURL(/#s04/);
check('집에서', '태블릿에서 쓰던 글이 그대로 나옴', await until(async () => (await cell(h, 's04-order').innerText()) === '심장, 하루\n지구의 나이' && (await cell(h, 's04-done').isChecked())));
await until(async () => (await cell(h, 's04-order').getAttribute('contenteditable')) !== 'false');
await cell(h, 's04-order').click(); await h.locator('.r-write textarea').waitFor();
await h.keyboard.type(' (46억 년)'); await sleep(1500); await shot(h, 'home-big');
check('집에서', '같은 곳에 이어서 저장', await until(async () => (await text(3, 's04-order')).endsWith('지구의 나이 (46억 년)')));
check('집에서', '휴대폰에서는 큰 글쓰기 창으로 쓰고, 닫으면 활동지에도 보임', await h.locator('.r-write').isVisible() && (await h.getByRole('button', { name: '다 썼어요' }).click(), await cell(h, 's04-order').innerText()).endsWith('(46억 년)') && !(await h.locator('.r-write').count()));
await shot(h, 'home-write');
await h.goto(`${LESSON}#s05`); await h.reload();
check('집에서', '나머지 활동지는 내 글이 보이지만 못 고침(글칸, 펜, 글상자)', await until(async () => (await cell(h, 's05-sum').innerText()) === '마지막 순간' && (await badge(h)).includes('수업 중에만 써요')) && (await cell(h, 's05-sum').getAttribute('contenteditable')) === 'false' && !(await h.getByRole('button', { name: '펜', exact: true }).isVisible()) && !(await h.getByRole('button', { name: '글상자', exact: true }).isVisible()));
await db(`${S}/session/ended`, 'PUT', Date.now() - 61e3); // 끝난 뒤 1분의 마저 저장이 지난 다음
const force = (slide, what, body) => h.evaluate(async ([p, v]) => { const { connect } = await import('/resonance-engine/engine.js'); const fb = await connect('student'); try { await fb.db.set(fb.at(p), v); return '써짐'; } catch { return '막힘'; } }, [`${S}/sheets/1-1-01/${slide}/3/${what}`, body]);
const line = { pts: '1,1,2,2', color: '#000000', width: 4 }, memo = { x: 1, y: 1, text: 'a', size: 32, color: '#000000' };
const tried = [await force('s05', 'blanks/s05-sum', 'x'), await force('s05', 'strokes/x', line), await force('s05', 'texts/x', memo), await force('s04', 'blanks/s04-zz', 'x'), await force('s04', 'blanks/s04-zz', null)];
check('집에서', '데이터베이스도 나머지 활동지를 막고, 통통 주머니 장은 받음', tried.join() === '막힘,막힘,막힘,써짐,써짐', tried.join());
const tab2 = await h.context().newPage(); await tab2.goto(LESSON);
check('집에서', '브라우저를 닫고 새로 열면 다시 로그인', await until(() => tab2.locator('.r-cover .r-login').isVisible())); await tab2.close();

// ---------- 교사: 글 모아 보기 ----------
await tc.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: SITE });
await panel.setViewportSize({ width: 1400, height: 1000 });
const go = (name) => panel.getByRole('navigation', { name: '조작판 화면' }).getByRole('button', { name }).click();
await go('활동지 글'); await panel.getByText('쓴 번호 2명').first().waitFor(); await shot(panel, 'works');
const page = (await panel.locator('.t-page').innerText()).replace(/\s+/g, ' ');
check('글 모아 보기', '쓴 번호와 안 쓴 번호', page.includes('쓴 번호 2명 3, 4') && page.includes('안 쓴 번호 18명 1 옛이름, 2, 5'));
check('글 모아 보기', '질문별로 답이 모임', page.includes('짧은 시간부터 쓰기 (2명)') && page.includes('넷째 학생 =1+1') && page.includes('마지막 순간'));
await panel.getByRole('button', { name: '복사', exact: true }).click(); await panel.getByText('칸을 복사했어요').waitFor();
const clip = await panel.evaluate(() => navigator.clipboard.readText().then((t) => t.replace(/\r\n/g, '\n')));
check('글 모아 보기', '표로 복사(줄바꿈 칸은 묶음)', clip.startsWith('학번\t이름\t차시\t활동지\t질문\t답') && clip.includes('"심장, 하루\n지구의 나이 (46억 년)"'));
await panel.getByRole('tab', { name: '학생 한 명 보기' }).click(); await panel.locator('.t-small .t-seat', { hasText: /^3$/ }).click();
const one = (await panel.locator('.t-page').innerText()).replace(/\s+/g, ' ');
check('글 모아 보기', '학생 한 명 글만 보임', one.includes('2반 3번 · 4칸') && one.includes('(46억 년)') && !one.includes('넷째 학생')); await shot(panel, 'works-one');
// 시험용 크롬의 내려받기는 몇 분씩 걸릴 때가 있어서, 만든 파일을 페이지에서 바로 꺼내 저장해요.
await panel.evaluate(() => {
  const make = URL.createObjectURL.bind(URL), old = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = (b) => { window.__blob = b; return make(b); };
  HTMLAnchorElement.prototype.click = function () { if (this.download) window.__name = this.download; else old.call(this); };
});
const grab = async (name) => {
  await panel.evaluate(() => { window.__name = null; });
  await panel.getByRole('button', { name, exact: true }).click(); await panel.waitForFunction(() => window.__name);
  const [file, body] = await panel.evaluate(async () => [window.__name, [...new Uint8Array(await window.__blob.arrayBuffer())]]);
  const f = path.join(HERE, `shots/${file}`); writeFileSync(f, Buffer.from(body)); return { f, name: file };
};
const x1 = await grab('엑셀 받기'), x2 = await grab('2반 전체 엑셀 받기');
// 압축하지 않은 zip이라 안의 표 글이 그대로 읽혀요.
const inside = (f) => readFileSync(f, 'utf8');
const i1 = inside(x1.f), i2 = inside(x2.f);
check('엑셀', '학생 한 명 파일', x1.name.startsWith('1203 활동지 글') && i1.includes('>1203<') && !i1.includes('>1204<') && i1.includes('(46억 년)'), x1.name);
check('엑셀', '반 전체 파일', i2.includes('>1203<') && i2.includes('>1204<') && i2.includes('>넷째 학생 =1+1<'), x2.name);

// 차시 파일이 바뀌어 칸 이름이 없어져도 쓴 글이 보임
await db(`${S}/sheets/1-1-01/s04/3/blanks/s04-old`, 'PUT', '옛 칸에 쓴 글'); await db(`${S}/sheets/1-1-01/s09/3/blanks/s09-x`, 'PUT', '빠진 장에 쓴 글');
await panel.getByRole('button', { name: '새로 고침' }).click();
check('글 모아 보기', '자료가 바뀌어 없어진 칸의 글도 보임', await says(panel, '옛 칸에 쓴 글') && await says(panel, '빠진 장에 쓴 글'));

// ---------- 마감 ----------
await h.goto(`${LESSON}#s04`); await h.reload(); await until(async () => (await cell(h, 's04-order').getAttribute('contenteditable')) !== 'false');
await panel.getByRole('tab', { name: '차시별로 보기' }).click(); await panel.getByRole('button', { name: '지금 마감' }).click(); await panel.getByText('마감됨').waitFor();
check('마감', '마감하면 열려 있던 학생 화면도 보기만으로', await until(async () => (await badge(h)).includes('마감됐어요') && (await cell(h, 's04-order').getAttribute('contenteditable')) === 'false'));
await panel.getByRole('button', { name: '다시 열기' }).click();
check('마감', '다시 열면 또 쓸 수 있음', await until(async () => (await cell(h, 's04-order').getAttribute('contenteditable')) !== 'false'));
await panel.getByRole('button', { name: '이 시각에 마감' }).click(); await panel.getByText('에 마감').first().waitFor();
const due = (await db(`${S}/pocket/1-1-01/until`)).data;
check('마감', '정한 시각이 저장되고 그때까지는 열림', due > Date.now() + 6 * 864e5 && (await cell(h, 's04-order').getAttribute('contenteditable')) !== 'false'); await shot(panel, 'due');

// 예전에 모두 '수업 뒤에도'로 들어간 주머니도 '활동지 글'을 열면 바로잡혀요.
await db(`${S}/pocket/1-1-01/slides/s05/after`, 'PUT', true); await panel.getByRole('button', { name: '새로 고침' }).click();
check('주머니', '예전에 잘못 열린 활동지도 바로잡히고 마감 시각과 글은 남음', await until(async () => (await db(`${S}/pocket/1-1-01/slides/s05/after`)).data === false) && (await db(`${S}/pocket/1-1-01/until`)).data === due && (await text(3, 's05-sum', 's05')) === '마지막 순간');

// ---------- 잠금, 초기화, 잠깐 열기 ----------
const w = await fresh(); await w.goto(HOME); await sid(w, '1203');
const tryPin = async (v) => { await w.getByLabel('암호', { exact: true }).fill(v); await w.getByRole('button', { name: '로그인' }).click(); };
for (let i = 1; i <= 4; i++) { await tryPin('8642'); await w.getByText(`${i}번 틀렸어요`).waitFor(); }
await tryPin('8642'); check('잠금', '5번 틀리면 막힘', await says(w, '5번 틀려서 막혔어요. 10분 뒤에'));
await tryPin('5937'); await sleep(500); check('잠금', '맞는 암호도 막힘', (await w.getByText('막혔어요').isVisible()) && (await w.locator('.r-login').isVisible()));
await go('명단·암호'); await panel.getByText('암호 정함 2명 · 안 정함 18명').waitFor(); await shot(panel, 'pins');
const seat = panel.locator('.t-page .t-seat', { hasText: /^3/ }).first();
check('암호 화면', '잠긴 번호와 안 정한 번호 표시', (await seat.innerText()).includes('잠김') && (await panel.locator('.t-page .t-seat.dup').count()) === 18);
await seat.click(); check('암호 화면', '잠긴 번호는 잠금만 풀거나 초기화할 수 있음', (await panel.getByRole('button', { name: '잠금만 풀기' }).count()) === 1 && (await panel.getByRole('button', { name: '암호 초기화' }).count()) === 1);
await panel.getByRole('button', { name: '암호 초기화' }).click(); await panel.getByRole('button', { name: '정말 초기화할까요?' }).click();
await panel.getByRole('button', { name: '잠깐 열기(10분)' }).waitFor();
check('초기화', '집에서 쓰던 기기도 로그아웃', await until(() => h.locator('.r-login').isVisible()));
check('초기화', '써 둔 글은 남음', (await text(3, 's04-order')).includes('46억'));
await panel.getByRole('button', { name: '잠깐 열기(10분)' }).click(); await panel.locator('.t-pick .t-code').waitFor(); await shot(panel, 'pins-open');
const ticket = await panel.locator('.t-pick .t-code').innerText();
await w.goto(HOME); await sid(w, '1203'); await w.getByText('처음이네요').waitFor(); await make(w, ticket, '2580'); await w.locator('.r-tabs').waitFor();
check('잠깐 열기', '일회용 번호로 수업 시간이 아닐 때 새 암호를 정함', await until(async () => (await seat.innerText()).includes('정함') && !(await seat.innerText()).includes('안')));
await w.goto(`${LESSON}#s04`);
check('잠깐 열기', '새 암호로도 예전 글이 이어짐', await until(async () => (await cell(w, 's04-order').innerText()).includes('46억')));

// ---------- 오래 안 쓰면 로그아웃 ----------
await w.clock.install(); await w.goto(HOME); await w.locator('.r-tabs').waitFor(); await sleep(800);
await w.clock.fastForward(19.2 * 60e3); check('자동 로그아웃', '20분 안 쓰면 1분 전에 알려 줌', await says(w, '1분 뒤에 로그아웃해요'));
await w.clock.fastForward(70e3); check('자동 로그아웃', '그대로 두면 로그아웃', await until(() => w.locator('.r-login').isVisible()));

// ---------- 같은 태블릿을 다음 반이 이어 쓰기, 수업 중 첫 화면에 있던 학생 ----------
await go('수업');
const c3 = await startClass(3);
await join(a, c3.code, 7); check('다음 반', '앞 학생이 쓴 태블릿에 다른 반 학생이 들어감', (await a.locator('.r-chip').innerText()).startsWith('3반 7번'));
const wrong = await fresh(); await login(wrong, 4, { cls: 2 }); await typeCode(wrong, c3.code);
check('다음 반', '다른 반 코드로는 못 들어감', await says(wrong, '2반의 지금 수업 코드가 아니에요'));
await a.goto(HOME); await a.locator('.r-tabs').waitFor(); await sleep(500);
await endClass(c3.tv);
check('수업 끝', '첫 화면에 나와 있던 학생도 로그아웃', await until(() => a.locator('.r-login').isVisible()));

// ---------- 새 학년도 ----------
await go('활동지 글'); await panel.getByText('새 학년도 준비').click();
check('새 학년도', '엑셀을 받기 전에는 비울 수 없음', await panel.getByRole('button', { name: '모두 비우기' }).isDisabled());
const all = await grab('① 8개 반 글 엑셀로 받기'), ia = inside(all.f);
check('새 학년도', '8개 반 글을 한 파일로 받음', (ia.match(/<worksheet/g) || []).length === 8 && ia.includes('46억'));
await db('sci1/roster/2/out/20', 'PUT', true); await panel.getByRole('button', { name: '모두 비우기' }).click(); await panel.getByText("'비우기'라고 써 주세요").waitFor();
await panel.getByLabel('확인 글자').fill('비우기'); await panel.getByRole('button', { name: '모두 비우기' }).click(); await panel.getByText('모두 비웠어요').waitFor();
check('새 학년도', '작년에 빠진 번호와 이 컴퓨터의 이름도 비워짐', !(await db('sci1/roster/2/out')).data && !(await panel.evaluate(() => localStorage.getItem('resonance.sci1.names.2'))));
const rest = (await db('')).data;
check('새 학년도', '학생 글과 암호만 비워지고 진도는 남음', !rest.pins && !rest.sci1.classes['2'].sheets && !rest.sci1.classes['2'].pocket && !!rest.sci1.classes['2'].progress && rest.sci1.roster['2'].count === 20, Object.keys(rest).join());
await finish();
