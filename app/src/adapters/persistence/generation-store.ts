import {openDatabase,STORE_NAMES,DB_VERSION,type DataStore} from './database.js';
import {packState,unpackBundle,summarizeState,type Bundle,type Asset} from '../backup/portable.js';
export interface Token {generation:string;revision:number}
export interface Loaded {state:Record<string,any>|null;token:Token}
const stateId='__app_state__';
const bytesToBase64=(bytes:Uint8Array)=>{let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);};
function bytes(data:string):Uint8Array{return Uint8Array.from(atob(data),c=>c.charCodeAt(0));}
function tokenMatches(a:Token,b:Token){return a.generation===b.generation&&a.revision===b.revision;}
function records(bundle:Bundle,generation:string):Map<DataStore,Record<string,unknown>[]> {
 const result=new Map<DataStore,Record<string,unknown>[]>();const add=(store:DataStore,value:Record<string,unknown>)=>{const list=result.get(store)??[];list.push({...value,generation});result.set(store,list);};
 const state=bundle.state as Record<string,any>;add('requests',{id:stateId,state:bundle.state,stateSha256:bundle.stateSha256,createdAt:bundle.createdAt});
 for(const asset of bundle.assets)add('photos',{id:asset.id,sha256:asset.sha256,mime:asset.mime,size:asset.size,blob:new Blob([bytes(asset.data)],{type:asset.mime})});
 for(const item of state.items??[])add('items',{id:item.id,data:item});
 for(const look of state.looks??[])add('looks',{id:look.id,data:look});
 if(state.model)add('models',{id:state.modelId??'active-model',image:state.model});
 if(state.weather)add('weather',{id:'current',data:state.weather});
 if(state.selection)add('recommendations',{id:'current',selection:state.selection,applied:state.applied});
 if(state.recommendationDraft)add('exchangeDrafts',{id:'recommendation',data:state.recommendationDraft});
 const fittings=[...(state.fittingHistory??[]),...(state.result?[state.result]:[])],used=new Set(fittings.flatMap((f:any)=>typeof f.id==='string'?[f.id]:[]));fittings.forEach((fitting:any,i:number)=>{let id=fitting.id;if(typeof id!=='string'){id=`__legacy_${i}`;while(used.has(id))id+='_';used.add(id);}add('fittings',{id,data:fitting});});
 return result;
}
export async function createGenerationStore(factory:IDBFactory,name?:string){
 const db=await openDatabase(factory,name);let closed=false;
 async function read(generation?:string):Promise<Loaded>{
  const raw=await new Promise<{generation:string;revision:number;row:any;assets:any[]}>((resolve,reject)=>{
   const tx=db.transaction(['settings','requests','photos'],'readonly');let gen='',revision=0,row:any,assets:any[]=[];let reason:Error|undefined;
   const settings=tx.objectStore('settings'),g=settings.get('activeGeneration'),r=settings.get('revision');let gDone=false,rDone=false;
   function start(){if(!gDone||!rDone)return;gen=generation??g.result?.value;revision=r.result?.value??0;if(typeof gen!=='string'||!Number.isSafeInteger(revision)||revision<0){reason=new Error('저장 상태를 확인할 수 없습니다.');tx.abort();return;}
    const s=tx.objectStore('requests').get([gen,stateId]),p=tx.objectStore('photos').index('generation').getAll(gen);s.onsuccess=()=>{row=s.result;};p.onsuccess=()=>{assets=p.result;};}
   g.onsuccess=()=>{gDone=true;start();};r.onsuccess=()=>{rDone=true;start();};tx.oncomplete=()=>resolve({generation:gen,revision,row,assets});tx.onabort=()=>reject(reason??tx.error??new Error('저장소를 읽지 못했습니다.'));
  });
  if(!raw.row)return {state:null,token:{generation:raw.generation,revision:raw.revision}};
  const assets:Asset[]=[];for(const a of raw.assets){if(!(a.blob instanceof Blob))throw new Error('저장된 사진을 읽지 못했습니다.');assets.push({id:a.id,sha256:a.sha256,mime:a.mime,size:a.size,data:bytesToBase64(new Uint8Array(await a.blob.arrayBuffer()))});}
  const bundle:Bundle={format:'mydesigner-backup',version:2,createdAt:raw.row.createdAt,state:raw.row.state,stateSha256:raw.row.stateSha256,assets};const restored=await unpackBundle(bundle,async()=>{},false);
  return {state:restored.state,token:{generation:raw.generation,revision:raw.revision}};
 }
 async function writeBundle(bundle:Bundle,generation:string,expected:Token,mode:'save'|'stage'):Promise<void>{
  const data=records(bundle,generation);
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction([...STORE_NAMES],'readwrite'),settings=tx.objectStore('settings');let reason:Error|undefined;let gd=false,rd=false;
   const g=settings.get('activeGeneration'),r=settings.get('revision'),pending=settings.get('deletionPending');let pd=false;
   function start(){if(!gd||!rd||!pd)return;if(pending.result?.value===true){reason=new Error('전체 삭제가 완료되지 않았습니다. 삭제를 다시 완료해 주세요.');tx.abort();return;}const current={generation:g.result?.value,revision:r.result?.value??0};if(!tokenMatches(current,expected)){reason=new Error('다른 탭에서 데이터가 변경되어 충돌했습니다. 새로고침해 주세요.');tx.abort();return;}
    try{
     for(const storeName of STORE_NAMES){if(storeName==='settings')continue;const store=tx.objectStore(storeName),values=data.get(storeName)??[];
      if(mode==='save'){const cursor=store.index('generation').openCursor(generation);cursor.onsuccess=()=>{const c=cursor.result;if(c){c.delete();c.continue();}else for(const value of values)store.put(value);};}
      else for(const value of values)store.put(value);
     }
     if(mode==='save')settings.put({key:'revision',value:expected.revision+1});else settings.put({key:`stage:${generation}`,value:{status:'staged',expected,stateSha256:bundle.stateSha256,createdAt:Date.now()}});
    }catch(error){reason=error instanceof Error?error:new Error('저장하지 못했습니다.');tx.abort();}
   }
   g.onsuccess=()=>{gd=true;start();};r.onsuccess=()=>{rd=true;start();};pending.onsuccess=()=>{pd=true;start();};tx.oncomplete=()=>resolve();tx.onabort=()=>reject(reason??tx.error??new Error('저장 작업이 중단되었습니다.'));tx.onerror=()=>{};
  });
 }
 async function stage(state:unknown,expected:Token):Promise<string>{
  summarizeState(state);const generation=`generation-${crypto.randomUUID()}`,bundle=await packState(state,new Date().toISOString());try{await writeBundle(bundle,generation,expected,'stage');
  const readback=await read(generation);if(!readback.state)throw new Error('복원할 세대를 다시 읽지 못했습니다.');const verified=await packState(readback.state,bundle.createdAt);
  const assetIds=(b:Bundle)=>b.assets.map(x=>x.id).sort().join('|');if(verified.stateSha256!==bundle.stateSha256||assetIds(verified)!==assetIds(bundle))throw new Error('복원 데이터 재검증에 실패했습니다.');
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction('settings','readwrite'),store=tx.objectStore('settings'),req=store.get(`stage:${generation}`);req.onsuccess=()=>{const stage=req.result?.value;if(!stage||stage.stateSha256!==bundle.stateSha256){tx.abort();return;}store.put({key:`stage:${generation}`,value:{...stage,status:'verified'}});};tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error??new Error('복원 검증 표시를 저장하지 못했습니다.'));});
  return generation;}catch(error){await discard(generation).catch(()=>{});throw error;}
 }
 async function activate(generation:string,expected:Token):Promise<Token>{
  return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readwrite'),store=tx.objectStore('settings');let reason:Error|undefined;let ready=0;
   const g=store.get('activeGeneration'),r=store.get('revision'),s=store.get(`stage:${generation}`);
   const check=()=>{if(++ready!==3)return;const current={generation:g.result?.value,revision:r.result?.value??0},stage=s.result?.value;
    if(!tokenMatches(current,expected)||!stage||stage.status!=='verified'||!tokenMatches(stage.expected,expected)||generation===expected.generation){reason=new Error('복원 확인 후 데이터가 변경되었거나 검증되지 않았습니다. 다시 확인해 주세요.');tx.abort();return;}
    store.put({key:'activeGeneration',value:generation});store.put({key:'appStateManaged',value:true});store.put({key:'revision',value:expected.revision+1});store.put({key:`stage:${generation}`,value:{...stage,status:'active'}});
   };g.onsuccess=check;r.onsuccess=check;s.onsuccess=check;tx.oncomplete=()=>resolve({generation,revision:expected.revision+1});tx.onabort=()=>reject(reason??tx.error??new Error('복원 전환이 중단되었습니다.'));
  });
 }
 async function discard(generation:string):Promise<void>{
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction([...STORE_NAMES],'readwrite'),settings=tx.objectStore('settings');let reason:Error|undefined;const active=settings.get('activeGeneration');
   active.onsuccess=()=>{if(active.result?.value===generation){reason=new Error('활성 데이터는 삭제할 수 없습니다.');tx.abort();return;}const staged=settings.get(`stage:${generation}`);staged.onsuccess=()=>{if(!staged.result||!['staged','verified'].includes(staged.result.value?.status)){reason=new Error('정리할 임시 세대가 아닙니다.');tx.abort();return;}for(const name of STORE_NAMES){if(name==='settings')continue;const cursor=tx.objectStore(name).index('generation').openCursor(generation);cursor.onsuccess=()=>{const c=cursor.result;if(c){c.delete();c.continue();}};}settings.delete(`stage:${generation}`);};};
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(reason??tx.error??new Error('임시 세대를 정리하지 못했습니다.'));
  });
 }
 async function listPending():Promise<{generation:string;createdAt:number|null}[]>{
  return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readonly'),request=tx.objectStore('settings').getAll();request.onsuccess=()=>resolve(request.result.filter((row:any)=>typeof row.key==='string'&&row.key.startsWith('stage:')&&['staged','verified'].includes(row.value?.status)).map((row:any)=>({generation:row.key.slice(6),createdAt:typeof row.value.createdAt==='number'?row.value.createdAt:null})));request.onerror=()=>reject(request.error??new Error('임시 복원 데이터를 확인하지 못했습니다.'));});
 }
 async function deletionPending():Promise<boolean>{return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readonly'),req=tx.objectStore('settings').get('deletionPending');req.onsuccess=()=>resolve(req.result?.value===true);req.onerror=()=>reject(req.error??new Error('삭제 상태를 확인하지 못했습니다.'));});}
 async function beginDeletion(expected:Token):Promise<Token>{
  const next={generation:`generation-${crypto.randomUUID()}`,revision:expected.revision+1};
  return new Promise((resolve,reject)=>{const tx=db.transaction([...STORE_NAMES],'readwrite'),settings=tx.objectStore('settings');let reason:Error|undefined,ready=0;
   const g=settings.get('activeGeneration'),r=settings.get('revision'),p=settings.get('deletionPending');
   const check=()=>{if(++ready!==3)return;if(p.result?.value===true||!tokenMatches({generation:g.result?.value,revision:r.result?.value??0},expected)){reason=new Error('데이터가 변경되었거나 삭제가 진행 중입니다. 다시 확인해 주세요.');tx.abort();return;}
    try{for(const name of STORE_NAMES)tx.objectStore(name).clear();settings.put({key:'schemaVersion',value:DB_VERSION});settings.put({key:'activeGeneration',value:next.generation});settings.put({key:'revision',value:next.revision});settings.put({key:'appStateManaged',value:true});settings.put({key:'deletionPending',value:true});}catch(error){reason=error instanceof Error?error:new Error('삭제하지 못했습니다.');tx.abort();}};
   g.onsuccess=check;r.onsuccess=check;p.onsuccess=check;tx.oncomplete=()=>resolve(next);tx.onabort=()=>reject(reason??tx.error??new Error('삭제가 중단되어 기존 데이터를 유지했습니다.'));tx.onerror=()=>{};
  });
 }
 async function finishDeletion(expected:Token):Promise<void>{return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readwrite'),settings=tx.objectStore('settings');let ready=0,reason:Error|undefined;const g=settings.get('activeGeneration'),r=settings.get('revision'),p=settings.get('deletionPending');
  const check=()=>{if(++ready!==3)return;if(!tokenMatches({generation:g.result?.value,revision:r.result?.value??0},expected)||p.result?.value!==true){reason=new Error('삭제 상태가 변경되었습니다. 다시 확인해 주세요.');tx.abort();return;}settings.put({key:'deletionPending',value:false});};g.onsuccess=check;r.onsuccess=check;p.onsuccess=check;tx.oncomplete=()=>resolve();tx.onabort=()=>reject(reason??tx.error??new Error('삭제 완료 상태를 기록하지 못했습니다.'));});}
 return {
  load:()=>read(),readGeneration:(generation:string)=>read(generation),
  async save(state:unknown,expected:Token):Promise<Token>{summarizeState(state);const bundle=await packState(state,new Date().toISOString());await writeBundle(bundle,expected.generation,expected,'save');return {generation:expected.generation,revision:expected.revision+1};},
  stage,activate,discard,listPending,deletionPending,beginDeletion,finishDeletion,
  async bootstrap(state:unknown):Promise<Loaded>{if(await deletionPending())throw new Error('전체 삭제가 완료되지 않았습니다.');const current=await read();if(current.state)return current;let g:string|undefined;try{g=await stage(state,current.token);await activate(g,current.token);}catch(error){if(g)await discard(g).catch(()=>{});const after=await read();if(!after.state)throw error;}return read();},
  close(){if(!closed){db.close();closed=true;}},
 };
}
