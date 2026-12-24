# 그거 말고

**내일 선물을 사야 해서 「핸드크림이면 무난하겠지」 하고 결제하려던 사람이, 그 선물의 좋은 점은 그대로 가진 덜 뻔한 선물을 찾는 웹앱.**

**써 보기: https://hyeonryeol.github.io/gift-forecast/**

사려던 선물을 보자기에 싸고 휴대폰을 흔들면 AI 6곳이 안에 뭐가 들었는지 하나씩 대 본다. 금방 다 맞히면 뻔한 선물이다.

![록시땅 핸드크림은 AI 6곳이 모두 맞힌 아주 뻔한 선물](og/beauty-bath-best-hand-cream--록시땅.png)

[GenRank.com](https://www.genrank.com/ko-kr) 개발·영상 공모전 2027 개발 트랙 출품작. 데이터 출처: GenRank.com

## 어떻게 쓰나

1. 사려던 선물을 넣는다. 예: 「록시땅 핸드크림」
2. 보자기를 누르거나 휴대폰을 흔든다. 흔들 때마다 AI 6곳이 선물 이름을 하나씩 댄다. 지어낸 말이 아니라, 그 AI가 GenRank.com 질문에 답하면서 선물을 말한 순서 그대로다. 맞힌 AI의 칸은 어두워진다. 록시땅은 일곱 번 만에 여섯 칸이 모두 어두워진다.
3. 다들 그걸 사는 이유(무난함, 이름값, 실용적 등) 중 지키고 싶은 것만 남긴다. 이유마다 색이 있고, 남긴 이유만 보자기 조각에 색으로 남는다.
4. 그 이유를 가졌는데 AI 1~2곳만 말한 선물을 받는다. 카카오톡 선물하기에서 바로 찾거나, 사는 날을 휴대폰 달력에 넣는다.
5. 「보자기에 싸서 링크로 보내기」를 누르면 받는 사람 이름과 한마디를 넣은 링크가 만들어진다. 받는 사람은 흔들어 보고, 풀어서 선물을 본다.
6. 다시 오면 처음 화면에 적어 둔 선물과 남은 날이 있다. 그사이 새 주 측정에서 추천이 늘었으면 뻔해졌다고 알려 준다. 줄 날이 지나면 「준 선물」로 남아서, 다음에 같은 걸 또 고르면 알려 준다.

## 바로 열어 볼 화면과 코드

| 기능 | 화면 | 코드 |
|---|---|---|
| 흔들면 AI 6곳이 맞혀 보기 (휴대폰 움직임 감지) | [록시땅](https://hyeonryeol.github.io/gift-forecast/beauty-bath-best-hand-cream/록시땅/) | [js/shake.js](js/shake.js) |
| 이유를 지키고 덜 뻔한 선물로 바꾸기 | [처음 화면](https://hyeonryeol.github.io/gift-forecast/)의 「설화수 대신 이건 어때요?」 | [js/gifts.js](js/gifts.js)의 `alternatives` |
| 카카오톡 선물하기에서 찾기 | 덜 뻔한 선물마다 있는 단추 | [js/buy.js](js/buy.js) |
| 사는 날과 선물 날 알림을 달력에 넣기 | [처음 화면](https://hyeonryeol.github.io/gift-forecast/)의 「다가오는 선물 날」 | [js/calendar.js](js/calendar.js) |
| 적어 둔 선물과 준 선물 | 「줄 날 정하기」를 하면 처음 화면에 생김 | [js/calendar.js](js/calendar.js)의 `savedSection` |
| 보자기에 싸서 링크로 보내기 | [받는 사람 화면 보기](https://hyeonryeol.github.io/gift-forecast/#w=eyJxIjoiYmVhdXR5LWJhdGgtYmVzdC1oYW5kLWNyZWFtIiwibiI6Iu2XieyKrOumrCIsInRvIjoi7JeE66eIIiwic2F5Ijoi64uk65OkIOyjvOuKlCDshKDrrLwg66eQ6rOgLCDrlLDroZwg6rOo6528IOu0pOyWtOyalC4iLCJrIjpbMF19) | [js/wrap.js](js/wrap.js) |
| 맨 먼저 말한 선물과 맨 끝에 말한 선물 | [처음 화면](https://hyeonryeol.github.io/gift-forecast/)의 막대 여섯 줄 | [js/findings.js](js/findings.js), [pipeline/order.py](pipeline/order.py) |
| 이미지로 보내기 | 덜 뻔한 선물을 고른 화면 | [js/card.js](js/card.js) |
| 분야마다 따로 열리는 페이지 | [핸드크림](https://hyeonryeol.github.io/gift-forecast/beauty-bath-best-hand-cream/), [위스키](https://hyeonryeol.github.io/gift-forecast/food-spirits-best-gift/), [부모님 선물](https://hyeonryeol.github.io/gift-forecast/products-best-general-2/) | [scripts/build_site.mjs](scripts/build_site.mjs) |
| 화면 모양 | | [app.css](app.css) (페이지마다 `<style>`로 들어감) |

AI 추천에 없는 선물은 왜 골랐는지 물어보고, 같은 이유를 가진 덜 뻔한 선물을 18개 분야에서 찾는다. 「스타벅스 기프티콘」처럼 카카오톡 선물하기 교환권 순위에 있는 선물은 AI 여섯 칸이 모두 밝고 「카톡 선물하기」 칸만 어둡다. 스타벅스는 2026년 남에게 보낸 교환권 거래액 1위인데, 이번 주 AI 답 108편에는 한 번도 나오지 않았다.

많이 추천된 선물을 1등으로 보여 주는 순위표가 아니다. 추천이 몰린 정도는 「뻔함」을 재는 데만 쓰고, 결과로는 그 반대쪽 선물을 보여 준다.

## 실행 방법

추가로 설치할 패키지는 없다. Python 3.10 이상과 Node.js 22 이상이 필요하다.

```sh
node scripts/build_site.mjs          # dist/ 에 페이지 498장을 만든다 (API 키 필요 없음)
python -m http.server 5194 --directory dist
```

http://localhost:5194 를 연다. 테스트는 `python -m unittest discover -s tests`와 `node --test tests/test_app.mjs`.

## 쓴 GenRank.com API

| 경로 | 쓰는 곳 |
|---|---|
| `GET /api/v2/questions/results?slugs=…` | 선물 질문 18개의 이번 주 답변. 추천한 AI와 이유, 선물을 말한 순서(`entities[].rank`), 「인기 있다」고 한 답과 겹침을 알려 준 답을 여기서 뽑는다 |
| `GET /api/v2/questions/{slug}/results?week=…` | 지난 다섯 주 답변. 「지난주보다 2곳 늘었어요」, 「최근 6주 내내 AI 5곳 이상이 말한 선물이에요」, 말한 순서 4주 치 |
| `GET /api/v2/entities/{id}` | 브랜드의 다른 표기. 「로시땅」과 「록시땅」을 하나로 묶는다 |

화면의 숫자 옆에는 그 숫자가 나온 GenRank.com 질문 페이지와 브랜드 페이지 링크, 측정 주가 붙는다.

## 휴대폰 화면

![흔드는 중, 다 맞히면 아주 뻔함, 이유는 지키고 덜 뻔하게, 줄 날 정하기, 적어 둔 선물, 보자기에 싸서 링크로 보내기, 받은 사람이 풀면, 맨 위 말고 맨 끝](docs/screens.png)

휴대폰에서는 위가 그림, 아래가 고르는 칸이고, 폭 900px부터는 그림이 왼쪽에 붙어 둘로 나뉜다. `node scripts/check_screens.mjs`가 화면 16개를 폭 320, 360, 390, 430, 768, 1280px에서 열어 옆으로 넘치는 곳, 칸을 넘는 글, 44px보다 낮은 단추, 그림에 가린 글이 없는지 잰다. 기기에서 움직임 줄이기를 켜 두었으면 흔들리지 않고 결과만 나온다. 위 그림도 이때 새로 찍는다.

## 이번 주 데이터에서 찾은 것 (2026년 12월 20일 주)

**AI한테 선물을 물어봤다면 맨 위 말고 맨 끝을 보는 게 낫다.** AI가 맨 먼저 말한 선물은 나머지 AI 5곳 중 평균 2.4곳도 똑같이 말했고, 맨 끝에 말한 선물은 0.9곳만 말했다. 11월 29일 주부터 4주, 선물 질문 18개에 AI 6곳이 한 답 432편에서 센 값이고, 네 주 모두 맨 먼저 말한 선물이 더 겹쳤다. 이번 주 부모님 선물 질문에서는 AI 6곳이 모두 정관장부터, 부모님 화장품 질문에서는 모두 설화수부터 말했다. 맨 끝은 선물을 셋 이상 말한 답 388편에서만 셌다.

**남들과 겹칠 수 있다고 알려 준 AI는 없었다.** AI가 선물을 추천한 답 108편 중 62편이 「인기 있다」, 「유명하다」, 「많이 찾는다」고 했지만, 그래서 남들 선물과 겹칠 수 있다고 알려 준 답은 한 편도 없었다. 지난주 답 108편에도 없었다. 받는 사람이 이미 쓰는 것과 겹치는지 보라고 한 답은 4편이고, 장난감과 건강식품 이야기였다.

실제로도 겹치기 쉽다. AI 6곳이 추천한 정관장은 2026년 카카오톡 선물하기에서 남에게 보낸 배송상품 거래액 4위였고, AI 5곳이 추천한 탬버린즈는 20대가 남에게 보낼 때 가장 많이 찾은 배송상품 브랜드였다([카카오 발표, 2026-12-18](https://www.kakaocorp.com/page/detail/12233)).

- AI 6곳이 선물 질문 18개에 답하며 추천한 선물은 479개다. 그중 346개(72%)는 한 곳만 추천했다.
- 6곳이 모두 추천한 선물은 록시땅, 설화수, 닥스, 오설록, 정관장 5개다.
- 록시땅, 설화수, 오설록, 정관장, Hermès 스카프는 최근 6주 내내 AI 5곳 이상이 말했다.
- 3곳 이상이 추천한 「뻔한 선물」은 71개다. 그중 46개는 같은 분야 안에 같은 이유를 가진 덜 뻔한 선물이 있다.

## 새 주 데이터로 바꾸기

GenRank.com은 일주일에 한 번 다시 잰다. 새 주가 나오면 아래를 차례로 돌린다. 키는 환경변수로만 읽는다.

```sh
GENRANK_API_KEY=... python -m pipeline.build --new   # 최신 주를 받아 data/gifts.json 계산
python scripts/verify_api.py --cached                # 숫자와 인용문을 답변 원문과 대조
node scripts/build_site.mjs
python -m pipeline.said                              # 겹침을 말했을 만한 문장을 모두 뽑아 직접 읽기
node scripts/og_images.mjs                           # 공유 그림 (크롬 필요)
node scripts/build_site.mjs                          # 그림을 넣어 다시 만들기
node scripts/check_screens.mjs                       # 화면 재기, docs/screens.png
```

한 번 받은 응답은 `cache/raw/`에 저장해 같은 요청을 다시 보내지 않는다. `--new`를 붙이면 최신 주만 새로 받는다.

## 만든 방법

```
pipeline/fetch.py    질문 18개의 여섯 주 답변과 브랜드 정보를 받는다
pipeline/group.py    표기가 다른 같은 물건을 묶는다
pipeline/mention.py  답변 글에서 선물 이름을 다시 찾아 빠진 추천을 채운다
pipeline/reasons.py  답변 문장에서 추천한 이유 10가지를 규칙으로 뽑는다
pipeline/order.py    답에서 선물을 말한 순서를 뽑고, 자리마다 얼마나 겹치는지 센다
pipeline/said.py     인기 있다고 한 답, 겹칠 수 있다고 알려 준 답을 센다
pipeline/kakao.json  카카오톡 선물하기 공식 발표에서 옮긴 값과 출처
pipeline/build.py    위 결과를 data/gifts.json 하나로 만든다
js/                  화면. data/gifts.json만 읽는다 (파일마다 하는 일은 js/gifts.js 첫머리에)
scripts/build_site.mjs  js/를 그대로 돌려 질문·선물마다 HTML을 미리 만든다
```

- **이름 묶기:** 묶지 않으면 AI 6곳이 추천한 록시땅이 1~2곳짜리로 보인다. 답변을 직접 읽고 센 다섯 선물과 맞는지 `scripts/check_counts.py`로 확인한다.
- **이유 뽑기:** 어느 선물의 이유인지 헷갈리는 문장은 버린다. 틀린 이유를 붙이는 것보다 빠뜨리는 편이 낫다. 그래서 479개 중 이유가 붙은 선물은 172개다.
- **말한 순서:** GenRank가 답마다 매긴 이름의 순서를 쓴다. GenRank가 놓쳐서 답변 글에서 직접 찾은 이름은 글에 나온 줄을 보고 그 사이에 끼운다. AI마다 순서에 든 선물이 그 AI가 추천한 선물과 똑같은지 테스트로 확인한다.
- **말하지 않은 것 세기:** 0편은 규칙이 놓친 탓일 수 있다. 그래서 「겹치」, 「흔한」, 「다른 사람」, 「이미 있」 같은 말이 든 문장을 넓게 뽑아 하나씩 읽고 확인했다. 화면의 「AI가 한 말 그대로 보기」에서 센 문장을 모두 볼 수 있다.
- **달력, 적어 둔 선물, 보자기 링크:** 달력 파일은 브라우저에서 바로 만들고, 적어 둔 선물은 그 브라우저에만 저장한다. 받는 사람 이름과 한마디는 링크의 `#` 뒤에만 들어 있다. 서버로 보내는 것은 없다.
- **키:** 앱은 계산된 파일만 읽어서 API 키가 브라우저로 갈 일이 없다. 저장소에는 추천한 AI, 짧은 근거 문장, 출처만 있고 답변 전문은 없다.
- **오류:** 데이터가 늦거나 안 오면 미리 만든 화면은 남기고 알림과 「다시 불러오기」를 띄운다.

## 알아 둘 점

- 「뻔함」은 AI 추천이 한 선물에 몰린 정도다. 실제 판매량이나 품질 순위가 아니다.
- 맨 끝에 말한 선물이 덜 겹친다는 것은 네 주 답변의 평균이다. 답마다 다를 수 있고, 더 좋은 선물이라는 뜻도 아니다.
- 이유는 구매자 조사가 아니라 AI가 답변에 쓴 말이다.
- 덜 추천됐다고 더 좋거나 나쁜 선물은 아니다.
- 카카오톡 선물하기 기록은 카카오가 발표한 것만 썼다. 배송상품과 교환권의 브랜드 순위라서, 그 안의 어떤 상품이 많이 오갔는지는 알 수 없다.
- 카카오톡 선물하기 링크는 검색 결과로 이어진다. 제휴나 광고가 아니고, 찾는 상품이 없을 수도 있다.

## 쓴 도구와 출처

- 코드 작성, 테스트, 문구 다듬기에 AI 코딩 도구 Claude Code를 썼다. 주제와 화면 방향은 사람이 정했다.
- 글꼴: [IBM Plex Sans KR](https://fonts.google.com/specimen/IBM+Plex+Sans+KR) (SIL OFL 1.1, Google Fonts)
- 카카오톡 선물하기 순위와 선물이 몰리는 날: [카카오 보도자료 「카카오톡 선물하기, 2026년 선물 트렌드 공개」](https://www.kakaocorp.com/page/detail/12233)
- 그림은 모두 코드로 그린 SVG다. 외부 라이브러리, 그림, 음악은 쓰지 않았다.
