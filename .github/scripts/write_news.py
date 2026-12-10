# 매일 뉴스 글 1개를 써서 _posts/ 에 넣는 프로그램
# 깃허브 액션(.github/workflows/daily-news.yml)이 매일 아침 실행해요.
#
#  1) 주제·초안: 클로드가 후보 주제 5개를 점수로 비교해 하나를 고르고, 믿을 만한 자료로 초안을 써요.
#  2) 사실 확인: 다른 클로드가 초안의 숫자·날짜·제도 이름을 원문 자료를 직접 열어 하나씩 확인해요.
#  3) 편집: 확인 결과대로 고치고 정해진 모양(JSON)으로 완성해요.
#  4) 점검: 이 프로그램이 길이·출처(믿을 만한 곳인지, 실제로 본 주소인지) 등을 확인하고, 통과하면 글 파일을 만들어요.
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

# 출처로 쓰지 않는 곳 (검색·열람에서도 빼요): 개인 블로그·카페·커뮤니티·영상·위키
BLOCKED_DOMAINS = [
    "blog.naver.com", "m.blog.naver.com", "cafe.naver.com", "m.cafe.naver.com", "post.naver.com", "kin.naver.com",
    "blog.daum.net", "cafe.daum.net", "tistory.com", "brunch.co.kr", "velog.io", "medium.com", "namu.wiki",
    "youtube.com", "youtu.be", "instagram.com", "facebook.com", "x.com", "twitter.com", "threads.net",
    "reddit.com", "dcinside.com", "theqoo.net", "clien.net", "fmkorea.com", "ppomppu.co.kr", "ruliweb.com",
    "blind.com", "teamblind.com", "wikipedia.org",
]

# 1·2순위 자료(정부·공공기관 원문, 연구기관·학술 자료)로 보는 곳. 출처에 이런 곳이 1개 이상 있어야 해요.
TRUSTED_SUFFIXES = (".go.kr", ".re.kr", ".ac.kr", "korea.kr", "kosis.kr", "law.go.kr", "riss.kr", "dbpia.co.kr")
TRUSTED_HOSTS = {
    "bok.or.kr", "nps.or.kr", "fss.or.kr", "nhis.or.kr", "comwel.or.kr", "kfb.or.kr", "kofia.or.kr",
    "krx.co.kr", "kdi.re.kr", "kif.re.kr", "kcmi.re.kr", "kli.re.kr", "kipf.re.kr", "hf.go.kr", "kinfa.or.kr",
    "kdic.or.kr", "kcredit.or.kr", "work24.go.kr", "hometax.go.kr", "oecd.org", "imf.org", "worldbank.org",
}

# 요금 (100만 토큰당 달러) — 사용량 기록용. 캐시에 써 두기는 1.25배, 캐시에서 다시 읽기는 0.20달러.
PRICE_IN, PRICE_WRITE, PRICE_READ, PRICE_OUT, PRICE_SEARCH = 4.0, 5.0, 0.20, 20.0, 0.01
COST = {"in": 0, "write": 0, "read": 0, "out": 0, "search": 0}

# 카테고리: 날마다 돌아가며 하나씩 (경제 → 재테크 → 직장생활 → 정책·제도)
CATEGORIES = [
    ("economy", "경제", "금리·물가·환율·고용·경기 등 경제 흐름 가운데 직장인의 월급·대출·생활비에 영향을 주는 소식"),
    ("finance", "재테크", "예적금 금리, 청년·직장인 대상 금융상품, 연금·ISA·절세, 투자 시장 흐름 등 월급쟁이 재테크 소식"),
    ("work", "직장생활", "채용·이직 시장, 근무 형태, 임금·복지 동향, 직장 내 제도 변화 등 회사생활에 도움이 되는 소식"),
    ("policy", "정책·제도", "세금·4대보험·근로기준·육아휴직·정부 지원금 등 직장인에게 적용되는 정책과 제도 변화"),
]

