# 직장인 생활백서 (office-guide)

직장인을 위한 실무 정보(회계, 뉴스)와 업무 도구 사이트. 뉴스는 사용자가 대화창에 준 자료로 작성(자동 작성은 꺼짐). 엑셀·급여노무·문서작성·계산기 메뉴는 사용자 요청으로 지웠다(2026-12).
목표: 콘텐츠를 채운 뒤 정식 배포 → 구글 애드센스 승인 → 광고 수익.

## 사용자에 대해
- 웹·코딩·PC 지식이 전혀 없는 분. 항상 한국어로, 초등학생에게 설명하듯 단계를 잘게 쪼개서 설명.
- 사용자가 할 일(깃허브 화면 클릭 등)은 번호 순서대로, 버튼 이름까지 정확하게.
- **한 번에 한 단계만** 보여 준다. 긴 목록·표로 쭉 나열하지 않는다. 사용자가 "했어"라고 하면 다음 단계.
- 설명도 짧게 (2~3줄). 비유 하나면 충분.
- 기능은 사용자가 하나씩 테스트하며 추가한다. 요청하지 않은 기능을 먼저 만들지 않는다.
- 일이 끝날 때마다 "더 쓸까요? 더 바꿀까요?"처럼 무조건 묻지 않는다(사용자가 크게 불편해함, 2026-12-15).
  목표(애드센스 승인)에 비춰 "이 정도면 충분하다 / 이것이 아직 부족하다"를 클로드가 판단해 근거와 함께 다음 할 일을 하나 제안한다.
  사용자가 정해야 하는 것(돈이 드는 일, 사용자 계정으로 하는 일)만 묻는다.

## 작업 방식 (테스트 → 수정 반복)
- 사용자가 요청한 방식: 고치면 새로고침만으로 바로 확인. 그래서 `main` 브랜치에 바로 커밋·푸시한다.
- GitHub Pages(브랜치 배포: main / root)가 푸시 후 약 1분 안에 자동으로 다시 만든다.
- 테스트 주소: https://befreesecret-code.github.io/office-guide/  · 관리자: `/office-guide/admin/`
- **작업 전에 반드시 `git pull --ff-only`** — 사용자가 관리자 화면에서 저장하면 저장소에 커밋이 바로 생긴다.
- 푸시 전에 반드시 로컬에서 빌드 확인: `jekyll build`  (github-pages 젬 = GitHub과 같은 Jekyll 3.10)
  화면 확인이 필요하면 `_site/`를 띄워 Playwright로 스크린샷.
- CSS·JS는 `?v={{ site.time }}`로 매 빌드마다 캐시가 깨지므로 일반 새로고침으로 반영된다.

## 구조
- Jekyll (GitHub Pages 기본 빌드). 별도 Gemfile 없음. 플러그인: jekyll-sitemap.
  사이트 지도는 루트의 `sitemap.xml`(플러그인 기본 모양 + 메뉴에서 숨긴 메뉴·카테고리 화면 빼기)이 만든다. 숨긴 곳의 화면은 `seo.html` 이 검색 노출도 막는다(`_includes/hidden.html`).
- `_config.yml` — 주소(url, baseurl), `admin`(owner/repo/branch), `permalink: /:categories/:title/`, `future: true`
- `_data/settings.json` — 사이트 이름·소개·문의 이메일·noindex·검색엔진 인증·GA·애드센스. **관리자 화면이 고친다.**
- `_data/menu.json` — 위쪽 메인 메뉴 + 각 메뉴의 왼쪽 카테고리 `[{id,name,desc,visible,categories:[{id,name,desc,visible}]}]`. **관리자 화면이 고친다.**
- 메뉴·카테고리마다 주소용 빈 파일: `<main>/index.html`, `<main>/<cat>/index.html` (layout: section, main, category).
  관리자 화면이 메뉴 저장 때 자동으로 만들고 지운다. 손으로 메뉴를 바꾸면 이 파일도 같이 맞춘다.
