import { validateName } from '../../domain/validation.js';
import type { FittingItem,FittingResult } from '../fitting/import.js';
interface Slot {type:string;item:FittingItem|null}
export interface Look {id:string;name:string;time:number;selection:Slot[];applied:Record<string,unknown>;conditions?:Record<string,unknown>;image:string;imageLabel:string;fittingStatus:'none'|'match'|'mismatch';kind?:'fitting-photo';modelId?:string;fittingId?:string;fittingSnapshot?:FittingResult}
interface State {items:FittingItem[];model:string|null;modelId?:string;result:FittingResult|null;selection:Slot[]|null;applied:Record<string,unknown>|null;looks:Look[];showOriginal?:boolean;fitSelections?:string[];weather?:unknown;occasion?:string;mood?:string;note?:string}
interface Store {read():State;write(patch:object,guard?:()=>void):Promise<boolean>}
export function fittingMatchesSelection(state:State,sample:string):boolean {
 const r=state.result;if(!r||state.showOriginal)return true;
 if(r.stale||r.inheritedUnknown||!r.itemSnapshots||r.modelImage!==(state.model??sample)||r.modelId!==(state.modelId??(state.model?'legacy-model':'sample-model')))return false;
 const relevant=state.selection?(state.selection.filter(x=>['상의','하의','아우터','신발','모자','가방'].includes(x.type)&&x.item).map(x=>x.item!)):(state.fitSelections??[]).flatMap(id=>{const item=state.items.find(x=>x.id===id);return item?[item]:[]});
 return relevant.length===r.itemSnapshots.length&&relevant.every(item=>r.itemSnapshots!.some(old=>old.id===item.id&&old.name===item.name&&old.type===item.type&&JSON.stringify(old.photos)===JSON.stringify(item.photos)));
}
export function lookStateSignature(state:State):string {return JSON.stringify({selection:state.selection,applied:state.applied,weather:state.weather,occasion:state.occasion,mood:state.mood,note:state.note,model:state.model,modelId:state.modelId,result:state.result,showOriginal:state.showOriginal,looks:state.looks.map(x=>x.id)});}
export function createLookManager(store:Store,ids:{next():string},clock:{now():number},loadSample:()=>Promise<string>,sample:string) {
 return {async save(nameInput:string,allowMismatch:boolean,expectedSignature?:string):Promise<Look>{
  const name=validateName(nameInput),state=store.read();if(expectedSignature!==undefined&&lookStateSignature(state)!==expectedSignature)throw new Error('저장할 코디가 변경되었어요. 다시 확인해 주세요.');if(!state.selection||!state.selection.some(s=>s.item)||!state.applied)throw new Error('먼저 옷이 포함된 코디를 준비해 주세요.');
  const result=state.showOriginal?null:state.result;const mismatch=!!result&&!fittingMatchesSelection(state,sample);if(mismatch&&!allowMismatch)throw new Error('현재 코디와 다른 피팅입니다. 확인 후 저장해 주세요.');
  const before=lookStateSignature(state);
  const guard=()=>{const current=store.read();if(lookStateSignature(current)!==before)throw new Error('저장할 코디가 변경되었어요. 다시 확인해 주세요.');};
  const image=result?.image??state.model??await loadSample();guard();
  const conditions=structuredClone({weather:state.weather??state.applied.weather,occasion:state.occasion??state.applied.occasion,mood:state.mood??state.applied.mood,note:state.note??state.applied.note??''});
  const look:Look={id:ids.next(),name,time:clock.now(),selection:structuredClone(state.selection),applied:structuredClone(state.applied),conditions,image,imageLabel:result?'가져온 피팅':state.model?'나의 기준 모델':'기준 모델 · 예시',fittingStatus:result?(mismatch?'mismatch':'match'):'none',...(result?(result.modelId?{modelId:result.modelId}:{}):{modelId:state.modelId??(state.model?'legacy-model':'sample-model')}),...(result?{fittingId:result.id,fittingSnapshot:structuredClone(result)}:{})};
  if(!await store.write({looks:[look,...state.looks]},guard))throw new Error('코디를 저장하지 못했어요.');return look;
 }};
}
