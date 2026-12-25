// 수업 자료: 파일은 공개 주소에 두지 않고 데이터베이스에 둬요. 선생님과, 자기 반 수업에서 그 자료를 연 학생만 받을 수 있어요.
//   shelf/{과목}/{차시}      무엇이 올라와 있는지(이름, 크기, 올린 때, 활동지 목록)
//   materials/{과목}/{차시}  자료 파일 전체(HTML 글자 그대로)
import { el, allLessons, booksOf, bookTitle } from './engine.js';
import { sheetsOf } from './sheets.js';

const MAX = 9.5e6; // 데이터베이스의 글자 한 덩어리는 10MB까지예요
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function readShelf(fb, course) {
  try { return (await fb.db.get(fb.at(`shelf/${course.id}`))).val() || {}; } catch (e) { console.warn(e); return {}; }
}
// 올라온 자료가 있으면 '준비됨'으로 바꿔요. 과목 저장소의 course.json은 고치지 않아도 돼요.
export function markReady(course, shelf) {
  for (const l of allLessons(course)) { l.fixed ??= !!l.ready; l.info = shelf?.[l.id] || null; l.ready = l.fixed || !!l.info; }
  return course;
}

// ---------- 이 기기에 받아 둔 자료 ----------
// 한 태블릿을 여러 반이 돌려 쓰고 새로 고침도 잦아서, 최근에 받은 자료 몇 개를 브라우저(IndexedDB)에 둬요.
// 꺼내 쓰기 전에 늘 서버에 볼 수 있는지 물어봐요. 우리 반이 아직 안 연 자료는 이 기기에 있어도 열리지 않아요.
const KEEP = 4;
const shelfDb = () => new Promise((ok, no) => {
  const r = indexedDB.open('hi-science', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('materials', { keyPath: 'key' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('막힘'));
});
const ask = async (mode, act) => { const d = await shelfDb(); try { return await new Promise((ok, no) => { const t = d.transaction('materials', mode), r = act(t.objectStore('materials')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
const kept = (key) => Promise.race([ask('readonly', (s) => s.get(key)).catch(() => null), wait(2000).then(() => null)]); // 저장소가 대답이 없으면 기다리지 않아요
// 언제 썼는지는 따로 적어요(큰 자료를 볼 때마다 다시 쓰지 않게).
const usedAt = (key) => { let u = {}; try { u = JSON.parse(localStorage.getItem('resonance.kept')) || {}; if (key) { u[key] = Date.now(); localStorage.setItem('resonance.kept', JSON.stringify(u)); } } catch { /* 저장이 막힌 브라우저 */ } return u; };
async function keep(key, at, html) {
  try {
    await ask('readwrite', (s) => s.put({ key, at, html }));
    const u = usedAt(key), old = (await ask('readonly', (s) => s.getAllKeys())).sort((a, b) => (u[b] || 0) - (u[a] || 0)).slice(KEEP);
    if (old.length) { await ask('readwrite', (s) => { for (const k of old) s.delete(k); }); for (const k of old) delete u[k]; localStorage.setItem('resonance.kept', JSON.stringify(u)); }
  } catch (e) { console.warn('자료를 기기에 담아 두지 못했어요', e); } // 저장 공간이 없거나 막힌 브라우저: 다음에 다시 받아요
}

export async function readMaterial(fb, course, id) {
  const path = `materials/${course.id}/${id}`, key = `${course.id}/${id}`;
  const again = async (p) => {
    for (let i = 0; ; i++) {
      try { return (await fb.db.get(fb.at(p))).val(); } catch (e) {
        if (i >= 2 || /permission.denied/i.test(`${e.code} ${e.message}`)) throw e;
        await wait(1500);
      }
    }
  };
  const madeAt = async () => (await again(`shelf/${course.id}/${id}`))?.at;
  if (usedAt()[key]) { // 받아 둔 적이 있을 때만 저장소를 열어요. 처음 여는 자료는 예전과 똑같은 빠르기예요.
    // 자료 아래의 빈 자리를 읽어 보면, 자료를 받지 않고도 볼 수 있는지 알 수 있어요(규칙은 자료와 같아요).
    const [mine, at] = await Promise.all([kept(key), madeAt().catch(() => null), again(`${path}/_`)]);
    if (mine && at && at === mine.at) { usedAt(key); return mine.html; }
  }
  const before = madeAt().catch(() => null), html = await again(path);
  // 담아 두기는 수업 화면이 다 뜬 뒤에 천천히. 받는 사이에 새 자료가 올라왔으면 시각이 달라서 담지 않아요.
  if (html) setTimeout(async () => { const at = await before; if (at && at === await madeAt().catch(() => null)) keep(key, at, html); }, 6000);
  return html;
}

// 받은 자료를 지금 문서에 그대로 심어요. 주소가 바뀌지 않아서 유튜브가 출처를 알아볼 수 있어요.
// quiet: 소리를 끄고 시작할지(학생 화면, 조작판 안의 작은 화면)
export async function plant(html, { quiet }) {
  const doc = new DOMParser().parseFromString(html, 'text/html'), root = document.documentElement;
  for (const a of doc.documentElement.attributes) if (a.name.startsWith('data-')) root.setAttribute(a.name, a.value);
  root.classList.add('r-material');
  if (quiet) root.dataset.sound = 'off';
  document.title = doc.title;
  prepareEscape(html, quiet);
  // 선생님 컴퓨터에서 고른 소리만 기억해요. 같은 브라우저의 학생 화면이 끈 것은 따라가지 않아요.
  if (!quiet) try { localStorage.setItem('hi-sound', localStorage.getItem('resonance.sound') || '0'); } catch { /* 저장이 막힌 브라우저 */ }
  // '임시' 글꼴 연결은 빼요. 글꼴은 엔진이 넣어 줘요.
  for (const n of doc.querySelectorAll('link[rel="stylesheet"]')) if (/cdn\.jsdelivr\.net|fonts\.googleapis\.com/.test(n.href)) n.remove();
  const scripts = [...doc.querySelectorAll('script')];
  document.head.append(...[...doc.head.children].filter((n) => /^(STYLE|LINK|SCRIPT)$/.test(n.tagName)));
  document.body.append(...doc.body.childNodes);
  for (const old of scripts) {
    const s = document.createElement('script');
    for (const a of old.attributes) s.setAttribute(a.name, a.value);
    s.textContent = old.textContent;
    const done = s.src ? new Promise((ok, no) => { s.onload = ok; s.onerror = no; }) : null;
    s.async = false;
    old.replaceWith(s);
    await done;
  }
}
// 방탈출은 진행 기록과 소리를 브라우저에 적어 둬요. 앞에 쓴 학생의 것이 이어지지 않게 비우고, 학생 화면은 소리를 꺼 둬요.
function prepareEscape(html, quiet) {
  const key = /\bKEY\s*=\s*['"]([\w-]+)['"]/.exec(html)?.[1];
  if (!key || !html.includes('_escape')) return;
  try {
    localStorage.removeItem(key);
    localStorage.setItem('escape-sound', quiet ? '2' : localStorage.getItem('resonance.sound.escape') || '1');
  } catch { /* 저장이 막힌 브라우저 */ }
}

// ---------- 조작판의 '자료 올리기' ----------
const sizeText = (n) => (n < 1e6 ? `${Math.round(n / 1e3)}KB` : `${(n / 1e6).toFixed(1)}MB`);
const timeText = (t) => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const kindOf = (l) => (l.kind === 'escape' ? 'escape' : 'lesson');
// 파일 이름으로 어느 차시인지 찾아요: 1-1-01.html, 1-1 방탈출.html, 1-1 중단원 마무리.html
// 통합과학1과 2는 파일 이름이 똑같아서, 지금 연 탭의 과목(book) 안에서만 찾아요.
export function lessonOf(course, name, book) {
  const all = allLessons(course).filter((l) => l.book === book), code = /(\d-\d-\d\d)/.exec(name)?.[1], part = /(\d-\d)(?!-?\d)/.exec(name)?.[1];
  if (code) return all.find((l) => l.no === code) || null;
  return (/방탈출|마무리|escape|esc/i.test(name.normalize('NFC')) && part && all.find((l) => l.kind === 'escape' && l.no.startsWith(`${part}-`))) || null;
}
// 다른 과목의 같은 번호 차시 자료인지 봐요. 자료의 <title>이 '1-1-01 차시 제목'으로 끝나는 차시 자료만 알 수 있어요.
function strayOf(course, lesson, doc) {
  const told = /\d-\d-\d\d\s+(.+)/.exec(doc.title)?.[1].trim();
  return told && told !== lesson.title ? allLessons(course).find((l) => l.no === lesson.no && l.book !== lesson.book && l.title === told) : null;
}
export async function inspect(file, lesson, course) {
  if (!/\.html?$/i.test(file.name)) throw new Error('HTML 파일만 올릴 수 있어요.');
  const html = await file.text();
  if (html.length > MAX) throw new Error(`파일이 너무 커요(${sizeText(html.length)}). 9.5MB까지 올릴 수 있어요.`);
  const doc = new DOMParser().parseFromString(html, 'text/html'), slides = [...doc.querySelectorAll('section.slide')], escape = /window\._escape\s*=/.test(html);
  if (kindOf(lesson) === 'escape' ? !escape : !slides.length) throw new Error(kindOf(lesson) === 'escape' ? '방탈출 파일이 아니에요.' : '차시 수업자료 파일이 아니에요. 슬라이드를 찾지 못했어요.');
  const stray = strayOf(course, lesson, doc);
  if (stray) throw new Error(`${stray.book}의 '${stray.title}' 자료예요. ${stray.book} 탭에서 올려 주세요.`);
  const ids = slides.map((s) => s.dataset.id);
  if (ids.some((x) => !x) || new Set(ids).size < ids.length) throw new Error('슬라이드 번호(data-id)가 없거나 겹친 장이 있어요.');
  return { html, info: { name: file.name.slice(0, 100), size: new Blob([html]).size, kind: kindOf(lesson), pages: slides.length, sheets: JSON.stringify(sheetsOf(doc)) } };
}

export function shelfView(fb, course, base) {
  const msg = el('p', { class: 'r-msg', role: 'alert' }), list = el('div', {}), rows = new Map();
  const books = booksOf(course);
  let busy = false, book = books[0], shelf = {};
  const put = async (file, lesson) => {
    const { html, info } = await inspect(file, lesson, course);
    msg.textContent = `${bookTitle(lesson)} 자료를 올리는 중이에요…`;
    await fb.db.update(fb.at('/'), { [`materials/${course.id}/${lesson.id}`]: html, [`shelf/${course.id}/${lesson.id}`]: { ...info, at: fb.db.serverTimestamp() } });
  };
  const run = async (jobs) => {
    if (busy) return;
    busy = true;
    const good = [], bad = [];
    for (const [file, lesson] of jobs) {
      try {
        if (!lesson) throw new Error('파일 이름에서 차시 번호를 찾지 못했어요. 아래 목록에서 차시를 골라 올려 주세요.');
        await put(file, lesson); good.push(bookTitle(lesson));
      } catch (e) { console.error(e); bad.push(`${file.name}: ${/^[가-힣]|^HTML/.test(e.message) ? e.message : '올리지 못했어요. 인터넷과 로그인 상태를 확인해 주세요.'}`); }
    }
    busy = false;
    msg.style.color = bad.length ? '' : '#1f4d24';
    msg.textContent = [good.length ? `올렸어요: ${good.join(', ')}` : '', ...bad].filter(Boolean).join(' / ');
  };
  const chooser = (label, many, pick, kind = '') => {
    const input = el('input', { type: 'file', accept: '.html,.htm', multiple: many, hidden: true, 'aria-label': label, onchange: () => { const files = [...input.files]; input.value = ''; if (files.length) run(files.map((f) => [f, pick(f)])); } });
    return el('div', {}, input, el('button', { class: `r-btn ${kind}`, type: 'button', onclick: () => input.click() }, label));
  };
  const take = (lesson) => {
    let t = 0;
    const b = el('button', { class: 'r-btn', type: 'button', onclick: async () => {
      if (!t) { b.textContent = '정말 내릴까요?'; b.classList.add('r-danger'); t = setTimeout(() => { t = 0; b.textContent = '내리기'; b.classList.remove('r-danger'); }, 4000); return; }
      clearTimeout(t); t = 0;
      try { await fb.db.update(fb.at('/'), { [`materials/${course.id}/${lesson.id}`]: null, [`shelf/${course.id}/${lesson.id}`]: null }); msg.textContent = `${bookTitle(lesson)} 자료를 내렸어요. 학생이 쓴 글은 그대로 있어요.`; } catch (e) { console.error(e); msg.textContent = '내리지 못했어요.'; }
    } }, '내리기');
    return b;
  };
  const head = el('h2', {}), tabs = books.map((b) => el('button', { type: 'button', role: 'tab', onclick: () => { book = b; draw(); } }, b));
  const draw = () => {
    markReady(course, shelf);
    head.textContent = `${book ? `${book} ` : ''}자료 올리기`;
    tabs.forEach((t, i) => t.setAttribute('aria-selected', String(books[i] === book)));
    list.replaceChildren(...course.units.filter((u) => (u.book || '') === book).map((u) => el('section', { class: 't-card' }, el('h2', {}, u.title), ...u.lessons.map((l) => {
      const i = l.info, word = i ? `${i.name} · ${sizeText(i.size)} · ${timeText(i.at)}에 올림` : '아직 없음';
      const row = el('div', { class: 't-item', 'data-lesson': l.id }, el('span', {}, el('strong', {}, `${l.kind === 'escape' ? '' : `${l.no} `}${l.title}`), el('small', {}, word)),
        i ? el('a', { class: 'r-btn', target: '_blank', href: new URL(`lessons/${l.id}.html`, base).href }, '열어 보기') : null, chooser(i ? '새 파일로 바꾸기' : '파일 올리기', false, () => l), i ? take(l) : null);
      rows.set(l.id, row);
      return row;
    }))));
  };
  const stop = fb.db.onValue(fb.at(`shelf/${course.id}`), (s) => { shelf = s.val() || {}; draw(); }, () => { msg.textContent = '목록을 읽지 못했어요.'; });
  const node = el('main', { class: 't-page' }, books.length > 1 ? el('div', { class: 'r-tabs', role: 'tablist' }, ...tabs) : '', el('section', { class: 't-card' }, head,
    el('p', {}, '학생은 자기 반 수업에서 연 자료만 볼 수 있어요. 수업 전에는 열리지 않아요. 같은 차시에 다시 올리면 새 파일로 바뀌고, 학생이 쓴 글은 그대로 남아요.'),
    el('div', { class: 't-row t-short' }, chooser('파일 여러 개 한꺼번에 올리기', true, (f) => lessonOf(course, f.name, book), 'r-primary')),
    el('p', { class: 't-hint' }, `파일 이름이 '1-1-01.html'이나 '1-1 중단원 마무리.html'이면 차시를 저절로 찾아요.${books.length > 1 ? ' 지금 연 탭의 과목에만 올라가요.' : ''}`), msg), list);
  return { node, stop, cls: () => null };
}