- `_posts/YYYY-MM-DD-영문이름.md` — 글. front matter: title, description, `categories: ["main","cat"]`, date,
  선택: thumb_text, image, featured, published(false=비공개), last_modified_at. 주소는 `/main/cat/영문이름/`.
  front matter `noindex: true` 면 그 페이지만 검색 노출을 막는다(검색 화면·404). 글에는 검색엔진용 이동 경로(BreadcrumbList)가 자동으로 붙는다(`seo.html`).
  글 내용을 고치면 `last_modified_at`(고친 날짜, 글 위 "수정" 표시)을 그날로 바꾼다(관리자 화면은 저장할 때 자동). `image` 가 없으면 `seo.html` 이 본문 첫 `/assets/uploads/` 그림을 공유용 대표 그림(og:image)으로 쓴다.
- `pages/*.md` — 고정 페이지(소개·개인정보처리방침·문의). permalink, footer(바닥글 링크), order, show_contact.
- `_layouts/` default, section(메뉴·카테고리 목록), post, page / `_includes/` boot, header, footer, sidebar, post-list, seo
- `assets/css/style.css` — 사이트 디자인(1번 모노 에디토리얼). 색은 맨 위 `:root`. 움직임은 파일 맨 아래 "움직임 (모션)".
- `admin/index.html` + `assets/admin/admin.js`, `admin.css` — 관리자 화면. 브라우저에서 깃허브 API로
  파일을 읽고 저장(Git Data API로 커밋 1개). 토큰은 사용자 브라우저 localStorage(`officeGuide.admin.token`)에만 있다.
  올린 사진은 `assets/uploads/YYYY/MM/`. 미리보기용 marked는 `assets/admin/vendor/`.
- `assets/js/site.js` — 페이지 이동(본문만 바꿔 끼우기) + 스크롤 모션 + 검색. `search/` + `search.json` — 검색 화면과 목록.
  `ads.txt` — 애드센스 ID 넣으면 자동 생성.
- 링크는 항상 `{{ '/경로/' | relative_url }}` 사용 (baseurl `/office-guide` 때문에).
  글 본문의 `/assets/…`, `/…` 링크는 post·page 레이아웃이 baseurl을 붙여 준다.

## 화면 이동·움직임 (고칠 때 꼭 지킬 것)
사용자가 "끊긴다, 글자가 틀어진다"고 크게 불편해했던 부분. 아래 구조와 규칙을 깨지 않는다.
- **첫 화면** `_includes/boot.html`: 글꼴(프리텐다드·Noto Serif KR)이 준비될 때까지 화면을 숨겼다가 한 번에 보여 준다.
  1초 안에 안 오면 그 화면은 끝까지 기기 기본 글꼴(`html.sys`). 글꼴 서버가 죽어도 화면은 열린다. `<body>` 끝에서 `OG.dom()` 호출.
- **이동** `assets/js/site.js`: 머리글·바닥글은 그대로 두고 `<div id="page">` 안쪽만 바꾼다(가능하면 `.main` 만).
  새 내용은 안 보이는 `.og-stage` 에 먼저 놓아 글꼴·그림 크기가 준비된 뒤, 흰 막(`.v-on`) 아래에서 바꿔 끼운다.
  문제가 생기면(연결 끊김, 사이트가 새로 빌드됨 = `<html data-v>` 가 다름) 보통의 페이지 이동으로 넘어간다.
  끄는 스위치: `_config.yml` 에 `smooth_nav: false`.
- **선택 표시**: 위쪽 메뉴 링크마다 `<i class="gnb-bar">`, 왼쪽 메뉴 줄마다 `<i class="lnb-mark">` 가 하나씩 있고 `.on` 인 것만 보인다.
- **규칙**
  1. 글자에는 `transform`·`opacity` 움직임을 주지 않는다. 글자 위를 덮는 흰 막(`::after`)과 선만 움직인다.
  2. 움직이는 것(겹으로 따로 그려지는 것)은 글자보다 **위**에 그린다(`z-index`). 아래에 깔리면 그 위 글자가 흐린 방식으로 그려졌다가 돌아온다(윈도우 ClearType).
  3. `.side`(따라오는 왼쪽 메뉴)의 `z-index` + `background` + 사방 8px 여유는 지우지 않는다. (2번과 같은 이유)
  4. `.gnb`·휴대폰 `.lnb` 는 세로로 1px 도 넘치면 안 된다(`overflow-y: hidden`). 넘치면 그 위에서 휠·터치 스크롤이 먹힌다.
  5. 맨 위로 옮길 때는 `OG.jump(y)` (사이트 기본이 부드러운 스크롤이라 `scrollTo(0,0)` 은 미끄러진다).
  6. 글 본문 그림에 `width`·`height` 가 없으면 늦게 뜰 때 글이 밀린다. 넣을 수 있으면 넣는다.
