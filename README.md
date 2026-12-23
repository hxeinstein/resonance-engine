# HI-Science 엔진

모든 과목 사이트가 함께 쓰는 수업 엔진이에요. 프레임워크 없이 순수 HTML·CSS·자바스크립트로 만들었어요.

- `engine.js`, `engine.css`: 슬라이드 보기, 넘기기, 필기, 화면 동기화
- `account.js`: 학생 로그인(학번 + 암호)과 자동 로그아웃
- `sheets.js`: 활동지 자동 저장, 나의 통통 과학 주머니
- `teacher.html`: 교사 조작판. `teacher-students.js`는 그 안의 학생 암호·활동지 글 화면, `xlsx.js`는 엑셀 파일 만들기
- `firebase-config.js`: 실시간 DB 연결 정보(공개해도 되는 값)
- `logo.svg`: HI-Science 대표 로고
- `fonts/`: 기본 글꼴 Pretendard(SIL OFL 1.1)
- `database.rules.json`: 보안 규칙. 직접 고치지 않고 `tools/make-rules.mjs`를 고친 뒤 `node tools/make-rules.mjs`로 만들어요. 만든 뒤 Firebase 콘솔의 Realtime Database → 규칙에도 똑같이 붙여 넣어요.

## 차시 파일에 꼭 넣을 두 줄

```html
<link rel="stylesheet" href="https://hxeinstein.github.io/resonance-engine/engine.css">
<script type="module" src="https://hxeinstein.github.io/resonance-engine/engine.js"></script>
```

- 슬라이드는 `<section class="slide" data-type="normal" data-id="s01">`처럼 차례대로 둬요. `<div id="stage">` 안에 두면 엔진이 그 `#stage`를 무대로 이어받아요.
- `data-type`은 `normal`, `anim`, `video`, `sheet` 중 하나예요. `data-id`는 한 번 정하면 바꾸지 않아요.
- 배경 밝기는 `<html data-theme="light">`처럼 적고, 한 장만 다르면 그 `section`에 적어요.
- 무대는 1600×900이에요. 아래쪽 120px에는 중요한 내용을 두지 않아요.
- 단계: `section`에 `data-steps="3"`, 요소에 `data-step="1"`처럼 적으면 엔진이 지금 단계까지 `rs-on`을 붙여요. 다음을 누르면 단계가 먼저 넘어가고, 단계가 끝나면 다음 장으로 가요.
- 빈칸 `.box`를 누르면 그 안의 `data-step` 답에 `rs-open`이 붙거나 떨어져요. 나중에 단계가 거기까지 오면 이미 연 빈칸은 건너뛰어요.
- 임시 넘기기(`#temp-nav`)가 들어 있는 차시는 엔진이 그 넘기기·키보드·화면 맞춤을 꺼요. 차시 파일은 고치지 않아도 돼요.
- 확대(1~4배)는 엔진이 무대를 통째로 키워요. 끌기 위치는 `#stage`의 `getBoundingClientRect().width / 1600`으로 계산하면 맞아요. 확대가 끝나면 그 `section`에 `rs-zoom` 이벤트(`detail.scale`)를 보내요.
- 버튼, 링크, 입력칸, `.box`, `.cd`, `.chk`, `[contenteditable]` 위에서 시작한 한 손가락 동작은 그 요소가 받아요. 새로운 끌기 요소는 `.cd` class를 붙여요.
- 학생이 각자 만지는 움직이는 자료에는 `data-solo="true"`를 적어요. 교사 화면과 맞추지 않아요.
- 슬라이드 목록(▲/▼)도 엔진이 만들어요. 작은 슬라이드는 그 장을 베껴 만들고, 단계로 가려 둔 것도 보여요. 제목은 그 장의 `h1`에서 가져와요. 장의 모양을 `#stage`나 `id`로만 꾸미면 작은 슬라이드에는 안 먹으니 class로 꾸며요.
- `r-`로 시작하는 class는 엔진이 써요.
- 글꼴은 `font-family: var(--rs-font)`만 써요. 다른 웹폰트를 넣지 않아요.
- 움직이는 자료(`anim`)는 `section._anim`에 `enter()`, `leave()`, `play()`, `pause()`, `reset()`, `getState()`, `setState(state)`를 둬요.
  - `getState()`는 `{ playing: true, t: 3.2 }`처럼 JSON으로 바꿀 수 있는 값이에요. `t`는 초 단위 시점이고, 막대 값 같은 것은 이름을 붙여 더 넣어도 돼요.
  - 재생 중이면 엔진이 늦어진 시간만큼 `t`를 더해서 `setState()`에 넣어요. 장면은 지난 프레임 수가 아니라 시각으로 계산해요.
  - 수업 중에는 교사가 누르거나 끌 때만 상태를 보내고, 학생은 직접 조작하지 못해요.
