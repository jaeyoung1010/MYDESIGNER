import { CATEGORIES } from '../../domain/types.js';
export interface Asset {id:string;sha256:string;mime:string;size:number;data:string}
export interface Bundle {format:'mydesigner-backup';version:2;createdAt:string;state:unknown;stateSha256:string;assets:Asset[]}
export type ImageCheck=(blob:Blob)=>Promise<void>;
const imageMimes=['image/png','image/jpeg','image/webp'];
const imagePattern=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]*={0,2})$/;
const bytesToBase64=(bytes:Uint8Array)=>{let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);};
function base64ToBytes(data:string):Uint8Array {if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data))throw new Error('백업 이미지의 인코딩이 올바르지 않습니다.');let binary:string;try{binary=atob(data);}catch{throw new Error('백업 이미지의 인코딩이 올바르지 않습니다.');}const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));if(bytesToBase64(bytes)!==data)throw new Error('백업 이미지의 인코딩이 올바르지 않습니다.');return bytes;}
async function sha(bytes:Uint8Array):Promise<string>{const copy=new Uint8Array(bytes);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',copy.buffer)),x=>x.toString(16).padStart(2,'0')).join('');}
const textBytes=(v:string)=>new TextEncoder().encode(v);
export async function packState(input:unknown,now:string):Promise<Bundle>{
 const assets=new Map<string,Asset>(),visiting=new WeakSet<object>(),dataCache=new Map<string,Promise<unknown>>(),blobCache=new WeakMap<Blob,Promise<unknown>>();
 async function asset(bytes:Uint8Array,mime:string,kind:string){const hash=await sha(bytes),id=`${hash}:${mime}`;if(!assets.has(id))assets.set(id,{id,sha256:hash,mime,size:bytes.length,data:bytesToBase64(bytes)});return {$asset:id,kind};}
 async function walk(value:unknown,depth:number):Promise<unknown>{
  if(depth>100)throw new Error('데이터 구조가 너무 깊습니다.');
  if(typeof value==='string'){const match=imagePattern.exec(value);if(match){let cached=dataCache.get(value);if(!cached){cached=asset(base64ToBytes(match[2]),match[1],'data-url');dataCache.set(value,cached);}return cached;}if(value.startsWith('data:image/'))throw new Error('이미지 데이터 형식이 올바르지 않습니다.');return value;}
  if(value instanceof Blob){let cached=blobCache.get(value);if(!cached){cached=value.arrayBuffer().then(buffer=>asset(new Uint8Array(buffer),value.type||'application/octet-stream','blob'));blobCache.set(value,cached);}return cached;}
  if(typeof value==='number'&&!Number.isFinite(value))throw new Error('유효하지 않은 숫자는 백업할 수 없습니다.');if(!value||typeof value==='boolean'||typeof value==='number')return value;
  if(value===undefined)return undefined;
  if(typeof value!=='object')throw new Error('지원하지 않는 데이터 형식입니다.');
  if(visiting.has(value))throw new Error('순환 참조가 있는 데이터는 백업할 수 없습니다.');visiting.add(value);
  try {if(Array.isArray(value)){const result=[];for(const v of value)result.push((await walk(v,depth+1))??null);return result;}
   if(Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)throw new Error('지원하지 않는 데이터 객체입니다.');
   const result:Record<string,unknown>={};for(const [key,v] of Object.entries(value)){if(['__proto__','prototype','constructor','$asset'].includes(key))throw new Error('지원하지 않는 데이터 키입니다.');const next=await walk(v,depth+1);if(next!==undefined)result[key]=next;}return result;
  }finally{visiting.delete(value);}
 }
 const state=await walk(input,0),stateSha256=await sha(textBytes(JSON.stringify(state)));
 return {format:'mydesigner-backup',version:2,createdAt:now,state,stateSha256,assets:[...assets.values()]};
}
export async function exportBackup(input:unknown,clock:{now():string}):Promise<Bundle>{return packState(input,clock.now());}
function normalizedLegacy(value:unknown,key=''):unknown {
 if(Array.isArray(value))return value.map(v=>normalizedLegacy(v,key));
 if(!value||typeof value!=='object')return value;
 const o=value as Record<string,unknown>;
 if(['modelBlob','modelPreview','photoBlobs','photoPreviews','original','preview','blob'].includes(key)&&Object.keys(o).length===0)return null;
 const result:Record<string,unknown>={};for(const [k,v] of Object.entries(o)){if(['__proto__','prototype','constructor','$asset'].includes(k))throw new Error('지원하지 않는 데이터 키입니다.');result[k]=normalizedLegacy(v,k);}return result;
}
export function reconcileLegacyReferences(state:Record<string,any>):string[]{
 const warnings:string[]=[];if(!Array.isArray(state.items))return warnings;
 if(Array.isArray(state.selection)){let changed=false;const previous=structuredClone(state.selection);state.selection=state.selection.map((slot:any)=>{if(!slot?.item)return slot;const current=state.items.find((item:any)=>item.id===slot.item.id&&item.type===slot.type);if(current&&current.name===slot.item.name&&JSON.stringify(current.photos)===JSON.stringify(slot.item.photos))return slot;changed=true;return {...slot,item:current??null};});
  if(changed){if(state.legacyUnresolvedSelections!==undefined&&!Array.isArray(state.legacyUnresolvedSelections))throw new Error('이전 선택 기록을 보존할 수 없습니다.');state.legacyUnresolvedSelections=[...(state.legacyUnresolvedSelections??[]),...previous];warnings.push('이전 현재 선택의 삭제·수정된 옷은 원본 선택 기록에 보존하고 현재 옷장과 다시 연결했습니다.');}}
 if(Array.isArray(state.fitSelections)){const original=[...state.fitSelections],seen=new Set<string>();state.fitSelections=original.filter((id:unknown)=>{const item=state.items.find((x:any)=>x.id===id);if(!item||!['아우터','상의','하의','신발','모자','가방'].includes(item.type)||seen.has(item.type))return false;seen.add(item.type);return true;});
  if(JSON.stringify(original)!==JSON.stringify(state.fitSelections)){if(state.legacyUnresolvedFitSelections!==undefined&&!Array.isArray(state.legacyUnresolvedFitSelections))throw new Error('이전 피팅 선택을 보존할 수 없습니다.');state.legacyUnresolvedFitSelections=[...(state.legacyUnresolvedFitSelections??[]),...original];warnings.push('삭제되거나 중복된 이전 피팅 선택은 원본 선택 기록에 보존하고 현재 선택에서 제외했습니다.');}}
 if(warnings.length&&state.result)state.result={...state.result,stale:true};return warnings;
}
export function summarizeState(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('데이터 형식이 올바르지 않습니다.');
 const state=value as Record<string,any>;if(!Array.isArray(state.items)||!Array.isArray(state.looks))throw new Error('옷장 또는 코디 목록이 없습니다.');
 const validImage=(image:unknown)=>typeof image==='string'&&(imagePattern.test(image)||image==='./public/assets/model-base.png');
 const validWeather=(weather:any)=>weather&&typeof weather==='object'&&typeof weather.temp==='number'&&Number.isFinite(weather.temp)&&weather.temp>=-50&&weather.temp<=60&&(weather.humidity===undefined||(typeof weather.humidity==='number'&&weather.humidity>=0&&weather.humidity<=100))&&typeof weather.condition==='string';
 const validConditions=(conditions:any)=>conditions&&typeof conditions==='object'&&validWeather(conditions.weather)&&typeof conditions.occasion==='string'&&typeof conditions.mood==='string';
 const validSnapshot=(item:any)=>item&&typeof item==='object'&&typeof item.id==='string'&&typeof item.name==='string'&&(CATEGORIES as readonly string[]).includes(item.type)&&Array.isArray(item.photos)&&item.photos.length>0&&item.photos.length<=6&&item.photos.every((photo:unknown)=>typeof photo==='string'&&imagePattern.test(photo));
 for(const key of ['model','base'])if(state[key]!=null&&!validImage(state[key]))throw new Error('모델 또는 기준 이미지가 올바르지 않습니다.');
 if(state.weather!=null&&!validWeather(state.weather))throw new Error('날씨 정보가 올바르지 않습니다.');
 if(state.applied!=null&&!validConditions(state.applied))throw new Error('코디 조건이 올바르지 않습니다.');
 if(state.selection!=null&&!state.applied)throw new Error('현재 코디의 조건이 없습니다.');
 if(state.fittingHistory!==undefined&&!Array.isArray(state.fittingHistory))throw new Error('피팅 이력 형식이 올바르지 않습니다.');
 if(state.modelHistory!==undefined&&!Array.isArray(state.modelHistory))throw new Error('모델 이력 형식이 올바르지 않습니다.');
 if(state.models!==undefined){if(!Array.isArray(state.models))throw new Error('모델 목록 형식이 올바르지 않습니다.');const modelIds=new Set<string>();for(const model of state.models){if(!model||typeof model.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(model.id)||model.id==='sample-model'||modelIds.has(model.id)||typeof model.image!=='string'||!imagePattern.test(model.image))throw new Error('모델 목록이 올바르지 않습니다.');modelIds.add(model.id);}if(state.model&&state.modelId&&!state.models.some((model:any)=>model.id===state.modelId&&model.image===state.model))throw new Error('현재 모델 참조가 올바르지 않습니다.');}
 const ids=new Set<string>();let photos=0;
 for(const item of state.items){if(!item||typeof item!=='object'||typeof item.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(item.id)||ids.has(item.id)||typeof item.name!=='string'||!item.name.trim()||item.name.length>50||!(CATEGORIES as readonly string[]).includes(item.type)||!Array.isArray(item.photos)||item.photos.length<1||item.photos.length>6||item.photos.some((p:unknown)=>typeof p!=='string'||!imagePattern.test(p)))throw new Error('옷 정보 또는 사진 참조가 올바르지 않습니다.');
  if(item.url){try{const url=new URL(item.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();}catch{throw new Error('옷의 구매 주소가 올바르지 않습니다.');}}ids.add(item.id);photos+=item.photos.length;}
 const validLookConditions=(conditions:any,photo:boolean)=>validConditions(conditions)||(photo&&conditions&&typeof conditions==='object'&&conditions.weather===null&&typeof conditions.occasion==='string'&&typeof conditions.mood==='string');
 const lookIds=new Set<string>();for(const look of state.looks){const photo=look?.kind==='fitting-photo';if(!look||typeof look!=='object'||typeof look.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(look.id)||lookIds.has(look.id)||typeof look.name!=='string'||!Array.isArray(look.selection)||typeof look.image!=='string'||!imagePattern.test(look.image)||!validLookConditions(look.applied,photo)||(look.conditions!==undefined&&!validLookConditions(look.conditions,photo)))throw new Error('저장된 코디 정보가 올바르지 않습니다.');lookIds.add(look.id);for(const slot of look.selection){if(!slot||typeof slot!=='object'||(slot.item&&(!validSnapshot(slot.item)||slot.type!==slot.item.type)))throw new Error('코디의 사진 참조가 올바르지 않습니다.');}}
 if(state.fitSelections!==undefined&&(!Array.isArray(state.fitSelections)||state.fitSelections.some((id:unknown)=>typeof id!=='string'||!ids.has(id))||new Set(state.fitSelections).size!==state.fitSelections.length))throw new Error('현재 피팅의 옷 참조가 올바르지 않습니다.');
 if(Array.isArray(state.fitSelections)){const categories=state.fitSelections.map((id:string)=>state.items.find((item:any)=>item.id===id)?.type);if(categories.some((type:string)=>!['아우터','상의','하의','신발','모자','가방'].includes(type))||new Set(categories).size!==categories.length)throw new Error('현재 피팅의 분류가 중복되었거나 올바르지 않습니다.');}
 const imageKeys=new Set(['model','base','image','modelImage','src']);
 function checkImages(value:unknown,key='',depth=0):void {if(depth>100)throw new Error('데이터 구조가 너무 깊습니다.');if(typeof value==='string'&&imageKeys.has(key)&&value&&!imagePattern.test(value)&&value!=='./public/assets/model-base.png')throw new Error('이미지 참조가 올바르지 않습니다.');if(Array.isArray(value)){for(const item of value)checkImages(item,key,depth+1);}else if(value&&typeof value==='object'&&!(value instanceof Blob)){for(const [child,item] of Object.entries(value))checkImages(item,child,depth+1);}}
 checkImages(state);
 const fittings=[...(Array.isArray(state.fittingHistory)?state.fittingHistory:[]),...(state.result?[state.result]:[])];const byId=new Map<string,any>();for(const fitting of fittings){if(!fitting||typeof fitting!=='object'||typeof fitting.image!=='string'||!imagePattern.test(fitting.image))throw new Error('피팅 이미지 참조가 올바르지 않습니다.');if(fitting.id!==undefined){if(typeof fitting.id!=='string'||!fitting.id||byId.has(fitting.id))throw new Error('피팅 ID가 중복되었거나 올바르지 않습니다.');byId.set(fitting.id,fitting);}}
 for(const fitting of fittings){for(const field of ['itemSnapshots','changedItems'])if(fitting[field]!==undefined&&(!Array.isArray(fitting[field])||fitting[field].some((item:any)=>!item||!Array.isArray(item.photos)||item.photos.some((photo:unknown)=>typeof photo!=='string'||!imagePattern.test(photo)))))throw new Error('피팅 옷 사진 참조가 올바르지 않습니다.');if(fitting.parentId!=null&&(typeof fitting.parentId!=='string'||!byId.has(fitting.parentId)))throw new Error('피팅 부모 참조가 없습니다.');const visited=new Set<any>();let cursor=fitting;while(cursor?.parentId){if(visited.has(cursor))throw new Error('피팅 부모 참조가 순환합니다.');visited.add(cursor);cursor=byId.get(cursor.parentId);}}
 if(state.baseResultId!=null){const parent=byId.get(state.baseResultId);if(!parent||parent.image!==state.base)throw new Error('피팅 기준 참조가 올바르지 않습니다.');}
 if(state.selection!==undefined&&state.selection!==null&&(!Array.isArray(state.selection)||state.selection.some((slot:any)=>!slot||typeof slot.type!=='string'||(slot.item&&(!validSnapshot(slot.item)||!ids.has(slot.item.id)||slot.item.type!==slot.type||!state.items.some((item:any)=>item.id===slot.item.id&&item.name===slot.item.name&&item.type===slot.item.type&&JSON.stringify(item.photos)===JSON.stringify(slot.item.photos)))))))throw new Error('현재 코디의 옷 참조가 올바르지 않습니다.');
 return {models:state.models?.length??(state.model?1:0),items:state.items.length,itemPhotos:photos,looks:state.looks.length,fittings:(Array.isArray(state.fittingHistory)?state.fittingHistory.length:0)+(state.result?1:0)};
}
export async function verifyImageRelations(state:Record<string,any>):Promise<void>{
 const blobFields=new Set(['modelBlob','modelPreview','photoBlobs','photoPreviews','original','preview','blob']);
 function checkBlob(value:unknown,key='',depth=0):void{if(depth>100)throw new Error('데이터 구조가 너무 깊습니다.');if(value instanceof Blob){if(blobFields.has(key)&&(!imageMimes.includes(value.type)||!value.size||value.size>15*1024*1024))throw new Error('사진 Blob 형식이나 크기가 올바르지 않습니다.');return;}if(Array.isArray(value)){for(const child of value)checkBlob(child,key,depth+1);}else if(value&&typeof value==='object'){for(const [child,item] of Object.entries(value))checkBlob(item,child,depth+1);}}
 checkBlob(state);
 async function pair(src:unknown,blob:unknown){if(blob==null)return;if(!(blob instanceof Blob)||typeof src!=='string')throw new Error('사진 원본 참조가 올바르지 않습니다.');const match=imagePattern.exec(src);if(!match||blob.type!==match[1]||await sha(new Uint8Array(await blob.arrayBuffer()))!==await sha(base64ToBytes(match[2])))throw new Error('사진과 원본이 일치하지 않습니다.');}
 for(const item of state.items??[]){if(item.photoPreviews!=null&&(!Array.isArray(item.photoPreviews)||item.photoPreviews.length!==item.photos.length))throw new Error('옷 사진 미리보기 참조가 올바르지 않습니다.');if(item.photoBlobs!==undefined&&item.photoBlobs!==null){if(!Array.isArray(item.photoBlobs)||item.photoBlobs.length!==item.photos.length)throw new Error('옷 사진 원본 참조가 올바르지 않습니다.');for(let i=0;i<item.photos.length;i++)await pair(item.photos[i],item.photoBlobs[i]);}}
 if(state.modelBlob)await pair(state.model,state.modelBlob);
 for(const model of state.models??[])if(model.blob)await pair(model.image,model.blob);
 for(const fitting of [...(state.fittingHistory??[]),...(state.result?[state.result]:[])])if(fitting.original)await pair(fitting.image,fitting.original);
}
export async function unpackBundle(bundle:Bundle,check:ImageCheck,validate=true):Promise<{state:Record<string,any>;summary:ReturnType<typeof summarizeState>}>{
 if(!bundle||bundle.format!=='mydesigner-backup'||bundle.version!==2||!Array.isArray(bundle.assets)||bundle.assets.length>100000||typeof bundle.createdAt!=='string'||typeof bundle.stateSha256!=='string')throw new Error('지원하지 않는 백업 형식입니다.');
 if(await sha(textBytes(JSON.stringify(bundle.state)))!==bundle.stateSha256)throw new Error('백업 데이터 해시가 일치하지 않습니다.');
 const assets=new Map<string,{mime:string;bytes:Uint8Array}>();for(const a of bundle.assets){
  if(!a||typeof a.id!=='string'||typeof a.mime!=='string'||a.mime.length>200||typeof a.sha256!=='string'||typeof a.data!=='string'||!Number.isSafeInteger(a.size)||a.size<0||assets.has(a.id))throw new Error('백업 파일 목록이 올바르지 않습니다.');
  const bytes=base64ToBytes(a.data),hash=await sha(bytes);if(bytes.length!==a.size||hash!==a.sha256||a.id!==`${hash}:${a.mime}`)throw new Error('사진 크기 또는 SHA-256이 일치하지 않습니다.');
  if(validate&&imageMimes.includes(a.mime)){if(!bytes.length||bytes.length>15*1024*1024)throw new Error('사진 크기가 허용 범위를 벗어났습니다.');await check(new Blob([new Uint8Array(bytes)],{type:a.mime}));}assets.set(a.id,{mime:a.mime,bytes});
 }
 const used=new Set<string>();
 function walk(value:unknown,depth:number):unknown{
  if(depth>100)throw new Error('데이터 구조가 너무 깊습니다.');if(Array.isArray(value))return value.map(v=>walk(v,depth+1));
  if(typeof value==='string'&&value.startsWith('data:image/'))throw new Error('이미지는 자산 목록을 통해 참조해야 합니다.');if(!value||typeof value!=='object')return value;
  const o=value as Record<string,unknown>;if('$asset' in o){if(Object.keys(o).length!==2||typeof o.$asset!=='string'||!['data-url','blob'].includes(String(o.kind)))throw new Error('사진 참조 형식이 올바르지 않습니다.');const found=assets.get(o.$asset);if(!found)throw new Error('참조한 사진이 백업에 없습니다.');used.add(o.$asset);if(o.kind==='data-url'){if(!imageMimes.includes(found.mime))throw new Error('사진 형식이 올바르지 않습니다.');return `data:${found.mime};base64,${bytesToBase64(found.bytes)}`;}return new Blob([new Uint8Array(found.bytes)],{type:found.mime});}
  const next:Record<string,unknown>={};for(const [key,v] of Object.entries(o)){if(['__proto__','prototype','constructor'].includes(key))throw new Error('지원하지 않는 데이터 키입니다.');next[key]=walk(v,depth+1);}return next;
 }
 const state=walk(bundle.state,0) as Record<string,any>;if(used.size!==assets.size)throw new Error('사용하지 않는 사진이 백업에 포함되어 있습니다.');const summary=summarizeState(state);if(validate)await verifyImageRelations(state);return {state,summary};
}
export async function validateBackup(raw:string,check:ImageCheck):Promise<{state:Record<string,any>;summary:ReturnType<typeof summarizeState>;integrity:'sha256'|'unverified';warnings:string[]}>{
 let parsed:any;try{parsed=JSON.parse(raw);}catch{throw new Error('JSON 파일을 읽을 수 없습니다.');}
 if(parsed?.format==='mydesigner-backup'){const result=await unpackBundle(parsed,check);return {...result,integrity:'sha256',warnings:[]};}
 if(parsed?.version!==1||!parsed.data)throw new Error('지원하지 않는 백업 버전입니다.');
 const state=normalizedLegacy(parsed.data) as Record<string,any>;const migrationWarnings=reconcileLegacyReferences(state);const summary=summarizeState(state);const checked=new Set<string>();
 async function walk(value:unknown):Promise<void>{if(typeof value==='string'&&value.startsWith('data:image/')){if(checked.has(value))return;const match=imagePattern.exec(value);if(!match)throw new Error('레거시 사진 형식이 올바르지 않습니다.');const bytes=base64ToBytes(match[2]);if(!bytes.length||bytes.length>15*1024*1024)throw new Error('레거시 사진 크기가 올바르지 않습니다.');await check(new Blob([new Uint8Array(bytes)],{type:match[1]}));checked.add(value);}else if(Array.isArray(value)){for(const v of value)await walk(v);}else if(value&&typeof value==='object'){for(const v of Object.values(value))await walk(v);}}
 await walk(state);await verifyImageRelations(state);return {state,summary,integrity:'unverified',warnings:['레거시 파일에는 해시가 없어 원본 무결성을 확인할 수 없습니다.','레거시 JSON은 Blob 원본·미리보기를 포함하지 않을 수 있습니다.',...migrationWarnings]};
}
