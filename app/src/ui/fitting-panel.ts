import { changeFittingSelection } from '../application/fitting/selection.js';
import { deleteFitting } from '../application/fitting/delete.js';
import { selectFittingBase,originalFittingBase } from '../application/fitting/history.js';
import type { FittingState,FittingResult } from '../application/fitting/import.js';
import { fittingAssets, requestDownload, browserDownload } from '../adapters/ai/fitting-assets.js';
import { fittingPrompt } from '../adapters/ai/fitting-prompt.js';
interface Dependencies {read():FittingState;change(selection:string[]):void;render():void;defaultModel:string;nextId():string;write(patch:object,message:string,guard?:()=>void):Promise<boolean>}
export function createFittingPanel(deps:Dependencies) {
 const panel=document.querySelector<HTMLElement>('#fitPanel')!,list=document.querySelector<HTMLElement>('#fitList')!,downloads=document.querySelector<HTMLElement>('#downloads')!,prompt=document.querySelector<HTMLTextAreaElement>('#prompt')!;
 const details=panel.querySelector<HTMLDetailsElement>('details');
 if(details&&!details.dataset.simplified){
  details.dataset.simplified='true';
  details.open=false;
  const guide=document.createElement('ol');
  guide.className='fitting-guide';
  guide.setAttribute('aria-label','피팅 사용 방법');
  for(const [number,title,description] of [
   ['01','옷 선택','위의 카테고리에서 입혀볼 옷 사진을 눌러 선택하세요.'],
   ['02','피팅 만들기','필수 옷을 고른 후 생성 버튼을 누르면 AI 피팅이 시작됩니다.'],
   ['03','결과 저장','완성된 사진을 기준으로 삼거나 원래 모델로 되돌릴 수 있어요.']
  ] as const){
   const step=document.createElement('li');step.className='fitting-guide-step';
   step.innerHTML=`<span class="fitting-guide-number" aria-hidden="true">${number}</span><span><strong>${title}</strong><small>${description}</small></span>`;
   guide.append(step);
  }
  details.before(guide);
  const summary=details.querySelector('summary');
  if(summary){
   const mark=document.createElement('img');mark.className='chatgpt-mark';mark.src='./public/assets/chatgpt-logo.png';mark.alt='';mark.setAttribute('aria-hidden','true');mark.width=24;mark.height=24;
   const label=document.createElement('span');label.textContent='ChatGPT를 이용한 나만의 피팅 만들기 (무료)';
   summary.replaceChildren(mark,label);
  }
 }
 const status=document.createElement('p');status.id='fittingDownloadStatus';status.className='hint';status.setAttribute('role','status');downloads.after(status);
 const promptStatus=document.createElement('p');promptStatus.id='fittingPromptStatus';promptStatus.className='hint';promptStatus.setAttribute('role','status');prompt.after(promptStatus);
 const regenerate=document.createElement('button');regenerate.type='button';regenerate.className='btn light';regenerate.textContent='선택 기준으로 요청문 다시 만들기';promptStatus.after(regenerate);
 const notice=document.createElement('p');notice.className='hint';notice.textContent='사진과 요청문을 ChatGPT에 직접 보내 피팅 이미지를 만든 뒤, 완성된 사진을 다시 가져올 수 있어요. 사진은 ChatGPT에서 처리됩니다.';downloads.before(notice);
 const photosStep=document.createElement('h3');photosStep.className='manual-step';photosStep.textContent='1. 모델과 옷 사진 저장하기';downloads.before(photosStep);
 const promptStep=document.createElement('h3');promptStep.className='manual-step';promptStep.textContent='2. 요청문과 사진을 ChatGPT에 보내기';prompt.closest('label')!.before(promptStep);
 const promptHelp=document.createElement('p');promptHelp.className='hint';promptHelp.textContent='아래 요청문을 복사한 뒤 ChatGPT를 열어 붙여넣고, 저장한 사진을 모두 첨부해 전송해 주세요.';prompt.closest('label')!.before(promptHelp);
 const resultLabel=document.querySelector<HTMLInputElement>('#resultFile')!.closest('label')!;
 const resultStep=document.createElement('h3');resultStep.className='manual-step';resultStep.textContent='결과 파일 선택';resultLabel.before(resultStep);
 const resultHelp=document.createElement('p');resultHelp.className='hint';resultHelp.textContent='완성된 피팅 이미지를 저장했다면 아래에서 파일을 선택해 모델에 적용하세요.';resultLabel.before(resultHelp);
 const history=document.createElement('div');history.id='fittingHistory';document.querySelector('#fitBaseText')!.after(history);
 const deleteDialog=document.createElement('dialog');deleteDialog.setAttribute('aria-labelledby','deleteFittingTitle');deleteDialog.innerHTML='<div class="dialog-inner"><h2 id="deleteFittingTitle">피팅 결과 삭제</h2><p>선택한 피팅 결과를 삭제합니다. 이 결과가 다음 피팅의 기준이면 기준 연결이 해제됩니다. 자식 피팅과 저장한 코디의 이미지·기록은 유지되며, 저장 코디에 남은 이미지는 별도로 삭제되지 않습니다. 이전 데이터 세대와 내려받은 백업에도 남아 있을 수 있습니다.</p><p id="deleteFittingError" role="status" tabindex="-1"></p><div class="buttons"><button type="button" class="btn light" id="cancelFittingDelete" autofocus>취소</button><button type="button" class="btn" id="confirmFittingDelete">삭제</button></div></div>';document.body.append(deleteDialog);
 let deleteBusy=false,deleteTarget:FittingResult|null=null,deleteSnapshot:FittingState|null=null;
 const deleteError=deleteDialog.querySelector<HTMLElement>('#deleteFittingError')!,cancelDelete=deleteDialog.querySelector<HTMLButtonElement>('#cancelFittingDelete')!,confirmDelete=deleteDialog.querySelector<HTMLButtonElement>('#confirmFittingDelete')!;
 deleteDialog.addEventListener('cancel',event=>{if(deleteBusy)event.preventDefault();});cancelDelete.onclick=()=>{if(!deleteBusy)deleteDialog.close();};
 confirmDelete.onclick=async()=>{if(deleteBusy||!deleteTarget||!deleteSnapshot)return;deleteBusy=true;cancelDelete.disabled=true;confirmDelete.disabled=true;try{await deleteFitting({read:deps.read,write:(patch,guard)=>deps.write(patch,'피팅 결과를 삭제했어요.',guard)},deleteTarget,true,deleteSnapshot);deleteDialog.close();document.querySelector<HTMLButtonElement>('#resetBase')?.focus();}catch(error){deleteError.textContent=error instanceof Error?error.message:'피팅 결과를 삭제하지 못했어요.';deleteError.focus();}finally{deleteBusy=false;cancelDelete.disabled=false;confirmDelete.disabled=false;}};

 let edited=false,lastKey='';prompt.readOnly=false;prompt.oninput=()=>{edited=true;};
 function promptContext(){const state=deps.read();const selected=state.fitSelections.flatMap(id=>{const item=state.items.find(x=>x.id===id);return item?[item]:[]});const label=state.base?'이전 피팅 결과':state.model?'나의 기준 모델':'예시 모델';return {key:JSON.stringify({base:state.base,model:state.model,selected:selected.map(x=>({id:x.id,name:x.name,type:x.type}))}),label,selected};}
 function regeneratePrompt(){const context=promptContext();prompt.value=fittingPrompt(context.label,context.selected);lastKey=context.key;edited=false;promptStatus.textContent='요청문은 직접 수정할 수 있어요.';}
 regenerate.onclick=regeneratePrompt;
 list.onclick=event=>{const button=(event.target as Element).closest<HTMLButtonElement>('[data-fit]');if(!button?.dataset.fit)return;try{const state=deps.read();const id=button.dataset.fit;deps.change(changeFittingSelection(state.fitSelections,id,state.items));deps.render();Array.from(list.querySelectorAll<HTMLButtonElement>('[data-fit]')).find(x=>x.dataset.fit===id)?.focus();}catch(error){status.textContent=error instanceof Error?error.message:'옷을 선택하지 못했어요.';}};
 async function chooseBase(result:FittingResult){try{const state=deps.read(),previousResult=state.result,previousHistory=state.fittingHistory,previousModel=state.model,previousModelId=state.modelId,patch=selectFittingBase(state,result,{next:deps.nextId},deps.defaultModel);await deps.write(patch,'이전 피팅을 다음 기준 사진으로 선택했어요.',()=>{if(deps.read().result!==previousResult||deps.read().fittingHistory!==previousHistory||deps.read().model!==previousModel||deps.read().modelId!==previousModelId)throw new Error('피팅 이력이 변경되었어요. 다시 선택해 주세요.');});}catch(error){status.textContent=error instanceof Error?error.message:'기준을 선택하지 못했어요.';}}
 document.querySelector<HTMLButtonElement>('#asBase')!.onclick=()=>{const result=deps.read().result;if(result)void chooseBase(result);};
 document.querySelector<HTMLButtonElement>('#resetBase')!.onclick=()=>{void deps.write(originalFittingBase(),'원래 모델 사진을 기준으로 사용해요.');};
 return {render(){
  const state=deps.read(),context=promptContext();if(!lastKey||(!edited&&lastKey!==context.key))regeneratePrompt();else if(lastKey!==context.key)promptStatus.textContent='선택이나 기준이 바뀌었어요. 수정한 요청문을 확인하거나 다시 만들어 주세요.';
  history.replaceChildren();const all=[...(state.fittingHistory??[]),...(state.result?[state.result]:[])];if(all.length){const title=document.createElement('p');title.textContent='피팅 이력 · 기준 선택 또는 삭제';history.append(title);for(const result of all){const row=document.createElement('div');row.className='buttons';const button=document.createElement('button');button.type='button';button.className='text-btn';button.textContent=`${result.time?new Date(result.time).toLocaleString('ko-KR'):'이전 결과'} · ${(result.itemSnapshots??[]).map(x=>x.name).join(', ')||'옷 정보 없음'}${result.parentDeleted?' · 이전 기준 삭제됨':''}`;button.onclick=()=>void chooseBase(result);const del=document.createElement('button');del.type='button';del.className='text-btn';del.textContent='삭제';del.setAttribute('aria-label',`${button.textContent} 삭제`);del.dataset.deleteFitting=result.id??'legacy';del.onclick=()=>{deleteTarget=result;deleteSnapshot={...deps.read()};deleteError.textContent='';deleteDialog.showModal();};row.append(button,del);history.append(row);}}
  downloads.replaceChildren();status.textContent='';
  if(!state.fitSelections.length){status.textContent='피팅할 옷을 선택하면 기준 사진과 옷 사진을 준비할 수 있어요.';return;}
  try{
   const assets=fittingAssets(state.base||state.model||deps.defaultModel,state.base?'이전 피팅 결과':state.model?'나의 모델':'예시 모델',state.fitSelections,state.items);
   const intro=document.createElement('p');intro.className='hint';intro.textContent='아래 사진을 각각 눌러 저장해 주세요.';downloads.append(intro);
   for(const asset of assets){const button=document.createElement('button');button.type='button';button.className='text-btn';button.textContent=`↓ ${asset.label} (${asset.filename})`;button.onclick=async()=>{try{await requestDownload(asset,{download:browserDownload});status.textContent=`${asset.label}의 다운로드를 요청했어요.`;}catch{status.textContent=`${asset.label}을 읽거나 다운로드 요청을 하지 못했어요. 다시 시도해 주세요.`;}};downloads.append(button);}
  }catch(error){status.textContent=error instanceof Error?error.message:'사진을 준비하지 못했어요.';}
 }};
}
