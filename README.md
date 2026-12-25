# HI-Science 엔진

모든 과목 사이트가 함께 쓰는 수업 엔진이에요. 프레임워크 없이 순수 HTML·CSS·자바스크립트로 만들었어요.

- `engine.js`, `engine.css`: 슬라이드 보기, 넘기기, 필기, 화면 동기화
- `account.js`: 학생 로그인(학번 + 암호)과 자동 로그아웃
- `sheets.js`: 활동지 자동 저장, 나의 통통 과학 주머니
- `work.js`: 판(내 활동지·모둠 판·모둠 자료·발표)을 누가 보고 쓰는지, 따라 보기, 모아 보기
- `roster.js`: 우리 반 명단(번호는 DB, 이름은 교사 컴퓨터에만)
- `seats.js`: 학생 한 명에게 하는 일(쓰기 권한·발표)과 발표 화면의 학생 창. 반 전체가 보니 이름과 나간 횟수는 넣지 않아요.
- `records.js`: 한 반의 한 차시 기록 지우기. 학생이 쓴 글은 따로 고를 때만 지워요. 수업 중인 차시는 지우지 않아요.
- `extras.js`: 타이머·초시계·집중벨, 화면 안 카드(유튜브·웹앱·다른 차시·배부 자료), 영상 장
- `material.js`: 수업 자료 올리기(조작판의 '자료' 탭)와 로그인한 뒤 받아서 화면에 심기. 최근에 받은 자료 4개는 그 기기에 담아 둬요
- `qr.js`: QR 그림 만들기(TV 대기 화면의 코드 QR과 `tools/make-qr.mjs`가 함께 써요. 주소는 53글자까지)
- `video.js`: 자료 안 유튜브 함께 보기(소리는 TV만, 학생은 소리 없는 같은 영상)
- `escape.js`: 중단원 방탈출(모둠 답 맞추기, 이어 하기, 오답 통계)
- `teacher.html`: 교사 조작판. `teacher-tools.js`는 수업 중 도구(권한·발표·모둠·자료·수업 도구), `teacher-students.js`는 명단·암호와 활동지 글 화면, `xlsx.js`는 엑셀 파일 만들기
- `firebase-config.js`: 실시간 DB 연결 정보(공개해도 되는 값)
- `logo.svg`: HI-Science 대표 로고
- `fonts/`: 기본 글꼴 Pretendard(SIL OFL 1.1)
- `database.rules.json`: 보안 규칙. 직접 고치지 않고 `tools/make-rules.mjs`를 고친 뒤 `node tools/make-rules.mjs`로 만들어요. 만든 뒤 Firebase 콘솔의 Realtime Database → 규칙에도 똑같이 붙여 넣어요.

## 수업 자료를 두는 곳

자료에는 교과서 그림이 있어서 **공개 저장소와 GitHub Pages에 올리지 않아요.** 시험용 파일이나 화면 사진도 마찬가지예요.

- 자료 파일은 실시간 DB의 `materials/과목/차시`에 글자 그대로 들어가요(9.5MB까지). `shelf/과목/차시`에는 이름·크기·장 수·활동지 목록만 있어요. 교사만 써요. 학생은 자기 반에서 지금 수업하는 자료와 `opened`에 있는 자료만 받을 수 있어요.
- 과목 저장소의 `lessons/차시.html`은 모두 똑같은 빈 껍데기예요. 열면 로그인을 확인하고 자료를 받아 그 문서에 바로 심어요(iframe을 쓰지 않아서 유튜브가 출처를 알아봐요).
- 올리는 곳은 조작판의 '자료' 탭이에요. 파일 이름이 `1-1-01.html`이나 `1-1 중단원 마무리.html`(또는 `1-1 방탈출.html`)이면 차시를 저절로 찾아요. 같은 차시에 다시 올리면 바뀌고, 학생이 쓴 글은 남아요. 장의 `data-id`와 글칸 이름을 바꾸면 예전에 쓴 글이 새 칸에 안 나와요.
- 받은 자료는 그 기기(브라우저의 IndexedDB `hi-science`)에 최근 4개까지 담아 둬요. 다시 열 때는 볼 수 있는지와 자료가 바뀌었는지만 서버에 물어보고, 그대로면 담아 둔 것을 써요. 우리 반이 아직 안 연 자료는 기기에 있어도 안 열려요.
- `course.json`의 `ready`는 `false` 그대로 둬요. 올린 자료가 있으면 저절로 열려요. 방탈출은 `"kind": "escape"`예요.

