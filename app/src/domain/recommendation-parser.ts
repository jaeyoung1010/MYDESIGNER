import { CATEGORIES } from './types.js';
export interface RecommendationResponse {schemaVersion:1;requestId:string;understood:string[];uncertain:string[];items:{category:string;itemId:string;reason:string}[];missingCategories:string[];weatherReason:string}
interface Request {schemaVersion:number;requestId:string;items:{id:string;category:string}[];excludedItemIds:string[];excludedCategories:string[]}
interface Owned {id:string;type:string}
const text=(value:unknown):value is string=>typeof value==='string' && value.trim().length>0 && value.length<=3000;
const stringList=(value:unknown):value is string[]=>Array.isArray(value)&&value.length<=100&&value.every(text);
const category=(value:unknown):value is string=>typeof value==='string'&&(CATEGORIES as readonly string[]).includes(value);
export function parseRecommendation(raw:string, request:Request, owned:readonly Owned[]):RecommendationResponse {
 let data:unknown;try{data=JSON.parse(raw)}catch{throw new Error('JSON 형식을 확인해 주세요.');}
 if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('응답은 JSON 객체여야 합니다.');
 const r=data as Record<string,unknown>;
 if(r.schemaVersion!==1||request.schemaVersion!==1)throw new Error('지원하지 않는 응답 버전입니다.');
 if(r.requestId!==request.requestId)throw new Error('요청 ID가 일치하지 않습니다. 현재 요청의 응답을 붙여 넣어 주세요.');
 if(!stringList(r.understood)||!stringList(r.uncertain)||!text(r.weatherReason)||!Array.isArray(r.items)||!r.items.length||r.items.length>CATEGORIES.length||!Array.isArray(r.missingCategories)||!r.missingCategories.every(category))throw new Error('필수 항목이나 형식이 올바르지 않습니다.');
 const used=new Set<string>(),ids=new Set<string>();const items=r.items.map(value=>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('추천 항목 형식이 올바르지 않습니다.');
  const item=value as Record<string,unknown>;
  if(!category(item.category)||!text(item.itemId)||!text(item.reason))throw new Error('추천 항목의 분류, ID와 이유를 확인해 주세요.');
  if(used.has(item.category)||ids.has(item.itemId))throw new Error('같은 분류나 옷이 중복되었습니다.');
  const original=request.items.find(x=>x.id===item.itemId),current=owned.find(x=>x.id===item.itemId);
  if(!original||!current)throw new Error('요청에 없거나 삭제된 옷 ID입니다.');
  if(original.category!==item.category||current.type!==item.category)throw new Error('옷의 분류가 일치하지 않습니다.');
  if(request.excludedItemIds.includes(item.itemId)||request.excludedCategories.includes(item.category))throw new Error('제외한 옷 또는 분류가 포함되어 있습니다.');
  used.add(item.category);ids.add(item.itemId);return {category:item.category,itemId:item.itemId,reason:item.reason};
 });
 const missing=r.missingCategories as string[];
 if(new Set(missing).size!==missing.length||missing.some(x=>used.has(x)))throw new Error('부족 분류가 중복되거나 추천 항목과 겹칩니다.');
 return {schemaVersion:1,requestId:request.requestId,understood:r.understood,uncertain:r.uncertain,items,missingCategories:missing,weatherReason:r.weatherReason};
}
