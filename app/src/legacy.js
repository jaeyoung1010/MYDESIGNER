
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const defaultModel=$('#modelImg').getAttribute('src');
const categories=['아우터','상의','하의','신발','모자','가방','안경','귀걸이','목걸이','기타'];
const S={items:[],looks:[],model:null,weather:null,occasion:'일상',mood:'자유롭게',selection:null,applied:null,fitSelections:[],result:null,base:null,filter:'전체'};;const initialState=structuredClone(S);
void import('../dist/ui/accessory-fitting.js').then(({setAccessoryItemsSource})=>setAccessoryItemsSource(()=>S.items));
const escapeHtml=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.hidden=true,3300)}
let store,storeToken,storageReadOnly=false,deletionInterrupted=false;async function checkStoredImage(blob){const image=await createImageBitmap(blob);try{if(!image.width||!image.height)throw Error('이미지 크기를 확인할 수 없습니다.')}finally{image.close()}}async function initDB(){const [{createGenerationStore},{readLegacySource,prepareLegacyMigration},{confirmMigration}]=await Promise.all([import('../dist/adapters/persistence/generation-store.js'),import('../dist/adapters/persistence/migrate-v1.js'),import('../dist/ui/migration-ui.js')]);store=await createGenerationStore(indexedDB);let current=await store.load();storeToken=current.token;if(await store.deletionPending()){storageReadOnly=true;deletionInterrupted=true;return}if(current.state){Object.assign(S,current.state);return}const original=await readLegacySource(indexedDB,location.href);if(original.status==='available'&&original.state){const defaults=structuredClone(S);Object.assign(S,original.state);const prepared=await prepareLegacyMigration(original.state,defaults,checkStoredImage);if(!await confirmMigration(prepared.summary,prepared.warnings)){storageReadOnly=true;return}let stage;try{stage=await store.stage(prepared.state,storeToken);const again=await readLegacySource(indexedDB,location.href);if(again.status!=='available'||!again.state)throw Error('이관 중 원본을 확인할 수 없습니다.');const verified=await prepareLegacyMigration(again.state,defaults,checkStoredImage);if(verified.signature!==prepared.signature||verified.assetIds!==prepared.assetIds)throw Error('이관 중 원본이 변경되었습니다. 다시 확인해 주세요.');storeToken=await store.activate(stage,storeToken);current=await store.load();if(!current.state)throw Error('이관된 데이터를 읽지 못했습니다.');Object.assign(S,current.state);storeToken=current.token}catch(error){if(stage)await store.discard(stage).catch(()=>{});throw error}return}current=await store.bootstrap({...S});if(current.state)Object.assign(S,current.state);storeToken=current.token}
async function save(){if(storageReadOnly||!store||!storeToken)throw Error('기존 데이터가 읽기 전용입니다. 이관 후 저장해 주세요.');storeToken=await store.save(structuredClone(S),storeToken)}
let updateQueue=Promise.resolve();function update(patch,message,guard){const task=updateQueue.then(async()=>{if(deletionInterrupted){toast('전체 삭제를 완료할 때까지 저장할 수 없어요.');return false}if(guard)guard();const old={...S};Object.assign(S,patch);try{await save();render();if(message)toast(message);return true}catch(e){if(deletionInterrupted){render();toast('전체 삭제를 완료할 때까지 저장할 수 없어요.');return false}for(const key of Object.keys(patch))if(!Object.hasOwn(old,key))delete S[key];Object.assign(S,old);render();toast(e?.message||'저장하지 못했어요. 브라우저 저장 공간과 설정을 확인해 주세요.');return false}});updateQueue=task.catch(()=>{});return task}
const modal=$('#modal');function openModal(title,html){if($('#weatherForm'))weatherController?.cancel();$('#modalTitle').textContent=title;$('#modalBody').innerHTML=html;if(!modal.open)modal.showModal()}$('#closeModal').onclick=()=>modal.close();
function renderChips(id,values,selected){$('#'+id).innerHTML=values.map(v=>`<button class="chip" type="button" aria-pressed="${v===selected}" data-value="${v}">${v}</button>`).join('')}
for(const key of ['occasion','mood'])$('#'+key).onclick=e=>{const b=e.target.closest('button');if(!b)return;S[key]=b.dataset.value;renderChips(key,key==='occasion'?['일상','출근','약속','격식 있는 자리']:['자유롭게','내추럴','미니멀','트렌디','클래식'],S[key]);$$(`#${key} button`).find(button=>button.dataset.value===S[key])?.focus();if(S.selection)$('#briefResult').textContent='조건이 변경되었어요. 새 조건으로 다시 추천받아 주세요.'};
$('#note').oninput=e=>{$('#noteCount').textContent=`${e.target.value.length} / 500`;if(S.selection)$('#briefResult').textContent='조건이 변경되었어요. 새 조건으로 다시 추천받아 주세요.'};
function renderWeather(){const w=S.weather;$('#weatherText').textContent=w?` ${w.temp}° · ${w.condition} · 습도 ${w.humidity}%`: ' 날씨 정보 없음';$('#weatherSource').textContent=w?`${w.source} · 기준 ${new Date(w.observedAt??w.time).toLocaleString('ko-KR')} · 적용 ${new Date(w.appliedAt??w.time).toLocaleString('ko-KR')}${Date.now()-(w.observedAt??w.time)>=3600000?' · 60분 이상 지난 정보':''}`:'날씨 수정에서 설정해 주세요.'}
let weatherController; // 날씨 조회와 저장은 주입된 유스케이스가 처리합니다.
// 위치 확인과 날씨 제공자는 별도 어댑터에서 처리합니다.
async function fileData(file,onPrepared){if(!file)throw Error('사진을 선택해 주세요.');const {prepareImage,browserDecode,browserThumbnail}=await import('../dist/adapters/platform/image-files.js');const prepared=await prepareImage(file,browserDecode,browserThumbnail);if(onPrepared)onPrepared(prepared);return new Promise((resolve,reject)=>{const r=new FileReader();r.onerror=()=>reject(Error('파일을 읽지 못했어요.'));r.onload=()=>resolve(r.result);r.readAsDataURL(prepared.original)})}
function filterButtons(){const cats=['전체',...categories];$('#filters').innerHTML=cats.map(x=>`<button class="chip" data-cat="${x}" aria-pressed="${S.filter===x}">${x}</button>`).join('')}$('#filters').onclick=e=>{const b=e.target.closest('[data-cat]');if(!b)return;S.filter=b.dataset.cat;renderCloset();$$(`#filters button`).find(button=>button.dataset.cat===S.filter)?.focus()};
let enhancements;function renderCloset(){filterButtons();let items=enhancements?enhancements.searchItems(S.items,S.filter):S.items.filter(x=>S.filter==='전체'||x.type===S.filter);$('#closetCount').textContent=`${S.items.length}개 아이템`;$('#closetEmpty').hidden=items.length>0;$('#closetEmpty').textContent=S.items.length?'조건에 맞는 옷이 없어요. 검색어나 분류를 확인해 주세요.':'아직 등록한 옷이 없어요. 옷 추가를 눌러 주세요.';$('#closetGrid').innerHTML=items.map(x=>`<article class="item-card"><button type="button" class="item-img fit-image-button" data-detail="${escapeHtml(x.id)}" aria-label="${escapeHtml(x.name)} 상세 보기"><img src="${x.photos[0]}" alt=""></button><div class="tag">${escapeHtml(x.type)} · MY CLOSET</div><h3>${escapeHtml(x.name)}</h3></article>`).join('')}
// 옷장 이벤트는 주입된 화면 어댑터에서 연결합니다.
// 옷 상세 화면은 별도 어댑터에서 처리합니다.
// 옷 등록 및 수정은 별도 어댑터에서 처리합니다.
function generate(next=false){if(!S.weather){toast('먼저 날씨를 설정해 주세요.');return}if(!S.items.length){toast('먼저 옷장에 옷을 추가해 주세요.');return}if($('#note').value.trim()){$('#briefResult').textContent='자유 입력 요청은 아직 해석할 수 없어요. 내용을 지우고 일정과 무드를 선택해 주세요.';return}const order=['아우터','상의','하의','신발'];const count=next?(S.applied?.variant||0)+1:0;let chosen=order.map(type=>{let a=S.items.filter(x=>x.type===type);return {type,item:a.length?a[count%a.length]:null}});S.selection=chosen;S.applied={weather:{...S.weather},occasion:S.occasion,mood:S.mood,note:$('#note').value,date:new Date().toDateString(),variant:count};S.result=S.result?{...S.result,stale:true}:null;renderSelection();renderModel();$('#lookTitle').textContent='오늘의 옷장 조합';$('#lookSubtitle').textContent=`${S.occasion} · ${S.mood} · 보유 옷 기준`;$('#briefResult').textContent='등록한 옷을 분류별로 조합했어요. 옷의 소재와 격식은 직접 확인해 주세요.';toast('옷장 조합을 준비했어요.')}
$('#recommend').onclick=()=>generate(false);$('#another').onclick=()=>{if(!S.selection){toast('먼저 코디를 추천받아 주세요.');return}generate(true)};
let recommendationReasons;function renderSelection(){if(!S.selection){$('#selection').innerHTML='<div class="empty">추천을 받으면 내 옷의 조합이 여기에 표시됩니다.</div>';return}let w=S.applied.weather;const origin=S.applied.origin;$('#lookTitle').textContent=origin==='chatgpt_manual'?'ChatGPT 추천 코디':origin==='chatgpt_manual_modified'?'수정한 ChatGPT 추천 코디':'오늘의 옷장 조합';$('#lookSubtitle').textContent=`${S.applied.occasion} · ${S.applied.mood} · ${origin==='chatgpt_manual'||origin==='chatgpt_manual_modified'?'사용자 확인':'보유 옷 기준'}`;$('#resultDescription').textContent=`${w.temp}° · ${w.condition} · ${S.applied.occasion} · ${S.applied.mood} 기준으로 ${S.applied.origin==='chatgpt_manual'?'ChatGPT 추천':S.applied.origin==='chatgpt_manual_modified'?'수정한 ChatGPT 추천':'보유 옷 조합'}을 보여드려요.`;const reason=recommendationReasons?.(S.applied,{type:'',item:null});if(reason?.weather)$('#resultDescription').textContent+=` 추천 당시 날씨 이유: ${reason.weather}`;$('#selection').innerHTML=S.selection.map((x,i)=>`<article class="item-card"><div class="item-img">${x.item?`<img src="${x.item.photos[0]}" alt="${escapeHtml(x.item.name)}">`:'<span>등록된 옷 없음</span>'}</div><div class="tag">${x.type} · ${x.item?'MY CLOSET':'부족'}</div><h3>${x.item?escapeHtml(x.item.name):`${x.type} · 옷을 추가해 주세요`}</h3><p>${x.item?escapeHtml(recommendationReasons?.(S.applied,x).item||'직접 등록한 아이템'):'해당 분류의 보유 아이템이 없어요.'}</p><button class="text-btn" data-swap="${i}">아이템 교체 ↗</button></article>`).join('')}
// 추천 교체는 선택·확인 화면에서 처리합니다.
let fittingMatches;function renderModel(){let r=S.showOriginal?null:S.result;const mismatch=r&&(r.stale||(fittingMatches&&!fittingMatches(S,defaultModel)));$('#modelImg').src=r?.image||S.model||defaultModel;$('#modelImg').alt=r?'가져온 피팅 결과':'기준 모델 전신 사진';$('#imageLabel').textContent=r?'가져온 피팅':S.model?'나의 기준 모델':'기준 모델 · 예시';$('#stageStatus').textContent=r?(mismatch?'현재 선택과 다른 피팅':'사용자가 가져온 결과'):'피팅 결과 없음 · 기준 사진';$('#asBase').disabled=!S.result;$('#showOriginal').disabled=!S.result;$('#showOriginal').textContent=S.showOriginal?'피팅 결과 보기':'원본 보기'}
$('#showOriginal').onclick=()=>{S.showOriginal=!S.showOriginal;renderModel()};
let fittingPanel;function renderFitting(){const available=S.items.filter(x=>['상의','하의','아우터'].includes(x.type));$('#fitEmpty').hidden=!!available.length;$('#fitList').innerHTML=available.map(x=>`<button type="button" data-fit="${x.id}" aria-pressed="${S.fitSelections.includes(x.id)}"><img src="${x.photos[0]}" alt="">${escapeHtml(x.name)}<br><small>${escapeHtml(x.type)}</small></button>`).join('');let chosen=S.items.filter(x=>S.fitSelections.includes(x.id));$('#fitBaseText').textContent=S.base?'이전 피팅 결과':'원래 모델 사진';fittingPanel?.render();}
// 피팅 부위 선택은 주입된 화면 어댑터에서 처리합니다.
// 피팅 파일 검증·미리보기·사용은 별도 화면 어댑터에서 처리합니다.
$('#copyPrompt').onclick=async()=>{let t=$('#prompt');try{await navigator.clipboard.writeText(t.value);toast('요청문을 복사했어요.')}catch{t.select();toast('요청문을 선택했어요. 직접 복사해 주세요.')}};
$('#modelFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(!confirm('기준 모델을 바꿀까요? 기존 피팅과 저장한 코디는 유지되고 새 피팅의 기준이 바뀝니다.'))return;try{let prepared;const model=await fileData(f,p=>prepared=p);const {modelTransition}=await import('../dist/application/model/transition.js');await update({...modelTransition(S,model,defaultModel,uid()),modelBlob:prepared.original,modelPreview:prepared.preview},'모델 사진을 변경했어요.')}catch(err){toast(err.message)}};$('#resetModel').onclick=async()=>{if(!confirm('예시 모델로 되돌릴까요? 저장한 코디는 유지됩니다.'))return;const {modelTransition}=await import('../dist/application/model/transition.js');await update(modelTransition(S,null,defaultModel),'예시 모델로 변경했어요.')};
// 코디 저장과 스냅샷은 별도 유스케이스에서 처리합니다.
function renderSaved(){$('#savedCount').textContent=S.looks.length;$('#savedEmpty').hidden=S.looks.length>0;$('#savedGrid').innerHTML=(enhancements?enhancements.sort(S.looks):S.looks).map(x=>{const c=x.conditions??x.applied;return `<article class="saved-card"><span class="kicker">SAVED LOOK</span><h3>${escapeHtml(x.name)}</h3><p>${new Date(x.time).toLocaleString('ko-KR')}<br>${escapeHtml(c.occasion)} · ${escapeHtml(c.mood)} · ${c.weather.temp}°</p><div class="buttons"><button class="text-btn" data-view="${x.id}">자세히 보기 ↗</button><button class="text-btn" data-delete="${x.id}">삭제</button></div></article>`}).join('')}
// 저장한 코디 상세와 삭제는 별도 화면 어댑터에서 처리합니다.
// 백업·복원은 검증과 세대 전환 어댑터에서 처리합니다.
function render(){renderChips('occasion',['일상','출근','약속','격식 있는 자리'],S.occasion);renderChips('mood',['자유롭게','내추럴','미니멀','트렌디','클래식'],S.mood);renderWeather();renderModel();renderCloset();renderFitting();renderSelection();renderSaved();enhancements?.refresh()}
$('#date').textContent=new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric'}).format(new Date()).toUpperCase();
initDB().then(async()=>{render();const {installWardrobeWeather}=await import('../dist/ui/wardrobe-weather.js');const {createWeatherController}=await import('../dist/ui/weather-controller.js');const {installRecommendation}=await import('../dist/ui/recommendation-exchange.js');const {installSelection}=await import('../dist/ui/selection.js');const {createFittingPanel}=await import('../dist/ui/fitting-panel.js');const {installFittingImport}=await import('../dist/ui/fitting-import.js');const {installSavedLooks}=await import('../dist/ui/saved-looks.js');const {fittingMatchesSelection}=await import('../dist/application/looks/save-look.js');const {installBackupRestore}=await import('../dist/ui/backup-restore.js');const {installSettings}=await import('../dist/ui/settings-page.js');const {installPhase41to43}=await import('../dist/ui/phase41-43.js');({recommendationReasons}=await import('../dist/application/recommendation/reasons.js'));weatherController=createWeatherController({write:(patch,message)=>update(patch,message),close:()=>modal.close(),changed:()=>{if(S.selection)$('#briefResult').textContent='날씨가 변경되었어요. 다시 추천받아 주세요.'}});installWardrobeWeather({read:()=>S,write:(patch,message)=>update(patch,message),nextId:uid,open:openModal,fileData,locate:()=>weatherController.locate(),cancelWeather:()=>weatherController.cancel(),manualWeather:w=>weatherController.manual(w)});installRecommendation({read:()=>({...S,note:$('#note').value}),write:(patch,message,guard)=>update(patch,message,guard),nextId:uid,notify:toast,onApplied:()=>{$('#lookTitle').textContent='ChatGPT 추천 코디';$('#lookSubtitle').textContent=`${S.applied.occasion} · ${S.applied.mood} · 사용자 확인`;$('#briefResult').textContent='확인한 추천을 적용했어요.'}});installSelection({read:()=>S,write:(patch,message,guard)=>update(patch,message,guard),notify:toast});fittingMatches=fittingMatchesSelection;fittingPanel=createFittingPanel({read:()=>S,change:selection=>{S.fitSelections=selection;if(S.result)S.result={...S.result,stale:true}},render:()=>{renderFitting();renderModel()},defaultModel,nextId:uid,write:(patch,message,guard)=>update(patch,message,guard)});installFittingImport({read:()=>S,write:(patch,message,guard)=>update(patch,message,guard),nextId:uid,sample:defaultModel,fileData});installSavedLooks({read:()=>({...S,note:$('#note').value}),write:(patch,message,guard)=>update(patch,message,guard),nextId:uid,sample:defaultModel,open:openModal,fileData,close:()=>modal.close(),notify:toast});installBackupRestore({store,read:()=>S,token:()=>storeToken,isReadOnly:()=>storageReadOnly,isDeleting:()=>deletionInterrupted,flush:()=>updateQueue,notify:toast,restored:()=>location.reload(),check:checkStoredImage});installSettings({store,factory:indexedDB,read:()=>S,token:()=>storeToken,flush:()=>updateQueue,started:token=>{storeToken=token;storageReadOnly=true;deletionInterrupted=true;for(const key of Object.keys(S))delete S[key];Object.assign(S,structuredClone(initialState));$('#note').value='';render()},completed:()=>location.reload()});enhancements=installPhase41to43({read:()=>S,write:(patch,message,guard)=>update(patch,message,guard),render,renderCloset,renderSaved,sample:defaultModel,nextId:uid,fileData,notify:toast,open:openModal});render();if(storageReadOnly){const notice=document.createElement('p');notice.className='panel-note';notice.setAttribute('role','status');notice.textContent=deletionInterrupted?'전체 삭제가 중단되어 저장할 수 없습니다. 설정에서 남은 삭제를 완료해 주세요.':'기존 데이터는 읽기 전용입니다. 새로고침 후 이관을 다시 선택할 수 있어요.';document.querySelector('main').prepend(notice);toast(notice.textContent)}renderFitting();renderModel();setInterval(()=>{renderWeather();if(S.selection&&S.applied?.date&&S.applied.date!==new Date().toDateString())$('#briefResult').textContent='날짜가 변경되었어요. 이전 조합은 유지됩니다.';$('#date').textContent=new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric'}).format(new Date()).toUpperCase()},60000)}).catch(error=>{try{render()}catch{}const notice=document.createElement('section');notice.id='storageFailure';notice.className='panel-note';notice.setAttribute('role','alert');const message=document.createElement('p');message.textContent='브라우저 저장소 또는 화면을 준비하지 못했어요. 브라우저 설정과 저장 공간을 확인한 뒤 다시 불러와 주세요. 기존 데이터는 삭제하지 않았습니다.';const retry=document.createElement('button');retry.type='button';retry.className='btn light';retry.id='retryStorage';retry.textContent='다시 불러오기';retry.onclick=()=>location.reload();notice.append(message,retry);document.querySelector('main').prepend(notice);toast(error?.name==='SecurityError'?'브라우저 저장소 접근이 차단되었어요.':error?.message||'저장소를 준비하지 못했어요.')});
/* 옷장 사진을 누르면 별도 제출 없이 Personal Fitting에 바로 반영합니다. */
const renderSelectionBeforeApi = renderSelection;
renderSelection = () => {
 renderSelectionBeforeApi();
 if (!S.selection || !['chatgpt_api','chatgpt_api_modified'].includes(S.applied?.origin)) return;
 const modified=S.applied.origin==='chatgpt_api_modified';
 $('#lookTitle').textContent=modified?'수정한 AI 추천 코디':'AI 추천 코디';
 $('#lookSubtitle').textContent=`${S.applied.occasion} · ${S.applied.mood} · AI 추천`;
 const weather=S.applied.weather;
 $('#resultDescription').textContent=`${weather.temp}° · ${weather.condition} · ${S.applied.occasion} · ${S.applied.mood} 기준 AI 추천 코디입니다.`;
};
/* 피팅 무대는 현재 결과 이미지가 아니라 기준 모델 원본의 비율을 유지합니다. */
let stageRatioSource='';
function syncModelStageRatio(){
 const stage=document.querySelector('.stage-img');
 const source=S.model||defaultModel;
 if(!stage||!source||source===stageRatioSource)return;
 stageRatioSource=source;
 const probe=new Image();
 probe.onload=()=>{
  if(source!==(S.model||defaultModel)||!probe.naturalWidth||!probe.naturalHeight)return;
  stage.style.setProperty('--model-aspect-ratio',`${probe.naturalWidth} / ${probe.naturalHeight}`);
 };
 probe.src=source;
}
const renderModelWithStageRatio=renderModel;
renderModel=()=>{syncModelStageRatio();renderModelWithStageRatio()};
{
 const FIT_CATEGORIES=['아우터','상의','하의','신발','모자','가방'];
 const FIT_REQUIRED_CATEGORIES=new Set(['상의','하의','신발']);
 const FIT_OPTIONAL_CATEGORIES=new Set(['아우터','모자','가방']);
 const FIT_ICONS={
  '아우터':'<svg viewBox="0 0 24 24" focusable="false"><path d="M8 4 5 6 3 11l3 2v7h12v-7l3-2-2-5-3-2-2 3h-2L8 4Z"/><path d="M9 7h6"/></svg>',
  '상의':'<svg viewBox="0 0 24 24" focusable="false"><path d="m8 5-5 3 3 4 2-1v8h8v-8l2 1 3-4-5-3-2 3H10L8 5Z"/></svg>',
  '하의':'<svg viewBox="0 0 24 24" focusable="false"><path d="M7 4h10l1 16h-5l-1-7-1 7H6L7 4Z"/><path d="M7 7h10"/></svg>',
  '신발':'<svg viewBox="0 0 24 24" focusable="false"><path d="M4 6h5l2 6 7 2c1 .3 2 1.2 2 2.2V18H4v-2l3-2-3-3V6Z"/><path d="M4 18h16"/></svg>',
  '모자':'<svg viewBox="0 0 24 24" focusable="false"><path d="M5 13a7 7 0 0 1 14 0v2H5v-2Z"/><path d="M3 15h18"/></svg>',
  '가방':'<svg viewBox="0 0 24 24" focusable="false"><path d="M5 8h14l1 12H4L5 8Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/></svg>'
 };
 let fitCategory='아우터',fitRenderGuard=false,cardRenderQueued=false;
 let pendingFitSelections=null,fitSelectionWrites=Promise.resolve(),fitSelectionRevision=0,fitSelectionFailed=false;
 const fitPreview=$('#fitPreview');
 const fitList=$('#fitList');
 function visibleFitSelections(){return pendingFitSelections??S.fitSelections??[]}
 function selectedItems(){return visibleFitSelections().flatMap(id=>{const item=S.items.find(x=>x.id===id);return item?[item]:[]})}
 function categoryForItem(id){return S.items.find(x=>x.id===id)?.type}
 function activateFitting(){const today=$('[data-page="today"]');const changing=$('#todayPage')?.hidden||$('#fitTab')?.getAttribute('aria-selected')!=='true';if($('#todayPage')?.hidden)today?.click();const tab=$('#fitTab');if(tab?.getAttribute('aria-selected')!=='true')tab?.click();if(changing)$('#fitPanel')?.scrollIntoView({behavior:'smooth',block:'nearest'})}
 function renderFitControls(){
  const list=$('#fitList');if(!list)return;
  const panel=$('#fitPanel');const description=panel?.querySelector('.card-description');if(description)description.textContent='상의, 하의, 신발을 고르고 원하는 옷을 더해 피팅을 만들어 보세요.';const oldHint=Array.from(panel?.querySelectorAll('.hint')||[]).find(x=>x.textContent?.trim()==='상의와 하의를 각각 선택할 수 있어요.'||x.textContent?.trim()==='옷장 사진을 눌러 모델에게 바로 입혀보세요.');if(oldHint)oldHint.textContent='옷을 선택하거나 다시 눌러 해제하세요. 선택만으로는 요금이 발생하지 않아요.';const manualHint=Array.from(panel?.querySelectorAll('details > .hint')||[])[0];if(manualHint)manualHint.textContent='ChatGPT에서 직접 만든 이미지를 가져올 때 펼쳐 보세요.';
  let categories=$('#fitCategories');if(!categories){categories=document.createElement('div');categories.id='fitCategories';categories.className='fit-categories';categories.setAttribute('role','toolbar');categories.setAttribute('aria-label','피팅 옷 분류');list.before(categories);categories.onclick=event=>{const button=event.target instanceof Element?event.target.closest('[data-fit-category]'):null;if(!button)return;fitCategory=button.dataset.fitCategory||fitCategory;renderFitControls();list.scrollLeft=0;button.focus();};}
  const available=new Set(S.items.map(x=>x.type));if(!available.has(fitCategory))fitCategory=FIT_CATEGORIES.find(type=>available.has(type))||'아우터';
  let choices=$('#fitChoices');if(!choices){choices=document.createElement('div');choices.id='fitChoices';choices.className='fit-choices';list.after(choices);choices.innerHTML='<div id="fitChoiceSummary" aria-live="polite"></div><button id="generateSelectedFitting" type="button" class="btn full chatgpt-fit-button"><img class="chatgpt-mark" src="./public/assets/chatgpt-logo.png" alt="" aria-hidden="true" width="24" height="24" decoding="async"><span>ChatGPT를 이용한 나만의 피팅 만들기 (유료)</span></button><p id="fitChoiceStatus" role="status" class="hint"></p><p class="hint">버튼을 누르면 선택한 옷과 모델 사진이 OpenAI에 전송되며 API 요금이 발생합니다.</p>';choices.querySelector('button').onclick=()=>void requestAIFitting();choices.querySelector('#fitChoiceSummary').addEventListener('click',event=>{const button=event.target instanceof Element?event.target.closest('[data-fit-clear]'):null;if(!button)return;event.preventDefault();void clearFitSelection(button.dataset.fitClear);});}
  const selected=selectedItems();choices.querySelector('#fitChoiceSummary').innerHTML=FIT_CATEGORIES.map(type=>{const item=selected.find(x=>x.type===type);const optional=FIT_OPTIONAL_CATEGORIES.has(type);const label=FIT_REQUIRED_CATEGORIES.has(type)?'필수':'선택';const clearButton=optional?`<button type="button" class="fit-choice-clear" data-fit-clear="${type}" ${item?'':'disabled'} aria-label="${type} 선택 안함">선택 안함</button>`:'';return `<div><div class="fit-choice-copy"><span>${type} · ${label}</span><strong>${item?escapeHtml(item.name):'미선택'}</strong></div>${clearButton}</div>`}).join('');
  categories.innerHTML=FIT_CATEGORIES.map(type=>`<button class="fit-category" type="button" data-fit-category="${type}" aria-pressed="${fitCategory===type}"><span class="fit-category-icon" aria-hidden="true">${FIT_ICONS[type]}</span><span>${type}</span><small>${S.items.filter(x=>x.type===type).length}</small></button>`).join('');
  const items=S.items.filter(x=>x.type===fitCategory),signature=`${fitCategory}|${items.map(x=>x.id).join('|')}`;
  const empty=$('#fitEmpty');if(empty){empty.hidden=!!items.length;empty.textContent=items.length?'':`${fitCategory} 아이템이 없어요. 내 옷장에서 사진을 추가해 주세요.`;}
  const displayed=Array.from(list.querySelectorAll('[data-fit]')).map(button=>button.dataset.fit),expected=items.map(item=>item.id);
  if(list.dataset.instantSignature===signature&&displayed.length===expected.length&&displayed.every((id,index)=>id===expected[index])){list.querySelectorAll('[data-fit]').forEach(button=>button.setAttribute('aria-pressed',String(visibleFitSelections().includes(button.dataset.fit))));return;}
  fitRenderGuard=true;list.innerHTML=items.map(x=>`<button type="button" data-fit="${x.id}" aria-pressed="${visibleFitSelections().includes(x.id)}"><img loading="lazy" src="${x.photos[0]}" alt="">${escapeHtml(x.name)}<br><small>${escapeHtml(x.type)}</small></button>`).join('');list.dataset.instantSignature=signature;list.setAttribute('aria-label',`${fitCategory} 목록`);fitRenderGuard=false;
 }
 let fitRequestController=null,fitRequestToken=0,modelDataPromise=null,hideFitLoading=()=>{},fitBusy=false,fitStarting=false;const fitImageCache=new Map();
 $('#resetBase')?.addEventListener('click',()=>{fitRequestToken++;fitRequestController?.abort();hideFitLoading();});
 function fittingSignature(){return JSON.stringify({model:S.model||defaultModel,base:S.base||null,items:selectedItems().map(item=>({id:item.id,type:item.type,photos:item.photos}))})}
 function setFitStatus(message){const status=$('#fitStatus');if(status)status.textContent=message;const choiceStatus=$('#fitChoiceStatus');if(choiceStatus)choiceStatus.textContent=message}
 async function asDataUrl(source){if(typeof source==='string'&&source.startsWith('data:'))return source;const response=await fetch(source);if(!response.ok)throw Error('기준 모델 사진을 읽지 못했어요.');const blob=await response.blob();return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('기준 모델 사진을 읽지 못했어요.'));reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob)})}
 async function requestAIFitting(){
  if(fitBusy||fitStarting)return;fitStarting=true;let writes;do{writes=fitSelectionWrites;await writes;await updateQueue}while(writes!==fitSelectionWrites);if(fitSelectionFailed){fitStarting=false;setFitStatus('선택을 저장하지 못했어요. 다시 선택해 주세요.');return}const chosen=selectedItems();const missing=['상의','하의','신발'].filter(type=>!chosen.some(item=>item.type===type));if(missing.length){fitStarting=false;setFitStatus(`${missing.join(', ')}을(를) 선택해 주세요.`);toast(`${missing.join(', ')}을(를) 선택해 주세요.`);return}const signature=fittingSignature(),token=++fitRequestToken;
  if(fitRequestController)fitRequestController.abort();hideFitLoading();
  if(!chosen.length){setFitStatus('옷을 선택하면 AI가 모델이 직접 입은 결과를 만들어요.');renderModel();return}
  const cached=fitImageCache.get(signature);if(cached){try{await applyAIResult(cached,chosen,signature)}catch(error){setFitStatus(error.message||'피팅 결과를 적용하지 못했어요.');toast(error.message||'피팅 결과를 적용하지 못했어요.')}finally{fitStarting=false}return}
  fitBusy=true;fitStarting=false;const generateButton=$('#generateSelectedFitting');if(generateButton)generateButton.disabled=true;fitRequestController=new AbortController();const controller=fitRequestController;$('#imageLabel').textContent='AI 피팅 생성 중';$('#stageStatus').textContent='선택한 옷을 모델이 직접 입는 모습으로 만드는 중…';setFitStatus('선택한 조합으로 AI 피팅 이미지를 생성하고 있어요.');
  try{
   const {showFittingLoading}=await import('../dist/ui/fitting-loading.js');if(token!==fitRequestToken)return;const hideLoading=showFittingLoading();hideFitLoading=hideLoading;
   const modelKey=S.base||S.model||defaultModel;if(!modelDataPromise||modelDataPromise.key!==modelKey)modelDataPromise={key:modelKey,value:asDataUrl(modelKey)};const model=await modelDataPromise.value;
   const {buildFittingPayload}=await import('../dist/adapters/ai/fitting-request.js');const payload=await buildFittingPayload(model,chosen,{signal:controller.signal});const settingsResponse=await fetch('/api/settings/openai',{cache:'no-store',signal:controller.signal});const settings=await settingsResponse.json();if(!settingsResponse.ok)throw Error(settings.error||'설정 상태를 확인하지 못했어요.');const response=await fetch('/api/fitting',{method:'POST',headers:{'content-type':'application/json','x-mydesigner-token':settings.token},body:JSON.stringify(payload),signal:controller.signal});
   const body=await response.json().catch(()=>({}));if(!response.ok)throw Error(body.error||'AI 피팅 이미지를 만들지 못했어요.');if(token!==fitRequestToken||signature!==fittingSignature())return;if(typeof body.image!=='string')throw Error('AI 피팅 결과가 비어 있어요.');fitImageCache.set(signature,body.image);await applyAIResult(body.image,chosen,signature);
  }catch(error){if(error.name==='AbortError'||token!==fitRequestToken)return;renderModel();setFitStatus(error.message||'AI 피팅 생성에 실패했어요.');toast(error.message||'AI 피팅 생성에 실패했어요.')}finally{if(token===fitRequestToken)hideFitLoading();if(fitRequestController===controller){fitRequestController=null;fitBusy=false;if(generateButton)generateButton.disabled=false;}}
 }
 function renderQuickPreview(){if(fitPreview)fitPreview.replaceChildren();const chosen=selectedItems();const resultIds=S.result?.itemIds||[];const resultMatches=!!S.result&&!S.result.stale&&resultIds.length===chosen.length&&resultIds.every(id=>visibleFitSelections().includes(id));if(resultMatches){setFitStatus('선택한 옷의 피팅 결과입니다.');return}setFitStatus('옷을 선택한 다음 AI 피팅 만들기 버튼을 눌러 주세요.');}
 function queueFitSelection(type,id,select){
  fitRequestToken++;fitRequestController?.abort();hideFitLoading();
  const revision=++fitSelectionRevision;fitSelectionFailed=false;
  const next=visibleFitSelections().filter(value=>categoryForItem(value)!==type);if(select)next.push(id);pendingFitSelections=next;
  renderFitControls();renderQuickPreview();
  fitSelectionWrites=fitSelectionWrites.then(async()=>{
   if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();else await new Promise(resolve=>setTimeout(resolve,0));
   await updateQueue;
   if(select&&!S.items.some(item=>item.id===id&&item.type===type)){fitSelectionFailed=true;toast('선택한 옷을 찾을 수 없어요.');return;}
   const committed=(S.fitSelections||[]).filter(value=>categoryForItem(value)!==type);if(select)committed.push(id);
   const result=S.result?{...S.result,stale:true}:S.result;
   if(!await update({fitSelections:committed,result},''))fitSelectionFailed=true;
  }).catch(error=>{fitSelectionFailed=true;toast(error?.message||'옷 선택을 저장하지 못했어요.');}).finally(()=>{
   if(revision===fitSelectionRevision){pendingFitSelections=null;renderFitControls();renderQuickPreview();if(fitSelectionFailed)setFitStatus('선택을 저장하지 못했어요. 다시 선택해 주세요.');}
  });
 }
 function clearFitSelection(type){if(!FIT_OPTIONAL_CATEGORIES.has(type))return;const selected=visibleFitSelections().find(id=>categoryForItem(id)===type);if(!selected){setFitStatus(`${type}이(가) 아직 선택되지 않았어요.`);return}fitCategory=type;queueFitSelection(type,selected,false);}
 async function applyAIResult(image,chosen,signature){if(signature!==fittingSignature())return;const snapshots=chosen.map(item=>({id:item.id,name:item.name,type:item.type,photos:[...item.photos]}));const oldResult=S.result;const history=[...(S.fittingHistory||[])];if(oldResult&&!history.some(item=>item.id&&item.id===oldResult.id))history.push(oldResult);const result={id:uid(),image,itemIds:chosen.map(item=>item.id),itemSnapshots:snapshots,changedItems:snapshots.map(item=>({...item,photos:[...item.photos]})),modelImage:S.model||defaultModel,modelId:S.modelId??(S.model?'legacy-model':'sample-model'),parentId:S.baseResultId??null,time:Date.now(),origin:'openai_image_edit'};const saved=await update({result,fittingHistory:history,showOriginal:false},'모델이 선택한 옷을 직접 입은 결과를 만들었어요.',()=>{if(signature!==fittingSignature()||S.result!==oldResult)throw Error('피팅 선택이나 기준이 변경되었어요. 다시 확인해 주세요.')});if(saved){$('#imageLabel').textContent='AI 피팅 결과';$('#stageStatus').textContent='선택한 옷을 모델이 직접 입은 결과';setFitStatus('선택한 옷의 AI 피팅 결과를 저장했어요.');}}
 function applyFitItem(id){const item=S.items.find(x=>x.id===id);if(!item||!FIT_CATEGORIES.includes(item.type))return;fitCategory=item.type;activateFitting();const already=visibleFitSelections().includes(id);queueFitSelection(item.type,id,!already);Array.from(fitList.querySelectorAll('[data-fit]')).find(button=>button.dataset.fit===id)?.focus();}
 function decorateCards(root){if(!root)return;for(const card of root.querySelectorAll('.item-card')){const media=card.querySelector('.item-img');const title=card.querySelector('h3')?.textContent?.trim();const item=S.items.find(x=>x.name===title);if(!media||!item||media.classList.contains('fit-image-button'))continue;const button=document.createElement('button');button.type='button';button.className='item-img fit-image-button';button.dataset.fitSelect=item.id;button.setAttribute('aria-label',`${item.name}을 Personal Fitting에 적용`);while(media.firstChild)button.append(media.firstChild);media.replaceWith(button);}}
 function queueCardDecoration(){if(cardRenderQueued)return;cardRenderQueued=true;queueMicrotask(()=>{cardRenderQueued=false;decorateCards($('#selection'));decorateCards($('#closetGrid'));renderFitControls();renderQuickPreview();});}
 document.addEventListener('click',event=>{const target=event.target instanceof Element?event.target.closest('[data-fit-select]'):null;if(target){event.preventDefault();void applyFitItem(target.dataset.fitSelect);}});
 fitList?.addEventListener('click',event=>{const button=event.target instanceof Element?event.target.closest('[data-fit]'):null;if(!button||fitRenderGuard)return;event.preventDefault();event.stopImmediatePropagation();void applyFitItem(button.dataset.fit);},true);
 const observerTargets=[$('#selection'),$('#closetGrid'),fitList].filter(Boolean);for(const target of observerTargets)new MutationObserver(queueCardDecoration).observe(target,{childList:true,subtree:true});
 // 모델 이미지는 직접 선택·렌더링 경로에서 갱신하므로 속성 감시로 반복 렌더링하지 않습니다.
 queueCardDecoration();renderFitControls();renderQuickPreview();
}

/* 일정과 분위기 선택지를 확장합니다. */
const renderOriginalChips = renderChips;
renderChips = (id, values, selected) => renderOriginalChips(id, [...values, ...(id === 'occasion' ? ['데이트','여행','모임','면접','하객','나들이','운동'] : id === 'mood' ? ['캐주얼','스트릿','포멀','빈티지','스포티','댄디','모던'] : [])], selected);

/* 저장된 코디의 당시 이미지를 카드에서도 보여 줍니다. */
const renderSavedWithoutImages = renderSaved;
renderSaved = () => {
  $('#savedCount').textContent=S.looks.length;
  $('#savedEmpty').hidden=S.looks.length>0;
  $('#savedGrid').innerHTML=(enhancements?enhancements.sort(S.looks):S.looks).map(x=>{const c=x.conditions??x.applied;const details=x.kind==='fitting-photo'?'피팅 사진':`${escapeHtml(c.occasion)} · ${escapeHtml(c.mood)} · ${c.weather.temp}°`;return `<article class="saved-card"><span class="kicker">SAVED LOOK</span><h3>${escapeHtml(x.name)}</h3><p>${new Date(x.time).toLocaleString('ko-KR')}<br>${details}</p><div class="buttons"><button class="text-btn" data-view="${escapeHtml(x.id)}">자세히 보기 ↗</button><button class="text-btn" data-delete="${escapeHtml(x.id)}">삭제</button></div></article>`}).join('');
  for (const card of $('#savedGrid').querySelectorAll('.saved-card')) {
    const id = card.querySelector('[data-view]')?.dataset.view;
    const look = S.looks.find(entry => entry.id === id);
    if (!look?.image) continue;
    const image = document.createElement('img');
    image.src = look.image; image.alt = `${look.name} 저장 당시 피팅 사진`;
    image.loading = 'lazy'; card.prepend(image);
  }
};

let styleTagClassifier;
function styleTagsMarkup(item){const tags=styleTagClassifier?.(item)??[];return tags.length?`<div class="style-tags" aria-label="자동 분류된 스타일">${tags.map(tag=>`<span class="style-tag">${escapeHtml(tag)}</span>`).join('')}</div>`:''}
const renderClosetWithoutStyles=renderCloset;
renderCloset=()=>{renderClosetWithoutStyles();if(!styleTagClassifier)return;for(const card of $('#closetGrid').querySelectorAll('.item-card')){const item=S.items.find(x=>x.name===card.querySelector('h3')?.textContent?.trim());if(!item||card.querySelector('.style-tags'))continue;card.querySelector('h3')?.insertAdjacentHTML('afterend',styleTagsMarkup(item));}};
const renderSelectionWithoutStyles=renderSelection;
renderSelection=()=>{renderSelectionWithoutStyles();if(S.applied?.origin==='local'&&S.selection){const mood=S.applied.mood||'자유롭게',weather=S.applied.weather;$('#lookTitle').textContent='태그 기반 오늘의 코디';$('#lookSubtitle').textContent=`${S.applied.occasion} · ${mood} · 옷장 태그 기준`;$('#resultDescription').textContent=`${weather.temp}° · ${weather.condition} · ${S.applied.occasion} · ${mood} 기준 태그 기반 코디입니다.`;$('#briefResult').textContent=mood==='자유롭게'?'보유 옷을 균형 있게 조합했어요.':`‘${mood}’ 태그와 일치하는 옷을 우선으로 조합했어요.`;}if(!styleTagClassifier)return;for(const card of $('#selection').querySelectorAll('.item-card')){const item=S.items.find(x=>x.name===card.querySelector('h3')?.textContent?.trim());if(!item||card.querySelector('.style-tags'))continue;card.querySelector('h3')?.insertAdjacentHTML('afterend',styleTagsMarkup(item));}};

function installLocalStyleRecommendation(){
  const local=$('#localRecommend');
  if(!local||!styleTagClassifier||local.dataset.styleRecommendation==='ready')return !!local;
  local.dataset.styleRecommendation='ready';
  local.onclick=()=>{
    if(!S.weather){toast('먼저 날씨를 설정해 주세요.');return}
    if(!S.items.length){toast('먼저 옷장에 옷을 추가해 주세요.');return}
    if($('#note').value.trim()){$('#briefResult').textContent='자유 입력 요청은 아직 해석할 수 없어요. 내용을 지우고 일정과 무드를 선택해 주세요.';return}
    const mood=S.mood, order=['아우터','상의','하의','신발'], variant=Number(S.applied?.origin==='local' ? (S.applied.variant||0)+1 : (S.applied?.variant||0));
    const selection=order.map(type=>{
      const candidates=S.items.filter(item=>item.type===type);
      if(!candidates.length)return {type,item:null};
      const previous=S.selection?.find(slot=>slot.type===type)?.item?.id;
      const ranked=candidates.map((item,index)=>({item,index,score:mood==='자유롭게'?0:styleTagClassifier(item).includes(mood)?10:0}))
        .sort((a,b)=>b.score-a.score||a.index-b.index);
      const bestScore=ranked[0].score;
      const preferred=ranked.filter(candidate=>candidate.score===bestScore);
      const freshPreferred=preferred.filter(candidate=>candidate.item.id!==previous);
      const pool=freshPreferred.length?freshPreferred:ranked.filter(candidate=>candidate.item.id!==previous);
      const choices=pool.length?pool:ranked;
      return {type,item:choices[variant%choices.length].item};
    });
    S.selection=selection;
    S.applied={weather:{...S.weather},occasion:S.occasion,mood,note:$('#note').value,date:new Date().toDateString(),variant,origin:'local',styleTag:mood};
    S.result=S.result?{...S.result,stale:true}:null;
    renderSelection();renderModel();
    $('#lookTitle').textContent='태그 기반 오늘의 코디';
    $('#lookSubtitle').textContent=`${S.occasion} · ${mood} · 옷장 태그 기준`;
    $('#briefResult').textContent=mood==='자유롭게'?'보유 옷을 균형 있게 조합했어요.':`‘${mood}’ 태그와 일치하는 옷을 우선으로 조합했어요.`;
    const results=$('#selection')?.closest('.results');
    if(results){
      const behavior=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
      results.scrollIntoView({behavior,block:'start'});
    }
    void update({selection:S.selection,applied:S.applied,result:S.result},'옷장 태그에 맞춰 코디를 만들었어요.');
  };
  return true;
}

/* 옷장 데이터에 스타일 분류를 붙여 기존 데이터도 즉시 표시합니다. */
import('../dist/application/wardrobe/style-tags.js').then(({styleTagsFor}) => {
  styleTagClassifier = styleTagsFor;
  render();
  if(!installLocalStyleRecommendation()){
    const observer=new MutationObserver(()=>{if(installLocalStyleRecommendation())observer.disconnect();});
    observer.observe(document.body,{childList:true,subtree:true});
  }
}).catch(() => {});
