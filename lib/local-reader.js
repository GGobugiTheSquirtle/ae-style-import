// Bundled together with the worker and reference data by build_demo.py.
function decodeBytes(encoded) {
  return Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
}
function sampleFile() {
  return new File([decodeBytes(sample)], '스타일 목록 예시.png', {type:'image/png'});
}
function createLocalReader() {
  let worker = null, pending = null;
  function close() {
    worker?.terminate();
    worker = null;
    const active = pending;
    pending = null;
    active?.reject(Error('판독을 중지했습니다.'));
  }
  function read(file) {
    if (pending) return Promise.reject(Error('앞 사진을 읽고 있습니다.'));
    if (!worker) {
      const url = URL.createObjectURL(new Blob([workerSource], {type:'text/javascript'}));
      try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
      worker.onmessage = ({data}) => {
        const active = pending; pending = null;
        if (data.error) {close(); active?.reject(Error(data.error));}
        else active?.resolve(data.cells);
      };
      worker.onerror = () => {
        const active = pending; pending = null; close();
        active?.reject(Error('브라우저에서 판독기를 실행하지 못했습니다.'));
      };
      const bytes = decodeBytes(encoded).buffer;
      worker.postMessage({init:true,meta,bytes,styles}, [bytes]);
    }
    return new Promise((resolve,reject) => {pending={resolve,reject};worker.postMessage({file});});
  }
  return {read,close};
}