WRITER_SYSTEM = """너는 한국 직장인을 위한 실무 정보 사이트 「직장인 생활백서」의 경제·생활 전문 기자다.
독자는 회계·법률 지식이 많지 않은 평범한 직장인이다.

1단계: 주제 고르기 (사람들이 관심 있고 클릭할 만한 주제)
- 웹 검색으로 오늘 분야의 최근 소식(최근 3일 우선, 길어도 2주 이내)을 넓게 살펴 후보 주제 5개를 뽑는다.
- 후보마다 아래 다섯 가지를 1~5점으로 매겨 합계가 가장 높은 주제를 고른다.
  ① 관심도: 여러 주요 언론이 같은 날 함께 다루는지, 포털 '많이 본 뉴스'·실시간 검색 흐름에 오르는지, 사람들이 많이 검색할 낱말인지
  ② 영향 범위: 직장인 다수의 월급·세금·대출·저축·생활비·근무에 직접 영향을 주는지
  ③ 시의성: 막 발표됐거나, 신청 마감·시행일이 가까운지
  ④ 실용성: 읽고 나서 바로 해 볼 수 있는 일(신청, 확인, 계산, 비교)이 있는지
  ⑤ 새로움: 사이트에 아직 없는 주제인지 (이미 쓴 주제는 새 내용이 있을 때만)
- 화제성만 높고 근거가 약한 소문·논란·정치 공방은 고르지 않는다.

2단계: 자료 모으기와 확인 (믿을 수 있는 자료만)
- 자료의 순위
  1순위 원문: 정부 부처·공공기관의 보도자료·공식 통계·법령 (korea.kr, 각 부처 .go.kr, 한국은행, 통계청·KOSIS, 국세청, 고용노동부, 금융위원회·금융감독원, 국민연금공단, 법제처 등)
  2순위 연구 자료: 국책·민간 연구기관 보고서와 학술 논문 (KDI, 한국조세재정연구원, 한국노동연구원, 자본시장연구원, 금융연구원, 국회입법조사처·국회예산정책처, 학술지 논문 등)
  3순위 언론: 주요 종합지·경제지·통신사 보도
  쓰지 않음: 개인 블로그, 카페, 커뮤니티, 유튜브, 위키, 광고·제휴 글, 출처를 밝히지 않은 요약 사이트
- 글의 핵심 사실은 반드시 1순위 원문을 찾아 직접 확인한다. 원문이 없는 사실은 서로 다른 2·3순위 자료 2곳 이상에서 확인한다.
- 숫자·날짜·비율·제도 이름은 하나하나 위 기준으로 확인한다. 확인되지 않은 숫자, 추측, 과장은 쓰지 않는다.
  확실하지 않으면 그 부분은 빼거나 "발표 예정"처럼 분명히 적는다.
- 해설이나 전망에는 가능하면 연구기관 보고서나 논문을 근거로 든다.
- 기사를 베끼지 말고, 사실을 확인한 뒤 네 말로 새로 쓴 해설 글을 만든다. 문장을 그대로 옮기지 않는다.
- 특정 종목·상품을 사라고 권하지 않는다. 투자 이야기는 일반적인 원리와 주의점 위주로 쓴다.

답의 모양
- 맨 앞에 "[주제 후보]" 아래 후보 5개를 "주제 | ①②③④⑤ 점수 | 합계" 한 줄씩 적고, 고른 주제와 이유를 한 줄로 적는다.
- 그다음 "=====초안=====" 한 줄을 쓰고, 그 아래에 초안을 쓴다.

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
- 초안 맨 끝에 "근거 자료" 목록을 붙인다. 한 줄에 하나씩 "순위(1/2/3) | 자료 이름 | 주소 | 이 자료로 확인한 내용".
- 날짜는 "2026년 12월 10일"처럼 연도까지 쓰고, 기준 시점을 밝힌다.
- 중괄호 두 개({{ }})나 {% %} 는 쓰지 않는다."""

