export interface FittingItem {id:string;name:string;type:string;photos:string[]}
export interface FittingResult {id?:string;image:string;itemIds:string[];itemSnapshots?:FittingItem[];changedItems?:FittingItem[];modelId?:string;modelLabel?:string;modelImage?:string;parentDeleted?:boolean;parentId?:string|null;time?:number;stale?:boolean;original?:Blob;preview?:Blob;inheritedUnknown?:boolean}
export interface FittingState {items:FittingItem[];model:string|null;modelId?:string;base?:string|null;baseResultId?:string|null;result:FittingResult|null;fittingHistory?:FittingResult[];fitSelections:string[];models?:{id:string}[]}
export interface FittingContext {modelId:string;modelLabel?:string;modelImage:string;base:string|null;parentId:string|null;previousImage:string|null;previousId:string|null;selected:FittingItem[];parentItems:FittingItem[];inheritedUnknown:boolean}
export interface FittingStore {read():FittingState;write(patch:object,guard?:()=>void):Promise<boolean>}
const copyItem=(item:FittingItem):FittingItem=>({id:item.id,name:item.name,type:item.type,photos:[...item.photos]});
export function captureFittingContext(state:FittingState,sample:string):FittingContext {
 if(!state.fitSelections.length)throw new Error('먼저 피팅할 옷을 선택해 주세요.');
 const selected=state.fitSelections.map(id=>{const item=state.items.find(i=>i.id===id);if(!item)throw new Error('선택한 옷을 찾을 수 없습니다.');return copyItem(item);});
 const parent=state.base?(state.result?.id===state.baseResultId?state.result:state.fittingHistory?.find(x=>x.id===state.baseResultId)):null;
 if(state.base&&(!parent||parent.image!==state.base))throw new Error('기준 피팅을 찾을 수 없습니다. 다시 선택해 주세요.');
 if(parent&&((parent.modelImage&&parent.modelImage!==(state.model??sample))||(parent.modelId&&parent.modelId!==(state.modelId??(state.model?'legacy-model':'sample-model')))))throw new Error('현재 모델과 다른 모델의 피팅입니다.');
 const modelId=state.modelId??(state.model?'legacy-model':'sample-model'),index=state.models?.findIndex(model=>model.id===modelId)??-1;
 return {modelId,modelLabel:modelId==='sample-model'?'기준 모델 · 예시':index>=0?`모델 ${index+1}`:undefined,modelImage:state.model??sample,base:state.base??null,parentId:parent?.id??null,previousImage:state.result?.image??null,previousId:state.result?.id??null,selected,parentItems:parent?.itemSnapshots?.map(copyItem)??[],inheritedUnknown:!!parent&&(!parent.itemSnapshots||!!parent.inheritedUnknown)};
}
function signature(context:FittingContext):string{return JSON.stringify(context);}
export function createFittingImport(store:FittingStore,ids:{next():string},clock:{now():number},sample:string) {
 return {async use(context:FittingContext,prepared:{image:string;original:Blob;preview:Blob}):Promise<FittingResult>{
  const previous=store.read(),oldResult=previous.result,oldHistory=previous.fittingHistory;const guard=()=>{const latest=store.read();if(latest.result!==oldResult||latest.fittingHistory!==oldHistory||signature(captureFittingContext(latest,sample))!==signature(context))throw new Error('피팅 선택이나 기준이 변경되었어요. 다시 확인해 주세요.');};guard();
  const old=store.read().result;const combined=context.parentItems.filter(previous=>!context.selected.some(item=>item.type===previous.type)).concat(context.selected).map(copyItem);
  const result:FittingResult={id:ids.next(),image:prepared.image,original:prepared.original,preview:prepared.preview,itemIds:combined.map(item=>item.id),itemSnapshots:combined,changedItems:context.selected.map(copyItem),modelId:context.modelId,modelLabel:context.modelLabel,modelImage:context.modelImage,parentId:context.parentId,time:clock.now(),stale:false,inheritedUnknown:context.inheritedUnknown};
  const history=[...(store.read().fittingHistory??[])];if(old&&!history.some(item=>item.id&&item.id===old.id))history.push(old);
  if(!await store.write({result,fittingHistory:history,showOriginal:false},guard))throw new Error('피팅 결과를 저장하지 못했어요.');return result;
 }};
}
