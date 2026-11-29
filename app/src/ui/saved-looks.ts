import {createLookManager,fittingMatchesSelection,lookStateSignature,type Look} from '../application/looks/save-look.js';
import {deleteLook} from '../application/looks/delete-look.js';
import {snapshotImage} from './snapshot.js';
import {ValidationError} from '../domain/types.js';
import type {FittingItem,FittingResult} from '../application/fitting/import.js';
interface State {items:FittingItem[];model:string|null;modelId?:string;result:FittingResult|null;selection:{type:string;item:FittingItem|null}[]|null;applied:Record<string,unknown>|null;looks:Look[];showOriginal?:boolean;weather?:unknown;occasion?:string;mood?:string;note?:string}
interface Dependencies {read():State;write(patch:object,message:string,guard?:()=>void):Promise<boolean>;nextId():string;sample:string;open(title:string,html:string):void;fileData(file:Blob):Promise<string>;close():void;notify(message:string):void}
export function installSavedLooks(deps:Dependencies):void {
 let saving=false;const modal=document.querySelector<HTMLDialogElement>('#modal')!;modal.addEventListener('cancel',event=>{if(saving)event.preventDefault();});document.querySelector<HTMLButtonElement>('#closeModal')!.addEventListener('click',event=>{if(saving){event.preventDefault();event.stopImmediatePropagation();}},true);
 const store={read:deps.read,write:(patch:object,guard?:()=>void)=>deps.write(patch,'코디를 저장했어요.',guard)};
 const manager=createLookManager(store,{next:deps.nextId},{now:Date.now},()=>snapshotImage(deps.sample,deps.sample,async()=>{const response=await fetch(deps.sample);if(!response.ok)throw new Error('예시 모델 사진을 읽지 못했어요.');return deps.fileData(await response.blob());}),deps.sample);
 const photoButton=document.createElement('button');photoButton.type='button';photoButton.id='saveFittingPhoto';photoButton.className='text-btn badge';photoButton.textContent='피팅 사진 저장';
 document.querySelector('#stageStatus')!.after(photoButton);
 let photoSaving=false;
 photoButton.onclick=async()=>{
  if(photoSaving)return;
  const state=deps.read(), accessory=document.querySelector<HTMLButtonElement>('#accessoryTab')?.getAttribute('aria-selected')==='true';
  const stage=document.querySelector<HTMLImageElement>(accessory?'#accessoryModelImg':'#modelImg');
  const image=stage?.getAttribute('src');
  const fitted=accessory?stage?.alt==='액세서리 피팅 결과':!!state.result&&!state.showOriginal&&state.result.image===image;
  if(!fitted||!image?.startsWith('data:image/')){deps.notify('먼저 피팅을 완성해 주세요.');return;}
  const fitting=accessory?null:state.result;
  const selection=(fitting?.itemSnapshots??[]).map(item=>({type:item.type,item:structuredClone(item)}));
  const conditions={weather:structuredClone(state.weather??null),occasion:state.occasion??'',mood:state.mood??''};
  const look:Look={id:deps.nextId(),name:`피팅 사진 · ${new Date().toLocaleDateString('ko-KR')}`,time:Date.now(),kind:'fitting-photo',selection,applied:conditions,image,imageLabel:accessory?'액세서리 피팅':'피팅 사진',fittingStatus:'match',...(fitting?.modelId?{modelId:fitting.modelId}:{}),...(fitting?.id?{fittingId:fitting.id}:{}),...(fitting?{fittingSnapshot:structuredClone(fitting)}:{})};
  const ids=state.looks.map(x=>x.id).join('|');
  const guard=()=>{const current=deps.read();if(current.looks.map(x=>x.id).join('|')!==ids||stage?.getAttribute('src')!==image||(document.querySelector<HTMLButtonElement>('#accessoryTab')?.getAttribute('aria-selected')==='true')!==accessory||(!accessory&&(current.result?.image!==image||current.showOriginal)))throw new Error('피팅 사진이 변경되었어요. 다시 저장해 주세요.');};
  photoSaving=true;photoButton.disabled=true;
  try{if(!await deps.write({looks:[look,...state.looks]},'피팅 사진을 Saved Looks에 저장했어요.',guard))throw new Error('피팅 사진을 저장하지 못했어요.');if(accessory&&document.querySelector<HTMLButtonElement>('#accessoryTab')?.getAttribute('aria-selected')==='true'&&stage?.getAttribute('src')===image){document.querySelector('#imageLabel')!.textContent='AI 액세서리 피팅';document.querySelector('#stageStatus')!.textContent='선택한 액세서리 피팅 결과';}}
  catch(error){deps.notify(error instanceof Error?error.message:'피팅 사진을 저장하지 못했어요.');}
  finally{photoSaving=false;photoButton.disabled=false;}
 };
 document.querySelector<HTMLButtonElement>('#saveLook')!.onclick=()=>{
  const state=deps.read();if(!state.selection?.some(x=>x.item)){deps.notify('먼저 옷이 포함된 코디를 준비해 주세요.');return;}
  const expected=lookStateSignature(state);const mismatch=!!state.result&&!state.showOriginal&&!fittingMatchesSelection(state,deps.sample);
  deps.open('코디 저장',`<form id="saveForm" aria-labelledby="modalTitle" novalidate><label class="field">코디 이름<input name="name" maxlength="50" required></label><p class="hint">현재 옷 구성과 조건, 표시된 모델 또는 피팅이 함께 저장됩니다.</p>${mismatch?'<p>현재 코디와 표시된 피팅이 다릅니다. 이미지는 그대로 저장됩니다.</p><label><input type="checkbox" id="acceptMismatch"> 차이를 확인하고 저장</label>':''}<p id="saveLookError" role="status" tabindex="-1"></p><button class="btn" type="submit">코디 저장</button></form>`);
  const form=document.querySelector<HTMLFormElement>('#saveForm')!,name=form.elements.namedItem('name') as HTMLInputElement;name.value=`오늘의 코디 · ${new Date().toLocaleDateString('ko-KR')}`;
  name.oninput=()=>name.removeAttribute('aria-invalid');
  let busy=false;form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;saving=true;form.inert=true;const button=form.querySelector<HTMLButtonElement>('button[type=submit]')!;button.disabled=true;
   try{const accept=document.querySelector<HTMLInputElement>('#acceptMismatch')?.checked??false;await manager.save(name.value,accept,expected);deps.close();}
   catch(error){form.inert=false;const msg=document.querySelector<HTMLElement>('#saveLookError')!;msg.textContent=error instanceof ValidationError&&error.code==='invalid_name'?'코디 이름을 1~50자로 입력해 주세요.':error instanceof Error?error.message:'저장하지 못했어요.';if(error instanceof ValidationError&&error.code==='invalid_name')name.setAttribute('aria-invalid','true');msg.focus();}finally{busy=false;saving=false;form.inert=false;button.disabled=false;}
  };
 };
 const grid=document.querySelector<HTMLElement>('#savedGrid')!;
 grid.onclick=async event=>{
  const target=event.target as Element,del=target.closest<HTMLButtonElement>('[data-delete]'),view=target.closest<HTMLButtonElement>('[data-view]');
  if(del?.dataset.delete){if(!confirm('이 코디를 삭제할까요? 다른 코디와 원본 사진은 유지됩니다.'))return;try{await deleteLook({read:deps.read,write:(patch,guard)=>deps.write(patch,'코디를 삭제했어요.',guard)},del.dataset.delete);}catch(error){deps.notify(error instanceof Error?error.message:'삭제하지 못했어요.');}return;}
  if(!view?.dataset.view)return;const look=deps.read().looks.find(x=>x.id===view.dataset.view);if(!look)return;
  deps.open(look.name,'<div id="savedLookDetail"></div>');const box=document.querySelector<HTMLElement>('#savedLookDetail')!;
  const picture=document.createElement('img');picture.src=look.image;picture.alt='저장 당시 모델 또는 피팅 이미지';picture.style.cssText='max-width:100%;max-height:350px;display:block;margin:auto';box.append(picture);
  const applied=(look.conditions??look.applied) as {weather?:{temp?:number;condition?:string;humidity?:number};occasion?:string;mood?:string;note?:string};
  const p=document.createElement('p');p.className='hint';const status=look.fittingStatus==='none'?'피팅 이미지 없음':look.fittingStatus==='mismatch'?'저장 당시 코디와 피팅이 다름':look.fittingStatus==='match'?'저장 당시 코디와 피팅 일치':'저장된 이미지';p.textContent=look.kind==='fitting-photo'?`${look.imageLabel} · ${new Date(look.time).toLocaleString('ko-KR')}`:`${look.imageLabel} · ${status} · ${new Date(look.time).toLocaleString('ko-KR')} / ${applied.weather?.temp??'?'}° · ${applied.weather?.condition??''} · 습도 ${applied.weather?.humidity??'?'}% / ${applied.occasion??''} · ${applied.mood??''} / 메모: ${applied.note||'없음'}`;box.append(p);
  if(look.conditions&&JSON.stringify(look.conditions)!==JSON.stringify({weather:look.applied.weather,occasion:look.applied.occasion,mood:look.applied.mood,note:look.applied.note??''})){const prior=document.createElement('p');prior.className='hint';const old=look.applied as {weather?:{temp?:number;condition?:string};occasion?:string;mood?:string;note?:string};prior.textContent=`코디를 만들 때 조건: ${old.weather?.temp??'?'}° · ${old.weather?.condition??''} / ${old.occasion??''} · ${old.mood??''} / 메모: ${old.note||'없음'}`;box.append(prior);}
  for(const slot of look.selection){const row=document.createElement('div');row.className='list-row';const details=document.createElement('div');const removed=slot.item&&!deps.read().items.some(x=>x.id===slot.item!.id);details.textContent=`${slot.type} · ${slot.item?.name??'등록된 옷 없음'}${removed?' · 옷장에서 삭제됨':''}`;row.append(details);box.append(row);for(const [index,src] of (slot.item?.photos??[]).entries()){const img=document.createElement('img');img.src=src;img.alt=`${slot.item?.name} 저장 당시 사진 ${index+1}`;img.style.cssText='max-width:110px;max-height:110px;object-fit:cover';box.append(img);}}
 };
}
