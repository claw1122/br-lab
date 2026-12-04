# 공개 점검 목록

저장소는 **Public**이고 GitHub Pages(`main` / root)로 배포됩니다.
`main`에 push하면 1~2분 뒤 공개 사이트에 그대로 반영되므로, push 전에 아래를 확인합니다.

## 1. 공개되는 파일 (11개)

| 경로 | 내용 | 비고 |
| --- | --- | --- |
| `index.html` | 3D 미니월드 한 화면 | 위험 없음 |
| `README.md` | 실행·구성·보안 원칙 안내 | 위험 없음 |
| `.gitignore` | 무시 규칙 | 위험 없음 |
| `assets/data.js` | 티티박스 방·라이브창고봇·프로젝트 2건 | **가장 먼저 검토할 파일** |
| `assets/app.js` | 토스트·시계·시즌·배경 눈 | 위험 없음 |
| `assets/world3d.js` | 3D 미니월드 | 김해 좌표(35.2342, 128.8894) 하드코딩 |
| `assets/styles.css` | 디자인 | 위험 없음 |
| `assets/vendor/three.module.min.js` | three.js r160 (MIT) | 저작권 고지 유지 |
| `assets/vendor/OrbitControls.js` | OrbitControls (MIT) | 위험 없음 |
| `assets/vendor/README.md` | 번들 출처 | 위험 없음 |
| `docs/public-checklist.md` | 이 문서 | 노출 항목 목록 자체가 공개됨 |

## 2. 내용 기준 노출 항목

| 항목 | 위치 | 공개 시 보이는 것 |
| --- | --- | --- |
| 프로젝트 2건 | `assets/data.js`, HUD | TT BOX 운영·정산 점검(배포 실패 3건 언급), 라이브창고 소싱 리포트 |
| 브랜드명 | `data.js`, `index.html`, `world3d.js` | TT BOX(티티박스), 라이브창고 |
| 운영 루틴 | `data.js` | 라이브창고봇 매일 09:00, 판매 채널 3곳 |
| 지역 | `world3d.js`, `index.html` | 김해(날씨 좌표 포함) |
| 캐릭터 이름 | `world3d.js` | BR LAB, BRH10 |
| 커밋 기록 | `.git` | 예전 대시보드(9개 방·봇 10종 등) 내용은 이력에 그대로 남아 있음 |

> 개인정보(연락처·전화번호·주소·계좌·이메일·계정·실명)는 0건이어야 합니다. 아래 4번으로 확인합니다.

## 3. 바꿀 때 확인할 것

- [ ] `assets/data.js`의 진행 상황 문구("배포 실패 3건" 등)를 공개해도 되는지
- [ ] 김해라는 지역 표기와 날씨 좌표를 유지할지

## 4. 민감정보 0건 검증 (재현 방법)

```bash
cd br-lab
git grep -nE "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\
0[0-9]{1,2}-[0-9]{3,4}-[0-9]{4}|\+82|\
주민등록|\
AIza[0-9A-Za-z_-]{10,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}" -- . ':!assets/vendor'
# → 결과 없음(0건)
```

## 5. 배포 확인

1. push 뒤 1~2분 기다렸다가 `https://claw1122.github.io/br-lab/` 접속
2. 콘솔 오류 0건 확인 (DevTools → Console)
3. 3D 월드가 뜨고 버튼(CAM·MOOD·자동 회전·산책·전체화면·시즌)과 HUD 클릭이 동작하는지 확인

## 6. 되돌리기 어려운 작업

- 저장소가 Public이므로 push된 파일·커밋은 이미 검색·복제될 수 있습니다.
  파일을 지워도 과거 커밋에는 남아 있고, 이력에서 지우려면 강제 푸시가 필요합니다.
