# BR LAB · Cloudflare Worker AI 프록시 템플릿

대시보드(⚙️ AI 두뇌 → ② Cloudflare Worker 프록시 URL) 뒤에 세울 수 있는 최소 프록시입니다.
브라우저에는 URL만 저장되고, **API 키는 Worker Secret에만** 보관됩니다.

## 1. 준비물
- Cloudflare 계정(무료 플랜으로 충분)
- Node.js 18+ (wrangler 실행용)
- Gemini 또는 OpenAI API 키 (본인이 발급한 것)

## 2. 배포

```bash
# 이 폴더에서
npx wrangler login
npx wrangler init br-lab-proxy --yes   # 처음 한 번 (또는 기존 프로젝트 사용)

# worker.js 를 프로젝트의 src/index.js 로 복사한 뒤
npx wrangler secret put GEMINI_API_KEY     # Gemini를 쓸 때
# 또는
npx wrangler secret put OPENAI_API_KEY     # OpenAI를 쓸 때

# 대시보드 도메인만 허용 (권장)
# wrangler.toml
#   [vars]
#   ALLOWED_ORIGIN = "https://<사용자>.github.io"

npx wrangler deploy
```

배포 후 출력되는 `https://<이름>.<계정>.workers.dev` 주소를
BR LAB → ⚙️ AI 두뇌 → ② Cloudflare Worker 프록시 URL 에 붙여 넣고 **저장**하세요.

## 3. 동작 방식

| 항목 | 값 |
| --- | --- |
| 요청 | `POST /` `{ "messages": [{"role":"user","content":"..."}], "system": "..." }` |
| 응답 | `{ "reply": "[하티비잡스] ..." }` |
| 공급자 선택 | `GEMINI_API_KEY`가 있으면 Gemini, 없으면 OpenAI |
| 모델 | 기본 `gemini-2.0-flash` / `gpt-4o-mini` (요청의 `model`로 변경 가능) |
| CORS | `ALLOWED_ORIGIN` 환경변수. 기본 `*` (배포 후 좁히세요) |

## 4. 보안 체크리스트
- [ ] 저장소에 키를 커밋하지 않았다 (`wrangler secret`만 사용)
- [ ] `ALLOWED_ORIGIN`을 내 Pages 도메인으로 제한
- [ ] 로그에 대화 내용을 남기지 않는다 (이 템플릿은 남기지 않음)
- [ ] 필요하면 Cloudflare 대시보드에서 요청 수 제한(Rate limiting) 규칙 추가
- [ ] 키가 노출되면 즉시 폐기 후 재발급

> ⚠️ 브라우저에서 직접 Gemini/OpenAI를 호출하는 ③④ 모드도 지원하지만, 키가 그 브라우저의
> localStorage에 남습니다. 공용 PC라면 프록시 모드를 권장합니다.
