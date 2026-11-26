export function deleteLegacyDatabase(factory:IDBFactory):Promise<void>{
 return new Promise((resolve,reject)=>{const request=factory.deleteDatabase('mydesigner-standalone-v1');let settled=false;
  request.onblocked=()=>{if(!settled){settled=true;reject(new Error('이전 저장소가 다른 탭에서 열려 있습니다.'));}};
  request.onerror=()=>{if(!settled){settled=true;reject(request.error??new Error('이전 저장소를 삭제하지 못했습니다.'));}};
  request.onsuccess=()=>{if(!settled){settled=true;resolve();}};
 });
}
