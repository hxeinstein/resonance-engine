// 데이터베이스 보안 규칙을 만들어요: node tools/make-rules.mjs → database.rules.json
// 같은 조건을 여러 곳에 써서, 손으로 고치지 않고 여기서 한 번만 적어요. 만든 뒤 Firebase 콘솔에 붙여 넣어요.
import { writeFile } from 'node:fs/promises';

const TEACHER = "auth != null && auth.uid === 'Vj660OPFiGhvcnhnbHYvnYkGWIi2'";
const no = { '.validate': false };
const text = (max) => ({ '.validate': `newData.isString() && newData.val().length <= ${max}` });
const number = (min, max) => ({ '.validate': `newData.isNumber() && newData.val() >= ${min} && newData.val() <= ${max}` });
const only = { '.validate': 'newData.val() === true' };
const color = { '.validate': 'newData.isString() && newData.val().matches(/^#[0-9a-f]{6}$/)' };

// 빈 값과 숫자를 비교하면 규칙 전체가 거절돼서, 숫자인지 먼저 봐요.
const later = (x, than = 'now') => `(${x}.isNumber() && ${x}.val() > ${than})`;

// ---------- 로그인: pins/{과목} ----------
// secret(뒤섞은 암호)과 guess(방금 넣어 본 값)는 교사와 학생 누구도 읽을 수 없어요.
// 로그인은 두 번에 나눠 써요. ① 넣어 본 값과 틀린 횟수 +1을 함께 → ② 값이 secret과 같을 때만 signin이 써지고 횟수가 지워져요.
const P = "root.child('pins/' + $course)", NEW = 'newData.parent().parent()';
const sid = "newData.child('sid').val()", cls = "newData.child('cls').val()", num = "newData.child('num').val()";
const G = `${P}.child('guess/' + auth.uid)`;
const right = (id) => `${G}.child('sid').val() === ${id} && ${later(`${G}.child('at')`, 'now - 60000')} && ${G}.child('hash').val() === ${P}.child('secret/' + ${id}).val()`;
const SESSION = `root.child($course + '/classes/' + ${cls} + '/session')`, OPEN = `${P}.child('open/' + ${sid})`;
const code = `newData.child('code').isString() && ((${SESSION}.child('live').val() === true && ${SESSION}.child('code').val() === newData.child('code').val()) || (${later(`${OPEN}.child('until')`)} && ${OPEN}.child('code').val() === newData.child('code').val()))`;
const first = `!${P}.child('secret/' + ${sid}).exists() && ${NEW}.child('secret/' + ${sid}).exists() && ${code}`;
const same = ['sid', 'cls', 'num', 'at', 'code'].map((k) => `newData.child('${k}').val() === data.child('${k}').val()`).join(' && ');
const LOCK = 5, WAIT = 10 * 60e3, TOTAL = 30;

