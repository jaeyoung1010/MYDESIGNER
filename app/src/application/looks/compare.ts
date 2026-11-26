import type {Look} from './save-look.js';
import type {FittingItem,FittingResult} from '../fitting/import.js';
type Entry={kind:'look';value:Look}|{kind:'fitting';value:FittingResult};
export function compareEntries(entries:Entry[],current:FittingItem[]){
 return entries.map(entry=>{const value=entry.value;const items=entry.kind==='look'?entry.value.selection.flatMap(slot=>slot.item?[slot.item]:[]):entry.value.itemSnapshots??[];return {kind:entry.kind,id:value.id,image:value.image,time:value.time,modelId:entry.kind==='fitting'?entry.value.modelId:entry.value.modelId??entry.value.fittingSnapshot?.modelId,modelLabel:entry.kind==='fitting'?entry.value.modelLabel:entry.value.fittingSnapshot?.modelLabel,conditions:entry.kind==='look'?(entry.value.conditions??entry.value.applied):null,items:items.map(item=>({...structuredClone(item),removed:!current.some(existing=>existing.id===item.id)}))};});
}
