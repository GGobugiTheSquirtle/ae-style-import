import {loadStyles,createReader,fromCells,fromSave} from './lib/import.js';
import {patchBuilder} from './builder/install.js';
const el=id=>document.getElementById(id);
const catalog=loadStyles(), reader=createReader();
let generation=0, choices=new Map();
function reset() {
  ++generation; reader.close(); choices=new Map();
  el('rows').replaceChildren(); el('save').hidden=true; el('stop').hidden=true;
  return generation;
}
function render(entries,message) {
  choices=new Map();
  for(const row of entries) {
    const prev=choices.get(row.id);
    if(prev){prev.checked ||= row.checked;prev.sa ||= row.sa;if(row.checked)prev.reason='';}
    else choices.set(row.id,{...row});
  }
  const fragment=document.createDocumentFragment();
  for(const r of choices.values()){
    const label=document.createElement('label'),box=document.createElement('input'),note=document.createElement('small');
    box.type='checkbox';box.checked=r.checked;
    box.onchange=()=>{r.checked=box.checked;updateButton();};
    note.textContent=r.reason||'';
    label.append(box,document.createTextNode(r.key+(r.sa?' · 성도각성':'')),note);fragment.append(label);
  }
  el('rows').replaceChildren(fragment);el('status').textContent=message;updateButton();
}
function updateButton(){
  const n=[...choices.values()].filter(r=>r.checked).length;
  el('save').hidden=choices.size===0;el('save').disabled=n===0;
  el('save').textContent='선택한 스타일 '+n+'개 JSON 저장';
}
async function readPhotos(source) {
  const job=reset(), start=performance.now();
  el('stop').hidden=false;el('status').textContent='비교 자료를 준비하고 있습니다.';
  try{
    const files=await source(), styles=await catalog, entries=[];
    let dim=0,miss=0;
    for(let i=0;i<files.length;i++){
      if(job!==generation)return;
      el('status').textContent=(i+1)+' / '+files.length+'장 판독 중';
      const cells=await reader.read(files[i]);
      const {rows,skipped}=fromCells(cells,styles);
      entries.push(...rows);dim+=cells.filter(c=>!c.owned).length;miss+=skipped.length;
    }
    if(job===generation)render(entries,files.length+'장 · '+((performance.now()-start)/1000).toFixed(2)+'초 · 미보유 '+dim+'칸 · 미판독 또는 빌더 미수록 '+miss+'칸. 초상화와 ★5 여부를 확인하고 저장하세요.');
  }catch(e){if(job===generation)el('status').textContent=e.message;}
  finally{if(job===generation)el('stop').hidden=true;}
}
el('samplePhoto').onclick=()=>readPhotos(async()=>{const r=await fetch('./examples/style-grid.png');if(!r.ok)throw Error('예시를 읽지 못했습니다.');return [await r.blob()];});
el('photos').onchange=e=>{const files=[...e.target.files];e.target.value='';if(files.length)readPhotos(()=>files);};
el('stop').onclick=()=>{reset();el('status').textContent='판독을 중지했습니다.';};
async function parse(source){
  const job=reset();
  try{const text=await source(),styles=await catalog;if(job!==generation)return;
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
el('builder').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  const input=e.target;input.value='';input.disabled=true;el('installStatus').textContent='연동 파일을 만들고 있습니다.';
  try{
    const html=await patchBuilder(await f.text());
    download(new Blob([html],{type:'text/html;charset=utf-8'}),f.name.replace(/\.html?$/i,'')+'_스타일연동.html');
    el('installStatus').textContent='연동 HTML을 만들었습니다. 다운로드 폴더에서 열어 주세요.';
  }catch(error){el('installStatus').textContent=error.message;}finally{input.disabled=false;}
};
