// 유튜브 함께 보기: 소리는 TV에서만 나고, 학생 화면에는 같은 영상을 소리 없이 틀어 TV 위치에 맞춰요.
// 자료 안의 단추(a.yt)를 누르면 자료의 코드가 재생하고 멈출 시각도 지켜요. 여기서는 그 재생기를 지켜보고 상태만 나눠요.
//   session/tube     TV 재생기의 상태 { slide, id, kind, t(초), play, len(전체 초), at, n, shut?(주인이 막아서 여기서는 재생 못 함) }
//   session/tubeAsk  조작판이 TV에 부탁하는 일 { do: open|play|pause|close, slide, i(몇 번째 단추), n }
import { el } from './engine.js';

const HOST = /^https:\/\/www\.youtube(-nocookie)?\.com$/;
const originOf = (frame) => { try { return new URL(frame.src).origin; } catch { return ''; } };
const order = (frame, func, ...args) => { const to = originOf(frame); if (HOST.test(to)) frame.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), to); };
const listen = (frame) => { const to = originOf(frame); if (HOST.test(to)) frame.contentWindow?.postMessage('{"event":"listening","id":1}', to); };
const linksOf = (slide) => [...(slide?.querySelectorAll('a.yt[data-yt]') || [])];

// 재생기 하나가 알려 주는 것: 시점, 상태(1 재생, 2 멈춤, 3 받는 중), 본편 길이(real), 지금 나오는 것의 길이(len)
// 광고가 나오는 동안에는 len이 광고 길이이고 시점도 광고의 것이에요. 그래서 둘이 다르면 광고예요.
function ear(frame) {
  const info = { t: null, state: null, len: null, real: null, muted: null, rate: 1, heard: 0 };
  const hear = (e) => {
    if (e.source !== frame.contentWindow || !HOST.test(e.origin)) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m?.event === 'onError' && [100, 101, 150].includes(m.info)) info.shut = true; // 지워졌거나, 영상 주인이 다른 사이트에서 재생하는 것을 막은 영상
    const d = m?.info;
    if (!d || typeof d !== 'object') return;
    if (typeof d.playerState === 'number') info.state = d.playerState;
    if (typeof d.currentTime === 'number') { info.t = d.currentTime; info.heard = performance.now(); }
    if (d.duration > 0) info.real = d.duration;
    if (d.progressState?.duration > 0) info.len = d.progressState.duration;
    if (typeof d.muted === 'boolean') info.muted = d.muted;
    if (typeof d.playbackRate === 'number') info.rate = d.playbackRate;
  };
  addEventListener('message', hear);
  return { info, now: () => (info.t ?? 0) + (info.state === 1 ? ((performance.now() - info.heard) / 1000) * info.rate : 0), stop: () => removeEventListener('message', hear) };
}
const differs = (a, b) => !!a && !!b && Math.abs(a - b) >= 4; // 전체 길이가 다르면 광고가 나오는 중이에요

// ---------- 미리 준비: 영상이 있는 장이나 그 바로 앞 장에 오면 재생기 코드를 받아 둬요 ----------
// 누른 뒤에 받으면 그만큼 늦게 시작해요. 보이지 않는 재생기를 재생하지 않고 잠깐 열었다가 닫아요. 받은 코드는 브라우저가 기억해요.
export function warmTube(view) {
  let timer = 0, done = false;
  const next = () => {
    clearTimeout(timer);
    if (done) return;
    const id = [view.slide, view.slides[view.index + 1]].flatMap(linksOf)[0]?.dataset.yt;
    if (!id) return;
    timer = setTimeout(() => { // 빠르게 넘기는 중이면 받지 않아요
      done = true;
      for (const href of ['https://www.youtube.com', 'https://i.ytimg.com']) document.head.append(el('link', { rel: 'preconnect', href }));
      const frame = el('iframe', { class: 'r-warm', src: `https://www.youtube.com/embed/${id}?enablejsapi=1&origin=${encodeURIComponent(location.origin)}`, title: '영상 준비', tabindex: '-1', 'aria-hidden': 'true', referrerpolicy: 'strict-origin-when-cross-origin' });
      frame.addEventListener('load', () => setTimeout(() => frame.remove(), 6000));
      setTimeout(() => frame.remove(), 30e3);
      document.body.append(frame);
    }, 500);
  };
  view.listeners.push(next);
  if (view.slide) next();
}

