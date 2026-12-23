// 우리 반 명단: 인터넷에는 마지막 번호(count)와 빠진 번호(out)만 저장해요. 이름은 이 컴퓨터(localStorage)에만 둬요.
export const SEATS = 30, USUAL = 20; // 번호는 30번까지 쓸 수 있고, 따로 정하지 않은 반은 20명이에요(tools/make-rules.mjs와 같은 값)

export function rosterOf(v) {
  const count = v?.count || USUAL, out = Object.entries(v?.out || {}).filter(([, on]) => on).map(([n]) => Number(n)).filter((n) => n <= count);
  return { count, out, nums: Array.from({ length: count }, (_, i) => i + 1).filter((n) => !out.includes(n)) };
}
export const watchRoster = (fb, course, cls, take, fail) => fb.db.onValue(fb.at(`${course.id}/roster/${cls}`), (s) => take(rosterOf(s.val())), fail);

const key = (course, cls) => `resonance.${course.id}.names.${cls}`;
export function readNames(course, cls) { try { return localStorage.getItem(key(course, cls)) || ''; } catch { return ''; } }
export function keepNames(course, cls, text) {
  try { if (text.trim()) localStorage.setItem(key(course, cls), text); else localStorage.removeItem(key(course, cls)); return true; } catch { return false; }
}
// 한 줄에 '번호 이름'. 시트에서 두 칸을 복사해 붙인 것(탭)도, 번호 자리에 학번(1203)을 쓴 것도 읽어요.
export function parseNames(text, cls) {
  const names = {};
  for (const line of text.split('\n')) {
    const m = /^\s*(\d+)(?:[\s.,]+(.*))?$/.exec(line.replace(/\r$/, ''));
    if (!m) continue;
    const sid = /^1([1-8])(\d\d)$/.exec(m[1]), n = sid ? (sid[1] === String(cls) ? Number(sid[2]) : 0) : Number(m[1]);
    if (n >= 1 && n <= SEATS) names[n] = (m[2] || '').trim();
  }
  return names;
}
