import { parseRecommendation } from '../../domain/recommendation-parser.js';
import type { RecommendationDraft } from './prepare.js';
import type { Item } from '../wardrobe/wardrobe.js';
type Slot={type:string;item:Item|null};
interface State {items:Item[];weather:RecommendationDraft['weather']|null;selection:Slot[]|null;result:({stale:boolean}&Record<string,unknown>)|null;applied:unknown;recommendationDraft?:{draft:RecommendationDraft}}
interface Store {read():State;write(patch:object):Promise<boolean>}
export function recommendationDifferences(draft:RecommendationDraft,state:Pick<State,'items'|'weather'>):string[] {
 const differences:string[]=[];if(JSON.stringify(state.weather)!==JSON.stringify(draft.weather))differences.push('날씨가 변경되었습니다.');
 if(draft.items.some(x=>{const now=state.items.find(i=>i.id===x.id);return !now||now.name!==x.name||now.type!==x.category;}))differences.push('옷장 정보가 변경되었습니다.');
 return differences;
}
export function applyRecommendation(store:Store,draft:RecommendationDraft,raw:string):Promise<void> {
 const state=store.read();
 if(state.recommendationDraft&&state.recommendationDraft.draft.requestId!==draft.requestId)throw new Error('새 요청이 준비되어 이전 응답을 적용할 수 없습니다.');
 const response=parseRecommendation(raw,draft,state.items);
 const types=[...new Set([...response.items.map(i=>i.category),...response.missingCategories])];
 const selection=types.map(type=>({type,item:state.items.find(x=>x.id===response.items.find(i=>i.category===type)?.itemId)??null}));
 const applied={weather:{...draft.weather},occasion:draft.occasion,mood:draft.mood,note:draft.note,date:new Date(draft.createdAt).toDateString(),origin:'chatgpt_manual',requestId:draft.requestId,response};
 return store.write({selection,applied,result:state.result?{...state.result,stale:true}:null}).then(ok=>{if(!ok)throw new Error('추천을 저장하지 못했습니다.');});
}
export function replaceSelection(source:readonly Slot[],index:number,id:string,items:readonly Item[]):Slot[] {
 if(!Number.isInteger(index)||!source[index])throw new Error('교체할 항목을 찾지 못했습니다.');const item=items.find(x=>x.id===id);
 if(!item||item.type!==source[index].type)throw new Error('같은 분류의 보유 옷을 선택해 주세요.');
 return source.map((slot,i)=>i===index?{...slot,item}:slot);
}
