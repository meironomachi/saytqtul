# 실시간 전철 노선도

일기 앱과 분리된 독립 사이트입니다. 노선도에서 역을 누르면 `대화행 3분 50초 3전역` 형식으로 도착 정보를 보여 줍니다.

## 배포 (Cloudflare Workers, `*.workers.dev`)

1. 서울 열린데이터광장에서 **실시간 지하철 인증키**를 발급받습니다(일반 인증키와 다릅니다).
2. 이 폴더에서 실행합니다.

       npx wrangler deploy
       npx wrangler secret put SEOUL_SUBWAY_KEY

키 없이 화면만 보려면 주소 뒤에 `?demo` 를 붙입니다. 로컬 실행은 `npx wrangler dev`(키는 `.dev.vars`), 테스트는 `npm test` 입니다.

## 노선도 고치기

`tools/base.svg`(meiro.kr/subway 도식)를 `tools/layout.py` 의 배치로 다시 그립니다. 역 자리나 꺾이는 점을 고친 뒤:

    python3 tools/build_map.py
    python3 tools/subset_fonts.py <원본 글꼴 폴더>   # 새 글자가 생겼을 때만

## 확인이 필요한 것

- `worker.js` 의 `ALIAS`(API가 쓰는 역 이름)와 `LINE`(노선 번호)은 실제 응답으로 아직 대조하지 못했습니다.
- 인천 1·2호선, 의정부·용인경전철, 김포골드라인은 실시간 정보가 없는 것으로 처리합니다.
