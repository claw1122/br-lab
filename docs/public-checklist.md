# 공개 전환 체크리스트 (Private → Public)

이 문서는 저장소를 공개로 돌리기 **전에** 무엇이 밖에 보이는지 정리한 것입니다.
현재 저장소는 **Private** 이며, 공개 전환은 사용자 결정 사항입니다.

## 1. 공개되면 그대로 보이는 파일 (16개)

| 경로 | 내용 | 비고 |
| --- | --- | --- |
| `index.html` | 대시보드 전체 마크업 | 구조·섹션 이름 노출 |
| `README.md` | 실행·구성·보안 원칙 안내 | 운영 방식 설명 포함 |
| `.gitignore` | 무시 규칙 | 위험 없음 |
| `assets/data.js` | 프로젝트 16건·봇 10종·타임라인 | **가장 먼저 검토할 파일** |
| `assets/app.js` | KPI·필터·자동화 UI | 위험 없음 |
| `assets/cyworld.js` | 미니홈피 카운터·BGM·방명록 | 방명록 시드 3건 포함 |
| `assets/world3d.js` | 3D 미니월드 | 김해 좌표(35.2342, 128.8894) 하드코딩 |
| `assets/bots-voice.js` | 봇·회의·지시함·AI 두뇌 | 시스템 프롬프트에 방/봇 이름 |
| `assets/styles.css` | 디자인 | 위험 없음 |
| `assets/studio-room.svg` | 기본 미니룸 일러스트 | 위험 없음 |
| `assets/vendor/three.module.min.js` | three.js r160 (MIT) | 저작권 고지 유지 |
| `assets/vendor/OrbitControls.js` | OrbitControls (MIT) | 위험 없음 |
| `assets/vendor/README.md` | 번들 출처 | 위험 없음 |
| `worker-template/worker.js` | Cloudflare Worker 프록시 | 키 없음(Secret 사용) |
| `worker-template/README.md` | 프록시 배포 안내 | 위험 없음 |
| `docs/public-checklist.md` | 이 문서 | 노출 항목 목록 자체가 공개됨 |

## 2. 내용 기준 노출 항목

| 항목 | 위치 | 공개 시 보이는 것 | 판단 |
| --- | --- | --- | --- |
| 프로젝트 16건 | `assets/data.js` | 제목·설명·상태·진행률·다음 일정 | 검토 필요 (아래 3번) |
| 브랜드/기관명 | `data.js`, `index.html` | TT BOX, AXroa, 김해 AI 스터디, 동명대학교, 티타임 | 검토 필요 |
| 비공개 고객사 | `data.js` | "비공개 고객사"로만 표기 (실명 없음) | 유지 |
| 멘티 | `data.js`, 방명록 시드 | 이니셜 A·B·C만 | 유지 |
| 운영 루틴 | `data.js`, 봇 카드 | 매일 05:30 브리핑, 07:00 공고, 08:00 쇼츠, 09:00 창고 등 | 검토 필요 |
| 운영 이슈 맥락 | `data.js` | 결제·정산 점검, 배포 실패 3건, CDN 전환 승인 대기 | 검토 필요 |
| 지역 | `world3d.js`, 존 이름 | 김해(날씨 좌표 포함) | 검토 필요 |
| 캐릭터/앱 이름 | 전체 | BR LAB, BRH10, ㅎ 하티비잡스 | 유지 (사용자 지정 표기) |
| 방명록 시드 | `cyworld.js` | "ㅎ 하티비잡스 / 방문자 / 멘티 A" 가상 문구 | 유지 |
| 커밋 기록 | `.git` | 작성자 `claw1122`, 커밋 7개 메시지 | 공개 시 그대로 노출 |
| GitHub Pages URL | 배포 후 | 검색엔진에 인덱싱될 수 있음 | 배포 후 결정 |

> 개인정보(연락처·전화번호·주소·계좌·이메일·계정·실명)는 **현재 0건**입니다.
> 방문 카운터·일촌평·지시함·AI 키는 방문자 각자의 `localStorage`에만 저장되고 서버로 가지 않습니다.

## 3. 공개 전에 정할 것

- [ ] `assets/data.js`의 프로젝트를 그대로 둘지, 데모용으로 바꿀지
- [ ] TT BOX·AXroa·동명대학교 등 브랜드명을 노출해도 되는지
- [ ] 김해라는 지역 표기를 유지할지 (3D 존 이름·날씨 좌표)
- [ ] 운영 루틴 시간(05:30/07:00/08:00/09:00)을 공개해도 되는지
- [ ] "배포 실패 3건", "CDN 전환 승인 대기" 같은 진행 상황 문구 유지 여부
- [ ] GitHub Pages 공개 범위(전체 공개 / 특정 링크만 공유)

## 4. 민감정보 0건 검증 (재현 방법)

```bash
cd br-lab
git grep -nE "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\
0[0-9]{1,2}-[0-9]{3,4}-[0-9]{4}|\+82|\
화순|hwasun|주민등록|\
AIza[0-9A-Za-z_-]{10,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}" -- . ':!assets/vendor'
# → 결과 없음(0건)
```

검증 시점(2026-12-03) 결과:

| 검사 | 결과 |
| --- | --- |
| 이메일 패턴 | 0건 |
| 전화번호·+82 | 0건 |
| 계좌·주민등록 | 0건 |
| 실명·고객사 실명·내부 저장소명 | 0건 |
| API 키 패턴(AIza/sk-/ghp_) | 0건 |
| 외부 CDN `<script src="http…">` 참조 | 0건 |

## 5. GitHub Pages 배포 (저장소 생성 후)

1. Settings → Pages → **Source: Deploy from a branch**
2. Branch: `main` / Folder: `/ (root)` → Save
3. 1~2분 뒤 `https://<계정>.github.io/br-lab/` 접속
4. 라이브에서 콘솔 오류 0건 확인 (DevTools → Console)
5. `assets/` 경로가 상대경로라 별도 base 설정은 필요 없습니다. (`.nojekyll`은 선택)

## 6. 되돌리기 어려운 작업

- 과거 커밋에 민감정보가 남아 있으면 **orphan 브랜치로 이력 초기화 + 강제 푸시**가 필요합니다.
  현재 이력에는 민감정보가 없으므로 해당 없음.
- 저장소를 Public으로 바꾸면 그 시점 이후의 모든 파일·커밋이 검색·복제될 수 있습니다.
  다시 Private으로 돌려도 이미 복제된 내용은 회수되지 않습니다.
