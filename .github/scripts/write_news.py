# 매일 뉴스 글 1개를 써서 _posts/ 에 넣는 프로그램
# 깃허브 액션(.github/workflows/daily-news.yml)이 매일 아침 실행해요.
#
#  1) 취재·초안: 클로드가 웹 검색으로 최근 소식을 찾아 초안을 써요.
#  2) 검토·완성: 클로드가 초안을 한 번 더 검토해 정해진 모양(JSON)으로 완성해요.
#  3) 점검: 이 프로그램이 길이·주소·출처 등을 확인하고, 통과하면 글 파일을 만들어요.
#
# 직접 실행: ANTHROPIC_API_KEY=... python .github/scripts/write_news.py [카테고리]
#   NEWS_DRY_RUN=1 이면 파일을 만들지 않고 화면에만 보여 줘요.

import glob
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone

import anthropic

MODEL = "claude-opus-5-5"
KST = timezone(timedelta(hours=9))
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))

# 카테고리: 날마다 돌아가며 하나씩 (경제 → 재테크 → 직장생활 → 정책·제도)
CATEGORIES = [
    ("economy", "경제", "금리·물가·환율·고용·경기 등 경제 흐름 가운데 직장인의 월급·대출·생활비에 영향을 주는 소식"),
    ("finance", "재테크", "예적금 금리, 청년·직장인 대상 금융상품, 연금·ISA·절세, 투자 시장 흐름 등 월급쟁이 재테크 소식"),
    ("work", "직장생활", "채용·이직 시장, 근무 형태, 임금·복지 동향, 직장 내 제도 변화 등 회사생활에 도움이 되는 소식"),
    ("policy", "정책·제도", "세금·4대보험·근로기준·육아휴직·정부 지원금 등 직장인에게 적용되는 정책과 제도 변화"),
]

WRITER_SYSTEM = """너는 한국 직장인을 위한 실무 정보 사이트 「직장인 생활백서」의 경제·생활 전문 기자다.
독자는 회계·법률 지식이 많지 않은 평범한 직장인이다.

일하는 방법
- 반드시 웹 검색으로 최근 소식(가능하면 최근 3일, 길어도 2주 이내)을 찾고, 그중 직장인에게 실제로 도움이 되는 주제 하나를 고른다.
- 정부 부처·공공기관(기획재정부, 고용노동부, 국세청, 한국은행, 금융위원회, 통계청, 국민연금공단 등)의 보도자료와
  주요 언론 보도를 우선 근거로 삼는다. 숫자·날짜·제도 이름은 두 곳 이상에서 확인한다.
- 기사를 베끼지 말고, 사실을 확인한 뒤 네 말로 새로 쓴 해설 글을 만든다. 문장을 그대로 옮기지 않는다.
- 확인되지 않은 숫자, 추측, 과장은 쓰지 않는다. 확실하지 않으면 그 부분은 빼거나 "발표 예정"처럼 분명히 적는다.
- 특정 종목·상품을 사라고 권하지 않는다. 투자 이야기는 일반적인 원리와 주의점 위주로 쓴다.

글 모양
- 한국어 존댓말("~해요", "~입니다" 섞지 말고 "~해요"체 위주), 쉬운 말. 어려운 용어는 처음 나올 때 괄호로 짧게 풀이한다.
- 맨 첫 줄: *기준 시점: 2026년 12월 10일* 처럼 기울임 한 줄.
- 첫 문단: 무슨 일인지 핵심 숫자와 함께 3~5문장 요약.
- 그다음 "## 소제목" 4~5개. 기본 순서: 무엇이 바뀌었나 / 왜 중요한가 / 나에게 어떤 영향 / 직장인이 할 일 / 앞으로 볼 일정.
  소제목은 "무엇이 바뀌었나: 넉 달여 만에 기준금리 0.75%p 상승"처럼 핵심을 붙여 구체적으로 쓴다.
- 마크다운 표를 2개 이상 쓴다 (바뀐 내용 정리, 숫자 비교, 일정 등).
- "나에게 어떤 영향"에는 실제 원화 금액이 나오는 예시 계산이나 상황별 사례를 2개 이상 넣고, 가정한 사례임을 밝힌다.
  계산은 반드시 직접 다시 검산한다.
- "직장인이 할 일"은 **굵은 제목**: 설명 모양의 체크리스트 5개 이상. 바로 해 볼 수 있는 구체적인 행동으로 쓴다.
- 서로 다른 기관·언론 4곳 이상의 자료를 근거로 쓴다. 강조는 **굵게**.
- 분량은 본문 3,000~4,500자.
- 아래 <본보기 글>의 분량·깊이·구성을 기준으로 삼는다. 단, 그 글의 주제·숫자·문장을 다시 쓰지는 않는다.
- 날짜는 "2026년 12월 10일"처럼 연도까지 쓰고, 기준 시점을 밝힌다.
- 중괄호 두 개({{ }})나 {% %} 는 쓰지 않는다."""

