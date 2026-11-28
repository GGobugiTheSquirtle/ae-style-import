const el=id=>document.getElementById(id);
const {styles:catalog, db, fromSave, fromCells, mergeOwned, createLocalReader, createStatReader, sampleFile}=window.AE;
const reader=createLocalReader();
const byKey=new Map(db.c.map(c=>[c.k,c]));
const idsByKey=new Map(Object.entries(catalog).filter(([,c])=>c.key).map(([id,c])=>[c.key,Number(id)]));
const title=c=>c.n+' · '+c.s;
const store='ae-style-import.roster.v1';
let owned={};
try {
  const saved=JSON.parse(localStorage.getItem(store)||'{}');
  for(const [key,value] of Object.entries(saved)) {
    if(byKey.has(key)&&value&&typeof value==='object') owned[key]=value;
  }
} catch {}
let fullPath='';
function roster(selected=el('pick').value) {
  const list=db.c.filter(c=>owned[c.k]);
  const count=new Set(list.map(c=>c.n)).size;
  el('count').textContent=list.length ? '보유 '+count+'명 · '+list.length+'개 스타일 / DB '+db.c.length+'개 스타일' : '선택한 스타일을 반영하면 여기에 표시됩니다. 빌더 DB '+db.c.length+'개 스타일';
  el('character').hidden=!list.length;
  el('pick').replaceChildren(...list.map(c=>new Option(title(c),c.k)));
  if(owned[selected]) el('pick').value=selected;
  showCharacter();
}
function showCharacter() {
  const c=byKey.get(el('pick').value);
  if(c && owned[c.k]) {
    const stats=createStatReader(db,byKey,owned), result=stats.ownStats(c.k);
    el('charTitle').textContent=title(c);
    el('charInfo').textContent=c.en+' · 천명 '+owned[c.k].f+(owned[c.k].sa?' · 성도각성':'')+' · 장비 제외';
    const cells=stats.labels.map((label,i)=>{
      const group=document.createElement('div'),term=document.createElement('dt'),value=document.createElement('dd');
      term.textContent=label;value.textContent=result.v[i];group.append(term,value);return group;
    });
    el('stats').replaceChildren(...cells);
    el('boardNote').textContent=[...result.boards.map(b=>'타 스타일 보드 · '+title(byKey.get(b.from))),...result.notes].join(' / ');
  }
  if(fullPath) {
    const keys=Object.keys(owned);
    const save={inven:keys.map(k=>idsByKey.get(k)),staralign:keys.filter(k=>owned[k].sa).map(k=>30000+idsByKey.get(k)),pick:c?.k||''};
    el('fullBuilder').href=fullPath+'#roster='+encodeURIComponent(JSON.stringify(save));
    el('fullBuilder').hidden=false;
  }
}
el('pick').onchange=showCharacter;
if(location.protocol==='file:') {
  const local=document.createElement('script');
  local.src='./local-connection.js';
  local.onload=()=>{fullPath=window.AE_LOCAL_BUILDER||'';showCharacter();};
  document.head.append(local);
}
roster();
let generation=0, choices=new Map();
function reset() {
  ++generation; reader.close(); choices=new Map();
  el('photoStatus').textContent=''; el('rows').replaceChildren(); el('apply').hidden=true; el('save').hidden=true; el('stop').hidden=true;
  return generation;
}
function render(entries,message) {
  choices=new Map();
  for(const row of entries) {
    const prev=choices.get(row.id);
    if(prev){prev.checked ||= row.checked;prev.sa ||= row.sa;if(row.checked)prev.reason=row.reason||'';}
    else choices.set(row.id,{...row});
  }
  const fragment=document.createDocumentFragment();
  for(const r of choices.values()){
    const label=document.createElement('label'),box=document.createElement('input'),note=document.createElement('small');
    box.type='checkbox';box.checked=r.checked;
    box.onchange=()=>{r.checked=box.checked;updateButton();};
    const c=byKey.get(r.key);
    const source=catalog[r.id];
    const alias=source.name!==c.n?'AE Check 이름 '+source.name:'';
    note.textContent=[alias,r.place,r.reason].filter(Boolean).join(' · ');
    label.append(box,document.createTextNode(title(c)+(r.sa?' · 성도각성':'')),note);fragment.append(label);
  }
  el('rows').replaceChildren(fragment);el('status').textContent=message;updateButton();
}
function updateButton(){
  const n=[...choices.values()].filter(r=>r.checked).length;
  el('apply').hidden=choices.size===0;el('apply').disabled=!n;
  el('apply').textContent='선택한 스타일 '+n+'개 반영';
  el('save').hidden=choices.size===0;el('save').disabled=n===0;
  el('save').textContent='선택한 스타일 '+n+'개 JSON 저장';
}
async function readPhotos(source) {
  const job=reset(), start=performance.now();
  const progress=text=>{el('photoStatus').textContent=text;el('status').textContent=text;};
  el('stop').hidden=false;progress('스크린샷을 준비하고 있습니다…');
  try{
    const files=await source(), styles=catalog, entries=[];
    let dim=0,miss=0;
    for(let i=0;i<files.length;i++){
      if(job!==generation)return;
      progress((i+1)+' / '+files.length+'장 판독 중 · '+files[i].name);
      const cells=await reader.read(files[i]);
      const {rows,skipped}=fromCells(cells,styles);
      entries.push(...rows.map(r=>({...r,place:(files.length>1?(i+1)+'번 사진 · ':'')+(r.row+1)+'행 '+(r.col+1)+'열'})));dim+=cells.filter(c=>!c.owned).length;miss+=skipped.length;
    }
    if(job===generation){el('photoStatus').textContent=files.length+'장 판독 완료 · 아래에서 스타일을 확인하세요.';render(entries,files.length+'장 · '+((performance.now()-start)/1000).toFixed(2)+'초 · 미보유 '+dim+'칸 · 미판독·미수록·★5 미만 '+miss+'칸. 초상화와 ★5 여부를 확인하고 반영하세요.');}
  }catch(e){if(job===generation)progress('판독 실패 · '+e.message);}
  finally{if(job===generation)el('stop').hidden=true;}
}
el('samplePhoto').onclick=()=>readPhotos(()=>[sampleFile()]);
el('photos').onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length)readPhotos(()=>files);};
const photoInput=el('photoInput');
photoInput.addEventListener('dragover',event=>{
  if(event.dataTransfer.types.includes('Files'))event.preventDefault();
});
photoInput.addEventListener('drop',event=>{
  event.preventDefault();
  const files=Array.from(event.dataTransfer.files);
  if(files.length)readPhotos(()=>files);
});
document.addEventListener('paste',event=>{
  const files=Array.from(event.clipboardData?.files||[]).filter(file=>file.type.startsWith('image/'));
  if(files.length){event.preventDefault();readPhotos(()=>files);}
});
el('stop').onclick=()=>{reset();el('photoStatus').textContent=el('status').textContent='판독을 중지했습니다.';};
async function parse(source){
  const job=reset();
  try{const text=await source(),styles=catalog;if(job!==generation)return;
    const {rows,skipped}=fromSave(JSON.parse(text),styles);
    render(rows,'보유 스타일 '+rows.length+'개 · ★4 별도 항목 및 빌더 미수록 '+skipped.length+'개 제외');
  }catch(e){if(job===generation)el('status').textContent=e instanceof SyntaxError?'JSON 형식을 확인해 주세요.':e.message;}
}
el('parse').onclick=()=>parse(()=>el('json').value);
el('json').oninput=()=>{reset();el('status').textContent='JSON 확인을 눌러 주세요.';};
el('exampleSave').onclick=()=>{el('json').value=JSON.stringify({inven:[16,17,18],staralign:[30017]});parse(()=>el('json').value);};
el('jsonFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)parse(()=>f.text());};
function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
el('save').onclick=()=>{
  const rows=[...choices.values()].filter(r=>r.checked);
  download(new Blob([JSON.stringify({inven:rows.map(r=>r.id),staralign:rows.filter(r=>r.sa).map(r=>30000+r.id)},null,2)],{type:'application/json'}),'빌더_보유_스타일.json');
};
el('apply').onclick=()=>{
  const selected=[...choices.values()].filter(r=>r.checked);
  if(!selected.length)return;
  owned=mergeOwned(owned,selected,{
    siblingsOf:key=>db.c.filter(c=>c.n===byKey.get(key).n).map(c=>c.k),
    canAwaken:key=>!!byKey.get(key).sa
  });
  let msg='선택한 '+selected.length+'개 스타일을 보유 목록에 반영했습니다.';
  try {localStorage.setItem(store,JSON.stringify(owned));}
  catch {msg+=' 브라우저 저장이 차단되어 이번 화면에서만 유지됩니다.';}
  el('status').textContent=msg;
  roster(selected[0].key);
  el('roster').scrollIntoView({block:'start'});
  el('pick').focus({preventScroll:true});
};
