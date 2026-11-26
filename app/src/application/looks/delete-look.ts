import type { Look } from './save-look.js';
export async function deleteLook(store:{read():{looks:Look[]};write(patch:object,guard?:()=>void):Promise<boolean>},id:string):Promise<void>{
 const state=store.read(),oldLooks=state.looks;if(!oldLooks.some(look=>look.id===id))throw new Error('코디를 찾을 수 없습니다.');
 const guard=()=>{if(store.read().looks!==oldLooks)throw new Error('저장한 코디가 변경되었어요. 다시 시도해 주세요.');};
 if(!await store.write({looks:oldLooks.filter(look=>look.id!==id)},guard))throw new Error('코디를 삭제하지 못했어요.');
}
