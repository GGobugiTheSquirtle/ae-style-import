import {findGridCells, highlight, decode} from './grid.js';

function fingerprint(crop, pairs, dx=0, dy=0) {
  const out = new Uint32Array(8);
  function sum(x,y,c) {
    let value=0;
    for(let j=-2;j<=2;j++) for(let i=-2;i<=2;i++)
      value+=crop.data[((35+y+dy+j)*crop.width+30+x+dx+i)*3+c];
    return value;
  }
  pairs.forEach(([x,y,u,v,c], bit)=>{
    if(sum(x,y,c)>sum(u,v,c)) out[bit>>>5] |= 1<<(bit&31);
  });
  return out;
}
function popcount(x) {
  x -= (x>>>1)&0x55555555;
  x = (x&0x33333333)+((x>>>2)&0x33333333);
  return Math.imul((x+(x>>>4))&0x0f0f0f0f,0x01010101)>>>24;
}
export function prepareBank(meta, buffer, styles) {
  const words=new Uint32Array(buffer);
  let offset=0;
  const refs=meta.entries.map(([image,count])=>{
    const start=offset;
    offset+=count*8;
    return {image,group:styles[image].group,start,end:offset};
  });
  if(offset!==words.length) throw Error('초상화 특징표를 다시 받아 주세요.');
  return {words, refs, pairs:meta.pairs};
}
export function matchCrop(crop,bank,anchor=null) {
  if(highlight(crop)<150) return {owned:false,status:'dim'};
  const query=fingerprint(crop,bank.pairs), distances=new Map();
  const shifted=anchor ? [[-1,-1],[1,-1],[-1,1],[1,1]].map(([x,y])=>fingerprint(crop,bank.pairs,x,y)) : [];
  const words=bank.words;
  for(const ref of bank.refs) {
    let best=257, location=0;
    const columns=12; // x=0..44 at four-pixel intervals
    const rows=(ref.end-ref.start)/(8*columns);
    const y0=anchor?Math.max(0,anchor.y-1):0, y1=anchor?Math.min(rows-1,anchor.y+1):rows-1;
    const x0=anchor?Math.max(0,anchor.x-1):0, x1=anchor?Math.min(columns-1,anchor.x+1):columns-1;
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
      const position=y*columns+x, p=ref.start+position*8;
      let dist=0;
      for(let j=0;j<8;j++) dist+=popcount(words[p+j]^query[j]);
      for(const q of shifted) {
        let d=0;
        for(let j=0;j<8;j++) d+=popcount(words[p+j]^q[j]);
        dist=Math.min(dist,d);
      }
      if(dist<best) {best=dist;location=position;}
    }
    const prev=distances.get(ref.group);
    if(!prev || best<prev.distance) distances.set(ref.group,{id:ref.group,image:ref.image,distance:best,x:location%12,y:Math.floor(location/12)});
  }
  const [hit,second]=[...distances.values()].sort((a,b)=>a.distance-b.distance);
  const margin=(second?.distance??256)-hit.distance;
  const status=hit.distance<=52 && margin>=10 && hit.image!==228 ? 'ok' : hit.distance<=65 ? 'ask':'none';
  return {...hit,margin,status,owned:true};
}
export function matchGrid(cells,bank) {
  const rough=cells.map(({crop})=>matchCrop(crop,bank));
  const anchors=rough.filter(m=>m.owned&&m.distance<=36&&m.margin>=14);
  const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
  const anchor=anchors.length>=2?{x:median(anchors.map(m=>m.x)),y:median(anchors.map(m=>m.y))}:null;
  return cells.map(({row,col,crop,awakened,cap,fiveStars},i)=>{
    const m=rough[i];
    const refined=anchor && m.owned ? matchCrop(crop,bank,anchor) : null;
    const pick=refined && (refined.distance<=m.distance+4 || m.status!=='ok') ? refined : m;
    const outside=anchor && (Math.abs(pick.x-anchor.x)>1 || Math.abs(pick.y-anchor.y)>1);
    return {row,col,...pick,awakened:!!awakened,cap:cap??null,fiveStars:!!fiveStars,status:pick.status==='ok'&&outside?'ask':pick.status};
  });
}
export async function readGrid(file,bank) {
  const image=await decode(file);
  if(image.width<=image.height) throw Error('스타일 목록이 보이는 가로 화면을 선택하세요.');
  return matchGrid(findGridCells(image),bank);
}
