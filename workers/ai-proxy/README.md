# AI 도구 중계 서버 (Cloudflare Workers)

사이트의 AI 도구 3개(맞춤법 검사 `spell-check`, 문서 요약 `ai-summary`, 문장 다듬기 `ai-rewrite`)가 쓰는 서버.
사이트는 GitHub Pages(파일만 보여 주는 곳)라 API 키를 숨길 수 없어서, 키는 이 서버에만 둔다.

```
브라우저 ──(글)──> 이 서버 (키 보관, 횟수 제한) ──> 클로드 API
```

## 안전장치
- 이 사이트 주소(`ALLOWED_ORIGINS`)에서 온 요청만 받는다.
- 글 길이: 맞춤법 3,000자 · 요약 8,000자 · 다듬기 2,000자.
- 하루 횟수: 한 사람(인터넷 주소) `IP_LIMIT`번, 전체 `DAILY_LIMIT`번. 실패한 요청은 세지 않는다. 한국 날짜 기준.
- 받은 글은 저장하지 않는다. 횟수만 KV 에 48시간 남는다(인터넷 주소는 날짜와 섞어 해시).
- Anthropic Console 의 월 사용 한도(Spend limit)도 함께 걸어 두면 이중으로 안전하다.

## 설정 값 (`wrangler.toml` 의 `[vars]`)
| 이름 | 뜻 |
|:--|:--|
| `MODEL` | 쓸 클로드 모델 |
| `DAILY_LIMIT` | 하루 전체 횟수 |
| `IP_LIMIT` | 한 사람 하루 횟수 |
| `ALLOWED_ORIGINS` | 요청을 받을 사이트 주소(쉼표로 여러 개). 도메인을 바꾸면 여기에 더한다. |

비밀 값 `ANTHROPIC_API_KEY` 는 파일에 적지 않는다. Cloudflare 화면 > Workers > office-guide-ai > Settings > Variables and Secrets 에서 Secret 으로 넣는다.

## 올리기
```bash
npm install
npx wrangler kv namespace create COUNTS   # 나온 id 를 wrangler.toml 에 적는다 (처음 한 번)
npx wrangler deploy
```
올린 뒤 나온 주소(`https://office-guide-ai.<계정>.workers.dev/`)를 사이트 `_config.yml` 의 `tools_ai_endpoint` 에 적는다.

## 시험 (돈 안 듦)
```bash
npm test                 # 가짜 클로드로 22개 확인
npx wrangler deploy --dry-run --outdir dist   # 묶음이 만들어지는지
```