EDITOR_SYSTEM = """너는 「직장인 생활백서」의 편집장이다. 기자의 초안을 검토해 그대로 사이트에 올릴 완성본을 만든다.

검토할 것
- 사실: 초안 안에서 앞뒤가 안 맞는 숫자·날짜, 근거 없이 단정한 문장, 과장된 제목을 고치거나 뺀다.
- 출처: sources 에는 초안이 실제로 근거로 쓴 자료만, 아래 "검색으로 찾은 주소 목록"에 있는 주소만 4~7개 넣는다.
- 독자: 평범한 직장인이 바로 이해하고 행동할 수 있는지. 쓸모없는 문장, 반복, 광고 같은 말은 뺀다.
- 수준: 아래 <본보기 글>과 같은 분량·깊이를 지킨다. 맨 첫 줄 *기준 시점* 한 줄, "## 소제목" 4~5개, 표 2개 이상,
  원화 금액이 나오는 예시 계산·사례 2개 이상(계산은 직접 검산해서 틀리면 고친다), 체크리스트 5개 이상.
  초안이 이보다 얕으면 초안에 있는 사실 안에서 보강한다(새로운 사실을 지어내지 않는다).
- 형식: 쉬운 "~해요"체. 본문 3,000~4,500자. 본문 안에 "참고한 자료"·출처 목록은 넣지 않는다(따로 붙인다).
  본문 맨 위에 제목(# 제목)을 다시 쓰지 않는다. 중괄호 두 개({{ }})나 {% %} 는 쓰지 않는다.
- 초안이 최근 소식이 아니거나, 근거가 부족하거나, 직장인에게 쓸모가 없으면 publishable 을 false 로 하고 problems 에 이유를 적는다.

필드
- title: 검색에 잘 걸리고 내용을 정확히 담은 제목, 45자 이내. 낚시성 표현 금지.
- slug: 글 주소용 영어 소문자와 하이픈만 (예: "2027-minimum-wage-changes"), 60자 이내.
- description: 글 요약 80~150자.
- thumb_text: 목록 그림 칸에 들어갈 아주 짧은 낱말 2~6자 (예: "기준금리", "연말정산").
- body: 완성된 본문 마크다운."""

def _example():
    """매일 글의 수준 기준이 되는 본보기 글 (사용자가 '이 정도 분량·퀄리티'로 정한 첫 글)"""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "news_example.md")
    if not os.path.exists(path):
        return ""
    return "\n\n<본보기 글>\n" + open(path, encoding="utf-8").read().strip() + "\n</본보기 글>"


WRITER_SYSTEM += _example()
EDITOR_SYSTEM += _example()

