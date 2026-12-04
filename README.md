# BR LAB — 티티박스 3D 미니월드

BR LAB 3D 미니월드에서 **티티박스(TT BOX) 방** 하나만 남긴 페이지입니다.
정적 파일만으로 동작하며 **외부 CDN을 사용하지 않습니다**. three.js도 저장소에 번들되어 있습니다.

- 진입점: `index.html` (3D 월드 한 화면)
- 3D: `assets/world3d.js` · 페이지 공용(토스트·시계·시즌·배경 눈): `assets/app.js`
- 데이터는 `assets/data.js` 한 곳에서만 관리합니다.

## 실행

```bash
# 저장소 루트에서 (ES 모듈·importmap 때문에 file:// 대신 로컬 서버 권장)
python3 -m http.server 8123
# → http://127.0.0.1:8123
```

## 구성

| 항목 | 내용 |
| --- | --- |
| 방 | 📦 티티박스 방 — 택배 박스 더미 · 컨베이어 벨트 · 정산 스크린 |
| 캐릭터 | BRH10 (산책 모드로 직접 움직임) |
| 봇 | 📦 라이브창고봇(매일 09:00) — 박스 더미와 벨트 둘레를 순찰 |
| HUD | 박스 더미·정산 스크린 → TT BOX 운영·정산 프로젝트 2건, 봇 → 담당 업무·다음 실행·최근 결과 |

## 3D 조작
- 드래그 회전 · 휠/핀치 줌 (OrbitControls)
- 카메라 프리셋(전체뷰/가까이/탑뷰/1인칭), 조명 무드(낮/노을/밤), 자동 회전, 전체화면
- `WASD` 또는 모바일 조이스틱으로 BRH10 산책 (`Space` 점프, `Esc` 해제)
- 김해 실시간 날씨(Open-Meteo → 실패 시 wttr.in)와 현재 시각에 따라 조명·비/눈이 바뀝니다
- 상단 `🎄 시즌` 버튼으로 크리스마스 장식·눈을 켜고 끕니다
- WebGL을 쓸 수 없으면 안내 문구가 표시됩니다

## 개인정보 원칙
- 연락처·전화번호·주소·계좌·이메일·계정·실명 고객을 코드·데이터·주석에 넣지 않습니다.
- 브라우저에 저장하는 값은 시즌 설정(`localStorage`) 하나뿐이며 외부로 전송되지 않습니다.
- 데이터 파일은 `assets/data.js` 뿐입니다. 공개 전 이 파일과 문서를 먼저 점검하세요.

## 번들 라이브러리
| 파일 | 버전 | 출처 |
| --- | --- | --- |
| `assets/vendor/three.module.min.js` | r160 (0.160.0) | npm `three@0.160.0` / build |
| `assets/vendor/OrbitControls.js` | r160 | `three@0.160.0/examples/jsm/controls` |

`index.html`의 importmap이 `three` → `./assets/vendor/three.module.min.js`로 연결합니다.
three.js는 MIT 라이선스이며 원본 저작권 고지는 번들 파일 상단에 유지되어 있습니다.
