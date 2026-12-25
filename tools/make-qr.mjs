// 과목 첫 화면 주소의 QR 그림(SVG)을 만들어요. 실행: node tools/make-qr.mjs 주소 저장할파일
import { writeFileSync } from 'node:fs';
import { qrSvg } from '../qr.js';
const [, , url, file] = process.argv;
if (!file || !url || Buffer.byteLength(url) > 53) { console.log('쓰는 법: node tools/make-qr.mjs 주소(53글자까지) 저장할파일.svg'); process.exit(1); }
writeFileSync(file, `${qrSvg(url)}\n`);
console.log(`${url} → ${file}`);
