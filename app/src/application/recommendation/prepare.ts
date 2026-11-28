import { validateNote } from '../../domain/validation.js';
import { CATEGORIES } from '../../domain/types.js';
import { seasonForDate, weatherAge } from '../weather/weather-coordinator.js';
import type { ManualWeather } from '../weather/manual-weather.js';
import { inferStyleTags, type StyleTag } from '../wardrobe/style-tags.js';
export interface BriefItem {id:string;name:string;type:string;photos:string[];styles?:readonly StyleTag[]}
export interface BriefInput {weather:(ManualWeather & {observedAt?:number;appliedAt?:number})|null;occasion:string;mood:string;note:string;items:BriefItem[]}
export interface Choices {include:string[];excludeItems:string[];excludeCategories:string[];photos:string[]}
export interface ItemFingerprint {id:string;name:string;category:string;photos:string[]}
export function fingerprintItems(items:readonly BriefItem[]):ItemFingerprint[] {
 const hash=(text:string)=>{let a=2166136261,b=0x9e3779b9;for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,2246822519);}return `${text.length}:${a>>>0}:${b>>>0}`;};
 return items.map(item=>({id:item.id,name:item.name,category:item.type,photos:item.photos.map(hash)})).sort((a,b)=>a.id.localeCompare(b.id));
}
export interface RecommendationDraft {wardrobeSnapshot?:ItemFingerprint[];schemaVersion:1;requestId:string;createdAt:number;weather:NonNullable<BriefInput['weather']>;weatherStale:boolean;season:string;occasion:string;mood:string;note:string;items:{id:string;name:string;category:string;styles:StyleTag[]}[];excludedItemIds:string[];excludedCategories:string[];photoItemIds:string[]}
export function prepareRecommendation(input:BriefInput, choices:Choices, ids:{next():string}, clock:{now():number}):RecommendationDraft {
 if(!input.weather)throw new Error('먼저 날씨를 설정해 주세요.');
 const note=validateNote(input.note);if(!input.occasion || !input.mood)throw new Error('일정과 무드를 선택해 주세요.');
 const included=input.items.filter(item=>choices.include.includes(item.id));if(!included.length)throw new Error('전송할 옷을 한 개 이상 선택해 주세요.');
 const excludedItemIds=included.filter(item=>choices.excludeItems.includes(item.id)).map(item=>item.id);
 const excludedCategories=CATEGORIES.filter(category=>choices.excludeCategories.includes(category));
 if(!included.some(item=>!excludedItemIds.includes(item.id)&&!excludedCategories.includes(item.type as typeof CATEGORIES[number])))throw new Error('제외되지 않은 옷을 한 개 이상 선택해 주세요.');
 const now=clock.now();const w=input.weather;
 return {wardrobeSnapshot:fingerprintItems(input.items),schemaVersion:1,requestId:ids.next(),createdAt:now,weather:{temp:w.temp,humidity:w.humidity,condition:w.condition,source:w.source,time:w.time,observedAt:w.observedAt,appliedAt:w.appliedAt},weatherStale:weatherAge(w,now),season:seasonForDate(new Date(now)),occasion:input.occasion,mood:input.mood,note,items:included.map(({id,name,type,styles})=>({id,name,category:type,styles:inferStyleTags({name,type,styles})})),excludedItemIds,excludedCategories,photoItemIds:included.filter(item=>choices.photos.includes(item.id)).map(item=>item.id)};
}