- **막을 기다릴 때**는 정해진 시간(ms)이 아니라 브라우저가 "다 덮었다"고 할 때까지 기다린다(`opaque()` — 사이트·관리자 둘 다).
  컴퓨터가 바쁘면 덮는 움직임이 늦게 시작해서, 시간만 믿으면 덜 덮인 채로 안쪽이 바뀌는 게 비쳐 보인다.
- **관리자 화면** (`assets/admin/admin.js`·`admin.css`)도 같은 원칙이고, 아래를 지킨다.
  1. "불러오는 중"은 덮개(`#cover`) 하나가 맡는다. 첫 화면은 **본문 글꼴 92조각을 전부 받은 뒤**(`loadSans`, 길어도 3초) 덮개를 걷는다.
     그래서 보는 도중에 본문 글꼴이 늦게 와서 글자가 바뀌는 일이 없다. 제때 못 받으면 기기 글꼴(`html.sys`)로 보여 주고,
     다 받은 뒤 다른 화면으로 넘어갈 때 덮개 아래에서 한 번에 바꾼다(`fontsArrived`).
  2. 화면 바꾸기(`route`): 선택 표시 먼저 → `veilIn` → 그리기 → 제목 글꼴 준비(`settled`) → `veilOut`.
     그 자리에서 내용만 바뀔 때는 `flash(칸)`. 저장은 화면을 다시 그리지 않고 그 자리에서 끝낸다(커서·스크롤 유지).
  3. 제목 글꼴(명조)은 조각이 너무 많아 미리 다 못 받는다. 나중에 나올 글자는 `warm(글자, true)` 로 미리 적어 두거나,
     `withFonts(html, fn)` 로 글꼴을 받은 뒤에 적는다. 글을 치는 칸(제목 입력)은 본문 글꼴을 쓴다.
  4. 왼쪽 메뉴는 `position: fixed` 이고 줄 높이는 정수(px)다. 따라오는 방식(sticky)이면 긴 화면 맨 아래에서 0.1px 밀려 글자가 다르게 그려진다.
     화면을 따라오는 칸(`.panel`, `.side-panel`)의 바탕색은 지우지 않는다(바탕이 없으면 그 안 글자가 흐리게 그려진다).
  5. 바뀌는 글자 때문에 옆의 것이 밀리지 않게 자리를 미리 잡는다.
     - 숫자: `.bulk b` 의 `min-width` + `tabular-nums`.
     - 글 목록 표(`.table-posts`): `table-layout: fixed` + 칸마다 너비(`.c-*`). 자동 너비면 거르거나 검색할 때마다 칸이 20~60px 씩 움직인다.
       칸을 더하면 너비도 같이 정하고, 화면 폭별(1180·1100·560px) 값도 맞춘다.
  6. 겹 순서: 내용 < 도는 동그라미(`.spinner`, 3) < 왼쪽 메뉴(10) < 막(20) < 반영 알림(50) < 알림(60) < 덮개(100).
     동그라미가 글자 아래에 깔리면, 좁은 화면에서 "저장 중" 동안 그 뒤 목록 글자가 흐리게 그려진다.
- **고르면 굵어지는 메뉴**(사이트 `.gnb a`·`.lnb span`, 관리자 좁은 화면 `.nav-links a`)는 안 보이는 글자를 **반대 굵기**로 같이 적어 자리를 잡는다.
  굵은 글자가 늘 넓지 않다(프리텐다드는 띄어쓰기가 굵을수록 좁다). "굵은 쪽만 잡아 두기"로는 "글 관리" 같은 이름에서 옆 메뉴가 0.3px 밀린다.
- **확인 방법**: 눈으로 한 장 보는 것으로는 부족하다. 실제 크롬과 같은 방식(Playwright `channel: 'chromium'` + fontconfig `rgba=rgb`)으로
  화면을 매 프레임 찍어서, 글꼴 서버를 느리게/끊기게 한 상태와 화면 배율 1.1·1.25·1.5 에서도 글자가 한 번도 바뀌지 않는지 본다.
  창 폭도 전체(1280)·반쪽(1000)·휴대폰(390) 세 가지로 본다. 폭마다 배치가 달라서 한 폭에서만 생기는 문제가 있었다.
