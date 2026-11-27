import type { FittingResult,FittingState } from './import.js';
export function selectFittingBase(state:FittingState,result:FittingResult,ids:{next():string},sample:string) {
 const modelImage=state.model??sample;
 if((result.modelImage&&result.modelImage!==modelImage)||(result.modelId&&result.modelId!==(state.modelId??(state.model?'legacy-model':'sample-model'))))throw new Error('현재 모델과 다른 모델의 피팅입니다.');
 const id=result.id??ids.next(),updated={...result,id,modelImage:result.modelImage??modelImage,modelId:result.modelId??state.modelId??(state.model?'legacy-model':'sample-model'),inheritedUnknown:!!result.inheritedUnknown||!result.modelImage||!result.itemSnapshots};
 const history=(state.fittingHistory??[]).map(entry=>entry===result?updated:entry);
 return {base:updated.image,baseResultId:id,fittingHistory:history,...(state.result===result?{result:updated}:{})};
}
export function originalFittingBase(){return {base:null,baseResultId:null,showOriginal:true};}