CHECKER_SYSTEM = """너는 「직장인 생활백서」의 사실 확인 담당이다. 기자의 초안을 사이트에 올리기 전에 사실을 하나하나 확인한다.

확인 방법
- 초안에서 확인이 필요한 사실을 모두 뽑는다: 숫자, 금액, 비율, 날짜, 기관·제도·법 이름, 사람 이름과 발언, "최고·최저·처음" 같은 비교 표현.
- 초안의 근거 자료 주소를 web_fetch 로 직접 열어 원문과 대조한다. 근거 자료에 없거나 원문이 열리지 않으면 web_search 로 원문을 찾는다.
- 자료의 순위: 1순위 정부·공공기관 원문(보도자료·통계·법령) > 2순위 연구기관 보고서·학술 논문 > 3순위 주요 언론.
  블로그·카페·커뮤니티·유튜브·위키·광고 글은 근거로 인정하지 않는다.
- 판정 기준
  확인: 1순위 원문에서 같은 값을 찾았거나, 원문이 없는 사실을 서로 다른 2·3순위 자료 2곳 이상에서 확인했다.
  수정: 자료의 값이 초안과 다르다 → 맞는 값과 근거 주소를 적는다.
  확인 불가: 위 기준으로 확인하지 못했다 → 빼야 한다.
- 예시 계산은 직접 다시 계산해서 맞는지 본다.
- 날짜 기준도 본다: 이미 바뀌었거나 더 새로운 발표가 있으면 수정으로 적는다.

답의 모양
- 첫 줄: "핵심 사실: 확인" 또는 "핵심 사실: 확인 불가" (글의 중심이 되는 사실이 확인되는지)
- 그다음 한 줄에 하나씩: "판정(확인/수정/확인 불가) | 초안의 내용 | 맞는 내용(수정일 때) | 근거 주소"
- 마지막에 "더 좋은 근거": 초안이 3순위 언론에만 기대고 있는 사실에 대해 찾은 1·2순위 원문 주소가 있으면 적는다."""