- 참고: PageSpeed 모바일 점수는 "글꼴을 다 받을 때까지 화면이 안 뜬다"고 가정해 첫 화면 시간을 실제보다 길게 추정한다.
  실제로는 1초 제한이 있어 느린 4G 에서도 약 1.7초에 뜬다(Lighthouse `--throttling-method=devtools` 로 잰 값).
- 애드센스·애널리틱스를 켤 때는 "본문만 바꿔 끼우기"와 함께 광고·방문 집계가 제대로 되는지 다시 확인한다. 안 맞으면 `smooth_nav: false`.

## 글 작성 원칙
- 정확성 최우선: 근거 법령·공식 기준 명시, 연도 기준 표시. 확실하지 않은 수치는 쓰지 않는다.
- 실제 사람·회사 이름을 쓰지 않는다. 예시 은행·카드사는 "A은행", "B은행", "A카드사"처럼 적는다(국민연금 같은 공공기관 이름은 괜찮다).
- 쉬운 말, 표·예시 활용, 독창적인 내용 (애드센스 승인 조건).
- 본문에 `{{` `}}` `{%` 를 그대로 쓰지 않는다 (Liquid 오류).

## 뉴스 글 쓰는 방식 (2026-12-11 부터, 사용자 요청)
- **자동 글쓰기는 껐다** (글 하나에 약 $7.3 = 1만 원이 들어서 사용자가 크게 화냄). Actions 에서 "매일 뉴스 글 쓰기"는 disabled. 다시 켜지 않는다.
- 이제는 사용자가 대화창에 집필 내용·문서를 넣으면, 클로드(이 대화)가 그 내용으로 뉴스 글 1개를 써서 `_posts/` 에 커밋·푸시한다. API 비용 없음.
  - 카테고리: economy(경제)·finance(재테크)·work(직장생활)·policy(정책·제도) 중 내용에 맞는 것. 사용자가 정하면 그대로.
  - 양식: 기존 뉴스 글과 같게 — front matter `title`, `description`, `categories: ["news","<카테고리>"]`, `date`(지금 한국 시간), `thumb_text`(짧은 말).
    본문 맨 위 `*기준 시점: YYYY년 M월 D일*`, 해요체, 짧은 문장, `##` 소제목, 표, 원화 예시 계산, "직장인이 확인할 일" 체크리스트, 끝에 "참고한 자료".
    본보기: `.github/scripts/news_example.md`.
  - 사용자가 준 자료에 없는 숫자·사실은 지어내지 않는다. 필요하면 공식 자료로 확인하고, 확인 못 한 것은 빼거나 사용자에게 묻는다.
  - 푸시 후 배포 확인하고 글 주소를 알려 준다.

## (예전) 뉴스 자동 글 — 지금은 꺼져 있음
- `.github/workflows/daily-news.yml` 이 한국 시간 매일 06:37 에 `.github/scripts/write_news.py` 를 실행 → `_posts/` 에 글 1개를 커밋·푸시.
  카테고리는 날짜에 따라 economy(경제)→finance(재테크)→work(직장생활)→policy(정책·제도) 순서로 돈다.
