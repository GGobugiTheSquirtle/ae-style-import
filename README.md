# 어나더에덴 보유 스타일 가져오기

[GitHub Pages에서 시험하기](https://ggobugithesquirtle.github.io/ae-style-import/)

게임의 **메뉴 → 기록 → 스타일** 스크린샷이나 AE Check 저장 JSON에서 빌더의 보유 캐릭터 목록을 만듭니다. **예시로 판독**을 누르면 준비된 게임 화면 한 장으로 시험할 수 있습니다. 스크린샷과 계정 JSON은 브라우저에서 읽습니다.

## 기존 빌더에 붙이기

1. 데모 하단 **내 빌더에 적용 → 빌더 HTML 선택**에서 원본 파일을 고릅니다.
2. 내려받은 `_스타일연동.html`을 열고, **보유 캐릭터 → AE Check JSON · 스타일 스크린샷 가져오기**를 펼칩니다.
3. 결과에서 스타일을 확인하고 **선택한 스타일 반영**을 누릅니다. 내려받은 HTML은 오프라인에서도 동작합니다.

이 방법은 2026-11-28 확인한 ‘보유 캐릭터’ 창과 `ae-own` 저장 구조를 갖춘 단일 HTML용입니다. 새 파일에서는 브라우저의 기존 로컬 저장값이 보이지 않을 수 있습니다. 같은 파일 안에서 가져올 때는 기존 캐릭터의 천명, 수동 스탯, 보드 설정을 유지합니다. 같은 인물의 다른 스타일에는 그 인물의 천명을 이어 쓰고, 처음 보는 캐릭터는 0으로 시작합니다.

## 원작자용 모듈

`lib/`와 `data/`를 같은 상위 폴더에 복사하면 됩니다. ES 모듈과 Web Worker를 사용하며, 정적 웹서버나 GitHub Pages에서 별도 빌드 없이 실행됩니다. 단일 HTML로 합치는 예시는 [빌더 어댑터](builder/install.js)에 있습니다.

```js
import {loadStyles, fromSave, createReader, fromCells, mergeOwned} from './lib/import.js';

const styles = await loadStyles();
const reader = createReader();

// JSON 입력
const jsonPreview = fromSave(JSON.parse(pastedText), styles);

// 스크린샷 입력. 여러 장이면 같은 판독기에 한 장씩 전달합니다.
const photoPreview = fromCells(await reader.read(imageFile), styles);

// preview.rows의 checked를 화면에서 수정한 뒤, 선택한 결과를 반영합니다.
// 아래 세 이름은 기존 빌더에 있는 보유 목록, 동일 캐릭터의 스타일 조회 함수, 캐릭터 표입니다.
const next = mergeOwned(OWN, photoPreview.rows, {
  siblingsOf: ownSibs,
  canAwaken: key => Boolean(CH_BY.get(key)?.sa),
});
localStorage.setItem('ae-own', JSON.stringify(next));
OWN = next;
ownRender();
charSync();
reader.close();
```

- `fromSave`는 `inven`의 ID를 빌더 스타일 키로 바꾸고 `staralign`의 3점만 각성 완료로 읽습니다. ★4 별도 항목을 ★5 노멀로 올리지 않습니다. 수록된 빌더 스타일은 323개입니다.
- `read`는 보이는 각 칸의 행·열(0부터), 보유 판정, 후보 ID, 상태를 돌려줍니다. `fromCells`는 미보유와 미판독을 제외하고, 불확실한 초상화나 ★4와 그림을 공유하는 노멀 스타일은 체크를 비워 둡니다. 천명·각성·현현은 사진에서 읽지 않습니다.
- `fromSave`와 `fromCells`의 반환값은 `{rows, skipped}`입니다. 스크린샷 여러 장의 같은 스타일은 빌더에 한 번만 저장됩니다. 데모의 JSON 저장은 **선택한 스타일을 빌더로 옮기는 용도**입니다. AE Check의 전체 백업에는 현현·증표 등 다른 항목도 들어갑니다.

## 판독과 검증

화면의 다섯 열을 찾고, 어둡게 표시된 미보유 칸을 먼저 거릅니다. 나머지 칸에서는 가운데 영역의 색 밝기 순서를 256비트로 요약해, 초상화 508장에서 미리 만든 특징표(약 2.9 MB)와 비교합니다. 한 화면에서 신뢰도가 높은 칸들이 가리키는 위치로 후보를 한 번 더 좁힙니다. 특징표는 첫 판독 때 받습니다.

한국어 스타일 화면 30장의 570칸으로 보정하고 정답표와 대조했습니다. 보유 여부는 570칸이 일치했고, 확실 판정 405칸은 모두 해당 스타일과 일치했습니다. 수동 확인 후보 51칸과 보유 중 미판독 32칸이 남았습니다. 같은 스타일이 다른 캡처에 반복되어 칸 수와 고유 스타일 수는 다릅니다. 다른 해상도와 새 캐릭터에서는 결과가 달라질 수 있습니다.

`data/styles.json`에는 AE Check ID, 스타일, 빌더 키와 공통 초상화 여부가 들어 있습니다. 새 스타일을 추가할 때 이 표를 갱신하고, 해당 PNG를 가진 환경에서 `python scripts/build_bank.py <그림 폴더>`로 특징표를 다시 만들 수 있습니다. 입력 파일명은 `char0001.png` 형식이고 생성기에만 NumPy와 OpenCV가 필요합니다.

## 출처와 이용

캐릭터 ID·스타일 구분은 [AE Check](https://aecheck.com/)를 따릅니다. 그리드 검출과 예시 이미지는 [앞서 공개한 판독 코드와 시험 자료](https://github.com/BeaverHouse/aecheck-front/issues/79#issuecomment-7137524663)에서 가져왔습니다. 예시 화면의 왼쪽 패널은 가렸습니다.

이 저장소의 연동 코드에는 [MIT 라이선스](LICENSE)를 적용합니다. 게임 이미지와 캐릭터의 권리는 각 권리자에게 있습니다.
