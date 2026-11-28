# 스크린샷으로 AE Check JSON 만들기

**어나더에덴 빌더 제작자는 이명진님입니다.** 이 저장소에서는 이명진님의 빌더에 스타일 스크린샷과 AE Check JSON으로 보유 캐릭터를 가져오는 기능을 추가했습니다. [이명진님의 원본 빌더](https://claude.ai/artifact/YXiENF2bzzCn5SULWJpjTC)

**[변환기 열기](https://ggobugithesquirtle.github.io/ae-style-import/)**

게임에서 **메뉴 → 기록 → 스타일** 화면을 찍고 변환기에 올리세요. 여러 장을 함께 선택할 수 있습니다. 판독이 끝나면 **복사**를 눌러 AE Check 설정의 **데이터 저장 & 불러오기**에 붙여넣거나 **파일 저장**으로 JSON을 내려받으세요. 이미지는 기기에서 읽습니다.

JSON에는 판독한 보유 스타일(`inven`)과 완료된 성도각성(`staralign`)이 들어갑니다. 같은 스타일은 한 번만 기록합니다. 초상화를 판독하면 ★5 여부가 불확실한 노멀(NS)도 포함합니다. 미보유 칸과 초상화를 식별하지 못한 칸은 제외합니다. 스크린샷에서 알 수 없는 나머지 네 목록은 비어 있습니다. AE Check의 **Load**는 기존 기록 전체를 교체하므로 사용 중인 계정의 데이터는 먼저 백업하세요.

## 어나더에덴 빌더

[어나더에덴 빌더 열기](https://ggobugithesquirtle.github.io/ae-style-import/builder.html) → **보유 캐릭터**에서 AE Check JSON을 붙여넣거나 스타일 스크린샷을 올리세요. 목록에서 반영할 스타일을 선택할 수 있습니다.

공개 실행본 [builder.html](builder.html)은 원본 빌더에 가져오기 기능을 추가한 단일 HTML입니다. 파일을 내려받아 오프라인으로도 열 수 있습니다. 원본 HTML에서 다시 만들려면 저장소 루트에서 `node scripts/build_builder.mjs "빌더 원본.html"`을 실행하세요. 빌더에 표시된 계산 공식과 장비 데이터 출처는 카페 딩님의 AE 대미지 계산기 v4.016입니다.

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
- `read`는 보이는 각 칸의 행·열(0부터), 보유 판정, 후보 ID, 상태를 돌려줍니다. `fromCells`는 미보유와 미판독을 제외하고, 불확실한 초상화는 직접 확인합니다. 칸의 청록색 성도각성 완료 보석은 해당 스타일의 ★5와 각성을 확인합니다. 금색 테두리로 선택된 한 칸에는 왼쪽 패널의 레벨 상한(50·60·80·90·100)과 별 5개도 대조합니다. 상한 50·60은 ★5 목록에서 제외합니다. 초상화가 확인되면 ★5 여부가 불확실한 노멀도 기본 선택하고 AE Check JSON에 포함합니다. 빌더에서는 ‘★5 노멀 추정’으로 표시하며 반영 전에 해제할 수 있습니다. 레벨 왕관만으로는 ★5를 판정하지 않습니다. 레벨 상한은 빌더 판독 근거이며 AE Check 저장 필드는 아닙니다.
- `fromSave`와 `fromCells`의 반환값은 `{rows, skipped}`입니다. 스크린샷 여러 장의 같은 스타일은 빌더에 한 번만 저장됩니다.

## 판독과 검증

화면의 다섯 열을 찾고, 어둡게 표시된 미보유 칸을 먼저 거릅니다. 나머지 칸에서는 가운데 영역의 색 밝기 순서를 256비트로 요약해, 초상화 508장에서 미리 만든 특징표(약 2.9 MB)와 비교합니다. 한 화면에서 신뢰도가 높은 칸들이 가리키는 위치로 후보를 한 번 더 좁힙니다. 변환기는 특징표를 포함한 `demo-runtime.js`를 사용해 로컬에서도 실행됩니다. 판독기를 수정하면 `python scripts/build_demo.py`로 이 파일을 갱신하세요.

한국어 스타일 화면 30장의 570칸으로 보정하고 정답표와 대조했습니다. 보유 여부는 570칸이 일치했고, 확실 판정 405칸은 모두 해당 스타일과 일치했습니다. 수동 확인 후보 51칸과 보유 중 미판독 32칸이 남았습니다. 같은 스타일이 다른 캡처에 반복되어 칸 수와 고유 스타일 수는 다릅니다. 다른 해상도와 새 캐릭터에서는 결과가 달라질 수 있습니다.

`data/styles.json`에는 AE Check ID, 스타일, 빌더 키와 공통 초상화 여부가 들어 있습니다. 새 스타일을 추가할 때 이 표를 갱신하고, 해당 PNG를 가진 환경에서 `python scripts/build_bank.py <그림 폴더>`로 특징표를 다시 만들 수 있습니다. 입력 파일명은 `char0001.png` 형식이고 생성기에만 NumPy와 OpenCV가 필요합니다.

## 출처와 이용

캐릭터 ID·스타일 구분은 [AE Check](https://aecheck.com/)를 따릅니다. 그리드 검출과 예시 이미지는 [앞서 공개한 판독 코드와 시험 자료](https://github.com/BeaverHouse/aecheck-front/issues/79#issuecomment-7137524663)에서 가져왔습니다. 예시 화면의 왼쪽 패널은 가렸습니다.

이 저장소에서 추가한 가져오기 코드에는 [MIT 라이선스](LICENSE)를 적용합니다. 빌더 원작은 이명진님, 계산 공식과 장비 데이터는 딩님의 자료입니다. 게임 이미지와 캐릭터의 권리는 각 권리자에게 있습니다.