- 클로드 API(`claude-opus-5-5`) 세 번: ① 주제·초안(웹 검색) ② 사실 확인(웹 열람·검색) ③ 편집(JSON) → 프로그램 점검, 떨어지면 처음부터 한 번 더.
  - 주제 고르기 기준(사용자 요청): 후보 5개를 관심도·영향 범위·시의성·실용성·새로움 1~5점으로 매겨 합계 1등. 후보와 점수는 Actions 기록에 남는다.
  - 자료 기준(사용자 요청): 1순위 정부·공공기관 원문, 2순위 연구기관 보고서·논문, 3순위 주요 언론. 블로그·카페·커뮤니티·유튜브·위키는 검색에서도 막는다(`BLOCKED_DOMAINS`).
    핵심 사실은 1순위 원문으로, 원문 없는 사실은 2·3순위 2곳 이상으로 확인. ② 가 숫자·날짜·이름을 원문을 열어 하나씩 판정(확인/수정/확인 불가) → ③ 이 그대로 고치거나 뺀다.
  - 프로그램 점검에 출처 조건: 막은 곳이 없어야 하고, 1·2순위 주소(`TRUSTED_SUFFIXES`·`TRUSTED_HOSTS`)가 1개 이상.
  - 비용(실측): 첫 글(초안+편집) $1.9, 사실 확인까지 넣은 두 번째 글 $7.3(초안 $3.8, 사실 확인 $3.1 — 검색 결과를 읽을 때마다 앞 내용을 다시 읽어서).
    그래서 검색 단계에 캐시(`cache_control` 자동)를 켰다. 캐시를 안 받아 주면 캐시 없이 다시 요청. Actions 기록 끝 "전체 사용량"에 실제 값이 찍힌다.
  글 끝에 "참고한 자료"가 붙는다. AI 작성 안내 문구는 사용자 요청으로 뺐다(2026-12). front matter 에 `auto_news: true`.
- 글 수준 기준: 사용자가 "이 정도 분량·퀄리티 유지"라고 정한 첫 글(기준금리 글)을 `.github/scripts/news_example.md` 에 본보기로 두고,
  두 번의 요청 모두에 넣는다. 본문 3,000~4,500자, 소제목 4~5개, 표 2개 이상, 원화 예시 계산 2개 이상, 체크리스트 5개 이상, 출처 4곳 이상.
  프로그램 점검: 본문 2,800자 이상, 소제목 3개 이상, 표 1개 이상, 출처 3개 이상.
- API 키는 깃허브 저장소 Secrets 의 `ANTHROPIC_API_KEY` (사용자가 넣음). 끄기: Actions > 매일 뉴스 글 쓰기 > Disable workflow.
- `.github/` 는 점(.)으로 시작해 Jekyll 이 사이트에 넣지 않는다.

## 도구 메뉴 (2026-12-11, 사용자 요청)
- 처음 만든 흔한 도구 19개(AI 도구 포함)는 사용자가 "너무 뻔하다"며 모두 지웠다. 대신 시중에서 돈 받고 파는 직장인 프로그램의 기능을
  조사해 그대로 만든다. 추천 5개 중 사용자가 고른 3개: 견적서·거래명세서, 근로계약서, PDF 서명·도장 찍기(+ PDF 합치기).
  안 고른 후보(연차 계산·관리, 지출결의서·영수증 정리)는 사용자가 요청할 때만 만든다.
- 메뉴 `tools`, 카테고리 docs(서류 만들기)·pdf(PDF 도구).
  | 도구 id | 주소 | 글 |
  |---|---|---|
  | quote | /tools/docs/quote-invoice/ | `_posts/2026-12-11-quote-invoice.md` (09:59) |
  | contract | /tools/docs/labor-contract/ | `_posts/2026-12-11-labor-contract.md` (09:58) |
  | sign | /tools/pdf/pdf-sign/ | `_posts/2026-12-11-pdf-sign.md` (09:57) |
- 도구 하나 = 글 하나 + 화면 + 움직임:
  - `_posts/2026-12-11-<글이름>.md` — front matter 에 `tool: <id>`. 본문은 사용법·양식·기능·기준·FAQ·참고한 자료.
    날짜는 09:59 부터 1분씩 앞당김 → 목록 순서. 도구 글은 날짜·수정일을 안 보이고(관리자만), 홈 "최신 글"에서 빠진다.
  - `_includes/tools/<id>.html` — 화면 모양(HTML). 글꼴이 미리 준비되도록 화면은 HTML 로 적는다.
  - `assets/tools/<id>.js` — `OGT.def('<id>', function (el, T) { ... return 정리함수; })`. 파일 맨 위 주석에 저장 위치·계산 규칙을 적어 두었다.
    공통 도움 함수는 `assets/tools/core.js` (전역 `OGT`: 메시지·단추·저장·PDF 열기·그림 읽기·파일 목록 등). 한글 PDF 만들기는 `paper.js`(mm 단위).
  - `_includes/tool.html` 이 섹션을 만들고 core.js 를 부른다. 페이지 바꿔 끼우기(site.js) 뒤에도 다시 붙는다.
