import type {FittingResult} from '../fitting/import.js';
export interface ModelEntry {id:string;image:string;blob:Blob|null;preview:Blob|null}
export interface ModelState {model:string|null;modelId?:string;modelBlob?:Blob|null;modelPreview?:Blob|null;models?:ModelEntry[];result?:FittingResult|null;modelHistory?:unknown[]}
export function listModels(state:ModelState):ModelEntry[]{
 const entries=state.models??[];if(!state.model||entries.some(entry=>entry.id===(state.modelId??'legacy-model')))return [...entries];
 return [...entries,{id:state.modelId??'legacy-model',image:state.model,blob:state.modelBlob??null,preview:state.modelPreview??null}];
}
function switchTo(state:ModelState,entry:ModelEntry|null){return {model:entry?.image??null,modelId:entry?.id??'sample-model',modelBlob:entry?.blob??null,modelPreview:entry?.preview??null,result:state.result?{...state.result,stale:true}:null,base:null,baseResultId:null,showOriginal:true};}
export function addModel(state:ModelState,entry:ModelEntry,_sample:string){const models=listModels(state);if(!entry.id||models.some(x=>x.id===entry.id))throw new Error('모델 ID가 중복됩니다.');return {models:[...models,entry],...switchTo(state,entry)};}
export function selectModel(state:ModelState,id:string,_sample:string){const models=listModels(state);const entry=id==='sample-model'?null:models.find(x=>x.id===id);if(entry===undefined)throw new Error('모델을 찾을 수 없습니다.');const active=state.model?(state.modelId??'legacy-model'):'sample-model';if(active===id)return {models};return {models,...switchTo(state,entry)};}
export function deleteModel(state:ModelState,id:string,confirmed:boolean,_sample:string){if(!confirmed)return null;const models=listModels(state);if(!models.some(x=>x.id===id))throw new Error('모델을 찾을 수 없습니다.');return {models:models.filter(x=>x.id!==id),...(state.modelId===id||(!state.modelId&&id==='legacy-model')?switchTo(state,null):{})};}
