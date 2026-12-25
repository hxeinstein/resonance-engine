// 학생 로그인: 학번 4자리 + 암호 4자리.
// 암호는 이 기기에서 뒤섞은 값만 보내고, 맞는지·몇 번 틀렸는지는 데이터베이스 규칙이 판단해요(tools/make-rules.mjs).
import { el, connect } from './engine.js';

const HOUR = 3600e3, STAY = 2 * HOUR; // 로그인은 길어도 2시간. 쓰는 동안에는 다시 늘려요
const IDLE = 20 * 60e3;               // 집에서 이만큼 안 쓰면 로그아웃
const WAIT = 10 * 60e3, TRIES = 5, TOTAL = 30; // 규칙과 같은 값(안내용)

// 로그인 상태는 이 탭에만 둬요. 브라우저를 닫으면 사라져요.
const key = (course) => `resonance.${course.id}.me`;
export function me(course) { try { return JSON.parse(sessionStorage.getItem(key(course))); } catch { return null; } }
export function keep(course, who) { try { sessionStorage.setItem(key(course), JSON.stringify(who)); } catch { /* 저장이 막힌 브라우저 */ } }
const drop = (course) => { try { sessionStorage.removeItem(key(course)); localStorage.removeItem(key(course)); } catch { /* 위와 같음 */ } };

export const sidOf = (cls, num) => `1${cls}${String(num).padStart(2, '0')}`;
export const sidName = (who) => `${who.cls}반 ${who.num}번`;
function parse(sid) {
  const m = /^1([1-8])(\d\d)$/.exec(sid), num = m && Number(m[2]);
  return m && num >= 1 && num <= 30 ? { sid, cls: m[1], num } : null;
}
// 같은 숫자 4개, 이어지는 숫자, 앞뒤가 같은 두 자리, 자기 학번은 쉬운 암호예요.
export function weak(pin, sid) {
  const step = [...pin].slice(1).map((d, i) => (Number(d) - Number(pin[i]) + 10) % 10);
  if (step.every((s) => s === step[0]) && [0, 1, 9].includes(step[0])) return '0000, 1234처럼 쉬운 숫자는 쓸 수 없어요.';
  if (pin.slice(0, 2) === pin.slice(2)) return '1212처럼 되풀이되는 숫자는 쓸 수 없어요.';
  if (pin === sid || pin === [...sid].reverse().join('')) return '내 학번은 암호로 쓸 수 없어요.';
  return '';
}
async function scramble(course, sid, pin) {
  const enc = new TextEncoder(), raw = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(`hi-science|${course.id}|${sid}`), iterations: 150000 }, raw, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class Refused extends Error {} // 학생에게 그대로 보여 줄 안내