- **나중에 나오는 글자**(알림·점검 결과)는 화면 HTML 맨 끝 `.tool-glyphs` 에 미리 적어 둔다(글자가 늦게 바뀌어 보이지 않게).
  JS 의 문구를 고치면 `python3 .github/scripts/tool_glyphs.py quote contract sign` 으로 다시 만든다. 작은따옴표 '…' 문자열만 모으니 문구는 작은따옴표로 적는다.
- 양식에 따라 보이는 칸: `data-show="tpl-<양식> f-<표시> …"` 중 하나라도 맞으면 보인다(견적서·근로계약서). 처음 모양에서 숨길 칸은 HTML 에 `hidden` 을 미리 붙인다.
- 양식 그림 `assets/tools/thumbs/<양식 id>.png`: 예시 내용으로 만든 PDF 첫 쪽(4배로 그려 폭 152px 로 줄이고 48색 PNG).
  PDF 모양을 바꾸면 다시 찍고 화면 HTML 의 `?v=` 를 올린다.
- 파일은 서버로 보내지 않고 브라우저 안에서만 처리. 저장은 이 기기 localStorage `officeGuide.tool.<id>.v1`(회사 정보·도장·보관함)뿐.
- 외부 라이브러리는 `assets/tools/vendor/` 에 직접 둔다(라이선스는 `vendor/licenses/`): pdf-lib + fontkit + 나눔고딕(OFL, 쓴 글자만 넣음),
  pdf.js(.mjs→.js 로 이름 바꿈, cmaps 포함), ExcelJS(견적서 엑셀, 수식 포함), SheetJS(엑셀 품목 불러오기), JSZip(워드 .docx), heic-to(LGPL, 아이폰 사진).
  `lock.js`(PDF 여는 암호, AES-256)는 지금 쓰는 도구가 없다(나중 도구용으로 둠).
- 도구별로 알아 둘 것:
  - 견적서(quote): 양식 15가지(견적서 9·거래명세서 6), 품목 칸 3종(goods 수량×단가 / svc 인원×기간×단가 / build 공사 원가계산서). 세액은 줄마다 계산해 더한다.
  - 근로계약서(contract): 양식 10가지(고용노동부 표준근로계약서 5가지 + 일용직·연봉제·수습·촉탁직·한영 병기) × 모양 2가지(글/표). PDF·워드·인쇄.
    - 법 기준 점검(최저임금·근로시간·쉬는 시간·주휴일·연소자·기간제 2년·수습·고정OT). 상시 5명 미만이면 적용 안 되는 규정은 빼고 본다.
    - **최저임금 표** `MINW`·`MINW_LAST`(contract.js 맨 위): 다음 해 최저임금이 고시되면(보통 8월) 한 줄 더하고, 글의 기준 표·예시 금액도 같이 고친다.
    - PDF 는 서명 칸까지 한 쪽에 들어가도록 줄 간격을 자동으로 줄인다(DEN 1 → 0.93 → 0.87, 먼저 그려 보지 않고 쪽 수만 세는 dry 모드).
    - "서명하러 가기": 만든 PDF 를 sessionStorage `officeGuide.handoff.sign` 에 넣고 서명 도구로 옮긴다. 서명 도구가 열면서 지운다(10분 지난 것은 무시).
  - PDF 서명(sign): 찍은 것의 자리는 "화면에 보이는 쪽"(돌림 적용 뒤) 기준 pt. 저장할 때 쪽 돌림(/Rotate)을 거꾸로 계산해 본 그대로 찍는다.
    찍은 것이 40px 보다 작으면 크기 바꾸는 네모를 바깥에 둔다(`is-small`). 합치기는 PDF 쪽을 그대로 옮기고 사진은 한 장 = 한 쪽(JPG·PNG 는 다시 압축 안 함).
- 화면 배치: 도구 칸은 창 폭이 아니라 칸 폭(`@container`) 기준으로 바뀐다(양식 그림 줄바꿈 720px, 서명 쪽 목록·근로계약서 시간표 640px).
  견적서 품목 표는 quote.js 가 칸 폭을 재서 `.is-table` 을 붙인다.
  창 폭 1280·1000·390 세 가지로 본다. 근로계약서 요일별 시간표는 칸이 640~819px 이면 글자·여백을 줄여 "오전 10:00" 이 잘리지 않게 했다.
