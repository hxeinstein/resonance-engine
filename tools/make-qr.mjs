// 과목 첫 화면 주소의 QR 그림(SVG)을 만들어요. 실행: node tools/make-qr.mjs 주소 저장할파일
// 53글자까지 되는 작은 QR(버전 3, 오류 정정 L)만 만들어요.
import { writeFileSync } from 'node:fs';
const [, , url, file] = process.argv, data = Buffer.from(url || '');
if (!file || !data.length || data.length > 53) { console.log('쓰는 법: node tools/make-qr.mjs 주소(53글자까지) 저장할파일.svg'); process.exit(1); }
const N = 29, WORDS = 55, EC = 15;

// ---------- 자료를 숫자로 ----------
let bits = '0100' + data.length.toString(2).padStart(8, '0') + [...data].map((b) => b.toString(2).padStart(8, '0')).join('');
bits += '0'.repeat(Math.min(4, WORDS * 8 - bits.length));
bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, '0');
const words = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
for (let i = 0; words.length < WORDS; i++) words.push(i % 2 ? 0x11 : 0xec);

// ---------- 오류 정정(리드-솔로몬) ----------
const exp = [1], log = [];
for (let i = 1; i < 255; i++) { let v = exp[i - 1] * 2; if (v > 255) v ^= 0x11d; exp.push(v); }
exp.forEach((v, i) => { log[v] = i; });
const mul = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);
let gen = [1];
for (let i = 0; i < EC; i++) { const next = [...gen, 0]; gen.forEach((g, j) => { next[j + 1] ^= mul(g, exp[i]); }); gen = next; }
const rest = [...words, ...Array(EC).fill(0)];
for (let i = 0; i < WORDS; i++) { const f = rest[i]; if (f) gen.forEach((g, j) => { rest[i + j] ^= mul(g, f); }); }
const stream = [...words, ...rest.slice(WORDS)].map((w) => w.toString(2).padStart(8, '0')).join('').padEnd((WORDS + EC) * 8 + 7, '0');

// ---------- 칸 채우기 ----------
const make = (mask) => {
  const g = Array.from({ length: N }, () => Array(N).fill(null)), fixed = Array.from({ length: N }, () => Array(N).fill(false));
  const set = (r, c, v) => { if (r >= 0 && c >= 0 && r < N && c < N) { g[r][c] = v ? 1 : 0; fixed[r][c] = true; } };
  for (const [r0, c0] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(r0 + r, c0 + c, d === 3 || d < 2); }
  for (let i = 8; i < N - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(22 + r, 22 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  // 형식 정보: 오류 정정 L(01) + 가림 무늬 번호
  const five = (1 << 3) | mask;
  let rem = five << 10;
  for (let i = 14; i >= 10; i--) if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
  const form = ((five << 10) | rem) ^ 0x5412, bit = (i) => (form >> i) & 1;
  for (let i = 0; i < 6; i++) { set(i, 8, bit(i)); set(8, 14 - i - 9, bit(i + 9)); }
  set(7, 8, bit(6)); set(8, 8, bit(7)); set(8, 7, bit(8));
  for (let i = 0; i < 8; i++) set(8, N - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) set(N - 15 + i, 8, bit(i));
  set(N - 8, 8, 1);
  const flip = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2][mask];
  let k = 0, up = true;
  for (let c = N - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let i = 0; i < N; i++) { const r = up ? N - 1 - i : i; for (const x of [c, c - 1]) if (!fixed[r][x]) g[r][x] = Number(stream[k++]) ^ (flip(r, x) === 0 ? 1 : 0); }
    up = !up;
  }
  return g;
};
const score = (g) => {
  let s = 0;
  for (const m of [g, g[0].map((_, c) => g.map((r) => r[c]))]) for (const r of m) { for (const run of r.join('').match(/0+|1+/g)) if (run.length > 4) s += run.length - 2; s += 40 * (r.join('').match(/(?=10111010000|00001011101)/g) || []).length; }
  for (let r = 1; r < N; r++) for (let c = 1; c < N; c++) if (g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) s += 3;
  return s;
};
const best = Array.from({ length: 8 }, (_, m) => make(m)).sort((a, b) => score(a) - score(b))[0];
const d = best.flatMap((r, y) => r.map((v, x) => (v ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
writeFileSync(file, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N + 8} ${N + 8}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${N + 8}v${N + 8}H0z"/><path d="${d}"/></svg>\n`);
console.log(`${url} → ${file}`);