// ---------- TV: 지금 재생기를 지켜보다가 달라질 때만 알려요 ----------
export function tubeTV(view, { push, clock }) {
  let on = null, session = null, n = 0, asked, blip = 0;
  const say = (tube) => { if (session?.live) push({ 'session/tube': tube }); };
  const find = () => view.slide?.querySelector(':scope > .ytbox iframe') || view.root.querySelector('.r-kind-youtube iframe, .r-tube > iframe');
  const look = () => {
    const frame = find();
    if (frame !== on?.frame) {
      const had = !!on;
      on?.ear.stop(); on = null;
      if (!frame) { if (had && session?.tube) say(null); return; }
      const id = /\/embed\/([\w-]{11})/.exec(frame.src)?.[1], page = !!frame.closest('.ytbox'), link = page && linksOf(view.slide).find((a) => a.dataset.yt === id);
      if (!id) return;
      on = { frame, id, kind: page ? 'page' : 'card', first: Number(link?.dataset?.s) || 0, len: Number(link?.dataset?.len) || 0, ear: ear(frame), sent: null };
      // 자료의 영상과 띄운 유튜브 카드가 함께 소리를 내지 않게, 자료의 영상을 틀면 카드 영상은 멈춰요.
      if (page) for (const f of view.root.querySelectorAll('.r-kind-youtube iframe, .r-tube > iframe')) order(f, 'pauseVideo');
    }
    if (!on) return;
    listen(on.frame);
    if (on.ear.info.shut) {
      if (on.shut) return;
      on.shut = true;
      say({ slide: view.id, id: on.id, kind: on.kind, t: 0, play: false, len: 0, n: ++n, at: clock.stamp(), shut: true });
      view.toast(`이 영상은 여기서 재생할 수 없게 막혀 있어요.${on.kind === 'page' ? " 영상 위의 '유튜브에서 보기'를 눌러 주세요." : ''}`, 9000);
      return;
    }
    const { info } = on.ear, len = on.len || info.real || 0, ad = differs(len, info.len);
    const play = info.state === 1 && !ad, t = info.t === null || ad ? on.sent?.t ?? on.first : on.ear.now();
    const due = on.sent && on.sent.t + (on.sent.play ? (performance.now() - on.sent.when) / 1000 : 0);
    if (on.sent && play === on.sent.play && Math.abs(t - due) < 0.5 && !differs(len, on.sent.len)) { blip = 0; return; }
    if (on.sent && play !== on.sent.play && ++blip < 2) return; // 잠깐 받는 중인 것은 멈춤으로 보지 않아요
    blip = 0;
    on.sent = { t, play, len, when: performance.now() };
    say({ slide: view.id, id: on.id, kind: on.kind, t: Math.round(t * 100) / 100, play, len, n: ++n, at: clock.stamp() });
  };
  setInterval(look, 250);
  return (s) => {
    session = s;
    if (s?.live && s.tube && !find()) say(null); // 발표 화면을 새로 고친 경우
    const ask = s?.tubeAsk, told = asked;
    asked = ask?.n || 0;
    if (told === undefined || !ask || ask.n === told) return;
    if (ask.do === 'open') { if (ask.slide === view.id) linksOf(view.slide)[ask.i]?.click(); return; }
    const box = view.slide?.querySelector(':scope > .ytbox');
    if (!box) return;
    if (ask.do === 'close') box.querySelector('.ytx')?.click();
    else if (ask.do === 'pause') order(box.querySelector('iframe'), 'pauseVideo');
    else (box.querySelector('.yte:not([hidden]) [data-y="go"]') || { click: () => order(box.querySelector('iframe'), 'playVideo') }).click();
  };
}

// ---------- 조작판 안의 작은 화면: 누르면 TV에서 재생해요 ----------
export function tubePanel(view, { push }) {
  const ask = (what, more = {}) => push({ 'session/tubeAsk': { do: what, n: Date.now(), ...more } });
  let session = null, node = null, late = 0;
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a.yt');
    if (!a) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!session?.live) return;
    ask('open', { slide: view.id, i: linksOf(view.slide).indexOf(a) });
    clearTimeout(late);
    late = setTimeout(() => { if (!session?.tube) view.toast("영상은 발표 화면에서 재생돼요. '발표 화면 열기'로 TV 화면을 열어 주세요.", 6000); }, 3500);
  }, true);
  const word = el('span', {}), turn = el('button', { class: 'r-btn', type: 'button', onclick: () => ask(session?.tube?.play ? 'pause' : 'play') });
  return (s) => {
    session = s;
    const tube = s?.live && s.tube?.kind === 'page' && s.tube;
    if (!tube) { node?.remove(); node = null; return; }
    clearTimeout(late);
    if (!node) { node = el('div', { class: 'r-remote' }, word, turn, el('button', { class: 'r-btn', type: 'button', onclick: () => ask('close') }, '영상 닫기')); view.noteLayer.before(node); }
    word.textContent = tube.shut ? "막힌 영상이에요. TV에서 '유튜브에서 보기'를 눌러 주세요" : tube.play ? 'TV에서 영상 재생 중' : 'TV에서 영상 멈춤';
    turn.hidden = !!tube.shut;
    turn.textContent = tube.play ? '멈추기' : '재생하기';
  };
}