## 한 사이트에 두 과목(통합과학1·2)

- 단원마다 `"book": "통합과학2"`를 적으면 학생 첫 화면과 조작판의 '자료'가 과목 탭으로 나뉘어요. 적지 않으면 예전처럼 '수업 자료' 탭 하나예요.
- `id`는 주소와 DB의 저장 자리라서 사이트 안에서 겹치면 안 돼요. 통합과학2는 `s2-1-1-01`, `s2-1-1-esc`처럼 앞에 `s2-`를 붙이고, 화면에 보일 번호를 `"no": "1-1-01"`로 적어요. 통합과학1은 처음 쓰던 `1-1-01` 그대로예요. 한 번 쓴 `id`는 바꾸지 않아요(학생이 쓴 글이 그 자리에 있어요).
- 로그인, 암호, 명단, 주머니는 두 과목이 함께 써요. 주머니 안에서는 과목끼리 모아 보여요(최근에 수업한 과목이 위).
- 두 과목은 파일 이름이 똑같아서, 여러 개 올리기는 지금 연 탭의 과목에서만 차시를 찾아요. 차시 자료의 `<title>`이 다른 과목의 같은 번호 차시 제목이면 올리지 않고 알려 줘요. 방탈출은 제목으로 알 수 없으니 탭을 꼭 확인해요.
- 화면에 쓰는 이름은 `engine.js`의 `lessonName`(번호까지)과 `bookTitle`(과목과 제목)로 만들어요.

## 자료 파일이 지킬 약속

- 소리: `window.SOUND.set(0 모두 / 1 효과음과 목소리만 / 2 끔)`, `SOUND.onmode`. 교사 화면은 켜지고 학생 화면은 꺼진 채 시작해요.
- 유튜브 단추: `a.yt`에 `data-yt`, `data-s`, `data-e`, `data-len`(영상 전체 초. `data-e`가 있으면 꼭). 재생기는 자료가 `.ytbox`로 띄우고, 엔진은 지켜보며 학생 화면을 맞춰요.
- 활동지 체크 칸 `.chk`(☐/☑)도 저절로 저장돼요. 차례로 이름을 붙이니, 학생이 쓰기 시작한 뒤에는 앞에 끼워 넣지 않아요.
- 방탈출: `window._escape`의 `setStudent, getState, setState, finish, setGroup, open, vote`와 이벤트 `escape:answer, open, vote, end`.

## 엔진 두 줄(자료를 저장소에 두는 공개 차시에만)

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
- 임시 넘기기(`#temp-nav`)가 들어 있는 차시는 엔진이 그 넘기기·키보드·화면 맞춤을 꺼요. 차시 파일은 고치지 않아도 돼요. 이때 장 안에서 누른 `click`은 장 밖(`view.root`)까지 올라오지 않으니, 엔진에서 누르기를 받을 때는 그 요소에 바로 달아요.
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
  - 수업이 끝난 뒤에는 `data-after="true"`가 붙은 장(맨 뒤 '나의 통통 과학 주머니')만 고칠 수 있어요(마감 시각까지). 나머지 활동지는 열어서 보기만 해요. 화면만이 아니라 보안 규칙이 `pocket`의 `after`를 보고 막아요.
  - 선생님도 TV와 조작판 화면에서 글칸을 채울 수 있어요(글자, 체크, 펜, 글상자). 학생에게는 '선생님 답 보기' 단추로 보이고, 학생 글과는 따로 저장돼요. 로그인한 선생님이 차시를 그냥 열면 연습이라 저장하지 않아요.