- 활동지(`sheet`)에서 글을 쓸 빈칸은 `data-blank="s04-why"`처럼 슬라이드 id로 시작하는 이름을 붙여요(영문·숫자·`-`·`_`). 글칸은 `contenteditable`이나 `textarea`, 체크는 `<input type="checkbox">`로 만들면 엔진이 저절로 저장해요. 학생이 쓰기 시작한 뒤에는 이름을 바꾸지 않아요.
  - `data-label="그 칸의 질문"`을 적으면 교사 화면과 엑셀에 질문으로 나와요.
  - 수업이 끝난 뒤에도 쓸 활동지는 `section`에 `data-after="true"`를 적어요.
- 배경색은 무대 맨 아래까지 칠하고, 내용만 아래 120px을 비워요.
- 차시 파일을 올린 뒤 과목의 `course.json`에서 그 차시의 `ready`를 `true`로 바꾸면 목록에 열려요. `topic`은 대기 화면에 보이는 학습 주제예요.

## 저장 구조(`과목/classes/반/` 아래)

- `session`: 교사만 써요. `live, mode, code, lesson, slide, at` + `wait`(대기 화면), `notice`(공지), `showCode`(코드 크게), `together: false`(함께보기 끔), `step`(지금 단계), `open`(먼저 연 빈칸 "2,3"), `view: {z, x, y}`(배율과 무대 좌표로 나타낸 화면 가운데. TV는 늘 따라가요), `zoomTogether: true`(확대 같이 보기 켬. 없으면 학생은 각자 확대), `anim`(움직이는 자료)
- `ink/차시/슬라이드/teacher/획`: `{pts, color, width, hi?, dash?}`. 가로 좌표는 여백까지 -800~2400이에요.
- `ink/차시/슬라이드/texts/글상자`: `{x, y, text, size, color, by, memo?}`
- `boards/차시/판서장id`: `{after: 앞 장 id, at}`. 판서 장의 필기는 `ink`에 같은 id로 남아요.
- `sheets/차시/슬라이드/번호/`: `strokes`, `texts`, `blanks/칸 이름`. 학생은 수업 중에 자기 번호에만 쓰고, 수업이 끝나도 지우지 않아요.
- `pocket/차시`: `{until?, slides: {슬라이드: {title, after}}}`. 수업한 차시의 활동지 목록과 마감 시각이에요. 교사만 써요.
- `session.last`, `session.ended`: 끝난 수업의 코드와 시각. 끝난 뒤 1분 동안 쓰던 글을 저장할 수 있게 규칙이 봐요.
- 인원수는 `과목/roster/반/count`예요.
- 3단계에서 더할 것: `permissions`, `ink/…/shared`, `groupSets`, `groupInk`, `handouts`, `handoutInk`. 지금은 규칙에서 모두 막혀 있어요.

## 로그인(`pins/과목/`)

- `secret/학번`: 기기에서 뒤섞은 암호(PBKDF2). 처음 정할 때만 쓰고, 교사를 포함해 아무도 읽지 못해요.
- 로그인은 두 번에 나눠 써요. ① `guess/기기`(넣어 본 값)와 `fail/학번`(틀린 횟수 +1)을 함께 쓰고 ② 값이 `secret`과 같을 때만 `signin/기기`가 써지면서 횟수가 지워져요. 그래서 화면 코드를 고쳐도 횟수를 피할 수 없어요. 5번 틀리면 10분, 모두 30번 틀리면 초기화할 때까지 막혀요.
- 첫 암호는 그 반의 지금 수업 코드나 `open/학번`(교사가 잠깐 연 6자리 번호, 10분)이 있어야 정해져요.
- `pinset/반/번호`: 암호를 정했는지만 표시해요.
- 로그인은 이 탭에만 남고(`sessionStorage`), 길어도 2시간이며 쓰는 동안 늘어나요.
- 자료 보기 로그인은 화면에서만 막아요. 차시 파일은 공개 저장소에 있어요.

## 자동 시험

- `node pins.mjs`: 로그인·활동지 보안 규칙(화면 없이 60가지), `node students.mjs`: 학생 로그인부터 주머니·마감·엑셀까지. 준비는 아래와 같아요.
- 실제 사이트에서 바깥 사람이 막히는지는 `node live-rules.mjs`로 봐요.


`tests` 폴더에서 `npm install` 뒤, Firebase 에뮬레이터(auth 9099, database 9000)를 켜고 `node run.mjs`(1단계), `node class.mjs`(대기 화면·함께보기·여백·펜 도구·판서 장), `node focus.mjs`(집중 표시·움직이는 자료), `node fold.mjs`(도구 막대 숨기기·학생 칸 접기), `node zoom.mjs`(확대)와 `node strip.mjs`(슬라이드 목록. 둘 다 옆 폴더 `resonance-sci1`의 진짜 차시로 해요)를 하나씩 실행해요. 크롬이 설치돼 있어야 해요.

`node first-screen.mjs`는 차시 첫 화면이 뜨는 시간만 재요(에뮬레이터 필요 없음). PC가 바쁘면 값이 크게 흔들려서, `node first-cost.mjs`로 실제 계산 시간도 함께 봐요. 확대·옮기기 속도는 `node zoom-speed.mjs`로 재요. 앞의 세 시험은 `lesson-small.html`(4장)로 해요.
