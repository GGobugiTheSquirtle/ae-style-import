const get = id => document.getElementById(id);
const reader = window.AE.createLocalReader();
const output = get('json');
const statusLine = get('status');
const lowerIds = new Map(Object.entries(AE.styles)
  .filter(([, style]) => style.style === '☆4')
  .map(([id, style]) => [style.group, Number(id)]));
let generation = 0;

function collect(cells, owned, awakened) {
  let unresolved = 0;
  for (const cell of cells) {
    if (!cell.owned) continue;
    const style = AE.styles[cell.id];
    if (!style || cell.status !== 'ok') { unresolved++; continue; }
    const lower = lowerIds.get(cell.id);
    if (cell.cap && cell.cap < 80) {
      if (cell.cap === 60 && lower !== undefined) owned.add(lower);
      else unresolved++;
      continue;
    }
    if (style.shared && !cell.awakened && !cell.fiveStars && !cell.cap) {
      unresolved++;
      continue;
    }
    owned.add(cell.id);
    if (lower !== undefined) owned.add(lower);
    if (cell.awakened) awakened.add(30000 + cell.id);
  }
  return unresolved;
}

async function convert(files) {
  if (!files.length) return;
  const job = ++generation;
  reader.close();
  output.value = '';
  get('copy').disabled = get('save').disabled = true;
  get('usage').hidden = true;
  const owned = new Set(), awakened = new Set();
  let unresolved = 0, failed = 0, lastError = '';
  try {
    for (const [index, file] of files.entries()) {
      statusLine.textContent = (index + 1) + '/' + files.length + '장 판독 중 · ' + file.name;
      try {
        const cells = await reader.read(file);
        if (job !== generation) return;
        unresolved += collect(cells, owned, awakened);
      } catch (error) {
        if (job !== generation) return;
        failed++;
        lastError = error.message;
      }
    }
    const notes = [];
    if (unresolved) notes.push('확인 필요 ' + unresolved + '칸 제외');
    if (failed) notes.push('읽기 실패 ' + failed + '장');
    if (!owned.size) {
      statusLine.textContent = [failed === files.length ? lastError : '확실하게 판독한 보유 스타일이 없습니다.', ...notes].join(' · ');
      return;
    }
    const sorted = set => [...set].sort((a, b) => a - b);
    const save = {inven: sorted(owned), grasta: [], manifest: [], staralign: sorted(awakened), buddy: [], weaponTempering: []};
    output.value = '{\n' + Object.entries(save).map(([key, ids]) => '  "' + key + '": ' + JSON.stringify(ids)).join(',\n') + '\n}';
    statusLine.textContent = ['보유 ' + owned.size + '개 · 성도각성 ' + awakened.size + '개', ...notes].join(' · ');
    get('copy').disabled = get('save').disabled = false;
    get('usage').hidden = false;
  } finally {
    if (job === generation) reader.close();
  }
}

get('photos').onchange = event => {
  const files = Array.from(event.target.files);
  event.target.value = '';
  convert(files);
};
const converter = get('converter');
converter.ondragover = event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); };
converter.ondrop = event => { event.preventDefault(); convert(Array.from(event.dataTransfer.files)); };
document.onpaste = event => {
  const files = Array.from(event.clipboardData?.files || []).filter(file => file.type.startsWith('image/'));
  if (files.length) { event.preventDefault(); convert(files); }
};
get('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(output.value);
  } catch {
    output.focus();
    output.select();
    if (!document.execCommand('copy')) {
      statusLine.textContent = 'JSON을 선택했습니다. 기기의 복사 기능을 사용하세요.';
      return;
    }
  }
  statusLine.textContent = 'JSON을 복사했습니다.';
};
get('save').onclick = () => {
  const url = URL.createObjectURL(new Blob([output.value], {type:'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'AE-Check.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
if (location.protocol === 'file:' && !get('builderLink').hasAttribute('href')) {
  const connection = document.createElement('script');
  connection.src = './local-connection.js';
  connection.onload = () => {
    if (window.AE_LOCAL_BUILDER) {
      get('builderLink').href = window.AE_LOCAL_BUILDER;
      get('builderLink').hidden = false;
    }
  };
  document.head.append(connection);
}
