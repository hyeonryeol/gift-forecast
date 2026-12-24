"use strict";
/* ---- 고른 선물로 이어서 할 일: 카카오톡에서 사기, 줄 날 정하기, 보자기에 싸서 보내기 ---- */
// 카카오톡 선물하기 검색. 브랜드 이름만으로는 다른 물건이 섞이는 분야는 물건 이름을 붙여 찾는다
const THING = {
  "beauty-bath-best-hand-cream": "핸드크림", "chocolates-gifting-ko": "초콜릿", "home-bedding-transactional-towel": "수건",
  "fashion-accessories-best-scarf-2": "스카프", "pens-writing-instruments-make-gifts-ko": "펜",
};
function kakao(g) {
  const name = g.name.replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim() || g.name, thing = THING[g.q.slug];
  const word = thing && !norm(name).includes(thing) ? `${name} ${thing}` : name;
  return "https://gift.kakao.com/search/result?query=" + encodeURIComponent(word);
}
function doBar(g, links = "") {
  return `<div class="do" id="do"><a class="main" id="buy" target="_blank" rel="noopener" href="${esc(kakao(g))}" aria-label="${esc(g.name)}, 카카오톡 선물하기에서 찾기">카카오톡에서 찾기</a><button class="plain" id="when" type="button">줄 날 정하기</button><button class="plain send" id="wrap" type="button">보자기에 싸서 링크로 보내기</button><p>${links}${g.page ? recordLink(g) : ""}</p></div>`;
}
// first: 창에 미리 채워 둘 받는 사람과 한마디
function bindDo(g, kept, first = {}) {
  $("when").onclick = () => askDay(g, first.to);
  $("wrap").onclick = () => askWrap(g, kept, first);
}