let offset = 0, clock = false; // 서버 시각과의 차이. 연결되면 저절로 채워져요(그 뒤의 읽기가 끝날 때는 이미 맞아요)
async function open() {
  const fb = await connect('student');
  if (!fb.au.currentUser) await fb.auth.signInAnonymously(fb.au);
  if (!clock) { clock = true; fb.db.onValue(fb.at('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; }); }
  return { fb, uid: fb.au.currentUser.uid };
}
const now = () => Date.now() + offset;
const denied = (e) => /permission.denied/i.test(`${e.code} ${e.message}`);

// 이 학번이 암호를 정했는지. 반 인원수를 넘는 번호는 로그인할 때 규칙이 막아요.
export async function known(course, sid) {
  const who = parse(sid);
  if (!who) throw new Refused('학번 네 자리를 다시 확인해 주세요. 1학년 2반 3번은 1203이에요.');
  const { fb } = await open();
  return { ...who, set: (await fb.db.get(fb.at(`pins/${course.id}/pinset/${who.cls}/${who.num}`))).val() === true };
}
// 조작판에 보이는 짧은 말. t: 서버 시각
export const lockText = (f, t) => (!f ? '' : f.total >= TOTAL ? '잠김' : f.n >= TRIES && f.at + WAIT > t ? `잠김 ${Math.ceil((f.at + WAIT - t) / 60e3)}분` : '');
const locked = (f) => {
  if (f.total >= TOTAL) return '여러 번 틀려서 막혔어요. 선생님께 초기화해 달라고 말씀드려요.';
  const left = f.n >= TRIES ? f.at + WAIT - now() : 0;
  return left > 0 ? `${TRIES}번 틀려서 막혔어요. ${Math.ceil(left / 60e3)}분 뒤에 다시 해 주세요.` : '';
};
export async function signIn(course, { sid, cls, num }, pin) {
  const { fb, uid } = await open(), root = fb.at(`pins/${course.id}`), stamp = fb.db.serverTimestamp();
  const hash = await scramble(course, sid, pin), failAt = fb.at(`pins/${course.id}/fail/${sid}`);
  const f = (await fb.db.get(failAt)).val() || { n: 0, total: 0, at: 0 };
  const shut = locked(f);
  if (shut) throw new Refused(shut);
  try {
    await fb.db.update(root, { [`guess/${uid}`]: { sid, hash, at: stamp }, [`fail/${sid}`]: { n: f.n >= TRIES ? 1 : f.n + 1, total: f.total + 1, at: stamp } });
  } catch (e) { throw denied(e) ? new Refused('지금은 로그인할 수 없어요. 잠시 뒤에 다시 해 주세요.') : e; }
  const until = now() + STAY;
  try {
    await fb.db.update(root, { [`signin/${uid}`]: { sid, cls, num, at: stamp, until }, [`fail/${sid}`]: null, [`guess/${uid}`]: null });
  } catch (e) {
    if (!denied(e)) throw e;
    fb.db.remove(fb.at(`pins/${course.id}/guess/${uid}`)).catch(() => {});
    const g = (await fb.db.get(failAt)).val() || f;
    throw new Refused(locked(g) || `학번이나 암호가 달라요. ${g.n}번 틀렸어요. ${TRIES}번 틀리면 10분 동안 막혀요.`);
  }
  const who = { sid, cls, num, until };
  drop(course); keep(course, who);
  return who;
}
// 처음 정하기. code는 지금 우리 반 수업 코드이거나, 선생님이 준 일회용 번호예요.
export async function setPin(course, { sid, cls, num }, pin, code) {
  const { fb, uid } = await open(), stamp = fb.db.serverTimestamp(), until = now() + STAY;
  const hash = await scramble(course, sid, pin);
  try {
    await fb.db.update(fb.at(`pins/${course.id}`), { [`secret/${sid}`]: hash, [`pinset/${cls}/${num}`]: true, [`signin/${uid}`]: { sid, cls, num, at: stamp, until, code } });
  } catch (e) {
    throw denied(e) ? new Refused(`${cls}반의 지금 수업 코드가 아니거나, 우리 반에 없는 번호예요. TV의 코드와 학번을 다시 확인해 주세요.`) : e;
  }
  const who = { sid, cls, num, until };
  drop(course); keep(course, who);
  return who;
}
// 수업 코드로 지금 수업에 들어가요. 번호는 로그인한 학번에서 저절로 정해져요.
export async function joinClass(course, who, code) {
  const { fb, uid } = await open(), room = `${course.id}/classes/${who.cls}`;
  try { await fb.db.set(fb.at(`${room}/members/${uid}`), { num: who.num, code }); } catch (e) {
    throw denied(e) ? new Refused(`${who.cls}반의 지금 수업 코드가 아니에요. TV를 다시 확인해 주세요.`) : e;
  }
  const session = (await fb.db.get(fb.at(`${room}/session`))).val();
  keep(course, { ...who, code });
  return session;
}

// ---------- 로그인 지킴이 ----------
// 서버의 로그인과 맞는지 보고, 수업이 끝났거나 오래 안 쓰면 쓰던 글을 저장한 뒤 로그아웃해요.
// saves: 나가기 전에 저장할 일들. leave(까닭): 로그아웃 뒤에 갈 곳
export async function guard(course, { leave, live = false, warn = () => {} }) {
  let who = me(course), out = false, seen = Date.now(), told = false;
  const saves = [];
  const { fb, uid } = await open(), mine = fb.at(`pins/${course.id}/signin/${uid}`);
  const logout = async (why = '') => {
    if (out) return;
    out = true;
    await Promise.race([Promise.allSettled(saves.map((f) => f())), new Promise((r) => setTimeout(r, 5000))]);
    drop(course);
    await Promise.race([fb.db.remove(mine).catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
    leave(why);
  };
  // 같은 기기의 다른 탭에서 다른 학생이 로그인했거나, 선생님이 초기화한 경우: 서버 기록은 건드리지 않아요.
  const gone = () => { if (!out) { out = true; drop(course); leave('gone'); } };
  const first = (await fb.db.get(mine)).val();
  if (!who || first?.sid !== who.sid || first.until <= now()) { gone(); return null; }
  who = { ...who, until: first.until };
  fb.db.onValue(mine, (s) => {
    const v = s.val();
    if (v?.sid !== who.sid) gone(); else who.until = v.until;
  }, gone);
  if (who.code && !live) {
    // 수업 중에 첫 화면이나 자료를 보고 있어도, 수업이 끝나면 함께 로그아웃해요.
    fb.db.onValue(fb.at(`${course.id}/classes/${who.cls}/session`), (s) => { const v = s.val(); if (!v?.live || v.code !== who.code) logout('ended'); }, () => logout('ended'));
  }
  const touch = () => { seen = Date.now(); if (told) { told = false; warn(''); } };
  for (const type of ['pointerdown', 'keydown', 'input', 'wheel']) addEventListener(type, touch, { capture: true, passive: true });
  const tick = () => {
    const quiet = Date.now() - seen;
    if (now() >= who.until) { logout('time'); return; }
    if (!live && quiet >= IDLE) { logout('idle'); return; }
    if (!live && quiet >= IDLE - 60e3 && !told) { told = true; warn('오래 쓰지 않아서 1분 뒤에 로그아웃해요. 계속하려면 화면을 눌러 주세요.'); }
    // 쓰고 있으면 로그인 시간을 다시 2시간으로 늘려요(15분에 한 번쯤).
    if (quiet < 60e3 && who.until - now() < STAY - 15 * 60e3) { who.until = now() + STAY; fb.db.set(fb.at(`pins/${course.id}/signin/${uid}/until`), who.until).then(() => keep(course, { ...me(course), until: who.until })).catch(() => {}); }
  };
  setInterval(tick, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  return { fb, uid, who, logout, saves };
}

// ---------- 교사 확인 ----------
// 조작판에 로그인한 적이 있는 브라우저에서만 물어봐요. 학생 태블릿은 이 길로 오지 않아요.
export async function isTeacher(course) {
  try {
    if (localStorage.getItem('resonance.teacher') !== '1') return false;
    const fb = await connect('teacher');
    if (!fb.au.currentUser) return false;
    await fb.db.get(fb.at(`${course.id}/roster`));
    return true;
  } catch { return false; }
}

// ---------- 화면 ----------
const NOTES = {
  ended: '수업이 끝나서 로그아웃했어요. 쓰던 글은 저장했어요.',
  idle: '오래 쓰지 않아서 로그아웃했어요.',
  time: '로그인한 지 오래되어 로그아웃했어요.',
  gone: '로그인이 풀렸어요. 다시 로그인해 주세요.',
};
// 암호 칸에는 '보기' 단추가 있어서, 잘못 누른 숫자를 눈으로 확인할 수 있어요.
const digits = (label, hint, secret = false, max = 4) => {
  const input = el('input', { inputmode: 'numeric', autocomplete: 'off', maxlength: String(max), placeholder: hint, 'aria-label': label, ...(secret && { type: 'password', autocomplete: 'new-password' }) });
  const peek = secret && el('button', { class: 'r-peek', type: 'button', 'aria-pressed': 'false', 'aria-label': '숫자 보기', onclick: () => {
    const on = input.type === 'password';
    input.type = on ? 'text' : 'password'; peek.textContent = on ? '숨기기' : '보기'; peek.setAttribute('aria-pressed', String(on)); input.focus();
  } }, '보기');
  return el('label', { class: 'r-field' }, el('span', {}, label), el('span', { class: 'r-digits' }, input, peek || null));
};
const boxOf = (field) => field.querySelector('input');
const secretOf = (field) => !!field.querySelector('.r-peek');

// 버튼을 눌렀을 때 한 번만 처리하고, 안내를 같은 자리에 보여 줘요.
function formOf({ title, fields, ok, act, back, hint }) {
  const msg = el('p', { class: 'r-msg', role: 'alert' }), button = el('button', { class: 'r-btn r-primary', type: 'submit' }, ok);
  let missed = 0; // 두 번 틀리면 저절로 보내지 않고 단추를 기다려요. 암호를 서두르다 막히지 않게요
  const form = el('form', { class: 'r-form', onsubmit: async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    // 자판의 '다음'을 눌렀는데 뒤에 빈칸이 있으면, 보내지 않고 그 칸으로 가요.
    const boxes = fields.map(boxOf), here = boxes.indexOf(document.activeElement), empty = here >= 0 && boxes[here].value ? boxes.find((b, i) => i > here && !b.value) : null;
    if (empty && !e.submitter?.pressed) { empty.focus(); return; }
    button.disabled = true; msg.textContent = '';
    try { await act(...fields.map((f) => boxOf(f).value.trim())); } catch (err) {
      if (!(err instanceof Refused)) console.error(err);
      msg.textContent = err instanceof Refused ? err.message : '연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.';
      missed++;
      for (const f of fields) if (secretOf(f)) boxOf(f).value = '';
      for (const f of fields) boxOf(f).was = boxOf(f).value.length;
      button.disabled = false;
      const again = fields.map(boxOf).find((i) => !i.value) || boxOf(fields[0]);
      again.focus(); again.select();
      return;
    }
    button.disabled = false;
  } }, el('h2', {}, title), hint ? el('p', { class: 'r-hint' }, hint) : null, ...fields, msg,
  el('div', { class: 'r-actions' }, back ? el('button', { class: 'r-btn', type: 'button', onclick: back }, '뒤로') : null, button));
  // 단추를 직접 누른 것과 자판으로 보낸 것을 구별해요.
  button.addEventListener('pointerdown', () => { button.pressed = true; setTimeout(() => { button.pressed = false; }, 800); });
  fields.forEach((f, i) => {
    const box = boxOf(f), last = i === fields.length - 1;
    box.was = box.value.length;
    box.setAttribute('enterkeyhint', last ? 'go' : 'next');
    box.addEventListener('input', () => {
      const only = box.value.replace(/\D/g, '');
      if (only !== box.value) box.value = only;
      // 하나씩 눌러서 4자리가 다 찼을 때만 저절로 넘어가요(붙여 넣은 것은 단추를 기다려요). 6자리 칸은 길이를 알 수 없어 그대로 둬요.
      const full = box.maxLength === 4 && only.length === 4 && box.was === 3;
      box.was = only.length;
      if (!full) return;
      const next = fields.map(boxOf).find((b) => b.value.length < 4);
      if (next) next.focus(); else if (missed < 2) form.requestSubmit(button);
    });
  });
  return form;
}
const four = (v, what) => { if (!/^\d{4}$/.test(v)) throw new Refused(`${what} 숫자 4자리를 넣어 주세요.`); };

// done({who, code}): 로그인이 끝났을 때. 수업 코드를 알면(처음 암호를 정했거나 TV QR로 들어왔으면) code도 줘서 바로 수업에 들어가요.
// known4: TV QR 주소에 들어 있던 수업 코드
export function loginCard(course, done, why = '', known4 = '') {
  const box = el('div', { class: 'r-login' });
  const put = (form) => { box.replaceChildren(form); form.querySelector('input').focus({ preventScroll: true }); };
  const askSid = (note = '', old = '') => {
    const sid = digits('학번', '예: 1203');
    boxOf(sid).value = old;
    put(formOf({
      title: '학번을 넣어 주세요', hint: note || (known4 ? '학번과 암호를 넣으면 바로 수업에 들어가요. 1학년 2반 3번은 1203이에요.' : '1학년 2반 3번은 1203이에요.'), fields: [sid], ok: '다음',
      act: async (v) => { four(v, '학번'); const who = await known(course, v); (who.set ? askPin : askNew)(who); },
    }));
  };
  const askPin = (who) => put(formOf({
    title: `${sidName(who)} 암호를 넣어 주세요`, hint: '암호를 잊었으면 선생님께 초기화해 달라고 말씀드려요.', fields: [digits('암호', '숫자 4자리', true)], ok: '로그인', back: () => askSid('', who.sid),
    act: async (pin) => { four(pin, '암호'); await done({ who: await signIn(course, who, pin), code: known4 || null }); },
  }));
  const askNew = (who) => { const codeField = digits('수업 코드', 'TV에 보이는 4자리', false, 6); boxOf(codeField).value = known4; codeField.hidden = !!known4; put(formOf({
    title: `${sidName(who)}, 처음이네요. 암호를 정해 주세요`, hint: `${known4 ? '수업 코드는 QR에 들어 있었어요.' : '수업 시간에 TV에 보이는 수업 코드가 필요해요.'} 다른 곳에서 쓰는 암호는 쓰지 마세요.`,
    fields: [codeField, digits('새 암호', '숫자 4자리', true), digits('한 번 더', '같은 암호', true)], ok: '암호 정하기', back: () => askSid('', who.sid),
    act: async (code, pin, again) => {
      if (!/^(\d{4}|\d{6})$/.test(code)) throw new Refused('수업 코드를 넣어 주세요.');
      four(pin, '암호');
      const easy = weak(pin, who.sid);
      if (easy) throw new Refused(easy);
      if (pin !== again) throw new Refused('두 암호가 달라요. 다시 넣어 주세요.');
      const made = await setPin(course, who, pin, code).catch((e) => { codeField.hidden = false; throw e; }); // QR의 코드가 지난 것이면 칸을 보여 줘서 고치게 해요
      await done({ who: made, code: code.length === 4 ? code : null });
    },
  })); if (known4) box.querySelectorAll('input')[1].focus({ preventScroll: true }); };
  setTimeout(() => connect('student').catch(() => {})); // 학번을 넣는 동안 미리 연결해 둬요
  box.start = () => askSid(NOTES[why]);
  box.start();
  return box;
}
export function codeForm(course, who, go, { close, title = 'TV에 보이는 수업 코드를 넣어 주세요', hint = '', ok = '들어가기' } = {}) {
  return formOf({
    title, hint, fields: [digits('수업 코드', '숫자 4자리')], ok, back: close,
    act: async (code) => { four(code, '수업 코드'); go(await joinClass(course, who, code)); },
  });
}
