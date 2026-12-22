# 그거 말고

**내일 선물을 사야 해서 「핸드크림이면 무난하겠지」 하고 결제하려던 사람이, 그 선물의 좋은 점은 그대로 가진 덜 뻔한 선물을 찾는 웹앱.**

![록시땅 핸드크림은 AI 6곳이 모두 추천한 아주 뻔한 선물](og/beauty-bath-best-hand-cream--록시땅.png)

[GenRank.com](https://www.genrank.com/ko-kr) 개발·영상 공모전 2027 개발 트랙 출품작. 데이터 출처: GenRank.com

## 어떻게 쓰나

1. 사려던 선물을 넣는다. 예: 「록시땅 핸드크림」
2. 얼마나 뻔한지 본다. 구름 하나가 AI 한 곳이고, 그 선물을 추천한 AI의 구름에서만 비가 온다. 록시땅은 6곳 모두 비가 온다.
3. 다들 그걸 사는 이유(무난함, 이름값, 실용적 등) 중 지키고 싶은 것만 남긴다.
4. 그 이유를 가졌는데 AI 1~2곳만 추천한 선물을 받는다. 카카오톡 선물하기에서 바로 찾거나 카드로 저장한다.

기록에 없는 선물(「스타벅스 기프티콘」)은 왜 골랐는지 물어보고, 같은 이유를 가진 덜 뻔한 선물을 18개 분야에서 찾는다.

많이 추천된 선물을 1등으로 보여 주는 순위표가 아니다. 추천이 몰린 정도는 「뻔함」을 재는 데만 쓰고, 결과로는 그 반대쪽 선물을 보여 준다.

## 이번 주 데이터에서 찾은 것 (2026년 12월 20일 주)

- AI 6곳이 선물 질문 18개에 답하며 추천한 선물은 479개다. 그중 346개(72%)는 한 곳만 추천했다.
- 6곳이 모두 추천한 선물은 록시땅, 설화수, 닥스, 오설록, 정관장 5개다.
- 3곳 이상이 추천한 「뻔한 선물」은 71개다. 그중 46개는 같은 분야 안에 같은 이유를 가진 덜 뻔한 선물이 있다.

## 실행 방법

추가로 설치할 패키지는 없다. Python 3.10 이상과 Node.js 22 이상이 필요하다.

```sh
node scripts/build_site.mjs          # dist/ 에 페이지 498장을 만든다 (API 키 필요 없음)
python -m http.server 5194 --directory dist
```

http://localhost:5194 를 연다. 테스트는 `python -m unittest discover -s tests`와 `node --test tests/test_app.mjs`.

### 새 주 데이터로 바꾸기

GenRank.com은 일주일에 한 번 다시 잰다. 새 주가 나오면 아래를 차례로 돌린다. 키는 환경변수로만 읽는다.

```sh
GENRANK_API_KEY=... python -m pipeline.build --new   # 최신 주를 받아 data/gifts.json 계산
python scripts/verify_api.py --cached                # 숫자와 인용문을 답변 원문과 대조
node scripts/build_site.mjs
node scripts/og_images.mjs                           # 공유 그림 (크롬 필요)
node scripts/build_site.mjs                          # 그림을 넣어 다시 만들기
```

한 번 받은 응답은 `cache/raw/`에 저장해 같은 요청을 다시 보내지 않는다. `--new`를 붙이면 최신 주만 새로 받는다.

## 쓴 GenRank.com API

| 경로 | 쓰는 곳 |
|---|---|
| `GET /api/v2/questions/results?slugs=…` | 선물 질문 18개의 이번 주 답변. 추천한 AI와 이유를 여기서 뽑는다 |
| `GET /api/v2/questions/{slug}/results?week=…` | 지난주 답변. 「지난주보다 2곳 늘었어요」 |
| `GET /api/v2/entities/{id}` | 브랜드의 다른 표기. 「로시땅」과 「록시땅」을 하나로 묶는다 |

화면의 숫자 옆에는 그 숫자가 나온 GenRank.com 질문 페이지와 브랜드 페이지 링크, 측정 주가 붙는다.

## 만든 방법

```
pipeline/fetch.py    질문 18개의 이번 주·지난주 답변과 브랜드 정보를 받는다
pipeline/group.py    표기가 다른 같은 물건을 묶는다
pipeline/mention.py  답변 글에서 선물 이름을 다시 찾아 빠진 추천을 채운다
pipeline/reasons.py  답변 문장에서 추천한 이유 10가지를 규칙으로 뽑는다
pipeline/build.py    위 결과를 data/gifts.json 하나로 만든다
app.js               화면. data/gifts.json만 읽는다
scripts/build_site.mjs  app.js를 그대로 돌려 질문·선물마다 HTML을 미리 만든다
```

- **이름 묶기:** 묶지 않으면 AI 6곳이 추천한 록시땅이 1~2곳짜리로 보인다. 답변을 직접 읽고 센 다섯 선물과 맞는지 `scripts/check_counts.py`로 확인한다.
- **이유 뽑기:** 어느 선물의 이유인지 헷갈리는 문장은 버린다. 틀린 이유를 붙이는 것보다 빠뜨리는 편이 낫다. 그래서 479개 중 이유가 붙은 선물은 172개다.
- **키:** 앱은 계산된 파일만 읽어서 API 키가 브라우저로 갈 일이 없다. 저장소에는 추천한 AI, 짧은 근거 문장, 출처만 있고 답변 전문은 없다.
- **오류:** 데이터가 늦거나 안 오면 미리 만든 화면은 남기고 알림과 「다시 불러오기」를 띄운다.

## 알아 둘 점

- 「뻔함」은 AI 추천이 한 선물에 몰린 정도다. 실제 판매량이나 품질 순위가 아니다.
- 이유는 구매자 조사가 아니라 AI가 답변에 쓴 말이다.
- 덜 추천됐다고 더 좋거나 나쁜 선물은 아니다.
- 카카오톡 선물하기 링크는 검색 결과로 이어진다. 제휴나 광고가 아니고, 찾는 상품이 없을 수도 있다.

## 쓴 도구와 출처

- 코드 작성, 테스트, 문구 다듬기에 AI 코딩 도구 Claude Code를 썼다. 주제와 화면 방향은 사람이 정했다.
- 글꼴: [Bagel Fat One](https://fonts.google.com/specimen/Bagel+Fat+One), [IBM Plex Sans KR](https://fonts.google.com/specimen/IBM+Plex+Sans+KR) (SIL OFL 1.1, Google Fonts)
- 그림은 모두 코드로 그린 SVG다. 외부 라이브러리, 그림, 음악은 쓰지 않았다.
