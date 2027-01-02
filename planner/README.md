# 내 일정

구글 캘린더 일정과 할 일을 한곳에 모아 보는 개인용 사이트. 같은 저장소의 일기장과는 따로 돈다.

- 일정은 구글 캘린더, 할 일은 구글 할 일 목록(Tasks)에 그대로 저장된다. 알림을 켠 기기만 Upstash Redis에 암호화해서 적어 둔다.
- 할 일에는 애플 미리 알림 사본도 보인다. 체크는 이 사이트(Redis)에만 남고 아이폰 미리 알림은 바뀌지 않는다. Claude가 미리 알림을 읽을 때마다 Supabase의 `planner_reminders` 표를 갈아 끼우고, 서버가 `SUPABASE_URL`, `SUPABASE_SECRET_KEY`로 읽는다. 둘이 비어 있으면 건너뛴다.
- 섹션은 구글 할 일의 목록이다. 구글이 시각과 반복을 열어 주지 않아서 할 일 메모의 마지막 줄에 `⏰ 09:00 · 매주`처럼 적는다. 반복하는 일을 끝내면 다음 날짜로 넘어간다.
- 비밀번호를 통과하고, 정해 둔 구글 계정으로 로그인해야 열린다.
- 색, 글자, 부품 규칙은 `DESIGN.md`를 따른다.
- 진짜 일정, 비밀번호, 키, 이메일은 코드에 적지 않는다.

## Vercel에 올리기

1. Vercel에서 이 저장소를 가져오고 Root Directory를 `planner`로 한다.
2. 구글 클라우드에서 Google Calendar API와 Google Tasks API를 켠다.
3. OAuth 클라이언트(웹 애플리케이션)를 만들고, 승인된 리디렉션 URI에 `https://사이트주소/api/callback`을 넣는다.
4. Vercel의 Environment Variables에 `.env.example`에 있는 다섯 가지를 적고 다시 배포한다.

## 알림

아침 10시대와 저녁 6시대(한국 시간)에 `/api/notify`가 한 번씩 보낸다. Vercel 무료 요금제는 정한 시각부터 한 시간 안에 부른다. Vercel의 Storage에서 Upstash Redis를 연결하고 다시 배포한 뒤, 홈 화면에 추가한 앱에서 종 모양을 눌러 켠다.

시각이 있는 할 일과 일정을 따로 알리려면(몇 분 전인지는 종 모양에서 고른다) 바깥에서 `/api/notify`를 1분마다 불러야 한다. 그러면 아침과 저녁 알림도 정각에 온다. 대부분은 저장 공간만 한 번 읽고 끝나고, 구글은 알릴 것이 있을 때와 15분마다만 읽는다.

## 내 컴퓨터에서 보기

`.env.example`을 `.env.local`로 복사해 채우고, 리디렉션 URI에 `http://localhost:5173/api/callback`도 더한다.

```bash
npm install
npm run dev
```

`npx vite build --mode preview`는 예시 데이터가 든 보여 주기용 한 파일(`dist-preview/index.html`)을 만든다.
