"""AI가 답에서 선물을 말한 순서를 뽑는다. 화면의 「흔들면 하나씩 대 보기」와 「맨 먼저 말한 선물, 맨 끝에 말한 선물」에 쓴다.

순서는 GenRank가 답마다 매긴 이름의 rank를 따른다. rank가 없는 이름(답변 글에서 직접 찾은 것)은
글에 처음 나온 줄을 보고 그 앞뒤 이름 사이에 끼운다.
"""
from .mention import first_line


def guesses(result, groups, keys, by):
    """{model_id: [묶음 id를 말한 순서대로]}. by에 있는 묶음과 AI만 넣는다."""
    out = {}
    for response in result.get("responses") or []:
        if response.get("status") != "ok":
            continue
        model, text = response["model_id"], response.get("response_text")
        rank = {}
        for gid, group in groups.items():
            ranks = [e["rank"] for e in response.get("entities") or [] if e["id"] in group["ids"] and e.get("rank")]
            if ranks and model in by.get(gid, ()):
                rank[gid] = min(ranks)
        order = sorted(rank, key=rank.get)
        line = {gid: first_line(text, keys[gid]) for gid in by if model in by[gid]}
        for gid in sorted((g for g in line if g not in rank), key=lambda g: (line[g] is None, line[g] or 0)):
            later = [i for i, g in enumerate(order) if line[gid] is not None and line[g] is not None and line[g] > line[gid]]
            order.insert(min(later, default=len(order)), gid)
        out[model] = order
    return out


def places(order, by, most=8):
    """말한 자리마다 [그 선물을 똑같이 말한 다른 AI 수, ...]. 「맨 끝」은 선물을 셋 이상 말한 답만 센다."""
    out = {str(n): [] for n in range(1, most + 1)}
    out["last"] = []
    for model, gifts in order.items():
        for n, gid in enumerate(gifts[:most], 1):
            out[str(n)].append(len(by[gid] - {model}))
        if len(gifts) >= 3:
            out["last"].append(len(by[gifts[-1]] - {model}))
    return out
