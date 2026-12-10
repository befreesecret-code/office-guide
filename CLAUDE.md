# 직장인 생활백서 (office-guide)

직장인을 위한 실무 정보(회계, 엑셀, 급여·노무, 문서작성, 뉴스, 계산기) 사이트.
목표: 콘텐츠를 채운 뒤 정식 배포 → 구글 애드센스 승인 → 광고 수익.

## 사용자에 대해
- 웹·코딩·PC 지식이 전혀 없는 분. 항상 한국어로, 초등학생에게 설명하듯 단계를 잘게 쪼개서 설명.
- 사용자가 할 일(깃허브 화면 클릭 등)은 번호 순서대로, 버튼 이름까지 정확하게.
- **한 번에 한 단계만** 보여 준다. 긴 목록·표로 쭉 나열하지 않는다. 사용자가 "했어"라고 하면 다음 단계.
- 설명도 짧게 (2~3줄). 비유 하나면 충분.
- 기능은 사용자가 하나씩 테스트하며 추가한다. 요청하지 않은 기능을 먼저 만들지 않는다.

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
- `_config.yml` — 주소(url, baseurl), `admin`(owner/repo/branch), `permalink: /:categories/:title/`, `future: true`
- `_data/settings.json` — 사이트 이름·소개·문의 이메일·noindex·검색엔진 인증·GA·애드센스. **관리자 화면이 고친다.**
- `_data/menu.json` — 위쪽 메인 메뉴 + 각 메뉴의 왼쪽 카테고리 `[{id,name,desc,visible,categories:[{id,name,desc,visible}]}]`. **관리자 화면이 고친다.**
- 메뉴·카테고리마다 주소용 빈 파일: `<main>/index.html`, `<main>/<cat>/index.html` (layout: section, main, category).
  관리자 화면이 메뉴 저장 때 자동으로 만들고 지운다. 손으로 메뉴를 바꾸면 이 파일도 같이 맞춘다.
- `_posts/YYYY-MM-DD-영문이름.md` — 글. front matter: title, description, `categories: ["main","cat"]`, date,
  선택: thumb_text, image, featured, published(false=비공개), last_modified_at. 주소는 `/main/cat/영문이름/`.
- `pages/*.md` — 고정 페이지(소개·개인정보처리방침·문의). permalink, footer(바닥글 링크), order, show_contact.
- `_layouts/` default, section(메뉴·카테고리 목록), post, page / `_includes/` header, footer, sidebar, post-list, seo
- `assets/css/style.css` — 사이트 디자인(1번 모노 에디토리얼). 색은 맨 위 `:root`.
- `admin/index.html` + `assets/admin/admin.js`, `admin.css` — 관리자 화면. 브라우저에서 깃허브 API로
  파일을 읽고 저장(Git Data API로 커밋 1개). 토큰은 사용자 브라우저 localStorage(`officeGuide.admin.token`)에만 있다.
  올린 사진은 `assets/uploads/YYYY/MM/`. 미리보기용 marked는 `assets/admin/vendor/`.
- `search/` + `search.json` + `assets/js/site.js` — 사이트 내 검색. `ads.txt` — 애드센스 ID 넣으면 자동 생성.
- 링크는 항상 `{{ '/경로/' | relative_url }}` 사용 (baseurl `/office-guide` 때문에).
  글 본문의 `/assets/…`, `/…` 링크는 post·page 레이아웃이 baseurl을 붙여 준다.

## 글 작성 원칙
- 정확성 최우선: 근거 법령·공식 기준 명시, 연도 기준 표시. 확실하지 않은 수치는 쓰지 않는다.
- 쉬운 말, 표·예시 활용, 독창적인 내용 (애드센스 승인 조건).
- 본문에 `{{` `}}` `{%` 를 그대로 쓰지 않는다 (Liquid 오류).

## 앞으로 할 일
1. 사용자가 관리자 화면으로 메뉴·글을 테스트하며 필요한 기능을 하나씩 요청 → 추가
2. 카테고리별 글 채우기 (애드센스 신청 전 양질의 글 충분히)
3. 정식 배포: 도메인 구매·연결(`url`, `baseurl: ""`, CNAME), 관리자 화면에서 검색 노출 켜기, 구글 서치 콘솔·네이버 서치어드바이저 등록
4. 애드센스 신청 → 관리자 화면 "검색·광고 설정"에 게시자 ID 입력 (광고 코드·ads.txt 자동)