- 시험: Playwright 로 실제 파일을 넣고 결과 파일(PDF·엑셀·워드)을 열어 글·쪽 수를 확인했다(엑셀·워드는 LibreOffice 로 다시 계산·변환해 확인).
  한글 내려받기 이름을 보려면 `LANG=C.UTF-8` 로 실행.

## 회계 메뉴 (전자책 「경리회계실무의 정석」을 옮긴 글 80개)
- 전자책은 크몽에서 파일로만 판다(공개로 올린 곳 없음, 사용자 확인 2026-12-14) → 검색엔진 기준 중복 글 걱정은 없다.
- 카테고리 10개: basics·sales·bank·tax-invoice·payroll·vat·closing·accounts(계정과목 사전 45개)·industry·reports.
  글 날짜는 2026-12-10 12:00 부터 1분씩 앞당겨 넣었다 → 목록이 책 순서대로 보인다. 그림은 `assets/uploads/ebook/<글이름>-N.png`(원본 해상도).
- 그림 스타일(사용자가 고름, 2026-12): 설명 그림은 "모노 에디토리얼" — 흰 바탕, 검은 선(위 2px·아래 2px, 안쪽 1px), 명조 제목 + 작은 회색 영문 라벨,
  중요한 말은 노란 밑줄(`#f1e7c4`), 01·02·03 번호 줄, 검은 화살표. 1400px 폭 HTML 을 2배로 찍은 PNG(폭 2800). 이 모양으로 11장을 다시 그렸고, 그림이 없던 글 10개에 새 그림을 1장씩 더했다(2026-12-14: closing-concept·business-types·promissory-notes·import-accounting·accruals-deferrals·bad-debt·depreciation·voucher-concept·accountant-duties·job-titles, 이름은 `<글이름>-1.png`), 2차 10개도 더했다(account-concept·inventory-concept·nonprofit-accounting·nonprofit-budget-items·company-bank-account·pay-slip·year-end-tax-terms·evidence-management·vat-accounts·adjusting-entries), 3차 10개(계정과목 글: suspense-payment-receipt·inventory-losses·discounts-returns·prepaid-tax-withholdings·repairs-supplies·interest-dividend·short-term-loans·short-term-deposits·disposal-gain-loss·travel-entertainment), 4차 10개(accounts-receivable·accounts-payable·advances·cash-ordinary-deposit·checking-account·rental-deposits·sales-purchases-accounts·bonds·goodwill·government-grant), 5차 10개(salaries·employee-benefits·taxes-and-dues·rent-accounts·insurance-vehicle·marketing-expenses·fees-freight-storage·donations·rnd-expense·misc-income-loss), 6차 10개(available-for-sale-securities·bad-debt-accounts·branch-advance·capital-stock·communication-utilities·donated-assets-debt-forgiveness·foreign-exchange·notes-accounts·retirement-accounts·trading-securities)도 더했다., 7차 2개(account-list·training-books)도 더해서 회계 글은 모두 설명 그림이 있다(뉴스 글 제외). 그리는 프로그램은 scratchpad 라 세션이 끝나면 없어진다. 그림에 쓰는 숫자는 글에 있는 숫자만 쓴다.
  홈택스·4대보험 화면, 서식, 재무제표 같은 캡처 사진은 그대로 둔다. 새 설명 그림도 같은 모양으로 그린다.
- 그림을 같은 이름으로 바꿔 올리면 브라우저가 옛 그림을 보여 준다. 글 속 주소 끝에 `?v=2`(다음엔 3…)를 붙여 바꾼다.
- 휴대폰용 그림(사용자 요청, 2026-12): 설명 그림마다 `<글이름>-N-m.png`(620px 폭 세로 배치 HTML 을 2배 → 폭 1240). 글 속에서 한 줄로
  `<picture><source media="(max-width: 640px)" srcset="/assets/uploads/ebook/X-m.png?v=1" width="1240" height="H"><img src="…X.png?v=2" … width height loading="lazy"></picture>`.
  두 그림 다 바꾸면 각각 `?v=` 를 올린다. post·page 레이아웃이 `srcset="/assets/` 에도 baseurl 을 붙이고, 관리자 미리보기(`previewHtml`)도 `source[srcset]` 주소를 고친다.
