import type {FittingResult,FittingState,FittingStore} from './import.js';
/** Remove a single fitting; saved looks and child images remain independent snapshots. */
export async function deleteFitting(store:FittingStore,target:FittingResult,confirmed:boolean,expected?:FittingState):Promise<boolean>{
 if(!confirmed)return false;
 const state=store.read(), snapshot=expected??{...state};
 const guard=()=>{const now=store.read();if(now.result!==snapshot.result||now.fittingHistory!==snapshot.fittingHistory||now.base!==snapshot.base||now.baseResultId!==snapshot.baseResultId)throw new Error('피팅 이력이 변경되었어요. 다시 확인해 주세요.');};
 guard();const history=snapshot.fittingHistory??[];if(target!==snapshot.result&&!history.includes(target))throw new Error('삭제할 피팅을 찾을 수 없습니다.');
 const detach=(fit:FittingResult)=>target.id&&fit.parentId===target.id?{...fit,parentId:null,parentDeleted:true}:fit;
 const current=snapshot.result===target?null:snapshot.result?detach(snapshot.result):null;
 const resetBase=!!snapshot.base&&((!!target.id&&snapshot.baseResultId===target.id)||(!snapshot.baseResultId&&snapshot.base===target.image));
 const patch={fittingHistory:history.filter(fit=>fit!==target).map(detach),result:current,...(snapshot.result===target?{showOriginal:true}:{}),...(resetBase?{base:null,baseResultId:null}:{})};
 if(!await store.write(patch,guard))throw new Error('피팅 결과를 삭제하지 못했어요. 기존 결과는 유지됩니다.');return true;
}
