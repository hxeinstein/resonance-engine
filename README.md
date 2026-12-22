# 공명 엔진

모든 과목 사이트가 함께 쓰는 수업 엔진이에요. 프레임워크 없이 순수 HTML·CSS·자바스크립트로 만들었어요.

- `engine.js`, `engine.css`: 슬라이드 보기, 넘기기, 필기, 화면 동기화
- `teacher.html`: 교사 조작판
- `firebase-config.js`: 실시간 DB 연결 정보(공개해도 되는 값)
- `database.rules.json`: 보안 규칙. 고치면 Firebase 콘솔의 Realtime Database → 규칙에도 똑같이 붙여 넣어요.

## 차시 파일에 꼭 넣을 두 줄

```html
<link rel="stylesheet" href="https://hxeinstein.github.io/resonance-engine/engine.css">
<script type="module" src="https://hxeinstein.github.io/resonance-engine/engine.js"></script>
```

- 슬라이드는 `<section class="slide" data-type="normal" data-id="s01">`처럼 `body` 바로 아래에 차례대로 둬요.
- `data-type`은 `normal`, `anim`, `video`, `sheet` 중 하나예요. `data-id`는 한 번 정하면 바꾸지 않아요.
- 배경 밝기는 `<html data-theme="light">`처럼 적고, 한 장만 다르면 그 `section`에 적어요.
- 무대는 1600×900이에요. 아래쪽 120px에는 중요한 내용을 두지 않아요.
- `r-`로 시작하는 class는 엔진이 써요.
- 슬라이드가 보일 때 그 `section`에 `slide:enter`, 떠날 때 `slide:leave` 이벤트가 와요. 움직이는 자료는 `slide:leave`에서 멈춰요.
- 차시 파일을 올린 뒤 과목의 `course.json`에서 그 차시의 `ready`를 `true`로 바꾸면 목록에 열려요.

## 자동 시험

`tests` 폴더에서 `npm install` 뒤, Firebase 에뮬레이터(auth 9099, database 9000)를 켜고 `node run.mjs`를 실행해요. 크롬이 설치돼 있어야 해요.
