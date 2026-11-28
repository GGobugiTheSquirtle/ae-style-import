import {prepareBank,readGrid} from './match.js';
let pendingBank;
async function resource(name, binary=false) {
  const res=await fetch(new URL('../data/'+name,import.meta.url));
  if(!res.ok) throw Error('비교 자료를 불러오지 못했습니다.');
  return binary?res.arrayBuffer():res.json();
}
self.onmessage=async ({data:file})=>{
  try {
    pendingBank ??= Promise.all([resource('fingerprints.json'),resource('fingerprints.bin',true),resource('styles.json')])
      .then(args=>prepareBank(...args)).catch(error=>{pendingBank=null;throw error;});
    self.postMessage({cells:await readGrid(file,await pendingBank)});
  } catch(error) { self.postMessage({error:error.message}); }
};
