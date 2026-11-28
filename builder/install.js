// Assemble a standalone local copy. The input HTML is read as plain text.
async function read(path, binary=false) {
  const res=await fetch(new URL(path,import.meta.url));
  if(!res.ok) throw Error('연동 자료를 불러오지 못했습니다.');
  return binary?res.arrayBuffer():res.text();
}
function base64(buffer) {
  const arr=new Uint8Array(buffer), chunks=[];
  for(let i=0;i<arr.length;i+=0x6000) chunks.push(btoa(String.fromCharCode(...arr.subarray(i,i+0x6000))));
  return chunks.join('');
}
function insert(html,anchor,prefix) {
  const at=html.indexOf(anchor);
  if(at<0 || html.indexOf(anchor,at+1)!==-1) throw Error('이 빌더 버전의 보유 캐릭터 창을 찾지 못했습니다. README의 모듈 연동 방법을 확인하세요.');
  return html.slice(0,at)+prefix+'\n'+html.slice(at);
}
export async function patchBuilder(html) {
  const [grid,match,meta,bits,styles,panel,logic,css]=await Promise.all([
    read('../lib/grid.js'),read('../lib/match.js'),read('../data/fingerprints.json'),
    read('../data/fingerprints.bin',true),read('../data/styles.json'),read('panel.html'),read('panel.js'),read('panel.css')
  ]);
  const worker=grid.replace(/^export \{[^\n]+\};?$/gm,'')+
    match.replace(/^import [^\n]+$/gm,'').replace(/^export /gm,'')+
    '\nconst bank=prepareBank('+meta+',Uint8Array.from(atob("'+base64(bits)+'"),c=>c.charCodeAt(0)).buffer,'+styles+');'+
    `\nonmessage=async ({data:files})=>{
      for(let i=0;i<files.length;i++){
        postMessage({type:'start',i});
        try {
          const cells=await readGrid(files[i],bank);
          for(const cell of cells) if(cell.owned) cell.id='char'+String(cell.id).padStart(4,'0');
          postMessage({type:'screen',i,cells});
        } catch { postMessage({type:'fail',i}); }
      }
      postMessage({type:'done'});
    };`;
  const tag='<script type="text/plain" id="portraitWorker">';
  if(html.includes(tag)&&html.includes('id="aeImport"')) {
    const start=html.indexOf(tag)+tag.length, end=html.indexOf('</script>',start);
    if(end<0) throw Error('판독기 영역이 손상되어 있습니다.');
    return html.slice(0,start)+worker+html.slice(end);
  }
  let out=insert(html,'  <div class="own-count" data-owncount=',panel);
  out=insert(out,'.modal-card.own-card {',css);
  out=insert(out,"$('ownOpen').addEventListener('click', () => ownOpen());",logic.replace('__CATALOG__',()=>styles));
  return insert(out,'<div id="ownModal"',tag+worker+'</script>');
}
