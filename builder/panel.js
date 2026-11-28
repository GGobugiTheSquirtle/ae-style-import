// 2026-11-28  보유 캐릭터 창의 AE Check 저장 데이터 및 스타일 기록 가져오기
(() => {
  const catalog = __CATALOG__;
  __SCREENSHOT_CHOICE__
  const panel = document.getElementById('aeImport');
  const get = id => panel.querySelector('#' + id);
  const message = get('aeImportStatus'), review = get('aeReview'), apply = get('aeMerge');
  const paste = get('aeText'), photos = get('aeImages'), jsonFile = get('aeJsonFile');
  const stop = get('aeStop');
  let rows = new Map(), worker = null, generation = 0;

  function clearReview() {
    rows = new Map();
    review.replaceChildren();
    apply.hidden = true;
  }
  function stopWorker() {
    if (worker) worker.terminate();
    worker = null;
    stop.hidden = true;
  }
  function reset() {
    generation++;
    stopWorker();
    clearReview();
  }
  function propose(id, awakened, checked, detail) {
    const entry = catalog[id];
    if (!entry || !entry.key) return;
    const row = rows.get(entry.key);
    if (row) {
      row.checked ||= checked;
      row.awakened ||= awakened;
      if (!row.details.includes(detail)) row.details.push(detail);
    } else rows.set(entry.key, {key: entry.key, awakened, checked, details: [detail]});
  }
  function preview(summary, skipped = []) {
    review.replaceChildren();
    message.textContent = summary;
    if (skipped.length) {
      const details = document.createElement('details'), head = document.createElement('summary');
      head.textContent = '제외 항목 보기';
      details.append(head, document.createTextNode(skipped.join(' · ')));
      review.append(details);
    }
    for (const row of rows.values()) {
      const label = document.createElement('label'), box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = row.checked;
      box.onchange = () => { row.checked = box.checked; updateCount(); };
      const note = document.createElement('small');
      note.textContent = row.details.join(' / ') + (OWN[row.key] ? ' · 이미 보유' : '');
      label.append(box, document.createTextNode(charLabel(CH_BY.get(row.key)) + (row.awakened ? ' · 성도각성' : '')), note);
      review.append(label);
    }
    updateCount();
  }
  function updateCount() {
    const n = [...rows.values()].filter(r => r.checked).length;
    apply.hidden = rows.size === 0;
    apply.disabled = !n;
    apply.textContent = '선택한 스타일 ' + n + '개 반영';
  }
  function readJSON(text) {
    reset();
    try {
      const data = JSON.parse(text.trim());
      const isIdList = a => Array.isArray(a) && a.every(Number.isSafeInteger);
      if (!data || !isIdList(data.inven) || ('staralign' in data && !isIdList(data.staralign)))
        throw Error();
      const stars = new Set((data.staralign || []).filter(v => v >= 30000 && v < 40000).map(v => v - 30000));
      const skipped = [];
      for (const id of new Set(data.inven)) {
        const c = catalog[id];
        if (!c?.key) { skipped.push(c ? c.name : 'ID ' + id); continue; }
        const sa = stars.has(id) && !!CH_BY.get(c.key).sa;
        propose(id, sa, true, stars.has(id) && !sa ? '빌더에 각성 스탯 없음' : 'AE Check');
      }
      preview('보유 스타일 ' + rows.size + '개 · ★4 별도 항목 및 빌더 미수록 ' + skipped.length + '개 제외', skipped);
    } catch {
      message.textContent = 'AE Check 설정에서 복사한 JSON을 넣어 주세요. 보유 목록(inven)은 숫자 배열이어야 합니다.';
    }
  }
  get('aeParse').onclick = () => readJSON(paste.value);
  paste.oninput = () => { reset(); message.textContent = ''; };
  jsonFile.onchange = async () => {
    const file = jsonFile.files[0]; if (!file) return;
    reset(); const job = generation;
    jsonFile.value = '';
    try { const text = await file.text(); if (generation === job) readJSON(text); }
    catch { if (generation === job) message.textContent = 'JSON 파일을 읽지 못했습니다.'; }
  };
  function cancel() {
    reset();
    message.textContent = '스크린샷 판독을 중지했습니다.';
  }
  stop.onclick = cancel;
  new MutationObserver(() => { if (worker && ownModal.hidden) cancel(); }).observe(ownModal, {attributes: true, attributeFilter: ['hidden']});
  panel.ontoggle = () => { if (worker && !panel.open) cancel(); };
  photos.onchange = () => {
    const files = Array.from(photos.files);
    photos.value = '';
    if (!files.length) return;
    reset();
    const job = generation;
    let dim = 0, missing = 0, uncertain = 0;
    const skipped = [];
    message.textContent = '비교할 초상화를 준비하고 있습니다.';
    stop.hidden = false;
    try {
      const url = URL.createObjectURL(new Blob([document.getElementById('portraitWorker').textContent], {type: 'text/javascript'}));
      try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
      worker.onmessage = ({data}) => {
        if (job !== generation) return;
        if (data.type === 'start') { message.textContent = (data.i + 1) + '/' + files.length + '장 판독 중 · ' + files[data.i].name; return; }
        if (data.type === 'screen') {
          for (const cell of data.cells) {
            if (!cell.owned) { dim++; continue; }
            const id = Number(cell.id.slice(4)), c = catalog[id];
            const place = files[data.i].name + ' ' + (cell.row + 1) + '행 ' + (cell.col + 1) + '열';
            if (cell.status === 'none' || !c?.key) { missing++; skipped.push(place + ' (' + (cell.status === 'none' ? '판독 불가' : c?.name || '미수록') + ')'); continue; }
            const choice = screenshotChoice(cell,c);
            if (!choice) { missing++; skipped.push(place+' (Lv 상한 '+cell.cap+')'); continue; }
            if (!choice.checked) uncertain++;
            propose(id,choice.sa && !!CH_BY.get(c.key).sa,choice.checked,place+(choice.reason?' · '+choice.reason:''));
          }
        } else if (data.type === 'fail') {
          skipped.push(files[data.i].name + ' (이미지를 읽지 못했습니다)');
        } else if (data.type === 'done') {
          stopWorker();
          preview('스타일 후보 ' + rows.size + '개 · 직접 확인 ' + uncertain + '칸 · 미보유 ' + dim + '칸 · 미판독·미수록·★5 미만 ' + missing + '칸', skipped);
        }
      };
      worker.onerror = () => { if (job === generation) { reset(); message.textContent = '판독을 마치지 못했습니다. Chrome 또는 Edge에서 다시 열어 주세요.'; } };
      worker.postMessage(files);
    } catch { reset(); message.textContent = '이 브라우저에서 스크린샷 판독을 시작할 수 없습니다.'; }
  };
  apply.onclick = () => {
    const next = {...OWN};
    let added = 0, awakened = 0;
    for (const row of rows.values()) {
      if (!row.checked) continue;
      let o = next[row.key];
      if (!o) {
        const sib = ownSibs(row.key).find(x => next[x]);
        o = { f: sib ? next[sib].f : 0, sa: false, ob: null, ov: null };
        next[row.key] = o; added++;
      }
      if (row.awakened && !o.sa) { next[row.key] = {...o, sa:true}; awakened++; }
    }
    try { localStorage.setItem('ae-own', JSON.stringify(next)); }
    catch { message.textContent = '브라우저에 저장하지 못했습니다. 저장 공간과 권한을 확인해 주세요.'; return; }
    OWN = next;
    ownRender(); charSync(); clearReview();
    message.textContent = '반영했습니다. 새 스타일 ' + added + '개 · 새로 체크한 성도각성 ' + awakened + '개';
  };
})();
