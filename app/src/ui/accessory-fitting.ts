import { fittingImageData } from '../adapters/ai/fitting-request.js';
import { showFittingLoading } from './fitting-loading.js';

const categories = ['안경', '귀걸이', '목걸이'] as const;
type Category = typeof categories[number];
interface AccessoryItem { id:string; type:string; name:string; photos:string[] }
let readWardrobe: () => AccessoryItem[] = () => [];
let refreshWardrobe = () => {};
export function setAccessoryItemsSource(read: () => AccessoryItem[]): void { readWardrobe = read; refreshWardrobe(); }

export function installAccessoryFitting(panel: HTMLElement): {enter: () => void; leave: () => void} {
 panel.innerHTML = `<div class="kicker">YOUR ACCESSORY ROOM</div><h2>어떤 액세서리를 착용해 볼까요?</h2><p class="card-description">안경, 귀걸이, 목걸이 중 원하는 아이템을 골라 피팅을 만들어 보세요.</p><div class="small-title">피팅할 액세서리 선택</div><p class="hint">사진을 선택하거나 다시 눌러 해제하세요. 선택만으로는 요금이 발생하지 않아요.</p><div class="fit-categories" id="accessoryCategories" role="group" aria-label="액세서리 분류"></div><div id="accessoryList" class="fit-list" aria-label="액세서리 목록"></div><div class="accessory-empty" id="accessoryEmpty"></div><div class="fit-choices"><div id="accessoryChoiceSummary" aria-live="polite"></div></div><button type="button" id="accessoryGenerate" class="btn full"><img class="chatgpt-mark" src="./public/assets/chatgpt-logo.png" alt="" aria-hidden="true" width="24" height="24"><span>ChatGPT를 이용한 액세서리 피팅 만들기 (유료)</span></button><p class="hint">버튼을 누르면 현재 모델 사진과 선택한 액세서리 사진이 OpenAI에 전송되며 API 요금이 발생해요.</p><p id="accessoryStatus" class="hint" role="status"></p><div class="panel-note"><div class="small-title">기준 이미지</div><p class="hint">왼쪽에 표시된 현재 모델 사진을 기준으로 만들어요. 결과는 자동 저장되지 않으니 필요하면 내려받아 주세요.</p><div class="buttons"><button type="button" class="btn light" id="accessoryRestore" disabled>이전 모델 사진으로 돌아가기</button><a class="btn light" id="accessoryDownload" download="accessory-fitting.png" hidden>피팅 사진 저장</a></div></div>`;
 const get = <T extends HTMLElement>(selector: string) => panel.querySelector<T>(selector)!;
 const status = get<HTMLElement>('#accessoryStatus');
 const mainStage = document.querySelector<HTMLImageElement>('#modelImg')!;
 const stage = document.createElement('img');
 stage.id = 'accessoryModelImg'; stage.alt = '액세서리 피팅 기준 모델'; stage.hidden = true;
 stage.src = './public/assets/accessory-model-shoulders.png';
 mainStage.after(stage);
 const label = document.querySelector<HTMLElement>('#imageLabel')!, stageStatus = document.querySelector<HTMLElement>('#stageStatus')!;
 const originalButton = document.querySelector<HTMLButtonElement>('#showOriginal')!;
 const generate = get<HTMLButtonElement>('#accessoryGenerate'), restore = get<HTMLButtonElement>('#accessoryRestore'), download = get<HTMLAnchorElement>('#accessoryDownload');
 let category: Category = '안경', controller: AbortController | null = null, serial = 0;
 const selected: Partial<Record<Category,string>> = {};
 let previous: {src: string; alt: string; label: string; status: string; originalDisabled: boolean} | null = null;
 let resultImage: string | null = null;
 let mainLabels: {label: string; status: string; originalDisabled: boolean} | null = null;
 function restoreStage() {
  if (previous && resultImage && stage.getAttribute('src') === resultImage) {
   stage.src = previous.src; stage.alt = previous.alt; label.textContent = previous.label; stageStatus.textContent = previous.status; originalButton.disabled = previous.originalDisabled;
  } else if (previous) originalButton.disabled = previous.originalDisabled;
  previous = null; resultImage = null; restore.disabled = true; download.hidden = true; download.removeAttribute('href');
 }
 function cancel() { serial++; controller?.abort(); controller = null; generate.disabled=false; }
 function render() {
  const items=readWardrobe().filter(item=>categories.some(type=>type===item.type) && item.photos?.[0]);
  for (const type of categories) if(selected[type]&&!items.some(item=>item.id===selected[type]&&item.type===type)) delete selected[type];
  const group = get<HTMLElement>('#accessoryCategories'); group.replaceChildren();
  const icons: Record<Category,string> = {'안경':'<svg viewBox="0 0 24 24"><circle cx="6.5" cy="12" r="3.5"/><circle cx="17.5" cy="12" r="3.5"/><path d="M10 12h4M3 10 1 9m20 1 2-1"/></svg>','귀걸이':'<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><path d="M12 7v3m-4 4a4 4 0 1 0 8 0c0-2-2-4-4-4s-4 2-4 4Z"/></svg>','목걸이':'<svg viewBox="0 0 24 24"><path d="M5 3v3c0 5 2 8 7 10 5-2 7-5 7-10V3"/><path d="m12 15-2 3 2 3 2-3-2-3Z"/></svg>'};
  for (const type of categories) { const button = document.createElement('button'); button.type='button'; button.className='fit-category'; button.setAttribute('aria-pressed',String(category===type)); button.innerHTML=`<span class="fit-category-icon" aria-hidden="true">${icons[type]}</span><span>${type}</span><small>${items.filter(item=>item.type===type).length}</small>`; button.onclick=()=>{ if(controller) return; category=type; render(); get<HTMLButtonElement>(`#accessoryCategories button[data-category="${type}"]`).focus(); }; button.dataset.category=type; group.append(button); }
  const list=get<HTMLElement>('#accessoryList'); list.replaceChildren();
  items.forEach(item=>{ if(item.type!==category)return; const button=document.createElement('button'); button.type='button'; button.dataset.itemId=item.id; button.setAttribute('aria-pressed',String(selected[category]===item.id)); const image=document.createElement('img'); image.src=item.photos[0]; image.alt=''; const text=document.createElement('span'); text.textContent=item.name; const type=document.createElement('small'); type.textContent=item.type; button.append(image,text,document.createElement('br'),type); button.onclick=()=>{ if(controller)return; if(selected[category]===item.id)delete selected[category];else selected[category]=item.id; render(); Array.from(list.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.dataset.itemId===item.id)?.focus(); }; list.append(button); });
  const empty=get<HTMLElement>('#accessoryEmpty'); empty.hidden=items.some(item=>item.type===category); empty.textContent=`등록된 ${category}이(가) 없어요. My Closet에서 추가해 주세요.`;
  const summary=get<HTMLElement>('#accessoryChoiceSummary'); summary.replaceChildren();
  for(const type of categories){const item=items.find(x=>x.id===selected[type]&&x.type===type); const row=document.createElement('div'); const copy=document.createElement('div'); copy.className='fit-choice-copy'; const heading=document.createElement('span');heading.textContent=`${type} · 선택`; const value=document.createElement('strong');value.textContent=item?.name||'미선택'; copy.append(heading,value); const clear=document.createElement('button');clear.type='button';clear.className='fit-choice-clear';clear.textContent='선택 안함';clear.setAttribute('aria-label',`${type} 선택 안함`);clear.disabled=!item||!!controller;clear.onclick=()=>{delete selected[type];render();};row.append(copy,clear);summary.append(row);}
 }
 refreshWardrobe=render;
 const closetCount=document.querySelector('#closetCount');
 if(closetCount) new MutationObserver(() => { if(!panel.hidden && !controller) render(); }).observe(closetCount,{childList:true,subtree:true,characterData:true});
 restore.onclick = () => { restoreStage(); status.textContent='이전 모델 사진으로 돌아갔어요.'; };
 generate.onclick = async () => {
  if(controller)return;
  const chosen=categories.flatMap(type=>{const item=readWardrobe().find(x=>x.id===selected[type]&&x.type===type&&x.photos?.[0]);return item?[{id:item.id,category:type,photo:item.photos[0]}]:[];});
  if(!chosen.length){status.textContent='먼저 액세서리를 선택해 주세요.';return;}
  const baseSrc=stage.getAttribute('src'); if(!baseSrc){status.textContent='기준 모델 사진을 찾지 못했어요.';return;}
  const snapshot={src:baseSrc,alt:stage.alt,label:label.textContent||'',status:stageStatus.textContent||'',originalDisabled:originalButton.disabled};
  const localController=new AbortController(); controller=localController; const current=++serial; generate.disabled=true; render(); status.textContent='액세서리 피팅을 만들고 있어요. 잠시만 기다려 주세요.';
  const hide=showFittingLoading('액세서리를 착용한 모습을 만들고 있어요');
  const timer=window.setTimeout(()=>localController.abort(),240000);
  try {
   const [model,...photos]=await Promise.all([fittingImageData(baseSrc,{signal:localController.signal}),...chosen.map(item=>fittingImageData(item.photo,{signal:localController.signal}))]);
   const settingsResponse=await fetch('/api/settings/openai',{cache:'no-store',signal:localController.signal}); const settings=await settingsResponse.json();
   if(!settingsResponse.ok||!settings.configured)throw new Error(settings.error||'설정에서 OpenAI API 키를 연결해 주세요.');
   const response=await fetch('/api/accessory-fitting',{method:'POST',headers:{'content-type':'application/json','x-mydesigner-token':settings.token},body:JSON.stringify({model,items:chosen.map((item,index)=>({category:item.category,photo:photos[index]}))}),signal:localController.signal});
   const data=await response.json().catch(()=>({})); if(!response.ok)throw new Error(data.error||'피팅 이미지를 만들지 못했어요.');
   if(current!==serial || stage.getAttribute('src')!==baseSrc || chosen.some(item=>!readWardrobe().some(x=>x.id===item.id&&x.type===item.category&&x.photos?.[0]===item.photo)))throw new Error('기준 이미지나 액세서리가 변경되어 결과를 적용하지 않았어요.');
   if(typeof data.image!=='string'||!/^data:image\/png;base64,/.test(data.image))throw new Error('피팅 결과를 읽지 못했어요.');
   if (!previous) previous=snapshot;
   const image: string = data.image; resultImage=image; stage.src=image; stage.alt='액세서리 피팅 결과'; label.textContent='AI 액세서리 피팅'; stageStatus.textContent='선택한 액세서리 피팅 결과'; originalButton.disabled=true;
   restore.disabled=false; download.href=image; download.hidden=false; status.textContent='완성된 피팅을 확인해 주세요. 필요하면 사진을 저장해 주세요.';
  } catch(error) { if(current===serial)status.textContent=localController.signal.aborted?'요청이 취소되었거나 시간이 초과됐어요.':error instanceof Error?error.message:'피팅을 만들지 못했어요.'; }
  finally { clearTimeout(timer); hide(); if(controller===localController){controller=null;generate.disabled=false;render();} }
 };
 render();
 return {
  enter: () => {
   render();
   if (mainLabels) return;
   mainLabels = {label: label.textContent || '', status: stageStatus.textContent || '', originalDisabled: originalButton.disabled};
   stage.hidden = false;
   label.textContent = resultImage ? 'AI 액세서리 피팅' : '액세서리 기준 모델';
   stageStatus.textContent = resultImage ? '선택한 액세서리 피팅 결과' : '얼굴과 어깨 기준 사진';
   if (resultImage) originalButton.disabled = true;
  },
  leave: () => {
   cancel(); stage.hidden = true;
   if (mainLabels) { label.textContent = mainLabels.label; stageStatus.textContent = mainLabels.status; originalButton.disabled = mainLabels.originalDisabled; mainLabels = null; }
  }
 };
}
