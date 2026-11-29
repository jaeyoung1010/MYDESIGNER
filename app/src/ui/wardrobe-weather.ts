import { createWardrobe, type Item, type PhotoRow, type WardrobeStore } from '../application/wardrobe/wardrobe.js';
import { createManualWeather, type ManualWeather } from '../application/weather/manual-weather.js';
import { updatePhotoOrder, type PhotoAction } from '../application/wardrobe/photo-list.js';
import { CATEGORIES, ValidationError } from '../domain/types.js';
import { validateSourceUrl } from '../domain/validation.js';
import { styleTagsFor } from '../application/wardrobe/style-tags.js';
import { fittingImageData } from '../adapters/ai/fitting-request.js';

type State = ReturnType<WardrobeStore['read']> & { weather: ManualWeather | null };
interface Dependencies {
 read(): State; write(patch: object, message: string): Promise<boolean>; nextId(): string;
 open(title: string, html: string): void; fileData(file: File, done: (value: {original: Blob; preview: Blob}) => void): Promise<string>;
 locate(): void; cancelWeather(): void; manualWeather(weather: ManualWeather): Promise<boolean>;
}
const get = <T extends HTMLElement>(selector: string): T => {
 const value = document.querySelector<T>(selector); if (!value) throw new Error(`Missing ${selector}`); return value;
};
const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function installWardrobeWeather(deps: Dependencies): void {
 const modal = get<HTMLDialogElement>('#modal');
 modal.setAttribute('aria-labelledby','modalTitle');
 const store: WardrobeStore = {read: deps.read, write: patch => deps.write(patch,'옷장에 저장했어요.')};
 const wardrobe = createWardrobe(store, {next: deps.nextId});
 let requestClose: (() => boolean) | null = null;
 let hasUnsavedChanges = false;
 function close() { if (document.querySelector('#weatherForm')) deps.cancelWeather(); requestClose = null; hasUnsavedChanges = false; modal.close(); }
 get('#closeModal').onclick = () => { if (!requestClose || requestClose()) close(); };
 modal.addEventListener('cancel', event => { if (requestClose && !requestClose()) { event.preventDefault(); return; } if (document.querySelector('#weatherForm')) deps.cancelWeather(); });
 modal.addEventListener('close', () => { if (!modal.open) { requestClose = null; hasUnsavedChanges = false; } });
 document.addEventListener('click', event => {
   const target = event.target;
   if (!(target instanceof Element) || !target.closest('[data-page]') || !modal.open || !requestClose) return;
   if (!requestClose()) { event.preventDefault(); event.stopImmediatePropagation(); } else close();
 }, true);
 window.addEventListener('beforeunload', event => { if (hasUnsavedChanges) { event.preventDefault(); event.returnValue = ''; } });
 function detail(id: string) {
   const item = deps.read().items.find(x => x.id === id); if (!item) return;
   let safeUrl: string | undefined; try { safeUrl = validateSourceUrl(item.url); } catch { safeUrl = undefined; }
   const tags=styleTagsFor(item);
   const words=item.name.trim().split(/\s+/);
   const searchKeyword=words.length>2?`${words[0]} ${words[words.length-1]}`:words.join(' ');
   deps.open(item.name, `<div class="detail-image-frame"><img id="detailImage" src="${esc(item.photos[0])}" alt="${esc(item.name)} 사진 1"></div><p class="hint">${esc(item.type)} · 사진 ${item.photos.length}장</p><section class="style-profile" aria-labelledby="styleProfileTitle"><h3 id="styleProfileTitle">스타일 분류</h3><p class="style-tags" aria-label="자동 분류된 스타일">${tags.map(tag=>`<span class="style-tag">${esc(tag)}</span>`).join('')}</p><p class="hint">옷 이름과 분류를 바탕으로 자동으로 분류했어요.</p></section>${safeUrl?`<p><a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">구매 페이지 보기 ↗</a></p>`:''}<div class="buttons"><button class="btn" id="editItem">수정</button><button class="btn light" id="deleteItem">삭제</button></div>`);
   const search = document.createElement('search');
   search.className = 'musinsa-search';
   search.innerHTML = `<form action="https://www.musinsa.com/search/goods" method="get" target="_blank" rel="noopener noreferrer" aria-label="쇼핑몰에서 비슷한 옷 찾기"><label class="field" for="musinsaKeyword">검색어<input id="musinsaKeyword" type="search" name="keyword" value="${esc(searchKeyword)}" required maxlength="100" enterkeyhint="search" aria-describedby="musinsaHelp"></label><input type="hidden" name="gf" value="A" data-shop-param="musinsa"><input type="hidden" name="entry" value="reg" data-shop-param="hiver" disabled><input type="hidden" name="sort" value="RECOMMENDED" data-shop-param="29cm" disabled><input type="hidden" name="page" value="1" data-shop-param="29cm" disabled><p id="musinsaHelp" class="hint">검색어를 수정하고 쇼핑몰을 선택하세요. 검색 결과가 새 탭에서 열립니다.</p><div class="buttons"><button class="btn light" type="submit" data-shop="musinsa">무신사에서 찾기 ↗</button><button class="btn light" type="submit" data-shop="zara" formaction="https://www.zara.com/kr/ko/search">자라에서 찾기 ↗</button><button class="btn light" type="submit" data-shop="hiver" formaction="https://www.hiver.co.kr/desktop/search">하이버에서 찾기 ↗</button><button class="btn light" type="submit" data-shop="29cm" formaction="https://www.29cm.co.kr/store/search">29CM에서 찾기 ↗</button></div></form>`;
   get('#editItem').closest('.buttons')!.before(search);
   const searchForm=search.querySelector<HTMLFormElement>('form')!;
   searchForm.addEventListener('submit', event => {
     const shop=(event as SubmitEvent).submitter?.getAttribute('data-shop') ?? 'musinsa';
     get<HTMLInputElement>('#musinsaKeyword').name=shop==='zara'?'searchTerm':shop==='hiver'?'q':'keyword';
     searchForm.querySelectorAll<HTMLInputElement>('[data-shop-param]').forEach(input=>{ input.disabled=input.dataset.shopParam!==shop; });
   });
   get('#editItem').onclick = () => form(item.id);
   get('#deleteItem').onclick = async () => {
     if (!confirm('이 옷을 삭제할까요? 현재 선택에서는 사라지지만 저장한 코디와 피팅 기록은 유지됩니다.')) return;
     try { await wardrobe.remove(id); close(); } catch { /* 저장 실패 안내는 저장 어댑터가 표시 */ }
   };
 }
 function form(id?: string) {
   const existing: Item | undefined = deps.read().items.find(x => x.id === id);
   let rows: PhotoRow[] = existing ? existing.photos.map((src,i)=>({src,blob:existing.photoBlobs?.[i] ?? null,preview:existing.photoPreviews?.[i] ?? null})) : [];
   deps.open(existing?'옷 수정':'옷 추가', `<p class="hint">정면, 뒷면, 디테일까지 한 옷에 사진 6장을 등록할 수 있어요.</p><form id="itemForm" aria-labelledby="modalTitle" novalidate><label class="field">옷 이름 *<input name="name" required maxlength="50" value="${esc(existing?.name ?? '')}" placeholder="예: 크림색 가디건" autofocus></label><label class="field">분류 *<select name="type" required>${CATEGORIES.map(x=>`<option ${x===existing?.type?'selected':''}>${x}</option>`).join('')}</select></label><label class="field">사진 추가 · 최대 6장<input id="photoInput" type="file" accept="image/png,image/jpeg,image/webp" multiple aria-describedby="photoError"></label><div class="photo-list" id="photos"></div><p class="hint" id="photoError" aria-live="polite">JPEG · PNG · WebP / 사진당 최대 15MB</p><label class="field">구매 페이지 주소 <span>선택</span><input name="url" type="url" value="${esc(existing?.url ?? '')}" placeholder="https://" autocapitalize="none" spellcheck="false"></label><p id="itemError" class="hint" role="status" tabindex="-1"></p><div class="buttons"><button class="btn" type="submit">저장하기</button><button class="btn light" id="cancelItem" type="button">취소</button></div><div id="discardPrompt" hidden><p id="discardExplanation">저장하지 않은 변경 내용이 있어요. 버리시겠어요?</p><div class="buttons"><button type="button" class="btn light" id="discardChanges">변경 내용 버리기</button><button type="button" class="btn" id="keepEditing" aria-describedby="discardExplanation">계속 편집</button></div></div></form>`);
   const element = get<HTMLFormElement>('#itemForm'); let changed = false, busy = false;
   const aiSection = document.createElement('section');
   aiSection.className = 'wardrobe-ai';
   aiSection.innerHTML = `<h3>사진을 깔끔하게 정리하기</h3><p class="hint">옷 사진을 추가하고 대표 사진으로 선택한 뒤 AI 정리를 눌러 주세요. 정리된 사진은 확인 후 대표 사진으로 적용할 수 있어요.</p><label class="field">카메라로 옷 촬영하기<input id="cameraPhotoInput" type="file" accept="image/png,image/jpeg,image/webp" capture="environment" aria-describedby="photoError"></label><button type="button" class="btn full" id="cleanWardrobePhoto"><img class="chatgpt-mark" src="./public/assets/chatgpt-logo.png" alt="" aria-hidden="true" width="24" height="24" decoding="async"><span>대표 사진 AI 정리 (유료)</span></button><p class="hint">버튼을 누르면 대표 사진이 OpenAI에 전송되고 API 요금이 발생해요. 결과가 원본과 다를 수 있으니 확인해 주세요.</p><p id="cleanWardrobeStatus" class="hint" role="status"></p><div id="cleanWardrobeResult" class="wardrobe-ai-result" hidden><img id="cleanWardrobePreview" alt="AI가 정리한 옷 사진 미리보기"><div><p class="hint">원본과 비교해 색상과 디자인을 확인해 주세요. 적용하면 원본은 다음 사진으로 보관됩니다.</p><button type="button" class="btn" id="applyWardrobePhoto">이 사진을 대표 사진으로 적용</button></div></div>`;
   get('#photoError').after(aiSection);
   for (const input of [get<HTMLInputElement>('#photoInput'), get<HTMLInputElement>('#cameraPhotoInput')]) input.accept += ',image/heic,image/heif,.heic,.heif';
   get('#photoError').textContent = 'JPEG · PNG · WebP · HEIC / 사진당 최대 15MB';
   let generatedRow: PhotoRow | null = null;
   const clearGenerated = () => { generatedRow = null; get('#cleanWardrobeResult').hidden = true; };
   const markDirty = () => { changed = true; hasUnsavedChanges = true; };
   const tryClose = () => { if (busy) return false; if (!changed) return true; get('#discardPrompt').hidden = false; get<HTMLButtonElement>('#keepEditing').focus(); return false; };
   requestClose = tryClose;
   get('#cancelItem').onclick = () => { if (tryClose()) close(); };
   get('#discardChanges').onclick = () => { if (!busy) close(); };
   get('#keepEditing').onclick = () => { get('#discardPrompt').hidden = true; get<HTMLInputElement>('#itemForm [name="name"]').focus(); };
   element.oninput = event => { if ((event.target as HTMLElement).id !== 'photoInput') markDirty(); };
   const refresh = () => { get('#photos').innerHTML = rows.map(({src},i)=>`<div class="photo"><img src="${esc(src)}" alt="선택한 사진 ${i+1}"><small>${i===0?'대표 사진':`${i+1}번째 사진`}</small><div><button type="button" data-action="first" data-i="${i}" aria-label="사진 ${i+1} 대표로 지정">대표</button><button type="button" data-action="up" data-i="${i}" aria-label="사진 ${i+1} 앞으로 이동">←</button><button type="button" data-action="down" data-i="${i}" aria-label="사진 ${i+1} 뒤로 이동">→</button><button type="button" data-action="remove" data-i="${i}" aria-label="사진 ${i+1} 삭제">삭제</button></div></div>`).join(''); };
   refresh();
   get('#photos').onclick = e => { const b = (e.target as Element).closest<HTMLButtonElement>('[data-action]'); if (!b || busy) return; const index=Number(b.dataset.i), action=b.dataset.action as PhotoAction; rows=updatePhotoOrder(rows,index,action); clearGenerated(); markDirty(); refresh(); const next=action==='remove'?Math.min(index,rows.length-1):action==='first'?0:action==='up'?Math.max(0,index-1):Math.min(rows.length-1,index+1); (document.querySelector<HTMLButtonElement>(`#photos [data-i="${Math.max(0,next)}"][data-action="${action==='remove'?'remove':action}"]`) ?? document.querySelector<HTMLButtonElement>('#photoInput'))?.focus(); };
   const addPhotos = async (e: Event) => {
     const input=e.currentTarget as HTMLInputElement; if (busy) return; const files=Array.from(input.files ?? []); input.value=''; busy=true; input.disabled=true; const errors: string[]=[];
     if(files.length) { clearGenerated(); get('#photoError').textContent='사진을 준비하고 있어요. 잠시만 기다려 주세요.'; }
     for (const file of files) { if (rows.length>=6) { errors.push(`${file.name}: 사진은 최대 6장까지 추가할 수 있어요.`); continue; } try { let prepared: {original: Blob; preview: Blob} | undefined; const src=await deps.fileData(file, p=>prepared=p); if (!prepared) throw new Error('사진을 준비하지 못했습니다.'); rows.push({src,blob:prepared.original,preview:prepared.preview}); markDirty(); } catch (error) { errors.push(`${file.name}: ${error instanceof Error ? error.message : '사진을 읽지 못했습니다.'}`); } }
     busy=false; input.disabled=false; get('#photoError').textContent=errors.join(' ') || '사진이 추가되었어요.'; refresh();
   };
   get<HTMLInputElement>('#photoInput').onchange = addPhotos;
   get<HTMLInputElement>('#cameraPhotoInput').onchange = addPhotos;
   get<HTMLButtonElement>('#cleanWardrobePhoto').onclick = async () => {
     if (busy) return;
     const status = get('#cleanWardrobeStatus');
     if (!rows.length) { status.textContent = '먼저 정리할 옷 사진을 추가해 주세요.'; return; }
     if (rows.length >= 6) { status.textContent = '원본과 정리된 사진을 함께 보관하려면 사진을 5장 이하로 선택해 주세요.'; return; }
     busy = true; const button = get<HTMLButtonElement>('#cleanWardrobePhoto'); button.disabled = true;
     get<HTMLInputElement>('#photoInput').disabled = true; get<HTMLInputElement>('#cameraPhotoInput').disabled = true;
     clearGenerated(); status.textContent = 'AI가 사진을 정리하고 있어요. 잠시만 기다려 주세요.';
     try {
       const source = rows[0];
       const image = source.blob && source.blob.size > 8 * 1024 * 1024 && source.preview
         ? await new Promise<string>((resolve,reject) => { const reader=new FileReader(); reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('사진을 읽지 못했어요.')); reader.onerror=()=>reject(new Error('사진을 읽지 못했어요.')); reader.readAsDataURL(source.preview!); })
         : await fittingImageData(source.src);
       const settingsResponse = await fetch('/api/settings/openai', {cache:'no-store'});
       const settings = await settingsResponse.json();
       if (!settingsResponse.ok || !settings.configured) throw new Error(settings.error || '설정에서 OpenAI API 키를 연결해 주세요.');
       const response = await fetch('/api/wardrobe-image', {method:'POST',headers:{'content-type':'application/json','x-mydesigner-token':settings.token},body:JSON.stringify({image}),signal:AbortSignal.timeout(240000)});
       const result = await response.json().catch(()=>({}));
       if (!response.ok) throw new Error(result.error || '사진을 정리하지 못했어요.');
       if (typeof result.image !== 'string' || !result.image.startsWith('data:image/png;base64,')) throw new Error('정리된 사진을 읽지 못했어요.');
       const blob = await (await fetch(result.image)).blob();
       let prepared: {original: Blob; preview: Blob} | undefined;
       const src = await deps.fileData(new File([blob], 'ai-wardrobe.png', {type:'image/png'}), value => { prepared=value; });
       if (!prepared) throw new Error('정리된 사진을 준비하지 못했어요.');
       generatedRow = {src,blob:prepared.original,preview:prepared.preview};
       get<HTMLImageElement>('#cleanWardrobePreview').src = src;
       get('#cleanWardrobeResult').hidden = false;
       status.textContent = '정리 완료! 사진을 확인한 뒤 적용해 주세요.';
     } catch (error) { status.textContent = error instanceof Error ? error.message : '사진을 정리하지 못했어요.'; }
     finally { busy=false; button.disabled=false; get<HTMLInputElement>('#photoInput').disabled=false; get<HTMLInputElement>('#cameraPhotoInput').disabled=false; }
   };
   get<HTMLButtonElement>('#applyWardrobePhoto').onclick = () => {
     if (busy || !generatedRow || rows.length >= 6) return;
     rows.unshift(generatedRow); clearGenerated(); markDirty(); refresh();
     get('#cleanWardrobeStatus').textContent = '정리된 사진을 대표 사진으로 적용했어요. 저장하기를 눌러 옷장에 추가해 주세요.';
   };
   element.onsubmit = async e => {
     e.preventDefault(); if (busy) return;
     const name = element.elements.namedItem('name') as HTMLInputElement, type = element.elements.namedItem('type') as HTMLSelectElement, url = element.elements.namedItem('url') as HTMLInputElement;
     try { busy=true; element.inert=true; element.setAttribute('aria-busy','true'); await wardrobe.save({id,name:name.value,type:type.value,url:url.value,photos:rows}); close(); }
     catch (error) { element.inert=false; const messages: Record<string,string> = {invalid_name:'옷 이름을 1~50자로 입력해 주세요.',invalid_category:'분류를 선택해 주세요.',invalid_url:'구매 주소는 올바른 http 또는 https 주소로 입력해 주세요.'}; const msg=error instanceof ValidationError ? messages[error.code] : error instanceof Error ? error.message : '저장하지 못했습니다.'; get('#itemError').textContent=msg; get('#itemError').focus(); }
     finally { busy=false; element.inert=false; element.removeAttribute('aria-busy'); }
   };
 }
 get('#closetGrid').onclick = e => { const b = (e.target as Element).closest<HTMLButtonElement>('[data-detail]'); if (b?.dataset.detail) detail(b.dataset.detail); };
 get('#addItem').onclick = () => form();
 const addButton = get<HTMLButtonElement>('#addItem');
 const deleteButton = document.createElement('button');
 deleteButton.type = 'button'; deleteButton.id = 'deleteClosetItem'; deleteButton.className = 'btn light'; deleteButton.textContent = '옷 삭제';
 const actions = document.createElement('div'); actions.className = 'closet-actions';
 addButton.before(actions); actions.append(addButton, deleteButton);
 deleteButton.onclick = () => {
   const items = deps.read().items;
   deps.open('옷 삭제', items.length ? `<p class="hint">삭제할 옷을 선택해 주세요. 현재 선택에서는 사라지지만 저장한 코디와 피팅 기록은 유지됩니다.</p><form id="deleteClosetForm"><div class="delete-closet-list">${items.map(item => `<label class="delete-closet-option"><input type="radio" name="item" value="${esc(item.id)}"><img src="${esc(item.photos[0])}" alt=""><span>${esc(item.name)}<small>${esc(item.type)}</small></span></label>`).join('')}</div><p id="deleteClosetError" role="status" class="hint"></p><div class="buttons"><button type="submit" class="btn">선택한 옷 삭제</button><button type="button" class="btn light" id="cancelDeleteCloset">취소</button></div></form>` : '<p>삭제할 옷이 없습니다.</p>');
   if (!items.length) return;
   const form = get<HTMLFormElement>('#deleteClosetForm');
   get('#cancelDeleteCloset').onclick = close;
   let busy = false;
   requestClose = () => !busy;
   form.onsubmit = async event => {
     event.preventDefault(); if (busy) return;
     const selected = form.querySelector<HTMLInputElement>('input[name="item"]:checked');
     if (!selected) { get('#deleteClosetError').textContent = '삭제할 옷을 선택해 주세요.'; return; }
     const item = deps.read().items.find(entry => entry.id === selected.value);
     if (!item) { get('#deleteClosetError').textContent = '이미 삭제된 옷입니다. 창을 닫고 다시 선택해 주세요.'; return; }
     if (!confirm(`“${item.name}”을(를) 옷장에서 삭제할까요?`)) return;
     busy = true; form.inert = true;
     try { await wardrobe.remove(item.id); close(); }
     catch (error) { get('#deleteClosetError').textContent = error instanceof Error ? error.message : '삭제하지 못했습니다.'; }
     finally { busy = false; form.inert = false; }
   };
 };
 get('#weatherEdit').onclick = () => {
   const w=deps.read().weather;
   deps.open('날씨 설정', `<p class="hint">현재 위치를 사용하면 소수점 세 자리 좌표가 <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>에 전달됩니다. 날씨는 예보 모델 값이며 직접 입력할 수도 있어요.</p><form id="weatherForm" aria-labelledby="modalTitle" novalidate><label class="field">기온 °C<input type="number" name="temp" min="-50" max="60" step="1" required value="${w?.temp ?? ''}" autofocus></label><label class="field">습도 %<input type="number" name="humidity" min="0" max="100" step="1" required value="${w?.humidity ?? ''}"></label><label class="field">날씨<select name="condition">${['맑음','흐림','비','눈'].map(x=>`<option ${x===w?.condition?'selected':''}>${x}</option>`).join('')}</select></label><div class="buttons"><button class="btn" type="submit">직접 설정 적용</button><button type="button" class="btn light" id="locate">현재 위치 날씨 사용</button><button type="button" class="btn light" id="cancelWeather">취소</button></div><p class="hint" id="weatherError" role="status" tabindex="-1"></p></form>`);
   let weatherBusy=false; requestClose=()=>!weatherBusy;
   get('#cancelWeather').onclick=()=>{if (!weatherBusy) close();};
   get('#locate').onclick=()=>{if (!weatherBusy) deps.locate();};
   const weather=createManualWeather({write: patch=>deps.manualWeather(patch.weather)},{now:Date.now});
   get<HTMLFormElement>('#weatherForm').onsubmit=async e=>{ e.preventDefault(); if (weatherBusy) return; weatherBusy=true; const f=e.currentTarget as HTMLFormElement; deps.cancelWeather(); try { await weather.apply({temp:(f.elements.namedItem('temp') as HTMLInputElement).value,humidity:(f.elements.namedItem('humidity') as HTMLInputElement).value,condition:(f.elements.namedItem('condition') as HTMLSelectElement).value}); close(); if(deps.read().selection) get('#briefResult').textContent='날씨가 변경되었어요. 다시 추천받아 주세요.'; } catch(error) { get('#weatherError').textContent=error instanceof Error?error.message:'날씨를 저장하지 못했습니다.'; get('#weatherError').focus(); } finally { weatherBusy=false; } };
 };
}