EDITOR_SCHEMA = {
    "type": "object",
    "properties": {
        "publishable": {"type": "boolean"},
        "problems": {"type": "array", "items": {"type": "string"}},
        "title": {"type": "string"},
        "slug": {"type": "string"},
        "description": {"type": "string"},
        "thumb_text": {"type": "string"},
        "body": {"type": "string"},
        "sources": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"title": {"type": "string"}, "url": {"type": "string"}},
                "required": ["title", "url"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["publishable", "problems", "title", "slug", "description", "thumb_text", "body", "sources"],
    "additionalProperties": False,
}


def log(*a):
    print(*a, flush=True)


def recent_news_titles(limit=60):
    """최근 뉴스 글 제목들 (같은 주제를 또 쓰지 않게)"""
    items = []
    for path in glob.glob(os.path.join(ROOT, "_posts", "*.md")):
        head = open(path, encoding="utf-8").read(3000)
        if not re.search(r'^categories:\s*\[\s*"news"', head, re.M):
            continue
        m = re.search(r"^title:\s*(.+)$", head, re.M)
        if m:
            items.append((os.path.basename(path), m.group(1).strip().strip('"')))
    items.sort(reverse=True)
    return [f"{name[:10]} {title}" for name, title in items[:limit]]


def stream_final(client, **kwargs):
    """오래 걸리는 요청은 스트리밍으로 받아 완성된 응답 하나로 돌려줘요."""
    with client.beta.messages.stream(**kwargs) as stream:
        return stream.get_final_message()


def check_stop(resp, step):
    if resp.stop_reason == "refusal":
        raise RuntimeError(f"{step}: 클로드가 답을 거절했어요 ({resp.stop_details})")
    if resp.stop_reason == "max_tokens":
        raise RuntimeError(f"{step}: 답이 너무 길어 중간에 끊겼어요")


def collect_urls(blocks, urls):
    """검색 결과·인용·코드 실행 출력에서 실제로 본 주소를 모아요 (출처 확인용)"""
    for b in blocks:
        t = getattr(b, "type", "")
        if t == "web_search_tool_result":
            content = getattr(b, "content", None)
            if isinstance(content, list):
                for r in content:
                    u = getattr(r, "url", None)
                    if u:
                        urls.add(u)
        elif t == "text":
            for c in getattr(b, "citations", None) or []:
                u = getattr(c, "url", None)
                if u:
                    urls.add(u)
        else:
            # 코드 실행(검색 결과 거르기) 출력 등에 들어 있는 주소
            try:
                raw = json.dumps(b.to_dict(), ensure_ascii=False)
            except Exception:
                raw = ""
            for u in re.findall(r'https?://[^\s"\'\\<>)\]]+', raw):
                urls.add(u.rstrip(".,"))


def write_draft(client, cat, today, recent):
    cid, cname, cdesc = cat
    prompt = (
        f"오늘은 {today:%Y년 %m월 %d일} (한국 시간)이야.\n"
        f"오늘의 분야: {cname} — {cdesc}\n\n"
        "이 분야에서 최근 소식을 웹 검색으로 찾아, 직장인에게 가장 도움이 될 주제 하나를 골라 해설 기사 초안을 써 줘.\n"
        "아래는 이미 사이트에 올린 뉴스 글 제목이야. 같은 주제는 피하고, 새로운 내용이 생긴 경우에만 후속 기사로 다뤄.\n"
        + ("\n".join("- " + t for t in recent) if recent else "- (아직 없음)")
        + "\n\n초안 맨 끝에 '근거 자료' 목록(자료 이름과 주소)을 붙여 줘."
    )
    messages = [{"role": "user", "content": prompt}]
    tools = [{
        "type": "web_search_20260318",
        "name": "web_search",
        "max_uses": 10,
        "user_location": {"type": "approximate", "country": "KR", "timezone": "Asia/Seoul"},
    }]
    urls = set()
    container = None
    for attempt in range(6):   # 검색이 길어지면 서버가 잠깐 멈췄다 이어 가요(pause_turn)
        extra = {"container": container} if container else {}
        resp = stream_final(
            client,
            model=MODEL,
            max_tokens=64000,
            system=WRITER_SYSTEM,
            messages=messages,
            tools=tools,
            output_config={"effort": "high"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            **extra,
        )
        collect_urls(resp.content, urls)
        if getattr(resp, "container", None):
            container = resp.container.id
        if resp.stop_reason != "pause_turn":
            break
        messages.append({"role": "assistant", "content": resp.content})
    else:
        raise RuntimeError("초안: 검색이 너무 길어져 멈췄어요")
    check_stop(resp, "초안")
    # 마지막 검색 결과 뒤에 쓴 글이 초안이에요
    texts, after_tool = [], []
    for b in resp.content:
        if b.type in ("server_tool_use", "web_search_tool_result"):
            after_tool = []
        elif b.type == "text":
            after_tool.append(b.text)
        texts.append(b.text if b.type == "text" else "")
    draft = "".join(after_tool).strip() or "".join(texts).strip()
    if len(draft) < 1500:
        raise RuntimeError(f"초안이 너무 짧아요 ({len(draft)}자)")
    log(f"초안 {len(draft)}자, 본 주소 {len(urls)}개, 사용량 {resp.usage.input_tokens}/{resp.usage.output_tokens}")
    return draft, urls


def edit_draft(client, cat, today, draft, urls):
    cid, cname, _ = cat
    url_list = "\n".join(sorted(urls)) or "(목록을 얻지 못했어요. 초안의 근거 자료 주소를 그대로 쓰세요.)"
    prompt = (
        f"오늘은 {today:%Y년 %m월 %d일}, 분야는 {cname}.\n\n"
        f"<초안>\n{draft}\n</초안>\n\n<검색으로 찾은 주소 목록>\n{url_list}\n</검색으로 찾은 주소 목록>"
    )
    resp = stream_final(
        client,
        model=MODEL,
        max_tokens=32000,
        system=EDITOR_SYSTEM,
        messages=[{"role": "user", "content": prompt}],
        output_config={"effort": "high", "format": {"type": "json_schema", "schema": EDITOR_SCHEMA}},
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )
    check_stop(resp, "검토")
    text = next(b.text for b in resp.content if b.type == "text")
    log(f"검토 사용량 {resp.usage.input_tokens}/{resp.usage.output_tokens}")
    return json.loads(text)


def norm_url(u):
    return u.split("#")[0].rstrip("/")


def validate(post, urls):
    """사이트에 올리기 전 마지막 점검. 문제 목록을 돌려줘요 (비어 있으면 통과)."""
    p = []
    if not post["publishable"]:
        p.append("편집장이 올리지 말자고 했어요: " + " / ".join(post["problems"]))
    body = post["body"]
    if not (2800 <= len(body) <= 9000):
        p.append(f"본문 길이 {len(body)}자")
    if "{{" in body or "{%" in body or "}}" in body:
        p.append("본문에 {{ }} 나 {% %} 가 있어요")
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", post["slug"]) or len(post["slug"]) > 60:
        p.append("주소 이름(slug) 모양: " + post["slug"])
    if not post["title"].strip() or len(post["title"]) > 60:
        p.append("제목 길이")
    if not (40 <= len(post["description"]) <= 200):
        p.append(f"요약 길이 {len(post['description'])}자")
    if not (1 <= len(post["thumb_text"]) <= 10):
        p.append("썸네일 글자 길이")
    if len(body.split("\n## ")) < 4:
        p.append("소제목(##)이 3개 미만")
    if len(re.findall(r"^\|\s*:?-{3,}", body, re.M)) < 1:
        p.append("표가 없어요")
    src = [s for s in post["sources"] if s["url"].startswith(("http://", "https://"))]
    if len(src) < 3:
        p.append("출처가 3개 미만")
    if urls:
        seen = {norm_url(u) for u in urls}
        bad = [s["url"] for s in src if norm_url(s["url"]) not in seen]
        if bad:
            p.append("검색에서 보지 않은 출처: " + ", ".join(bad))
    return p


def md_link_text(s):
    return re.sub(r"([\[\]])", r"\\\1", s.strip())


def save(post, cat, now):
    cid = cat[0]
    day = now.strftime("%Y-%m-%d")
    slug = post["slug"]
    path = os.path.join(ROOT, "_posts", f"{day}-{slug}.md")
    n = 2
    while os.path.exists(path) or glob.glob(os.path.join(ROOT, "_posts", f"*-{slug}.md")):
        slug = f"{post['slug']}-{n}"
        path = os.path.join(ROOT, "_posts", f"{day}-{slug}.md")
        n += 1
    q = lambda s: json.dumps(s.strip(), ensure_ascii=False)   # 큰따옴표로 감싼 YAML 문자열
    fm = [
        "---",
        "title: " + q(post["title"]),
        "description: " + q(post["description"]),
        f'categories: ["news", "{cid}"]',
        "date: " + now.strftime("%Y-%m-%d %H:%M:%S +0900"),
        "thumb_text: " + q(post["thumb_text"]),
        "auto_news: true",
        "---",
        "",
    ]
    body = post["body"].strip()
    sources = "\n".join(f"- [{md_link_text(s['title'])}]({s['url'].strip()})" for s in post["sources"])
    tail = "\n\n## 참고한 자료\n\n" + sources + "\n"
    content = "\n".join(fm) + body + tail
    if os.environ.get("NEWS_DRY_RUN"):
        log("----- (시험) 만들어질 파일: " + path)
        log(content)
        return path
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    log("글 파일을 만들었어요: " + os.path.relpath(path, ROOT))
    return path


def main():
    now = datetime.now(KST)
    if len(sys.argv) > 1:
        cat = next((c for c in CATEGORIES if c[0] == sys.argv[1]), None)
        if not cat:
            sys.exit("카테고리는 " + ", ".join(c[0] for c in CATEGORIES) + " 중 하나")
    else:
        cat = CATEGORIES[now.toordinal() % len(CATEGORIES)]
    log(f"{now:%Y-%m-%d %H:%M} 분야: {cat[1]}")
    client = anthropic.Anthropic(max_retries=4, timeout=1200)
    recent = recent_news_titles()
    last = None
    for attempt in range(2):   # 점검에서 떨어지면 처음부터 한 번 더
        try:
            draft, urls = write_draft(client, cat, now, recent)
            post = edit_draft(client, cat, now, draft, urls)
            problems = validate(post, urls)
        except (RuntimeError, json.JSONDecodeError, StopIteration) as e:
            problems = [str(e)]
        if not problems:
            save(post, cat, now)
            return
        last = problems
        log(f"{attempt + 1}번째 시도 점검 실패: {problems}")
    sys.exit("오늘 글을 올리지 못했어요: " + " / ".join(last))


if __name__ == "__main__":
    main()
