// 로그인·주머니 보안 규칙 시험. 화면 없이 데이터베이스에 바로 써 보며 뚫리는지 확인해요(에뮬레이터만 켜면 돼요).
import { readFile } from 'node:fs/promises';
const AUTH = 'http://127.0.0.1:9099', DB = 'http://127.0.0.1:9000', NS = `demo-pins-${process.pid}`;
const admin = { Authorization: 'Bearer owner' }, TS = { '.sv': 'timestamp' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let good = 0, bad = 0;
const check = (name, ok, detail = '') => { ok ? good++ : bad++; console.log(`${ok ? '통과' : '실패'} | ${name}${detail ? ` | ${detail}` : ''}`); };
const db = async (p, method = 'GET', body, token) => {
  const r = await fetch(`${DB}/${p}.json?${new URLSearchParams({ ns: NS, ...(token ? { auth: token } : {}) })}`, { method, headers: token ? {} : admin, body: body === undefined ? undefined : JSON.stringify(body) });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
};
const call = async (what, body) => (await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:${what}?key=demo-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
const anon = () => call('signUp', { returnSecureToken: true });
const teacher = await call('signInWithIdp', { requestUri: 'http://localhost', returnSecureToken: true, postBody: `providerId=google.com&id_token=${encodeURIComponent(JSON.stringify({ sub: 'teacher@example.com', email: 'teacher@example.com', email_verified: true }))}` });
const T = teacher.idToken;
const rules = (await readFile(new URL('../database.rules.json', import.meta.url), 'utf8')).replace(/auth\.uid === '[^']+'/g, `auth.uid === '${teacher.localId}'`);
const put = await fetch(`${DB}/.settings/rules.json?ns=${NS}`, { method: 'PUT', headers: admin, body: rules });
if (!put.ok) throw new Error(`규칙 오류: ${await put.text()}`);

const [A, B, C, D] = await Promise.all([anon(), anon(), anon(), anon()]);
const P = 'pins/sci1', R = 'sci1/classes/2';
const h = (n) => String(n).repeat(64).slice(0, 64), soon = (min = 100) => Date.now() + min * 60e3;
const sidOf = (c, n) => `1${c}${String(n).padStart(2, '0')}`;
const sign = (c, n, code, more = {}) => ({ sid: sidOf(c, n), cls: String(c), num: n, at: TS, until: soon(), ...(code && { code }), ...more });
const setPin = (who, c, n, hash, code) => db(P, 'PATCH', { [`secret/${sidOf(c, n)}`]: hash, [`pinset/${c}/${n}`]: true, [`signin/${who.localId}`]: sign(c, n, code) }, who.idToken);
const state = async (sid) => (await db(`${P}/fail/${sid}`)).data || { n: 0, total: 0 };
async function guess(who, sid, hash, n, total) {
  const s = await state(sid);
  return db(P, 'PATCH', { [`guess/${who.localId}`]: { sid, hash, at: TS }, [`fail/${sid}`]: { n: n ?? (s.n >= 5 ? 1 : s.n + 1), total: total ?? s.total + 1, at: TS } }, who.idToken);
}
const enter = (who, c, n) => db(P, 'PATCH', { [`signin/${who.localId}`]: sign(c, n), [`fail/${sidOf(c, n)}`]: null, [`guess/${who.localId}`]: null }, who.idToken);
const login = async (who, c, n, hash) => (await guess(who, sidOf(c, n), hash)).ok && (await enter(who, c, n)).ok;
const live = (code, lesson = 'L1') => db('sci1', 'PATCH', { [`codes/${code}`]: { cls: '2', at: TS }, 'classes/2/session': { live: true, code, lesson, slide: 's04', at: TS } }, T);
const stop = (code) => db('sci1', 'PATCH', { [`codes/${code}`]: null, 'classes/2/session/live': false, 'classes/2/session/code': null, 'classes/2/session/last': code, 'classes/2/session/ended': TS }, T);
const joinIn = (who, n, code) => db(`${R}/members/${who.localId}`, 'PUT', { num: n, code }, who.idToken);
const write = (who, n, text, slide = 's04', lesson = 'L1') => db(`${R}/sheets/${lesson}/${slide}/${n}/blanks/${slide}-why`, 'PUT', text, who.idToken);

// 2반은 인원을 정하지 않아서 기본값 20명이에요.

// ---------- 첫 암호 ----------
check('수업이 없으면 첫 암호를 못 정함', !(await setPin(A, 2, 3, h(1), '4821')).ok);
await live('4821');
check('수업 코드가 틀리면 못 정함', !(await setPin(A, 2, 3, h(1), '4822')).ok);
check('코드 없이 못 정함', !(await setPin(A, 2, 3, h(1))).ok);
check('다른 반 학번으로 이 반 코드를 쓰면 못 정함', !(await setPin(A, 3, 3, h(1), '4821')).ok);
check('인원수(20명)에 없는 21번은 못 정함', !(await setPin(A, 2, 21, h(1), '4821')).ok);
check('암호를 그대로 저장하려 하면 막힘', !(await setPin(A, 2, 3, '5937', '4821')).ok);
check('암호만 따로 쓰면 막힘', !(await db(`${P}/secret/1203`, 'PUT', h(1), A.idToken)).ok);
check('로그인 표시만 따로 쓰면 막힘', !(await db(`${P}/signin/${A.localId}`, 'PUT', sign(2, 3, '4821'), A.idToken)).ok);
const one = await setPin(A, 2, 3, h(1), '4821');
check('수업 중에 맞는 코드로 첫 암호를 정함', one.ok, JSON.stringify(one.data).slice(0, 80));
check('이미 정한 암호를 다른 사람이 바꾸지 못함', !(await setPin(B, 2, 3, h(2), '4821')).ok);
check('본인도 규칙을 건너뛰고 바꾸지 못함', !(await db(`${P}/secret/1203`, 'PUT', h(2), A.idToken)).ok);

// ---------- 훔쳐보기 ----------
for (const [name, p] of [['암호', `${P}/secret`], ['암호 하나', `${P}/secret/1203`], ['넣어 본 값', `${P}/guess`]]) {
  check(`교사도 ${name}을 읽지 못함`, !(await db(p, 'GET', undefined, T)).ok);
  check(`학생도 ${name}을 읽지 못함`, !(await db(p, 'GET', undefined, A.idToken)).ok);
}
check('학생은 수업 코드 목록과 일회용 번호를 읽지 못함', !(await db('sci1/codes/4821', 'GET', undefined, A.idToken)).ok && !(await db(`${P}/open`, 'GET', undefined, A.idToken)).ok);
check('학생은 다른 기기의 로그인을 읽지 못함', !(await db(`${P}/signin/${A.localId}`, 'GET', undefined, B.idToken)).ok);

// ---------- 로그인과 잠금 ----------
check('횟수를 안 올리고 암호를 넣어 보면 막힘', !(await db(`${P}/guess/${B.localId}`, 'PUT', { sid: '1203', hash: h(1), at: TS }, B.idToken)).ok);
check('횟수를 0으로 속이면 막힘', !(await guess(B, '1203', h(5), 0, 0)).ok);
check('암호를 안 넣어 보고 로그인하면 막힘', !(await enter(B, 2, 3)).ok);
check('틀린 암호로는 로그인 안 됨', !(await login(B, 2, 3, h(5))) && (await state('1203')).n === 1);
check('틀린 횟수를 스스로 지우지 못함', !(await db(`${P}/fail/1203`, 'DELETE', undefined, B.idToken)).ok);
check('맞으면 로그인되고 횟수가 지워짐', await login(B, 2, 3, h(1)) && (await state('1203')).total === 0);
await db('sci1/roster/2/out/3', 'PUT', true, T);
check('명단에서 빠진 번호는 맞는 암호로도 로그인 안 됨', !(await login(C, 2, 3, h(1))));
check('빠진 번호는 로그인 시간을 늘리지 못함', !(await db(`${P}/signin/${B.localId}/until`, 'PUT', soon(110), B.idToken)).ok);
check('학생은 명단을 읽거나 고치지 못함', !(await db('sci1/roster/2', 'GET', undefined, B.idToken)).ok && !(await db('sci1/roster/2/out/3', 'DELETE', undefined, B.idToken)).ok);
check('명단에는 교사도 이름을 저장할 수 없음', !(await db('sci1/roster/2/names', 'PUT', '홍길동', T)).ok && !(await db('sci1/roster/2/out/4', 'PUT', '홍길동', T)).ok);
await db('sci1/roster/2/out/3', 'DELETE', undefined, T);
check('다시 넣으면 로그인됨', await login(C, 2, 3, h(1)));
check('로그인한 학생이 다른 학번으로 바꾸지 못함', !(await db(`${P}/signin/${B.localId}`, 'PATCH', { sid: '1204', num: 4 }, B.idToken)).ok);
check('로그인 시간을 2시간 넘게 늘리지 못함', !(await db(`${P}/signin/${B.localId}/until`, 'PUT', soon(300), B.idToken)).ok);
check('쓰는 동안 2시간까지는 늘어남', (await db(`${P}/signin/${B.localId}/until`, 'PUT', soon(119), B.idToken)).ok);
for (let i = 1; i <= 5; i++) await login(C, 2, 3, h(6));
check('5번 틀리면 맞는 암호도 막힘', !(await login(C, 2, 3, h(1))) && (await state('1203')).n === 5);
// 같은 순간에 여러 개를 몰아 넣기
await db(`${P}/fail/1203`, 'DELETE');
const burst = await Promise.all(Array.from({ length: 40 }, (_, i) => db(P, 'PATCH', { [`guess/${C.localId}`]: { sid: '1203', hash: h(i % 10), at: TS }, 'fail/1203': { n: 1, total: 1, at: TS } }, C.idToken)));
check('40개를 한꺼번에 넣어도 1번만 받아 줌', burst.filter((r) => r.ok).length === 1, `${burst.filter((r) => r.ok).length}번`);
await db(`${P}/fail/1203`, 'PUT', { n: 5, total: 12, at: Date.now() - 9 * 60e3 });
check('9분 뒤에는 아직 막힘', !(await guess(C, '1203', h(1), 1, 13)).ok);
await db(`${P}/fail/1203`, 'PUT', { n: 5, total: 12, at: Date.now() - 11 * 60e3 });
check('10분이 지나면 다시 넣을 수 있음', await login(C, 2, 3, h(1)));
await db(`${P}/fail/1203`, 'PUT', { n: 2, total: 30, at: Date.now() - 60 * 60e3 });
check('모두 30번 틀리면 교사가 초기화할 때까지 막힘', !(await guess(C, '1203', h(1), 3, 31)).ok);
await db(`${P}/fail/1203`, 'DELETE', undefined, T);

// ---------- 활동지 ----------
await setPin(D, 2, 4, h(4), '4821');
check('로그인만 하고 수업 코드를 안 넣으면 활동지에 못 씀', !(await write(D, 4, '가')).ok);
check('남의 번호로 수업에 들어가지 못함', !(await joinIn(D, 3, '4821')).ok);
check('틀린 코드로 수업에 들어가지 못함', !(await joinIn(D, 4, '1111')).ok);
check('자기 번호로 들어감', (await joinIn(D, 4, '4821')).ok && (await joinIn(A, 3, '4821')).ok);
check('자기 글을 씀', (await write(D, 4, '내 글')).ok && (await write(A, 3, '셋째 글')).ok);
check('친구 글을 못 고침', !(await write(D, 3, '장난')).ok);
check('친구 글을 못 읽음', !(await db(`${R}/sheets/L1/s04/3`, 'GET', undefined, D.idToken)).ok && !(await db(`${R}/sheets`, 'GET', undefined, D.idToken)).ok);
check('자기 글은 읽음', (await db(`${R}/sheets/L1/s04/4`, 'GET', undefined, D.idToken)).data?.blanks?.['s04-why'] === '내 글');
check('이름 같은 다른 내용은 못 넣음', !(await db(`${R}/sheets/L1/s04/4/name`, 'PUT', '홍길동', D.idToken)).ok);

await db(`${R}/pocket/L1`, 'PUT', { slides: { s04: { title: '가', after: true }, s05: { title: '나', after: false } } }, T);
check('학생은 마감을 못 바꿈', !(await db(`${R}/pocket/L1/until`, 'PUT', soon(), D.idToken)).ok);
await stop('4821');
check('끝난 뒤 1분은 수업 중 활동지를 마저 저장함', (await write(D, 4, '마지막 글', 's05')).ok);
await db(`${R}/session/ended`, 'PUT', Date.now() - 61e3);
check('1분이 지나면 수업 중에만 쓰는 활동지는 막힘', !(await write(D, 4, '늦은 글', 's05')).ok);
check('수업 후 활동지는 이어서 씀', (await write(D, 4, '집에서 쓴 글')).ok);
check('집의 다른 기기에서 로그인해 이어서 씀', await login(B, 2, 4, h(4)) && (await write(B, 4, '휴대폰 글')).ok);
check('수업하지 않은 차시에는 못 씀', !(await write(D, 4, '가', 's04', 'L2')).ok);
await db(`${R}/pocket/L1/until`, 'PUT', Date.now() - 1000, T);
check('마감 뒤에는 쓰지 못하고 보기만 됨', !(await write(D, 4, '늦음')).ok && (await db(`${R}/sheets/L1/s04/4`, 'GET', undefined, D.idToken)).ok);
await db(`${R}/pocket/L1/until`, 'DELETE', undefined, T);
check('다시 열면 또 씀', (await write(D, 4, '다시 씀')).ok);
await db(`${P}/signin/${D.localId}/until`, 'PUT', Date.now() - 1000);
check('로그인 시간이 지나면 쓰기·읽기 모두 막힘', !(await write(D, 4, '가')).ok && !(await db(`${R}/sheets/L1/s04/4`, 'GET', undefined, D.idToken)).ok && !(await db(`${R}/ink`, 'GET', undefined, D.idToken)).ok);

// ---------- 초기화와 잠깐 열기 ----------
await db(P, 'PATCH', { 'secret/1204': null, 'fail/1204': null, 'pinset/2/4': null, [`signin/${B.localId}`]: null }, T);
check('교사가 초기화하면 옛 암호와 로그인이 끊김', !(await login(B, 2, 4, h(4))) && !(await write(B, 4, '가')).ok);
check('초기화해도 써 둔 글은 남음', (await db(`${R}/sheets/L1/s04/4/blanks/s04-why`)).data === '다시 씀');
await db(`${P}/open/1204`, 'PUT', { code: '730518', until: soon(10) }, T);
check('일회용 번호가 틀리면 못 정함', !(await setPin(B, 2, 4, h(7), '730519')).ok);
check('그 번호로 다른 학번은 못 정함', !(await setPin(B, 2, 5, h(7), '730518')).ok);
await db(`${P}/open/1204/until`, 'PUT', Date.now() - 1000, T);
check('10분이 지난 번호는 못 씀', !(await setPin(B, 2, 4, h(7), '730518')).ok);
await db(`${P}/open/1204/until`, 'PUT', soon(10), T);
check('맞는 일회용 번호로 새 암호를 정함', (await setPin(B, 2, 4, h(7), '730518')).ok);
check('교사도 학생 암호를 대신 정하지 못함', !(await db(`${P}/secret/1206`, 'PUT', h(9), T)).ok);
check('로그인하지 않은 사람은 아무것도 못 읽음', (await Promise.all([`${P}/signin`, `${P}/pinset/2/4`, 'sci1', `${R}/session`].map((p) => fetch(`${DB}/${p}.json?ns=${NS}`)))).every((r) => !r.ok));
check('로그아웃하면 바로 막힘', (await db(`${P}/signin/${B.localId}`, 'DELETE', undefined, B.idToken)).ok && !(await write(B, 4, '가')).ok);
await sleep(10);
console.log(`\n합계 ${good + bad}개 중 ${good}개 통과`);
process.exit(bad ? 1 : 0);
