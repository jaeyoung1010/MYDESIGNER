import { prepareRecommendation, type BriefInput, type RecommendationDraft } from '../application/recommendation/prepare.js';
import { recommendationPrompt } from '../adapters/ai/manual-recommendation.js';
import { CATEGORIES } from '../domain/types.js';
import { parseRecommendation } from '../domain/recommendation-parser.js';
import { applyRecommendation, recommendationDifferences, reviewStateSignature } from '../application/recommendation/apply.js';
import type { Item } from '../application/wardrobe/wardrobe.js';
interface PhotoAttachment {itemId:string; index:number; src:string; name:string}
interface SavedDraft {draft:RecommendationDraft; photos:PhotoAttachment[]}
interface Dependencies {read():BriefInput & {items:Item[];selection:{type:string;item:Item|null}[]|null;result:({stale:boolean}&Record<string,unknown>)|null;applied:unknown;recommendationDraft?:SavedDraft};write(patch:object,message:string,guard?:()=>void):Promise<boolean>;nextId():string;notify(message:string):void;onApplied():void}
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function installRecommendation(deps:Dependencies):void {
 const button=document.querySelector<HTMLButtonElement>('#recommend')!;
 const local=document.createElement('button'); local.id='localRecommend'; local.type='button';local.className='btn light full';local.textContent='보유 옷으로 간단히 조합하기';button.after(local);
 local.onclick=button.onclick;button.onclick=()=>open();document.querySelector<HTMLButtonElement>('#another')!.onclick=()=>open();button.textContent='ChatGPT 추천 요청 준비 →';
 const hint=document.querySelector<HTMLElement>('#noteCount')?.parentElement;if(hint)hint.innerHTML='메모는 선택 사항이며 요청 자료에 포함됩니다. <span id="noteCount">0 / 500</span>';
 const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','exchangeTitle');document.body.append(dialog);
 let dirty=false,busy=false,choiceDirty=false,responseText='';
 function requestClose(){if(busy)return false;if(!dirty)return true;return confirm('저장하지 않은 선택을 버릴까요? 저장된 초안은 유지됩니다.');}
 dialog.addEventListener('cancel',e=>{if(!requestClose())e.preventDefault();});
 window.addEventListener('beforeunload',e=>{if(dialog.open&&dirty){e.preventDefault();e.returnValue='';}});
 function close(){if(requestClose()){dirty=false;dialog.close();}}
 function open(){
  const state=deps.read();const existing=state.recommendationDraft;
  dialog.innerHTML=`<div class="dialog-inner"><div class="dialog-header"><h2 id="exchangeTitle">ChatGPT 추천 요청 준비</h2><button type="button" class="x" id="exchangeClose" aria-label="닫기">×</button></div><p class="hint">아래 내용을 확인한 뒤 직접 복사해 ChatGPT에 붙여넣어 주세요. 위치 좌표와 주소는 포함되지 않습니다. 사진은 선택 후 직접 저장하고 첨부해야 합니다.</p><div id="exchangePreview"></div><form id="exchangeForm" aria-labelledby="exchangeTitle"><p><strong>현재 조건</strong><br>${state.weather?`${esc(state.weather.temp)}° · ${esc(state.weather.condition)} · 습도 ${esc(state.weather.humidity)}%`:'날씨를 먼저 설정해 주세요.'} / ${esc(state.occasion)} / ${esc(state.mood)}<br>메모: ${esc(state.note || '없음')}</p><fieldset><legend>전송할 옷과 사진</legend>${state.items.length?state.items.map((item,i)=>`<div class="panel-note"><label><input type="checkbox" name="include" value="${i}" checked> ${esc(item.name)} · ${esc(item.type)} · ID ${esc(item.id)}</label> <label><input type="checkbox" name="excludeItem" value="${i}"> 추천에서 제외</label><div>${item.photos.map((_,j)=>`<label><input type="checkbox" name="photo" value="${i}:${j}"> 사진 ${j+1}</label> `).join('')}</div></div>`).join(''):'옷을 먼저 등록해 주세요.'}</fieldset><fieldset><legend>추천에서 제외할 분류</legend>${CATEGORIES.map((category,i)=>`<label><input type="checkbox" name="excludeCategory" value="${i}"> ${esc(category)}</label> `).join('')}</fieldset><p id="exchangeError" role="status" tabindex="-1"></p><button type="submit" class="btn">요청문 만들고 초안 저장</button></form></div>`;
  const form=dialog.querySelector<HTMLFormElement>('#exchangeForm')!,preview=dialog.querySelector<HTMLElement>('#exchangePreview')!;
  dialog.querySelector<HTMLButtonElement>('#exchangeClose')!.onclick=close;
  form.onchange=()=>{dirty=true;choiceDirty=true;const status=preview.querySelector<HTMLElement>('#copyStatus');if(status)status.textContent='선택이 변경되었어요. 요청문을 다시 만들어 주세요.';};
  if(existing)show(existing,preview,'이전에 저장한 초안입니다. 현재 조건과 다를 수 있습니다.');
  form.onsubmit=async e=>{e.preventDefault();if(busy)return;const indexes=(name:string)=>Array.from(form.querySelectorAll<HTMLInputElement>(`[name="${name}"]:checked`)).map(x=>Number(x.value));
   const include=indexes('include').map(i=>state.items[i].id),excludeItems=indexes('excludeItem').map(i=>state.items[i].id),excludeCategories=indexes('excludeCategory').map(i=>CATEGORIES[i]);
   const photos=Array.from(form.querySelectorAll<HTMLInputElement>('[name="photo"]:checked')).map(x=>{const [i,j]=x.value.split(':').map(Number);const item=state.items[i];return {itemId:item.id,index:j,src:item.photos[j],name:item.name};}).filter(p=>include.includes(p.itemId));
   try {
    const draft=prepareRecommendation(state,{include,excludeItems,excludeCategories,photos:photos.map(p=>p.itemId)},{next:deps.nextId},{now:Date.now});
    const saved={draft,photos};busy=true;form.inert=true;
    if(!await deps.write({recommendationDraft:saved},'추천 초안을 저장했어요.'))throw new Error('초안을 저장하지 못했어요.');
    dirty=false;choiceDirty=false;show(saved,preview,'저장된 요청 자료를 확인하고 복사해 주세요.');
   } catch(error){const msg=dialog.querySelector<HTMLElement>('#exchangeError')!;msg.textContent=error instanceof Error?error.message:'초안을 만들지 못했어요.';msg.focus();}
   finally{busy=false;form.inert=false;}
  };
  dirty=false;choiceDirty=false;dialog.showModal();
 }
 function show(saved:SavedDraft,preview:HTMLElement,label:string){
  preview.innerHTML=`<section class="panel-note"><p>${esc(label)}</p><p>요청 ID: ${esc(saved.draft.requestId)} · ${esc(saved.draft.occasion)} · ${esc(saved.draft.mood)} · ${esc(saved.draft.weather.temp)}°${saved.draft.weatherStale?' · 60분 이상 지난 날씨':''}<br>메모: ${esc(saved.draft.note||'없음')}</p><p>전송 옷: ${saved.draft.items.map(i=>`${esc(i.name)} (${esc(i.id)})`).join(', ')}<br>제외 옷 ID: ${saved.draft.excludedItemIds.map(esc).join(', ')||'없음'} / 제외 분류: ${saved.draft.excludedCategories.map(esc).join(', ')||'없음'}</p><p>선택한 사진은 아래에서 저장한 뒤 ChatGPT에 직접 첨부해 주세요.</p><div>${saved.photos.map(p=>`<a href="${esc(p.src)}" download="${esc(p.name)}-${p.index+1}.${p.src.startsWith('data:image/jpeg')?'jpg':p.src.startsWith('data:image/webp')?'webp':'png'}">${esc(p.name)} 사진 ${p.index+1} 저장</a><br>`).join('')||'선택한 사진 없음'}</div><label class="field">추천 요청문<textarea id="recommendationPrompt" readonly rows="9"></textarea></label><div class="buttons"><button type="button" class="btn light" id="copyRecommendation" command="--copy" commandfor="recommendationPrompt">요청문 복사</button><a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT 열기 ↗</a></div><p id="copyStatus" role="status"></p><label class="field">ChatGPT 응답 JSON<textarea id="recommendationResponse" rows="8" aria-describedby="responseStatus"></textarea></label><button type="button" class="btn light" id="reviewResponse">응답 검증하고 검토</button><p id="responseStatus" role="status" tabindex="-1"></p><div id="responseReview"></div></section>`;
  const text=preview.querySelector<HTMLTextAreaElement>('#recommendationPrompt')!,copy=preview.querySelector<HTMLButtonElement>('#copyRecommendation')!,status=preview.querySelector<HTMLElement>('#copyStatus')!;
  text.value=recommendationPrompt(saved.draft)+`\n\n별도 첨부 예정 사진: ${saved.photos.map(p=>`${p.itemId}의 ${p.index+1}번`).join(', ')||'없음'}`;
  const copyText=async()=>{if(choiceDirty){status.textContent='선택이 변경되었어요. 요청문을 다시 만들어 주세요.';return;}try{await navigator.clipboard.writeText(text.value);status.textContent='요청문을 복사했어요.';}catch{text.focus();text.select();status.textContent='복사하지 못했어요. 선택된 요청문을 직접 복사해 주세요.';}};
  if('CommandEvent' in window)text.addEventListener('command',event=>{if((event as Event & {command:string}).command==='--copy')void copyText();});else copy.onclick=()=>void copyText();
  const input=preview.querySelector<HTMLTextAreaElement>('#recommendationResponse')!, review=preview.querySelector<HTMLElement>('#responseReview')!, responseStatus=preview.querySelector<HTMLElement>('#responseStatus')!;
  input.value=responseText;input.oninput=()=>{responseText=input.value;dirty=true;review.replaceChildren();responseStatus.textContent='';input.removeAttribute('aria-invalid');};
  preview.querySelector<HTMLButtonElement>('#reviewResponse')!.onclick=()=>{
   try {
    if(choiceDirty)throw new Error('선택이 변경되었어요. 요청문을 다시 만들어 주세요.');
    const current=deps.read();if(current.recommendationDraft?.draft.requestId!==saved.draft.requestId)throw new Error('새 요청이 준비되어 이전 응답을 사용할 수 없습니다.');
    const parsed=parseRecommendation(input.value,saved.draft,current.items), differences=recommendationDifferences(saved.draft,current), reviewed=reviewStateSignature(current);
    review.replaceChildren();
    const paragraph=(label:string,value:string)=>{const p=document.createElement('p');p.textContent=`${label}: ${value || '없음'}`;review.append(p);};
    paragraph('인식한 조건',parsed.understood.join(' / '));paragraph('불확실한 점',parsed.uncertain.join(' / '));paragraph('날씨 이유',parsed.weatherReason);paragraph('부족한 분류',parsed.missingCategories.join(' / '));
    for(const item of parsed.items){const found=current.items.find(x=>x.id===item.itemId);paragraph(`${item.category} · ${found?.name ?? item.itemId}`,item.reason);}
    if(differences.length)paragraph('요청 후 변경',differences.join(' / '));if(!saved.draft.wardrobeSnapshot)paragraph('이전 초안','요청 당시 사진과 전체 옷장 변경은 비교할 수 없습니다.');
    const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';label.append(check,document.createTextNode(' 인식된 조건과 불확실성, 변경 사항을 확인했습니다.'));review.append(label);
    const apply=document.createElement('button');apply.type='button';apply.className='btn';apply.textContent='확인한 추천 적용';review.append(apply);
    apply.onclick=async()=>{if(!check.checked){responseStatus.textContent='조건과 변경 사항을 확인해 주세요.';responseStatus.focus();return;}if(busy)return;busy=true;apply.disabled=true;
     try {await applyRecommendation({read:deps.read,write:(patch,guard)=>deps.write(patch,'추천을 적용했어요.',guard)},saved.draft,input.value,reviewed);dirty=false;responseText=input.value;dialog.close();deps.onApplied();}
     catch(error){responseStatus.textContent=error instanceof Error?error.message:'추천을 적용하지 못했습니다.';responseStatus.focus();}finally{busy=false;apply.disabled=false;}
    };
    responseStatus.textContent='검증했습니다. 내용을 확인한 뒤 적용해 주세요.';input.removeAttribute('aria-invalid');
   }catch(error){review.replaceChildren();responseStatus.textContent=error instanceof Error?error.message:'응답을 확인해 주세요.';input.setAttribute('aria-invalid','true');responseStatus.focus();}
  };

 }
}
