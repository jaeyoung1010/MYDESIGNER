import {packState,unpackBundle,reconcileLegacyReferences,type ImageCheck} from '../backup/portable.js';
export async function prepareLegacyMigration(source:unknown,defaults:Record<string,unknown>,check:ImageCheck){
 if(!source||typeof source!=='object'||Array.isArray(source))throw new Error('원본 데이터 형식이 올바르지 않습니다.');
 const merged={...defaults,...structuredClone(source as Record<string,unknown>)};
 const warnings=reconcileLegacyReferences(merged);const bundle=await packState(merged,new Date().toISOString());const verified=await unpackBundle(bundle,check,true);
 const state=verified.state;
 if((state.result&&!state.result.id)||(state.fittingHistory??[]).some((x:any)=>!x.id||!x.itemSnapshots))warnings.push('이전 피팅에는 모델·부모·옷 관계 일부가 없어 자동으로 추정하지 않습니다.');
 return {...verified,warnings,signature:bundle.stateSha256,assetIds:bundle.assets.map(x=>x.id).sort().join('|')};
}
/** Probe an existing same-origin v1 DB without leaving a newly created DB behind. */
export async function readLegacySource(factory:IDBFactory,url:string):Promise<{status:'missing'}|{status:'available';state:unknown}>{
 const {inspectLegacy}=await import('./legacy-reader.js');const result=await inspectLegacy(factory,url,url);
 if(result.status==='available')return result;if(result.status==='missing')return {status:'missing'};
 if(result.status!=='unsupported')throw new Error('기존 저장소 주소를 확인할 수 없습니다.');
 return new Promise((resolve,reject)=>{
  const request=factory.open('mydesigner-standalone-v1');let missing=false,rejected=false;
  request.onupgradeneeded=()=>{missing=true;request.transaction?.abort();};
  request.onblocked=()=>{rejected=true;reject(new Error('기존 저장소가 차단되었습니다. 다른 탭을 닫아 주세요.'));};
  request.onerror=()=>{if(rejected)return;if(missing)resolve({status:'missing'});else reject(request.error??new Error('기존 저장소를 확인하지 못했습니다.'));};
  request.onsuccess=()=>{const db=request.result;if(rejected){db.close();return;}if(!db.objectStoreNames.contains('data')){db.close();reject(new Error('기존 저장소 형식이 올바르지 않습니다.'));return;}
   const tx=db.transaction('data','readonly'),read=tx.objectStore('data').get('state');read.onsuccess=()=>resolve({status:'available',state:read.result});read.onerror=()=>reject(read.error);tx.oncomplete=()=>db.close();tx.onabort=()=>{db.close();reject(tx.error??new Error('기존 저장소를 읽지 못했습니다.'));};};
 });
}
