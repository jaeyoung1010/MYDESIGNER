import { prepareRecommendation, type BriefInput, type RecommendationDraft } from '../application/recommendation/prepare.js';
import { recommendationPrompt } from '../adapters/ai/manual-recommendation.js';
import { CATEGORIES } from '../domain/types.js';
import { parseRecommendation } from '../domain/recommendation-parser.js';
import { applyRecommendation, recommendationDifferences, reviewStateSignature } from '../application/recommendation/apply.js';
import type { Item } from '../application/wardrobe/wardrobe.js';
import { captureFittingContext, createFittingImport, type FittingState } from '../application/fitting/import.js';
import { buildFittingPayload } from '../adapters/ai/fitting-request.js';
import { showFittingLoading } from './fitting-loading.js';
interface PhotoAttachment {itemId:string; index:number; src:string; name:string}
interface SavedDraft {draft:RecommendationDraft; photos:PhotoAttachment[]}
interface Dependencies {read():BriefInput & FittingState & {items:Item[];selection:{type:string;item:Item|null}[]|null;result:({stale:boolean}&Record<string,unknown>&NonNullable<FittingState['result']>)|null;applied:unknown;recommendationDraft?:SavedDraft};write(patch:object,message:string,guard?:()=>void):Promise<boolean>;nextId():string;notify(message:string):void;onApplied():void}
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function installRecommendation(deps:Dependencies):void {
 const button=document.querySelector<HTMLButtonElement>('#recommend')!;
 const local=document.createElement('button'); local.id='localRecommend'; local.type='button';local.className='btn light full';local.textContent='보유 옷으로 간단히 조합하기';button.after(local);
 local.onclick=button.onclick;button.onclick=()=>void automatic();document.querySelector<HTMLButtonElement>('#another')!.onclick=()=>void automatic();button.textContent='ChatGPT를 이용한 AI 코디 추천과 피팅 만들기 (유료)';
 if(!button.querySelector('.chatgpt-mark')){const mark=document.createElement('img');mark.className='chatgpt-mark';mark.src='./public/assets/chatgpt-logo.png';mark.alt='';mark.width=24;mark.height=24;mark.decoding='async';mark.setAttribute('aria-hidden','true');button.prepend(mark);}
 const progress=document.createElement('p');progress.className='hint';progress.setAttribute('role','status');button.after(progress);
 const fee=document.createElement('p');fee.className='hint';fee.textContent='추천과 피팅 생성에 OpenAI API 요금이 발생하며, 모델과 선택한 옷 사진이 OpenAI로 전송됩니다.';progress.after(fee);
 let autoBusy=false;
 async function automatic():Promise<void>{
  if(autoBusy)return;
  const status=(message:string)=>{progress.textContent=message;};
  const sample='./public/assets/model-base.png';
  const input=deps.read();
  let hideLoading = () => {};
  try{
   const include=input.items.filter(item=>['아우터','상의','하의','신발','모자','가방'].includes(item.type)).map(item=>item.id);
   const draft=prepareRecommendation(input,{include,excludeItems:[],excludeCategories:[],photos:[]},{next:deps.nextId},{now:Date.now});
   const snapshot=JSON.stringify({items:draft.wardrobeSnapshot,weather:input.weather,occasion:input.occasion,mood:input.mood,note:input.note,model:input.model,modelId:input.modelId});
   const checkInput=()=>{const now=deps.read();const fresh=prepareRecommendation(now,{include:now.items.filter(item=>['아우터','상의','하의','신발','모자','가방'].includes(item.type)).map(item=>item.id),excludeItems:[],excludeCategories:[],photos:[]},{next:()=>draft.requestId},{now:()=>draft.createdAt});if(JSON.stringify({items:fresh.wardrobeSnapshot,weather:now.weather,occasion:now.occasion,mood:now.mood,note:now.note,model:now.model,modelId:now.modelId})!==snapshot)throw new Error('추천 중 조건이나 옷장, 모델이 변경되었어요. 다시 시도해 주세요.');};
   autoBusy=true;button.disabled=true;status('옷장과 오늘의 조건을 바탕으로 코디를 추천하고 있어요.');
   hideLoading = showFittingLoading('오늘의 코디를 추천하고 있어요');
   const settingsResponse=await fetch('/api/settings/openai',{cache:'no-store'});const settings=await settingsResponse.json();if(!settingsResponse.ok||!settings.configured)throw new Error(settings.error||'설정에서 OpenAI API 키를 연결해 주세요.');
   const post=async(path:string,body:object)=>{const response=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-mydesigner-token':settings.token},body:JSON.stringify(body),signal:AbortSignal.timeout(240000)});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'요청을 완료하지 못했어요.');return data;};
   const beforeChoice=reviewStateSignature(input);
   const answer=await post('/api/recommendation',{prompt:recommendationPrompt(draft)});checkInput();
   if(reviewStateSignature(deps.read())!==beforeChoice)throw new Error('추천 중 코디 또는 피팅이 변경되었어요. 다시 시도해 주세요.');
   const parsed=parseRecommendation(answer.recommendation,draft,deps.read().items);
   const selected=parsed.items.map(item=>deps.read().items.find(x=>x.id===item.itemId)!).filter(Boolean);
   if(!selected.length)throw new Error('피팅할 옷을 추천받지 못했어요.');
   const guard=()=>checkInput();guard();
   if(!await deps.write({recommendationDraft:{draft,photos:[]}},'',guard))throw new Error('추천 준비를 저장하지 못했어요.');
   await applyRecommendation({read:deps.read,write:(patch,g)=>deps.write(patch,'',()=>{guard();g?.();})},draft,answer.recommendation,undefined,'chatgpt_api');
   if(!await deps.write({fitSelections:selected.map(item=>item.id),base:null,baseResultId:null},'',guard))throw new Error('피팅할 옷을 선택하지 못했어요.');
   const context=captureFittingContext(deps.read(),sample);
   status('코디를 추천했어요. 모델이 옷을 입은 이미지를 만들고 있습니다. 잠시 기다려 주세요.');
   hideLoading = showFittingLoading();
   const body=await post('/api/fitting',await buildFittingPayload(context.modelImage,selected));
   if(typeof body.image!=='string'||!body.image.startsWith('data:image/'))throw new Error('피팅 이미지를 읽지 못했어요.');
   const blob=await (await fetch(body.image)).blob();
   const currentSelection=selected.map(item=>item.id).join('|');
   const manager=createFittingImport({read:deps.read,write:(patch,g)=>deps.write(patch,'피팅 이미지가 완성되었어요.',()=>{guard();const current=deps.read();if((current.applied as {requestId?:string}|null)?.requestId!==draft.requestId||current.selection?.flatMap(slot=>slot.item?[slot.item.id]:[]).join('|')!==currentSelection)throw new Error('피팅 생성 중 코디가 변경되었어요. 다시 시도해 주세요.');g?.();})},{next:deps.nextId},{now:Date.now},sample);
   await manager.use(context,{image:body.image,original:blob,preview:blob});
   status('추천 코디와 피팅 이미지가 완성되었어요.');
  }catch(error){status(error instanceof Error?error.message:'추천 또는 피팅을 완료하지 못했어요.');}
  finally{hideLoading();autoBusy=false;button.disabled=false;}
 }
 const hint=document.querySelector<HTMLElement>('#noteCount')?.parentElement;if(hint)hint.innerHTML='메모는 선택 사항이며 요청 자료에 포함됩니다. <span id="noteCount">0 / 500</span>';
 const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','exchangeTitle');document.body.append(dialog);
 let dirty=false,busy=false,choiceDirty=false,responseText='';
 function requestClose(){if(busy)return false;if(!dirty)return true;return confirm('저장하지 않은 선택을 버릴까요? 저장된 초안은 유지됩니다.');}
 dialog.addEventListener('cancel',e=>{if(!requestClose())e.preventDefault();});
 window.addEventListener('beforeunload',e=>{if(dialog.open&&dirty){e.preventDefault();e.returnValue='';}});
 function close(){if(requestClose()){dirty=false;dialog.close();}}
 function open(){
  const state=deps.read();const existing=state.recommendationDraft;
  dialog.innerHTML=`<div class="dialog-inner exchange-dialog"><div class="dialog-header"><h2 id="exchangeTitle">ChatGPT로 코디 추천받기</h2><button type="button" class="x" id="exchangeClose" aria-label="닫기">×</button></div>
  <p class="exchange-intro">아래 3단계만 따라 하세요. 요청문 복사 → ChatGPT에 붙여넣기 → JSON 답변 붙여넣기</p>
  <div class="exchange-steps"><span>1 요청문 만들기</span><span>2 ChatGPT에 보내기</span><span>3 답변 가져오기</span></div>
  <form id="exchangeForm" aria-labelledby="exchangeTitle"><section class="exchange-step"><span class="exchange-number">01</span><div><h3>추천할 조건 확인하기</h3><p>${state.weather?`${esc(state.weather.temp)}° · ${esc(state.weather.condition)} · 습도 ${esc(state.weather.humidity)}%`:'날씨를 먼저 설정해 주세요.'} · ${esc(state.occasion)} · ${esc(state.mood)}</p><p class="hint">메모: ${esc(state.note || '없음')} · 옷장 ${state.items.length}벌</p></div></section>
  <details class="exchange-options"><summary>추천할 옷이나 첨부할 사진 직접 고르기 <span>선택 사항</span></summary><p class="hint">기본적으로 옷장에 있는 모든 옷을 추천에 사용해요. 사진을 보내려면 사진을 선택한 뒤 직접 내려받아 첨부해 주세요.</p><fieldset><legend>추천할 옷</legend>${state.items.length?state.items.map((item,i)=>`<div class="exchange-item"><label><input type="checkbox" name="include" value="${i}" checked> ${esc(item.name)} · ${esc(item.type)}</label> <label><input type="checkbox" name="excludeItem" value="${i}"> 추천에서 제외</label><div>${item.photos.map((_,j)=>`<label><input type="checkbox" name="photo" value="${i}:${j}"> 사진 ${j+1} 저장하기</label> `).join('')}</div></div>`).join(''):'옷을 먼저 등록해 주세요.'}</fieldset><fieldset><legend>추천에서 제외할 분류</legend>${CATEGORIES.map((category,i)=>`<label><input type="checkbox" name="excludeCategory" value="${i}"> ${esc(category)}</label> `).join('')}</fieldset></details>
  <p id="exchangeError" role="status" tabindex="-1"></p><button type="submit" class="btn">요청문 만들기 →</button></form><div id="exchangePreview"></div></div>`;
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
  preview.innerHTML=`<section class="exchange-results"><p class="hint">${esc(label)}</p><section class="exchange-step"><span class="exchange-number">02</span><div><h3>ChatGPT에 요청하기</h3><p>① <strong>요청문 복사</strong>를 누르세요. ② ChatGPT를 열어 새 대화에 붙여넣고 전송하세요.${saved.photos.length?' ③ 아래 사진도 저장해 같은 대화에 첨부하세요.':''}</p><div class="exchange-downloads">${saved.photos.map(p=>`<a href="${esc(p.src)}" download="${esc(p.name)}-${p.index+1}.${p.src.startsWith('data:image/jpeg')?'jpg':p.src.startsWith('data:image/webp')?'webp':'png'}">↓ ${esc(p.name)} 사진 ${p.index+1} 저장</a>`).join('')}</div><div class="buttons"><button type="button" class="btn light" id="copyRecommendation" command="--copy" commandfor="recommendationPrompt">요청문 복사</button><a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT 열기 ↗</a></div><p id="copyStatus" role="status"></p><details class="exchange-options"><summary>요청문 미리보기</summary><label class="field">복사할 요청문<textarea id="recommendationPrompt" readonly rows="7"></textarea></label></details></div></section><section class="exchange-step"><span class="exchange-number">03</span><div><h3>JSON 답변을 가져와 적용하기</h3><p id="responseHelp" class="hint">ChatGPT가 마지막에 JSON 객체를 보내면 코드 블록의 <strong>복사</strong> 버튼을 눌러 아래 칸에 붙여넣고 <strong>답변 확인하기</strong>를 누르세요. 설명 문장까지 함께 붙여넣지 마세요.</p><label class="field">ChatGPT JSON 답변<textarea id="recommendationResponse" rows="6" placeholder="예: {&quot;schemaVersion&quot;:1,&quot;requestId&quot;:&quot;...&quot;,...}" aria-describedby="responseHelp responseStatus"></textarea></label><button type="button" class="btn light" id="reviewResponse">답변 확인하기 →</button><p id="responseStatus" role="status" tabindex="-1"></p><div id="responseReview"></div></div></section></section>`;
  const text=preview.querySelector<HTMLTextAreaElement>('#recommendationPrompt')!,copy=preview.querySelector<HTMLButtonElement>('#copyRecommendation')!,status=preview.querySelector<HTMLElement>('#copyStatus')!;
  text.value=recommendationPrompt(saved.draft)+`\n\n별도 첨부 예정 사진: ${saved.photos.map(p=>`${p.itemId}의 ${p.index+1}번`).join(', ')||'없음'}`;
  const copyText=async()=>{if(choiceDirty){status.textContent='선택이 변경되었어요. 요청문을 다시 만들어 주세요.';return;}try{await navigator.clipboard.writeText(text.value);status.textContent='요청문을 복사했어요. ChatGPT에 붙여넣어 주세요.';}catch{const details=text.closest('details');if(details)details.open=true;text.focus();text.select();status.textContent='복사하지 못했어요. 선택된 요청문을 직접 복사해 주세요.';}};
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