- 활동지에는 빈칸이 없어도 돼요. 수업 중에는 모든 학생에게 펜과 글상자가 나오고, 학생마다 따로 저장돼요.
- 유튜브 영상 장은 `<section class="slide" data-type="video" data-youtube="영상 주소" data-id="s05"></section>`만 적으면 돼요. 함께보기 중에는 소리가 TV에서만 나고, 학생 화면에는 소리 없는 같은 영상이 나와요. 영상 장이나 그 바로 앞 장에 오면 재생기를 미리 받아 둬요(`warmTube`).
- PDF 교재를 장으로 넣을 때는 `tools/pdf-pages.ps1`로 쪽마다 그림을 만들고, 한 쪽을 `section` 하나에 `img`로 넣어요. 쪽 번호를 누르고 숫자를 쓰면 바로 그 장으로 가요.
- 배경색은 무대 맨 아래까지 칠하고, 내용만 아래 120px을 비워요.
- `course.json`의 `topic`은 대기 화면에 보이는 학습 주제예요.

## 모둠에 나눠 줄 자료(`handouts`)

과목 저장소의 `handouts/자료이름/` 폴더에 쪽마다 그림이나 HTML을 두고, `course.json`의 `handouts`에 한 줄씩 적어요. 적으면 조작판의 모둠·자료 칸에 나와요.

```json
{ "id": "rock", "title": "암석 자료", "pages": ["handouts/rock/1.jpg", "handouts/rock/2.jpg"] }
```

- PDF는 `powershell -ExecutionPolicy Bypass -File tools\pdf-pages.ps1 -Pdf 자료.pdf -Out ..\resonance-sci1\handouts\rock -Title "암석 자료"`로 바꿔요. `course.json`에 넣을 줄도 알려 줘요.
- HTML 쪽은 `"size": [가로, 세로]`를 함께 적어요. `id`와 쪽 순서는 나눠 준 뒤에 바꾸지 않아요.
- TV 대기 화면의 QR은 엔진이 그때그때 만들어요. 주소 끝에 수업 코드가 붙어 있어서(`#c1234`) 찍고 들어온 학생은 학번과 암호만 넣으면 돼요. 코드가 지난 것이면 코드 칸이 다시 나와요.
- 주소가 53글자를 넘어 코드 QR을 못 만들 때만 과목 저장소의 `assets/qr.svg`(주소만)를 보여요. 이것은 `node tools/make-qr.mjs 주소 과목폴더/assets/qr.svg`로 만들어요.

## 저장 구조(`과목/classes/반/` 아래)

- `session`: 교사만 써요. `live, mode, code, lesson, slide, at` + `wait`(대기 화면), `notice`(공지), `showCode`(코드 크게), `together: false`(함께보기 끔), `step`(지금 단계), `open`(먼저 연 빈칸 "2,3"), `view: {z, x, y}`(배율과 무대 좌표로 나타낸 화면 가운데. TV는 늘 따라가요), `zoomTogether: true`(확대 같이 보기 켬. 없으면 학생은 각자 확대), `anim`(움직이는 자료)
- `ink/차시/슬라이드/teacher/획`: `{pts, color, width, hi?, dash?}`. 가로 좌표는 여백까지 -800~2400이에요.
- `ink/차시/슬라이드/texts/글상자`: `{x, y, text, size, color, by, memo?}`
- `ink/차시/슬라이드/shared/획`: 쓰기 권한을 받은 학생이 쓴 것(`by`에 번호). `permissions/번호` = 권한을 준 슬라이드 id라서 다른 장에서는 저절로 끝나요. `session.allWrite`도 슬라이드 id예요.
- `boards/차시/판서장id`: `{after: 앞 장 id, at}`. 판서 장의 필기는 `ink`에 같은 id로 남아요.
- `sheets/차시/슬라이드/번호/`: `strokes`, `texts`, `blanks/칸 이름`. 학생은 수업 중에 자기 번호에만 쓰고, 수업이 끝나도 지우지 않아요.
- `progress/차시`: `{lastSlide, date, n, of}`. 어디까지 했는지(26장 중 7장). 발표 화면이 적어요. 조작판은 이것으로 이어서 할 장과 다음 차시를 골라 둬요.
- `opened/차시`: 이 반 수업에서 그 자료를 처음 보여 준 때. 있어야 학생이 수업 뒤에 자료를 열 수 있어요. 조작판이 써요.
- `pocket/차시`: `{until?, slides: {슬라이드: {title, after}}}`. 수업한 차시의 활동지 목록과 마감 시각이에요. 교사만 써요.
- `session.last`, `session.ended`: 끝난 수업의 코드와 시각. 끝난 뒤 1분 동안 쓰던 글을 저장할 수 있게 규칙이 봐요.
- `session.tube`: TV에서 재생 중인 영상의 자리 `{slide, id, kind, t, play, len, n, at, shut?}`. `shut`은 영상 주인이 다른 사이트에서 재생을 막은 영상(유튜브 오류 100·101·150)이에요. 이때 학생 화면에는 영상 대신 'TV로 함께 봐요' 안내만 나와요. `session.tubeAsk`는 조작판이 TV에 부탁하는 일이에요.
- `escape/차시/`: `state/번호`(이어 하기), `mark/번호`(푼 개수), `log`(답 통계. 모둠 번호만 있고 학생 번호는 없어요), `team/편성/모둠`(접속한 모둠원·낸 답·연 문제). `session.finish`는 교사가 끝낸 것, `session.escView`는 TV에 통계 보이기예요.
- 명단은 `과목/roster/반`이에요. `count`(마지막 번호. 없으면 20)와 `out/번호`(전출 등으로 빠진 번호)만 저장해요. 빠진 번호는 로그인할 수 없고 모둠에도 안 들어가지만, 써 둔 글은 남아요. 이름은 `roster.js`가 교사 브라우저의 `localStorage`에만 둬요.
- 판은 모두 같은 모양이에요: `strokes`, `texts`, `blanks`, `marks/strokes·texts`(선생님이 덧쓴 것).
  - 내 활동지 `sheets/차시/슬라이드/번호`, 모둠 판 `groupInk/차시/슬라이드/편성/모둠`, 나눠 준 자료 `handoutInk/배부/모둠/쪽`
