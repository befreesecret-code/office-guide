# 직장인 생활백서 (office-guide)

직장인을 위한 생활 정보(급여·세금, 휴가·근태, 퇴직·이직, 업무 꿀팁, 계산기) 사이트.
목표: 콘텐츠를 채운 뒤 정식 배포 → 구글 애드센스 승인 → 광고 수익.

## 사용자에 대해
- 웹·코딩·PC 지식이 전혀 없는 분. 항상 한국어로, 초등학생에게 설명하듯 단계를 잘게 쪼개서 설명.
- 사용자가 할 일(깃허브 화면 클릭 등)은 번호 순서대로, 버튼 이름까지 정확하게.

## 작업 방식 (테스트 → 수정 반복)
- 사용자가 요청한 방식: 고치면 새로고침만으로 바로 확인. 그래서 `main` 브랜치에 바로 커밋·푸시한다.
- GitHub Pages(브랜치 배포: main / root)가 푸시 후 약 1분 안에 자동으로 다시 만든다.
- 테스트 주소: https://befreesecret-code.github.io/office-guide/
- 푸시 전에 반드시 로컬에서 빌드 확인: `jekyll build`  (github-pages 젬 = GitHub과 같은 Jekyll 3.10)
  화면 확인이 필요하면 `_site/`를 띄워 Playwright로 스크린샷.
- CSS는 `?v={{ site.time }}`로 매 빌드마다 캐시가 깨지므로 일반 새로고침으로 반영된다.

## 구조
- Jekyll (GitHub Pages 기본 빌드). 별도 Gemfile 없음.
- `_config.yml` — 사이트 이름, 주소, `noindex` (테스트 중 true, 정식 배포 때 false)
- `_data/categories.yml` — 메뉴. 새 카테고리는 여기 + `<slug>/index.html`(layout: category) 둘 다 추가.
- `_data/calculators.yml` — 홈 화면 계산기 카드. url 비면 "준비 중".
- `_posts/YYYY-MM-DD-영문이름.md` — 글. front matter: title, description, categories(slug 1개), date.
  주소는 `/카테고리/영문이름/`.
- `_layouts/` default, post, category / `_includes/` header, footer, post-list
- `assets/css/style.css` — 디자인 전체. 색은 맨 위 `:root`.
- 링크는 항상 `{{ '/경로/' | relative_url }}` 사용 (baseurl `/office-guide` 때문에).

## 글 작성 원칙
- 정확성 최우선: 근거 법령·공식 기준 명시, 연도 기준 표시. 확실하지 않은 수치는 쓰지 않는다.
- 쉬운 말, 표·예시 활용, 독창적인 내용 (애드센스 승인 조건).
- 본문에 `{{` `}}` `{%` 를 그대로 쓰지 않는다 (Liquid 오류).

## 앞으로 할 일
1. 계산기 4종 (연봉 실수령액, 퇴직금, 연차, 주휴수당)
2. 카테고리별 글 채우기 (애드센스 신청 전 최소 20~30개 양질의 글)
3. 소개 / 개인정보처리방침 / 문의 페이지 (애드센스 필수)
4. 정식 배포: 도메인 구매·연결(`url`, `baseurl: ""`, CNAME), `noindex: false`, 구글 서치 콘솔 등록
5. 애드센스 신청 → 승인 후 광고 코드·ads.txt 추가
