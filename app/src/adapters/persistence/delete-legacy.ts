export function deleteLegacyDatabase(factory:IDBFactory,timeoutMs=10000):Promise<void>{
 return new Promise((resolve,reject)=>{const request=factory.deleteDatabase('mydesigner-standalone-v1');let settled=false;
  const timer=setTimeout(()=>finish(new Error('이전 저장소 삭제 시간이 초과되었습니다.')),timeoutMs);
  function finish(error?:Error){if(settled)return;settled=true;clearTimeout(timer);if(error)reject(error);else resolve();}
  request.onblocked=()=>finish(new Error('이전 저장소가 다른 탭에서 열려 있습니다.'));
  request.onerror=()=>finish(request.error??new Error('이전 저장소를 삭제하지 못했습니다.'));
  request.onsuccess=()=>finish();
 });
}