// ---------- 학생: 소리 없이 같은 영상. 광고가 끝나거나 늦어지면 TV 위치로 따라가요 ----------
export function tubeStudent(view, { clock }) {
  let on = null, tube = null, session = null, free = false, told = '';
  const close = () => { on?.ear?.stop(); on?.node.remove(); on = null; };
  // 함께 보는 동안에는 학생이 눌러도 따로 재생하지 않아요.
  addEventListener('click', (e) => {
    if (free || !e.target.closest?.('a.yt')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    view.toast('선생님이 영상을 틀면 여기에도 같이 나와요.');
  }, true);
  const open = () => {
    const card = tube.kind === 'card', host = card ? document.querySelector('.r-kind-youtube .r-inside, .r-tube:not(.r-over)') : null;
    if (card && !host) return;
    const frame = el('iframe', {
      src: `https://www.youtube.com/embed/${tube.id}?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}&start=${Math.max(0, Math.floor(tube.t))}`,
      title: '선생님과 함께 보는 영상', allow: 'autoplay; encrypted-media', referrerpolicy: 'strict-origin-when-cross-origin', tabindex: '-1',
    });
    const shield = el('div', { class: 'r-shield' }), word = el('p', {}, '소리는 TV에서 나와요');
    const node = el('div', { class: `r-mirror${card ? ' r-incard' : ''}` }, el('div', { class: 'r-mirrorbox' }, frame, shield), card ? null : word);
    if (card) host.append(node); else view.noteLayer.before(node);
    on = { id: tube.id, slide: tube.slide, kind: tube.kind, node, frame, shield, word, ear: ear(frame), born: performance.now(), seek: 0, press: 0, mute: 0 };
  };
  const steer = () => {
    if (!tube) { close(); return; }
    if (on && (on.id !== tube.id || on.slide !== tube.slide || on.kind !== tube.kind || !on.node.isConnected)) close();
    if (!on) { open(); if (!on) return; }
    const { info } = on.ear, now = performance.now();
    listen(on.frame);
    if (info.state === null) { if (now - on.born > 12e3) on.shield.textContent = '이 기기에서는 영상을 열지 못했어요. TV로 봐 주세요.'; return; }
    if (on.shield.textContent) on.shield.textContent = '';
    if (info.muted === false && now - on.mute > 500) { on.mute = now; order(on.frame, 'mute'); }
    const ad = differs(info.real || tube.len, info.len);
    on.shield.hidden = ad; // 광고 건너뛰기는 누를 수 있게 해요
    if (ad || info.t === null) return;
    const want = tube.t + (tube.play ? Math.max(0, clock.now() - tube.at) / 1000 : 0), gap = want - on.ear.now();
    const jump = (t) => { if (now - on.seek < 2500) return; on.seek = now; order(on.frame, 'seekTo', Math.max(0, t), true); };
    const press = (what) => { if (now - on.press < 1000) return; on.press = now; order(on.frame, what); };
    if (!tube.play) {
      if (info.state === 1 || info.state === 3) press('pauseVideo');
      else if (info.state === 2 && Math.abs(gap) > 0.7) jump(want);
      return;
    }
    if (info.state === 3) return;
    if (info.state !== 1) { press('playVideo'); return; }
    if (Math.abs(gap) > 1.5) { jump(want + 0.4); return; } // 옮기는 데 걸리는 만큼 조금 앞으로
    // 조금 어긋난 것은 끊기지 않게 빠르기를 살짝 바꿔 따라잡아요.
    const rate = info.rate === 1 ? (gap > 0.25 ? 1.25 : gap < -0.25 ? 0.75 : 1) : Math.abs(gap) < 0.08 || (gap > 0) !== (info.rate > 1) ? 1 : info.rate;
    if (rate !== info.rate) order(on.frame, 'setPlaybackRate', rate);
  };
  setInterval(steer, 250);
  return (s, plays) => {
    session = s;
    if (free && !plays) for (const x of document.querySelectorAll('.ytbox .ytx')) x.click(); // 혼자 보던 영상은 닫고 함께 봐요
    free = plays;
    const shut = !plays && session?.live && !session.wait && session.tube?.shut && session.tube.id;
    if (shut && shut !== told) view.toast('이 영상은 TV로 함께 봐요.', 6000);
    told = shut || '';
    tube = !plays && session?.live && !session.wait && session.tube?.id && !shut ? session.tube : null;
    steer();
  };
}
