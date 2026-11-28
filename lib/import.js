export async function loadStyles() {
  const res=await fetch(new URL('../data/styles.json',import.meta.url));
  if(!res.ok) throw Error('스타일 목록을 불러오지 못했습니다.');
  return res.json();
}
export function fromSave(save,styles) {
  const intList=value=>Array.isArray(value)&&value.every(Number.isSafeInteger);
  if(!save||!intList(save.inven)||('staralign' in save&&!intList(save.staralign)))
    throw Error('AE Check 저장 JSON의 inven과 staralign에는 숫자 목록이 필요합니다.');
  const stars=new Set((save.staralign||[]).filter(v=>v>=30000&&v<40000).map(v=>v-30000));
  const rows=[],skipped=[];
  for(const id of new Set(save.inven)) {
    const c=styles[id];
    if(c?.key) rows.push({id,key:c.key,sa:stars.has(id),checked:true});
    else skipped.push(id);
  }
  return {rows,skipped};
}
// Applied to the matched style only. A level crown carries no rarity evidence.
function screenshotChoice(cell,c) {
  if(cell.cap && cell.cap<80)return null;
  const confirmed=cell.awakened || cell.fiveStars || cell.cap>=80;
  const reasons=[];
  if(cell.status==='ask')reasons.push(cell.awakened?'초상화 확인 · 각성 직접 확인':'초상화 확인');
  if(c.shared && !confirmed)reasons.push('★5 노멀 추정');
  const evidence=cell.cap ? 'Lv 상한 '+cell.cap : cell.fiveStars ? '별 5개' : '';
  return {checked:cell.status==='ok',sa:!!cell.awakened && cell.status==='ok',reason:[...reasons,evidence].filter(Boolean).join(' · ')};
}
export function fromCells(cells,styles) {
  const rows=[],skipped=[];
  for(const cell of cells) {
    if(!cell.owned) continue;
    const c=styles[cell.id];
    if(!c?.key||cell.status==='none') {skipped.push(cell);continue;}
    const choice=screenshotChoice(cell,c);
    if(!choice){skipped.push(cell);continue;}
    rows.push({id:cell.id,key:c.key,row:cell.row,col:cell.col,...choice});
  }
  return {rows,skipped};
}
// 'roster' uses the builder's ae-own shape. Lookup functions come from the host.
export function mergeOwned(roster,rows,{siblingsOf,canAwaken}) {
  const next={...roster};
  for(const row of rows) {
    if(!row.checked) continue;
    const sibling=siblingsOf(row.key).find(key=>Object.hasOwn(next,key));
    const current=next[row.key]??{f:next[sibling]?.f??0,sa:false,ob:null,ov:null};
    next[row.key]=row.sa&&canAwaken(row.key)?{...current,sa:true}:current;
  }
  return next;
}
// Reuse one reader for sequential images; close it when the view closes.
export function createReader() {
  let pending=null, worker=null;
  function close() {
    worker?.terminate(); worker=null;
    if(pending) pending.reject(Error('판독을 중지했습니다.'));
    pending=null;
  }
  function read(file) {
    if(pending) return Promise.reject(Error('앞 사진의 판독이 끝난 뒤 다시 시도하세요.'));
    if(!worker) {
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{const p=pending;pending=null;if(data.error)p.reject(Error(data.error));else p.resolve(data.cells);};
      worker.onerror=()=>{const p=pending;pending=null;close();p?.reject(Error('판독기를 시작하지 못했습니다.'));};
    }
    return new Promise((resolve,reject)=>{pending={resolve,reject};worker.postMessage(file);});
  }
  return {read,close};
}