const pins = {
  $course: {
    secret: {
      // 처음 정할 때만 쓸 수 있고(같은 순간에 signin의 코드 확인을 통과해야 해요), 교사는 지우기만 해요.
      $sid: {
        '.write': `(${TEACHER} && !newData.exists()) || (auth != null && !data.exists() && newData.exists() && ${NEW}.child('signin/' + auth.uid + '/sid').val() === $sid && ${NEW}.child('signin/' + auth.uid + '/at').val() === now && ${NEW}.child('pinset/' + ${NEW}.child('signin/' + auth.uid + '/cls').val() + '/' + ${NEW}.child('signin/' + auth.uid + '/num').val()).val() === true)`,
        '.validate': 'newData.isString() && newData.val().matches(/^[0-9a-f]{64}$/)',
      },
    },
    guess: {
      '.write': `${TEACHER} && !newData.exists()`,
      $uid: {
        '.write': `auth != null && auth.uid === $uid && (!newData.exists() || (${P}.child('secret/' + ${sid}).exists() && ${NEW}.child('fail/' + ${sid} + '/total').val() === (${P}.child('fail/' + ${sid} + '/total').exists() ? ${P}.child('fail/' + ${sid} + '/total').val() : 0) + 1))`,
        '.validate': "newData.hasChildren(['sid', 'hash', 'at'])",
        sid: { '.validate': 'newData.isString() && newData.val().matches(/^[0-9]{4}$/)' },
        hash: { '.validate': 'newData.isString() && newData.val().matches(/^[0-9a-f]{64}$/)' },
        at: { '.validate': 'newData.val() === now' },
        $other: no,
      },
    },
    fail: {
      '.read': TEACHER,
      $sid: {
        '.read': 'auth != null',
        '.write': `(${TEACHER} && !newData.exists()) || (auth != null && !newData.exists() && ${right('$sid')}) || (auth != null && newData.exists() && ${P}.child('secret/' + $sid).exists() && (!data.exists() || (data.child('total').val() < ${TOTAL} && (data.child('n').val() < ${LOCK} || data.child('at').val() < now - ${WAIT}))))`,
        '.validate': "newData.hasChildren(['n', 'total', 'at'])",
        n: { '.validate': `newData.val() === (data.exists() && data.val() < ${LOCK} ? data.val() + 1 : 1)` },
        total: { '.validate': 'newData.val() === (data.exists() ? data.val() : 0) + 1' },
        at: { '.validate': 'newData.val() === now' },
        $other: no,
      },
    },
    signin: {
      '.read': TEACHER,
      $uid: {
        '.read': 'auth != null && auth.uid === $uid',
        '.write': `(${TEACHER} && !newData.exists()) || (auth != null && auth.uid === $uid && (!newData.exists() || (${later("data.child('until')")} && ${same}) || (newData.child('at').val() === now && ((${right(sid)}) || (${first})))))`,
        '.validate': `newData.hasChildren(['sid', 'cls', 'num', 'at', 'until']) && ${sid} === '1' + ${cls} + (${num} < 10 ? '0' : '') + ${num} && ${num} <= (root.child($course + '/roster/' + ${cls} + '/count').exists() ? root.child($course + '/roster/' + ${cls} + '/count').val() : 30)`,
        sid: { '.validate': 'newData.isString()' },
        cls: { '.validate': 'newData.isString() && newData.val().matches(/^[1-8]$/)' },
        num: { '.validate': 'newData.isNumber() && newData.val() >= 1 && newData.val() <= 30 && newData.val() % 1 === 0' },
        at: { '.validate': 'newData.isNumber()' },
        until: { '.validate': 'newData.isNumber() && newData.val() <= now + 7260000' }, // 길어도 2시간. 쓰는 동안에는 다시 늘려요
        code: { '.validate': 'newData.isString() && newData.val().length <= 6' },
        $other: no,
      },
    },
    pinset: {
      '.read': TEACHER, '.write': TEACHER,
      $cls: {
        $num: {
          '.read': 'auth != null',
          '.write': `auth != null && !data.exists() && newData.val() === true && newData.parent().parent().parent().child('signin/' + auth.uid + '/cls').val() === $cls && '' + newData.parent().parent().parent().child('signin/' + auth.uid + '/num').val() === $num && newData.parent().parent().parent().child('signin/' + auth.uid + '/at').val() === now`,
          '.validate': 'newData.val() === true',
        },
      },
    },
    // 수업 시간이 아닐 때 한 학생만 잠깐 열어 주는 일회용 번호
    open: { '.read': TEACHER, '.write': TEACHER, $sid: { '.validate': "newData.hasChildren(['code', 'until'])", code: text(6), until: { '.validate': 'newData.isNumber()' }, $other: no } },
  },
};

// ---------- 수업: {과목} ----------
const ROOM = "root.child($subject + '/classes/' + $cls)", ME = "root.child('pins/' + $subject + '/signin/' + auth.uid)";
const IN = `auth != null && ${ME}.child('cls').val() === $cls && ${later(`${ME}.child('until')`)}`;
const MINE = `${IN} && $num === '' + ${ME}.child('num').val()`;
const joined = `${ROOM}.child('members/' + auth.uid + '/code').val()`;
const LIVE = `${ROOM}.child('session/live').val() === true && ${joined} === ${ROOM}.child('session/code').val()`;
// 수업이 끝난 뒤 1분은 쓰던 글을 마저 저장할 수 있어요.
const JUST = `${ROOM}.child('session/live').val() === false && ${later(`${ROOM}.child('session/ended')`, 'now - 60000')} && ${joined} === ${ROOM}.child('session/last').val()`;
const POCKET = `${ROOM}.child('pocket/' + $lesson)`;
const LATER = `${POCKET}.child('slides/' + $slide + '/after').val() === true && (!${POCKET}.child('until').exists() || ${later(`${POCKET}.child('until')`)})`;
const WRITE = `${MINE} && ((${ROOM}.child('session/lesson').val() === $lesson && ((${LIVE}) || (${JUST}))) || (${LATER}))`;

