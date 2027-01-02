# 내 일정

구글 캘린더 일정을 한곳에 모아 보는 개인용 사이트. 같은 저장소의 일기장과는 따로 돈다.

- 화면은 오늘, 달력, 할 일 세 개. 일정은 아직 지어낸 예시(`src/lib/demo.ts`)다.
- 색, 글자, 부품 규칙은 `DESIGN.md`를 따른다.
- 진짜 일정, 비밀번호, 키는 코드에 적지 않는다.

```bash
npm install
npm run dev
```

`npx vite build --mode preview`는 보여 주기용 한 파일(`dist-preview/index.html`)을 만든다.
