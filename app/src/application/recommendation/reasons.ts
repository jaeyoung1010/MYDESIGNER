type Item={id:string;name:string;type:string;photos:string[]};
type Applied={origin?:string;response?:{weatherReason?:string;items?:{category:string;itemId:string;reason:string}[]};recommendationSnapshots?:Item[]}|null;
export function recommendationReasons(applied:Applied,slot:{type:string;item:Item|null}){
 const response=applied?.response;if(!response||!['chatgpt_manual','chatgpt_manual_modified','chatgpt_api','chatgpt_api_modified'].includes(applied?.origin??''))return {weather:'',item:''};
 const old=Array.isArray(response.items)?response.items.find(entry=>entry?.category===slot.type):undefined,snapshot=Array.isArray(applied?.recommendationSnapshots)?applied.recommendationSnapshots.find(entry=>entry?.id===old?.itemId):undefined;
 let item='';if(slot.item&&old){if(slot.item.id!==old.itemId)item='교체한 옷에는 기존 추천 이유가 적용되지 않아요.';else if(snapshot&&(slot.item.name!==snapshot.name||slot.item.type!==snapshot.type||JSON.stringify(slot.item.photos)!==JSON.stringify(snapshot.photos)))item='옷 정보가 변경되어 기존 추천 이유를 다시 확인해 주세요.';else if(!snapshot)item=typeof old.reason==='string'?`기존 추천 이유: ${old.reason} · 현재 옷의 변경 여부를 확인해 주세요.`:'';else item=typeof old.reason==='string'?old.reason:'';}
 return {weather:typeof response.weatherReason==='string'?response.weatherReason:'',item};
}