- `session.spotlight`: 발표하는 번호(`"12"`)나 모둠(`"g3"`). `spotBy`는 모둠에서 혼자 발표하는 번호, `spotPage`는 발표하는 자료 쪽이에요. 발표하는 동안만 다른 학생이 그 판을 읽을 수 있어요.
- `groupSets/편성`: `{method, count, of: {번호: 모둠}, lesson, made, used: {차시: {슬라이드: true}}}`. 지금 편성은 `session.groupSet`이에요.
- `handouts/배부`: `{lesson, groupSet, assign: {모둠: 자료 id}, made}`, `handoutAt/배부/모둠/번호`: 보고 있는 쪽(수업이 끝나면 지워요).
- `extras/차시/자료`: `{kind, url 또는 ref, title, at, link?}`. 띄운 것은 `session.card`, 자리와 크기는 `session.cardBox`예요.
- `extras/answers/차시/슬라이드/blanks/칸`: 선생님이 글칸에 쓴 답. 반마다 따로예요. '기록 지우기'의 내 필기와 함께 지워요.
- `session.clock`, `session.bell`: 타이머·초시계·집중벨. `session.mode`: 지금 장의 종류(발표 화면이 적어요).

## 화면에서 하는 일

- 학생 첫 화면: 우리 반이 수업 중이면 맨 위에 수업 코드 칸이 나와요. 이 기기로 들어갔던 수업이면 코드 없이 [수업으로 돌아가기]가 나와요. 수업이 없으면 '지금 할 일'(아직 안 쓴 활동지, 지난 시간 자료)이 나와요.
- 학번, 암호, 코드는 다 넣으면 저절로 다음 칸으로 가거나 들어가요. 암호는 [숫자 보기]로 볼 수 있어요.
- 조작판: 반 단추에 마지막에 한 차시와 날짜가 보이고, 끝까지 한 차시면 다음 차시가 골라져 있어요. 방탈출은 장이 없어서, 학생에게 한 번 보여 줬으면(`opened`) 한 것으로 봐요. 휴대폰에서는 큰 [이전] [다음]이 나와요.
- TV: 구석의 단추는 4초 동안 움직임이 없으면 흐려져요. 마우스를 움직이거나 건드리면 다시 보여요.
- 만든 사람과 저장 안내는 `engine.js`의 `footer()`에 있어요.

## 로그인(`pins/과목/`)

