"""GenRank API v2 클라이언트. 키는 환경변수 GENRANK_API_KEY에서만 읽는다.

받은 응답은 cache/raw/ 에 그대로 저장해 같은 요청을 다시 보내지 않는다.
cache/ 는 .gitignore 에 있어 저장소에 올라가지 않는다.
"""
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://www.genrank.com/api/v2"
ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "cache" / "raw"


class GenRankError(RuntimeError):
    pass


def _key():
    key = os.environ.get("GENRANK_API_KEY", "").strip()
    if not key:
        raise GenRankError("GENRANK_API_KEY 환경변수가 비어 있어요.")
    return key


def get(path, *, cache=True, **params):
    """GET 요청 하나. 한도 초과(429)는 기다렸다가 다시 보낸다."""
    params["language"] = "ko"
    query = urllib.parse.urlencode(sorted(params.items()))
    url = f"{BASE}{path}?{query}"
    file = CACHE / (hashlib.sha1(url.encode()).hexdigest()[:20] + ".json")
    if cache and file.exists():
        return json.loads(file.read_text(encoding="utf-8"))
    request = urllib.request.Request(url, headers={"Authorization": f"Bearer {_key()}", "User-Agent": "gift-forecast"})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                data = json.load(response)
                remaining = response.headers.get("X-Quota-Remaining")
            break
        except urllib.error.HTTPError as error:
            body = error.read().decode("utf-8", "replace")[:300]
            wait = int(error.headers.get("Retry-After") or 0)
            if error.code in (429, 503) and 0 < wait <= 90 and attempt < 4:
                time.sleep(wait)
                continue
            raise GenRankError(f"{path} 실패 ({error.code}): {body}") from None
        except urllib.error.URLError as error:
            if attempt < 4:
                time.sleep(5 * (attempt + 1))
                continue
            raise GenRankError(f"{path} 연결 실패: {error.reason}") from None
    print(f"  받음 {path} (오늘 남은 횟수 {remaining})", file=sys.stderr)
    CACHE.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps({"_url": path + "?" + query, **data}, ensure_ascii=False), encoding="utf-8")
    return data


def question_results(slugs, week=None, fresh=False):
    """질문별 결과. week가 없으면 최신 주(여러 질문을 한 번에), 있으면 그 주(질문마다 한 번). fresh면 저장본을 안 쓴다."""
    if week is None:
        found = {}
        for start in range(0, len(slugs), 50):
            chunk = slugs[start:start + 50]
            for item in get("/questions/results", cache=not fresh, slugs=",".join(chunk))["results"]:
                found[item["question"]["slug"]] = item
        return found
    return {slug: get(f"/questions/{slug}/results", week=week) for slug in slugs}


def entity(entity_id):
    """브랜드·제품 정보 (종류, 다른 표기). 잘 바뀌지 않아 한 번 받으면 계속 쓴다."""
    data = get(f"/entities/{entity_id}")
    return data.get("entity", data)
