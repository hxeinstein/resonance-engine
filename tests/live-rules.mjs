// 실제 Firebase에서 교사가 아닌 사람(로그인 안 함, 익명 학생)이 막히는지 확인해요. 모두 막혀야 하는 요청이라 자료가 남지 않아요.
import { firebaseConfig as c } from '../firebase-config.js';
const auth = (path, body) => fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${path}?key=${c.apiKey}`, { method: 'POST', headers: { 'content-type': 'application/json', referer: 'https://hxeinstein.github.io/' }, body: JSON.stringify(body) }).then((r) => r.json());
const me = await auth('signUp', { returnSecureToken: true });
if (!me.idToken) { console.log('익명 로그인 실패', me.error?.message); process.exit(1); }
const now = Date.now();
const tries = [
  ['수업 코드 목록 엿보기', 'GET', 'sci1/codes'], ['과목 전체 읽기', 'GET', 'sci1'], ['맨 위 전체 읽기', 'GET', ''],
  ['가짜 수업 코드 만들기', 'PUT', 'sci1/codes/1234', { cls: '1', at: now }],
  ['슬라이드 바꾸기', 'PUT', 'sci1/classes/1/session/slide', 's02'],
  ['수업 켜기', 'PUT', 'sci1/classes/1/session', { live: true, code: '1234' }],
  ['입장하지 않고 필기 읽기', 'GET', 'sci1/classes/1/ink/1-1-01'],
  ['교사 필기 쓰기', 'POST', 'sci1/classes/1/ink/1-1-01/s01/teacher', { pts: '1,1,2,2', color: '#000', width: 4 }],
  ['코드 없이 입장하기', 'PUT', `sci1/classes/1/members/${me.localId}`, { num: 1, code: '0000' }],
  ['다른 경로에 쓰기', 'PUT', 'other/x', 1],
  ['함께보기 끄기', 'PUT', 'sci1/classes/1/session/together', false],
  ['판서 장 끼우기', 'PUT', 'sci1/classes/1/boards/1-1-01/bx', { after: 's01', at: now }],
  ['교사 글상자 쓰기', 'PUT', 'sci1/classes/1/ink/1-1-01/s01/texts/x', { x: 1, y: 1, text: 'a', size: 32, color: '#000000' }],
  ['활동지 읽기', 'GET', 'sci1/classes/1/sheets/1-1-01/s04/1'],
  ['활동지 쓰기', 'PUT', 'sci1/classes/1/sheets/1-1-01/s04/1/blanks/s04-why', 'a'],
  ['암호 읽기', 'GET', 'pins/sci1/secret'], ['암호 하나 읽기', 'GET', 'pins/sci1/secret/1101'], ['넣어 본 값 읽기', 'GET', 'pins/sci1/guess'], ['일회용 번호 읽기', 'GET', 'pins/sci1/open'], ['로그인 목록 읽기', 'GET', 'pins/sci1/signin'],
  ['암호 정하기', 'PUT', 'pins/sci1/secret/1101', 'a'.repeat(64)], ['로그인한 척하기', 'PUT', `pins/sci1/signin/${me.localId}`, { sid: '1101', cls: '1', num: 1, at: now, until: now + 6e5 }], ['마감 바꾸기', 'PUT', 'sci1/classes/1/pocket/1-1-01/until', 1],
  ['인원수 바꾸기', 'PUT', 'sci1/roster/1/count', 3],
];
let bad = 0;
for (const [who, token] of [['로그인 안 함', ''], ['익명 학생', me.idToken]]) {
  const got = await Promise.all(tries.map(([, method, path, body]) => fetch(`${c.databaseURL}/${path}.json${token && `?auth=${token}`}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }).then((r) => r.status)));
  got.forEach((s, i) => { if (s !== 401) bad++; console.log(`${s === 401 ? '막힘' : '열림!'} ${s} | ${who} | ${tries[i][0]}`); });
}
await auth('delete', { idToken: me.idToken });
console.log(bad ? `문제 ${bad}개` : `${tries.length * 2}개 모두 막힘`);
process.exit(bad ? 1 : 0);
