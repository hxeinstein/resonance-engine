// 수업 도구(타이머·초시계·집중벨)와 화면 안 카드(유튜브·웹앱·다른 차시·배부 자료)
// 교사 조작판이 session에 적으면 발표 화면과 학생 화면이 여기서 그려요.
import { el, lessonUrl } from './engine.js';
import { leafPages } from './work.js';
import { tubeTV, tubePanel, tubeStudent, warmTube } from './video.js';

export const youtubeId = (url) => /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(url)?.[1] || '';
const player = (id) => el('iframe', {
  src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1&enablejsapi=1`, title: '유튜브 영상',
  allow: 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen', referrerpolicy: 'strict-origin-when-cross-origin',
});
const elsewhere = (word) => el('div', { class: 'r-elsewhere' }, '▶', el('span', {}, word));
const stopTube = (frame) => frame?.contentWindow?.postMessage('{"event":"command","func":"pauseVideo","args":[]}', '*');

// ---------- 시간 ----------
export function clockText(c, now) {
  const s = c.kind === 'watch' ? (c.start ? now - c.start : c.spent) / 1000 : Math.max(0, (c.end ? c.end - now : c.left) / 1000);
  const t = c.kind === 'watch' ? Math.floor(s) : Math.ceil(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
export const clockDone = (c, now) => c.kind === 'timer' && !!c.end && c.end <= now;

// ---------- 영상 장 ----------
// <section data-type="video" data-youtube="영상 주소나 id">. 함께보기 중에는 발표 화면에서만 재생해요.
export function tubes(view, plays, word = '선생님 화면에서 재생 중') {
  let on = null;
  const update = () => {
    const slide = view.slide;
    if (on && on.slide !== slide) { on.node.remove(); for (const v of on.slide.querySelectorAll('video')) v.pause(); on = null; }
    if (slide?.dataset.type !== 'video' || slide.querySelector('a.yt')) return; // 자료 안의 단추로 재생하는 장은 그대로 보여요
    const play = plays(), raw = slide.dataset.youtube, id = raw && (youtubeId(raw) || (/^[\w-]{11}$/.test(raw) ? raw : ''));
    if (on?.play === play) return;
    on?.node.remove();
    if (!play) for (const v of slide.querySelectorAll('video')) v.pause();
    const node = el('div', { class: `r-tube${id ? '' : ' r-over'}` }, play ? (id ? player(id) : null) : elsewhere(word));
    on = { slide, play, node };
    slide.append(node);
  };
  view.listeners.push(update);
  // 영상은 멈췄을 때만 필기해요. 펜을 고르면 먼저 멈춰요.
  view.toolListeners.push(() => { if (on && view.tool && view.tool !== 'hand') { for (const v of on.slide.querySelectorAll('video')) v.pause(); stopTube(on.node.querySelector('iframe')); } });
  return update;
}

// ---------- 화면 안 카드 ----------
// 카드는 무대(1600×900) 안에 떠서 모든 기기에서 같은 자리·같은 크기예요.
const BOX = [200, 50, 1200, 720];
function card(view, ctx, item, { plays, quiet, box, onclose, onmove }) {
  const body = el('div', { class: 'r-inside' }), kind = item.kind;
  const url = kind === 'lesson' ? lessonUrl(ctx.base, item.ref, '?card=1') : item.url;
  const safe = kind === 'lesson' || /^https:\/\//.test(url || '');
  const head = el('div', { class: 'r-head' }, el('strong', {}, item.title));
  if (kind === 'youtube') body.append(plays ? player(youtubeId(url)) : elsewhere(quiet));
  else if (kind === 'handout') {
    const paper = (ctx.course.handouts || []).find((h) => h.id === item.ref), pages = paper ? leafPages(ctx, 'card', paper) : [];
    const stage = el('div', { class: 'r-sheetbox' }), word = el('b', {});
    let i = 0;
    const turn = (d) => { i = Math.max(0, Math.min(pages.length - 1, i + d)); stage.replaceChildren(pages[i]); pages[i].dispatchEvent(new CustomEvent('slide:enter')); word.textContent = `${i + 1} / ${pages.length}`; };
    if (pages.length) { turn(0); body.append(stage); head.append(el('button', { type: 'button', 'aria-label': '이전 쪽', onclick: () => turn(-1) }, '◀'), word, el('button', { type: 'button', 'aria-label': '다음 쪽', onclick: () => turn(1) }, '▶')); }
    new ResizeObserver(() => { stage.style.setProperty('--k', Math.min(body.clientWidth / 1600, body.clientHeight / 900)); }).observe(body);
  } else if (item.link || !safe) body.append(el('div', { class: 'r-elsewhere' }, el('span', {}, '이 사이트는 새 창에서 열어요'), safe ? el('a', { class: 'r-btn r-primary', href: url, target: '_blank', rel: 'noopener' }, '열기') : null));
  else body.append(el('iframe', { src: url, title: item.title, allow: 'fullscreen; accelerometer; gyroscope; microphone; camera', referrerpolicy: 'strict-origin-when-cross-origin' }));
  if (kind === 'web' && safe && !item.link) head.append(el('a', { href: url, target: '_blank', rel: 'noopener', title: '화면이 비어 있으면 새 창에서 열어요' }, '새 창'));
  if (onclose) head.append(el('button', { type: 'button', 'aria-label': '자료 닫기', onclick: onclose }, '✕'));
  const node = el('div', { class: `r-window r-kind-${kind}` }, head, body);
  let [x, y, w, h] = box || BOX;
  const lay = () => { node.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; };
  if (onmove) {
    const grip = el('div', { class: 'r-grip', title: '크기 바꾸기' });
    node.append(grip);
    const drag = (handle, move) => handle.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest('button, a')) return;
      e.preventDefault(); e.stopPropagation();
      handle.setPointerCapture(e.pointerId);
      const from = [e.clientX, e.clientY, x, y, w, h];
      node.classList.add('r-drag');
      const go = (m) => { move((m.clientX - from[0]) / view.scale, (m.clientY - from[1]) / view.scale, from); lay(); };
      const up = () => { handle.removeEventListener('pointermove', go); node.classList.remove('r-drag'); onmove([x, y, w, h].map(Math.round)); };
      handle.addEventListener('pointermove', go);
      handle.addEventListener('pointerup', up, { once: true });
      handle.addEventListener('pointercancel', up, { once: true });
    });
    drag(head, (dx, dy, f) => { x = Math.max(-700, Math.min(2200, f[2] + dx)); y = Math.max(0, Math.min(820, f[3] + dy)); });
    drag(grip, (dx, dy, f) => { w = Math.max(360, Math.min(2400, f[4] + dx)); h = Math.max(260, Math.min(900 - y, f[5] + dy)); });
  }
  lay();
  view.noteLayer.before(node);
  return { node, move(next) { if (next && !node.classList.contains('r-drag')) { [x, y, w, h] = next; lay(); } }, close: () => node.remove() };
}

// ---------- 수업 중 화면 ----------
// teacher: 발표 화면. quiet: 조작판 안의 작은 화면(영상은 발표 화면에서만 재생해요)
export function classAids(view, ctx, { fb, at, teacher = false, quiet = false, push }) {
  let session = null, offset = 0, bell = null, shown = null, item = null, stop = null, id = null, key = '';
  fb.db.onValue(fb.at('.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  const clock = el('div', { class: 'r-timer', hidden: true });
  view.root.append(clock);
  const tick = () => {
    const c = session?.live && session.clock;
    clock.hidden = !c;
    if (!c) return;
    const now = Date.now() + offset, text = `${c.kind === 'watch' ? '초시계' : '남은 시간'} ${clockText(c, now)}`;
    if (clock.textContent !== text) clock.textContent = text;
    clock.classList.toggle('r-done', clockDone(c, now));
    clock.classList.toggle('r-soon', c.kind === 'timer' && !clockDone(c, now) && (c.end ? c.end - now : c.left) <= 10e3);
  };
  setInterval(tick, 250);
  const plays = () => (teacher ? !quiet : session?.together === false && !session?.spotlight);
  // 함께 보는 영상(video.js). 방탈출에는 장이 없어서 쓰지 않아요.
  const time = { now: () => Date.now() + offset, stamp: () => fb.db.serverTimestamp() };
  const share = !view.pages ? () => {} : teacher ? (quiet ? tubePanel(view, { push }) : tubeTV(view, { push, clock: time })) : tubeStudent(view, { clock: time });
  if (view.pages && !(teacher && quiet)) warmTube(view); // 조작판 안의 작은 화면은 재생하지 않아요
  const tube = tubes(view, plays, teacher ? '영상은 발표 화면에서 재생해요' : '선생님 화면에서 재생 중');
  const draw = () => {
    const box = session?.cardBox?.split(',').map(Number), next = item && session?.live && !session.wait ? JSON.stringify([id, item, item.kind === 'youtube' && plays()]) : '';
    if (next !== key) {
      key = next;
      shown?.close();
      shown = next ? card(view, ctx, item, {
        plays: plays(), quiet: teacher ? '영상은 발표 화면에서 재생해요' : '선생님 화면에서 재생 중', box,
        ...(teacher && { onclose: () => push({ 'session/card': null, 'session/cardBox': null }), onmove: (b) => push({ 'session/cardBox': b.join(',') }) }),
      }) : null;
    } else shown?.move(box || BOX);
  };
  return {
    take(s) {
      session = s;
      tick(); tube();
      const want = (s?.live && s.lesson === ctx.lesson && s.card) || null;
      if (want !== id) {
        id = want; stop?.(); stop = null; item = null;
        if (id) stop = fb.db.onValue(at(`extras/${ctx.lesson}/${id}`), (x) => { item = x.val(); draw(); }, () => {});
      }
      draw();
      share(s, plays());
      const ring = !teacher && !!s?.live && !!s.bell;
      if (ring === !!bell) return;
      if (ring) { document.activeElement?.blur?.(); bell = el('div', { class: 'r-bell', role: 'alert' }, el('b', {}, '선생님을 보세요')); view.root.append(bell); } else { bell.remove(); bell = null; }
    },
  };
}

// ---------- 복습 모드: 수업에서 본 자료를 혼자 다시 봐요 ----------
export async function reviewExtras(view, ctx, { fb, at, bar }) {
  const all = Object.entries((await fb.db.get(at(`extras/${ctx.lesson}`))).val() || {}).sort((a, b) => a[1].at - b[1].at);
  if (!all.length) return;
  let on = null;
  const pick = el('select', { class: 'r-pick', 'aria-label': '수업에서 본 자료', onchange: () => {
    on?.close(); on = null;
    const item = all.find(([k]) => k === pick.value)?.[1];
    if (item) on = card(view, ctx, item, { plays: true, onclose: () => { on.close(); on = null; pick.value = ''; } });
  } }, el('option', { value: '' }, '수업에서 본 자료'), ...all.map(([k, v]) => el('option', { value: k }, v.title)));
  bar.row.append(pick);
}

// ---------- 소리(조작판에서 나요) ----------
let audio = null;
export function ring(times = 1) {
  try {
    audio ??= new AudioContext();
    audio.resume();
    for (let i = 0; i < times; i++) for (const [hz, loud] of [[880, 0.35], [1760, 0.15], [2640, 0.06]]) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.6;
      o.frequency.value = hz;
      g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 1.3);
    }
  } catch (e) { console.warn(e); }
}