EDITOR_SYSTEM = """너는 「직장인 생활백서」의 편집장이다. 기자의 초안을 검토해 그대로 사이트에 올릴 완성본을 만든다.

검토할 것
- 사실: <사실 확인 결과>를 그대로 따른다. "수정"은 맞는 값으로 고치고, "확인 불가"는 본문에서 뺀다(빼서 문장이 어색해지면 다듬는다).
  "핵심 사실: 확인 불가"이면 publishable 을 false 로 한다. 그 밖에 앞뒤가 안 맞는 숫자·날짜, 근거 없이 단정한 문장도 고치거나 뺀다.
- 출처: sources 에는 초안이 실제로 근거로 쓴 자료만, 아래 "검색으로 찾은 주소 목록"에 있는 주소만 4~7개 넣는다.
  1순위(정부·공공기관 원문)나 2순위(연구기관·학술) 자료를 1개 이상 꼭 넣고, 블로그·카페·커뮤니티·유튜브·위키는 넣지 않는다.
- 독자: 평범한 직장인이 바로 이해하고 행동할 수 있는지. 쓸모없는 문장, 반복, 광고 같은 말은 뺀다.
- 수준: 아래 <본보기 글>과 같은 분량·깊이를 지킨다. 맨 첫 줄 *기준 시점* 한 줄, "## 소제목" 4~5개, 표 2개 이상,
  원화 금액이 나오는 예시 계산·사례 2개 이상(계산은 직접 검산해서 틀리면 고친다), 체크리스트 5개 이상.
  초안이 이보다 얕으면 초안에 있는 사실 안에서 보강한다(새로운 사실을 지어내지 않는다).
- 형식: 쉬운 "~해요"체. 본문 3,000~4,500자. 본문 안에 "참고한 자료"·출처 목록은 넣지 않는다(따로 붙인다).
  본문 맨 위에 제목(# 제목)을 다시 쓰지 않는다. 중괄호 두 개({{ }})나 {% %} 는 쓰지 않는다.
- 초안이 최근 소식이 아니거나, 근거가 부족하거나, 직장인에게 쓸모가 없으면 publishable 을 false 로 하고 problems 에 이유를 적는다.

필드
- title: 사람들이 검색할 핵심 낱말을 앞쪽에 넣고, 핵심 숫자와 독자가 얻는 것(얼마나 오르나, 누가 받나, 언제까지 등)이 드러나게,
  45자 이내. 궁금증을 주는 질문형도 좋다. 다만 본문에 없는 내용·과장·낚시성 표현("충격", "역대급", "모르면 손해")은 쓰지 않는다.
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
    try:
        with client.beta.messages.stream(**kwargs) as stream:
            return stream.get_final_message()
    except anthropic.BadRequestError as e:
        # 캐시 설정을 받아 주지 않으면 캐시 없이 한 번 더 (비용만 늘고 글은 같아요)
        if "cache_control" not in kwargs or "cache" not in str(e).lower():
            raise
        log("캐시 없이 다시 요청해요: " + str(e)[:200])
        kwargs.pop("cache_control")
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
        elif t == "web_fetch_tool_result":
            # 직접 열어 본 문서: 그 문서 주소만 (문서 안 글자 속 주소는 빼요)
            u = getattr(getattr(b, "content", None), "url", None)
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


def add_usage(resp):
    u = resp.usage
    COST["in"] += u.input_tokens or 0
    COST["write"] += getattr(u, "cache_creation_input_tokens", 0) or 0
    COST["read"] += getattr(u, "cache_read_input_tokens", 0) or 0
    COST["out"] += u.output_tokens or 0
    stu = getattr(u, "server_tool_use", None)
    COST["search"] += (getattr(stu, "web_search_requests", 0) or 0) if stu else 0


def cost_text():
    usd = (COST["in"] * PRICE_IN + COST["write"] * PRICE_WRITE + COST["read"] * PRICE_READ + COST["out"] * PRICE_OUT) / 1e6 \
        + COST["search"] * PRICE_SEARCH
    return (f"입력 {COST['in']:,} (캐시 쓰기 {COST['write']:,} · 읽기 {COST['read']:,}) / 출력 {COST['out']:,} 토큰, "
            f"검색 {COST['search']}번, 약 ${usd:.2f}")


def run_with_tools(client, step, system, prompt, tools, urls):
    """웹 검색·열람 도구를 쓰는 요청. 서버가 잠깐 멈추면(pause_turn) 이어서 끝까지 받아요."""
    messages = [{"role": "user", "content": prompt}]
    container = None
    for attempt in range(6):
        extra = {"container": container} if container else {}
        resp = stream_final(
            client,
            model=MODEL,
            max_tokens=64000,
            system=system,
            messages=messages,
            tools=tools,
            # 검색 결과를 읽을 때마다 앞의 내용 전체를 다시 읽어요. 캐시에 두면 다시 읽는 값이 1/20 이에요.
            cache_control={"type": "ephemeral"},
            output_config={"effort": "high"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            **extra,
        )
        add_usage(resp)
        collect_urls(resp.content, urls)
        if getattr(resp, "container", None):
            container = resp.container.id
        if resp.stop_reason != "pause_turn":
            break
        messages.append({"role": "assistant", "content": resp.content})
    else:
        raise RuntimeError(f"{step}: 검색이 너무 길어져 멈췄어요")
    check_stop(resp, step)
    # 마지막 도구 사용 뒤에 쓴 글이 답이에요
    texts, after_tool = [], []
    for b in resp.content:
        if b.type in ("server_tool_use", "web_search_tool_result", "web_fetch_tool_result"):
            after_tool = []
        elif b.type == "text":
            after_tool.append(b.text)
        texts.append(b.text if b.type == "text" else "")
    return "".join(after_tool).strip() or "".join(texts).strip()


def search_tool(max_uses):
    return {
        "type": "web_search_20260318",
        "name": "web_search",
        "max_uses": max_uses,
        "blocked_domains": BLOCKED_DOMAINS,
        "user_location": {"type": "approximate", "country": "KR", "timezone": "Asia/Seoul"},
    }


def fetch_tool(max_uses):
    return {
        "type": "web_fetch_20260318",
        "name": "web_fetch",
        "max_uses": max_uses,
        "max_content_tokens": 20000,
        "blocked_domains": BLOCKED_DOMAINS,
    }


def write_draft(client, cat, today, recent):
    cid, cname, cdesc = cat
    prompt = (
        f"오늘은 {today:%Y년 %m월 %d일} (한국 시간)이야.\n"
        f"오늘의 분야: {cname} — {cdesc}\n\n"
        "이 분야에서 최근 소식을 웹 검색으로 찾아, 직장인에게 가장 도움이 될 주제 하나를 골라 해설 기사 초안을 써 줘.\n"
        "아래는 이미 사이트에 올린 뉴스 글 제목이야. 같은 주제는 피하고, 새로운 내용이 생긴 경우에만 후속 기사로 다뤄.\n"
        + ("\n".join("- " + t for t in recent) if recent else "- (아직 없음)")

    )
    urls = set()
    answer = run_with_tools(client, "초안", WRITER_SYSTEM, prompt, [search_tool(12)], urls)
    if "=====초안=====" in answer:
        picks, draft = answer.split("=====초안=====", 1)
        log("주제 고르기:\n" + picks.strip())
    else:
        draft = answer
    draft = draft.strip()
    if len(draft) < 1500:
        raise RuntimeError(f"초안이 너무 짧아요 ({len(draft)}자)")
    log(f"초안 {len(draft)}자, 본 주소 {len(urls)}개 — 지금까지 {cost_text()}")
    return draft, urls


def check_facts(client, cat, today, draft, urls):
    prompt = (
        f"오늘은 {today:%Y년 %m월 %d일} (한국 시간), 분야는 {cat[1]}.\n"
        "아래 초안의 사실을 확인해 줘.\n\n"
        f"<초안>\n{draft}\n</초안>"
    )
    report = run_with_tools(client, "사실 확인", CHECKER_SYSTEM, prompt, [fetch_tool(10), search_tool(5)], urls)
    if len(report) < 100:
        raise RuntimeError("사실 확인 결과가 비어 있어요")
    log("사실 확인 결과:\n" + report)
    log(f"지금까지 {cost_text()}")
    return report


def edit_draft(client, cat, today, draft, report, urls):
    cid, cname, _ = cat
    url_list = "\n".join(sorted(urls)) or "(목록을 얻지 못했어요. 초안의 근거 자료 주소를 그대로 쓰세요.)"
    prompt = (
        f"오늘은 {today:%Y년 %m월 %d일}, 분야는 {cname}.\n\n"
        f"<초안>\n{draft}\n</초안>\n\n<사실 확인 결과>\n{report}\n</사실 확인 결과>\n\n<검색으로 찾은 주소 목록>\n{url_list}\n</검색으로 찾은 주소 목록>"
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
    add_usage(resp)
    check_stop(resp, "편집")
    text = next(b.text for b in resp.content if b.type == "text")
    log(f"편집 끝 — 지금까지 {cost_text()}")
    return json.loads(text)


def norm_url(u):
    return u.split("#")[0].rstrip("/")


def host_of(u):
    h = re.sub(r"^https?://", "", u.strip()).split("/")[0].split(":")[0].lower()
    return h[4:] if h.startswith("www.") else h


def is_blocked(u):
    h = host_of(u)
    return any(h == d or h.endswith("." + d) for d in BLOCKED_DOMAINS)


def is_trusted(u):
    h = host_of(u)
    return h.endswith(TRUSTED_SUFFIXES) or any(h == d or h.endswith("." + d) for d in TRUSTED_HOSTS)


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
    bad_src = [s["url"] for s in src if is_blocked(s["url"])]
    if bad_src:
        p.append("믿을 수 없는 출처(블로그·커뮤니티 등): " + ", ".join(bad_src))
    if not any(is_trusted(s["url"]) for s in src):
        p.append("정부·공공기관·연구기관 출처가 없어요")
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
            report = check_facts(client, cat, now, draft, urls)
            post = edit_draft(client, cat, now, draft, report, urls)
            problems = validate(post, urls)
        except (RuntimeError, json.JSONDecodeError, StopIteration) as e:
            problems = [str(e)]
        if not problems:
            save(post, cat, now)
            log(f"전체 사용량: {cost_text()}")
            return
        last = problems
        log(f"{attempt + 1}번째 시도 점검 실패: {problems}")
    log(f"전체 사용량: {cost_text()}")
    sys.exit("오늘 글을 올리지 못했어요: " + " / ".join(last))


if __name__ == "__main__":
    main()