const stroke = {
  '.validate': "newData.hasChildren(['pts', 'color', 'width'])",
  pts: text(20000), color, width: number(1, 80), hi: only, dash: only, $other: no,
};
const note = {
  '.validate': "newData.hasChildren(['x', 'y', 'text', 'size', 'color'])",
  x: number(-800, 2400), y: number(0, 900), text: text(500), size: number(16, 120), color, memo: only, by: text(4), $other: no,
};

const subject = {
  '.read': TEACHER, '.write': TEACHER,
  codes: { $code: { '.validate': "$code.matches(/^[0-9]{4}$/) && newData.hasChildren(['cls', 'at'])" } },
  classes: {
    $cls: {
      session: { '.read': `${IN} && (data.child('live').val() !== true || data.child('code').val() === data.parent().child('members/' + auth.uid + '/code').val())` },
      members: {
        $uid: {
          '.read': 'auth != null && auth.uid === $uid',
          '.write': `${IN} && auth.uid === $uid && newData.exists() && newData.child('num').val() === ${ME}.child('num').val() && ${ROOM}.child('session/live').val() === true && newData.child('code').val() === ${ROOM}.child('session/code').val()`,
          '.validate': "newData.hasChildren(['num', 'code'])",
          num: { '.validate': 'newData.isNumber()' },
          code: { '.validate': 'newData.isString()' },
          $other: no,
        },
      },
      presence: {
        $num: {
          $uid: {
            '.write': `auth != null && auth.uid === $uid && (!newData.exists() || (${MINE} && ${LIVE}))`,
            '.validate': "newData.hasChildren(['at'])",
            at: { '.validate': 'newData.isNumber()' }, away: { '.validate': 'newData.isNumber()' }, $other: no,
          },
        },
      },
      ink: { '.read': IN, $lesson: { $slide: { teacher: { $stroke: stroke }, texts: { $text: note } } } },
      boards: {
        '.read': IN,
        $lesson: { $board: { '.validate': "$board.matches(/^b[0-9a-z]+$/) && newData.hasChildren(['after', 'at'])", after: text(40), at: number(0, 9e15), $other: no } },
      },
      // 나의 통통 과학 주머니: 수업한 차시의 활동지 목록과 마감 시각(교사만 써요)
      pocket: {
        '.read': IN,
        $lesson: {
          until: { '.validate': 'newData.isNumber()' },
          slides: { $slide: { '.validate': "newData.hasChildren(['title', 'after'])", title: text(200), after: { '.validate': 'newData.isBoolean()' }, $other: no } },
          $other: no,
        },
      },
      sheets: {
        $lesson: {
          $slide: {
            $num: {
              '.read': MINE,
              '.validate': '$num.matches(/^([1-9]|[12][0-9]|30)$/)',
              strokes: { $stroke: { '.write': WRITE, ...stroke } },
              texts: { $text: { '.write': WRITE, ...note } },
              blanks: { $blank: { '.write': WRITE, '.validate': "$blank.matches(/^[0-9a-zA-Z_-]+$/) && $blank.beginsWith($slide + '-') && newData.isString() && newData.val().length <= 2000" } },
              $other: no,
            },
          },
        },
      },
    },
  },
  roster: { $cls: { count: { '.validate': 'newData.isNumber() && newData.val() >= 1 && newData.val() <= 30 && newData.val() % 1 === 0' }, $other: no } },
};

await writeFile(new URL('../database.rules.json', import.meta.url), `${JSON.stringify({ rules: { pins, $subject: subject } }, null, 2)}\n`);
console.log('database.rules.json을 만들었어요');