- `secret/학번`: 기기에서 뒤섞은 암호(PBKDF2). 처음 정할 때만 쓰고, 교사를 포함해 아무도 읽지 못해요.
- 로그인은 두 번에 나눠 써요. ① `guess/기기`(넣어 본 값)와 `fail/학번`(틀린 횟수 +1)을 함께 쓰고 ② 값이 `secret`과 같을 때만 `signin/기기`가 써지면서 횟수가 지워져요. 그래서 화면 코드를 고쳐도 횟수를 피할 수 없어요. 5번 틀리면 10분, 모두 30번 틀리면 초기화할 때까지 막혀요.
- 첫 암호는 그 반의 지금 수업 코드나 `open/학번`(교사가 잠깐 연 6자리 번호, 10분)이 있어야 정해져요.
- `pinset/반/번호`: 암호를 정했는지만 표시해요.
- 로그인은 이 탭에만 남고(`sessionStorage`), 길어도 2시간이며 쓰는 동안 늘어나요.
- 수업 자료는 규칙이 막아요. 로그인 시간이 끝나면 다시 받을 수 없어요.

## 자동 시험

- `node pins.mjs`: 로그인·활동지 보안 규칙(화면 없이 60가지), `node students.mjs`: 학생 로그인부터 주머니·마감·엑셀까지. 준비는 아래와 같아요.
- `node roster.mjs`: 명단 붙여 넣기, 전출 번호 빼기, 명단에 맞춘 모둠.
- `node work.mjs`: 활동지 펜·발표·쓰기 권한·따라 보기, `node group.mjs`: 모둠과 자료 나눠 주기, `node extras.mjs`: 자료 카드·수업 도구. 서로 함께 돌려도 돼요.
- `node answers.mjs`: 선생님이 글칸과 펜으로 쓰기, 학생의 '선생님 답 보기', '열어 보기' 연습.
- `node material.mjs`: 올린 자료 시험. 진짜 자료 폴더를 `MATERIALS`에 넣어요(저장소 밖에 둬요). `ONLY=1-1-01`, `1-1-02`, `tube`, `escape,store`로 나눠 두 개씩 함께 돌릴 수 있어요. 유튜브는 가짜 재생기로 시험하니, 올린 뒤에는 실제 사이트에서 한 번 눈으로 봐요.
- `node books.mjs`: 과목 탭, 이름이 같은 파일을 덮어쓰지 않는지, 과목별 주머니. 자료는 시험이 만든 가짜를 써요.
- `node check-material.mjs 파일경로`: 새 자료 하나를 올리기 전에 봐요. 과목은 폴더 이름(통합과학1, 통합과학2)으로 알아보고, 다른 폴더에 있으면 `BOOK=통합과학2`를 적어요. 잠금, 모든 장과 단계, 실험, 활동지 저장, 수업 뒤 휴대폰 쓰기(큰 창)까지 봐요. 방탈출은 모둠 4명으로 비밀 창고의 모든 문제와 '끝내기' 정답표까지 봐요. 여러 개를 볼 때는 한 번에 두 개까지만 함께 돌려요.
- `node crowd.mjs`: 31명 접속, `node slow.mjs`: CPU 6배 느린 태블릿. 시간을 재니까 하나씩만 돌려요.
- 실제 사이트에서 바깥 사람이 막히는지는 `node live-rules.mjs`로 봐요.


`tests` 폴더에서 `npm install` 뒤, Firebase 에뮬레이터(auth 9099, database 9000)를 `emulators.ps1`로 켜고(새 자료 하나만 볼 때는 `node check-material.mjs 파일경로`) `node run.mjs`(1단계), `node class.mjs`(대기 화면·함께보기·여백·펜 도구·판서 장), `node focus.mjs`(집중 표시·움직이는 자료), `node fold.mjs`(도구 접기·발표 화면의 학생 창·학생 칸 접기), `node wipe.mjs`(기록 지우기·차시 바꾸기·휴대폰 학생 화면), `node zoom.mjs`(확대)와 `node strip.mjs`(슬라이드 목록. 둘 다 `LESSON`에 넣은 차시 파일로 해요. 저장소 밖에 둬요)를 하나씩 실행해요. 크롬이 설치돼 있어야 해요.

`node first-screen.mjs`는 차시 첫 화면이 뜨는 시간만 재요(에뮬레이터 필요 없음). PC가 바쁘면 값이 크게 흔들려서, `node first-cost.mjs`로 실제 계산 시간도 함께 봐요. 확대·옮기기 속도는 `node zoom-speed.mjs`로 재요. 앞의 세 시험은 `lesson-small.html`(4장)로 해요.