- 계정 글은 `## 현금 {#cash}` 처럼 제목 뒤에 주소 조각을 달았다. 계정 목록 글이 `/accounting/accounts/<글>/#<id>` 로 연결한다. 바꾸지 않는다.
- 본문 특수 모양 (style.css `.article-body` 와 관리자 미리보기 admin.css `.preview` 에 같은 모양이 있다. 하나를 고치면 둘 다 고친다):
  - 분개표: `<div class="je" markdown="1">` + 빈 줄 + `**Q.** 문제` + 표(계정|차변금액|대변금액|적요, 정렬 `|:--|--:|--:|--:|` = 적요도 오른쪽)
    + 맨 아래 `| **합계** | **차변합** | **대변합** |   |` 줄 + `- 설명` + 빈 줄 + `</div>` (관리자 "분개표" 단추)
    설명은 계정마다 "현금은 자산계정. 자산의 증가는 차변에 기록" 모양(사용자 요청, 2026-12). 차감계정은 "대손충당금은 자산(채권)의 차감계정. 차감계정의 증가는 대변에 기록".
    합계 줄은 CSS 가 표의 마지막 줄로 알아본다(`.je tbody tr:last-child`). 합계 줄 아래에 다른 줄을 넣지 않는다.
    모양은 사용자가 시안 6개 중 고른 "장부 칸막이"(시안 2): 칸 세로선, 제목 가운데, 칸 너비 28/24/24/24%, 적요 작은 회색, 합계 위 진한 선·아래 두 줄 선.
  - 표 상자: `<div class="tbox" markdown="1">` + `<p class="tbox-title">제목</p>` + 표 (관리자 "표 상자" 단추). 머리줄 없는 표는 `tbox nohead`(빈 머리줄은 숨김).
  - 칸이 많은 표(5칸 이상 등)는 `<div class="tbox stack">` + HTML 표, `td` 마다 `data-label="칸 이름"` → 휴대폰(640px 이하)에서 줄마다 카드처럼 세로로 쌓인다(첫 칸이 카드 제목, 빈 칸은 숨김).
  - 홈택스 따라 하기 단계는 `**1단계.** ~합니다.` 문단으로 적는다(사진 사이에 `1.` 목록을 쓰면 번호가 1, 1, 1 로 보인다). 홈택스 사진이 있는 곳 위에는 "화면이 바뀔 수 있어요 + 검색창 안내" `> **참고**:` 한 줄.
  - 세금·법 내용이 있는 글 끝에는 `## 참고한 기준` + `*2026년 12월 기준 법령과 공식 안내로 정리했습니다.*` + 법 조항 목록. 확실한 조항만 적는다.
  - 칸 합치기가 있는 표는 `<div class="tbox">` 안에 HTML 표. 그림 설명 `<p class="cap">`, 질문 줄 `<p class="qline">`, 계정 종류 `<p class="acc-kind">`.
- 예전 기준 숫자는 2026년 기준으로 고쳤다(소득세 8단계, 간이과세 1억 400만원, 전자세금계산서 8천만원, 기업업무추진비 3만원, 식대 20만원,
  업무용승용차 1,500만원, 일용근로자 6%, 외부감사 기준, 4대보험 요율 안내). 법인세 10~25% 는 2026년 개시 사업연도부터 맞는 값이다.

## 앞으로 할 일
1. 사용자가 관리자 화면으로 메뉴·글을 테스트하며 필요한 기능을 하나씩 요청 → 추가
2. 카테고리별 글 채우기 (애드센스 신청 전 양질의 글 충분히)
3. 정식 배포: 도메인 구매·연결(`url`, `baseurl: ""`, CNAME), 관리자 화면에서 검색 노출 켜기, 구글 서치 콘솔·네이버 서치어드바이저 등록
4. 애드센스 신청 → 관리자 화면 "검색·광고 설정"에 게시자 ID 입력 (광고 코드·ads.txt 자동)
5. 도구 더 넣기: 사용자가 고를 때만 (후보: 연차 계산·관리, 지출결의서·영수증 정리). 해마다 근로계약서 최저임금 표 고치기(위 "도구 메뉴").
