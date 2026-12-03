# 번들 라이브러리 (외부 CDN 미사용)

| 파일 | 버전 | 원본 |
| --- | --- | --- |
| `three.module.min.js` | three.js r160 (0.160.0) | https://unpkg.com/three@0.160.0/build/three.module.min.js |
| `OrbitControls.js` | r160 | https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js |

- three.js는 MIT 라이선스입니다. 번들 파일 상단의 저작권 고지를 제거하지 마세요.
- `OrbitControls.js`는 원본 그대로이며, `import ... from 'three'`는 `index.html`의
  importmap이 `./assets/vendor/three.module.min.js`로 해석합니다.
- 업데이트 시: 같은 경로에 새 버전 파일을 넣고 `index.html`의 importmap은 그대로 두면 됩니다.
  (버전을 바꾸면 README와 이 표도 함께 갱신)
