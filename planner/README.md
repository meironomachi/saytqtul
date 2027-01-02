# 내 일정

구글 캘린더 일정과 할 일을 한곳에 모아 보는 개인용 사이트. 같은 저장소의 일기장과는 따로 돈다.

- 일정은 구글 캘린더, 할 일은 구글 할 일 목록(Tasks)에 그대로 저장된다. 따로 쓰는 데이터베이스는 없다.
- 비밀번호를 통과하고, 정해 둔 구글 계정으로 로그인해야 열린다.
- 색, 글자, 부품 규칙은 `DESIGN.md`를 따른다.
- 진짜 일정, 비밀번호, 키, 이메일은 코드에 적지 않는다.

## Vercel에 올리기

1. Vercel에서 이 저장소를 가져오고 Root Directory를 `planner`로 한다.
2. 구글 클라우드에서 Google Calendar API와 Google Tasks API를 켠다.
3. OAuth 클라이언트(웹 애플리케이션)를 만들고, 승인된 리디렉션 URI에 `https://사이트주소/api/callback`을 넣는다.
4. Vercel의 Environment Variables에 `.env.example`에 있는 다섯 가지를 적고 다시 배포한다.

## 내 컴퓨터에서 보기

`.env.example`을 `.env.local`로 복사해 채우고, 리디렉션 URI에 `http://localhost:5173/api/callback`도 더한다.

```bash
npm install
npm run dev
```

`npx vite build --mode preview`는 예시 데이터가 든 보여 주기용 한 파일(`dist-preview/index.html`)을 만든다.
