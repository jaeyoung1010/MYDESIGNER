import { changeFittingSelection } from '../application/fitting/selection.js';
import { selectFittingBase,originalFittingBase } from '../application/fitting/history.js';
import type { FittingState,FittingResult } from '../application/fitting/import.js';
import { fittingAssets, requestDownload, browserDownload } from '../adapters/ai/fitting-assets.js';
import { fittingPrompt } from '../adapters/ai/fitting-prompt.js';
interface Dependencies {read():FittingState;change(selection:string[]):void;render():void;defaultModel:string;nextId():string;write(patch:object,message:string,guard?:()=>void):Promise<boolean>}
export function createFittingPanel(deps:Dependencies) {
 const list=document.querySelector<HTMLElement>('#fitList')!,downloads=document.querySelector<HTMLElement>('#downloads')!,prompt=document.querySelector<HTMLTextAreaElement>('#prompt')!;
 const status=document.createElement('p');status.id='fittingDownloadStatus';status.className='hint';status.setAttribute('role','status');downloads.after(status);
 const promptStatus=document.createElement('p');promptStatus.id='fittingPromptStatus';promptStatus.className='hint';promptStatus.setAttribute('role','status');prompt.after(promptStatus);
 const regenerate=document.createElement('button');regenerate.type='button';regenerate.className='btn light';regenerate.textContent='선택 기준으로 요청문 다시 만들기';promptStatus.after(regenerate);
 const notice=document.createElement('p');notice.className='hint';notice.textContent='선택한 모델과 옷 사진은 사용자가 직접 ChatGPT에 첨부합니다. 외부 서비스에서 사진이 처리됩니다.';downloads.before(notice);
 const history=document.createElement('div');history.id='fittingHistory';document.querySelector('#fitBaseText')!.after(history);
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
  history.replaceChildren();const all=[...(state.fittingHistory??[]),...(state.result?[state.result]:[])];if(all.length){const title=document.createElement('p');title.textContent='피팅 이력 · 기준으로 선택';history.append(title);for(const result of all){const button=document.createElement('button');button.type='button';button.className='text-btn';button.textContent=`${result.time?new Date(result.time).toLocaleString('ko-KR'):'이전 결과'} · ${(result.itemSnapshots??[]).map(x=>x.name).join(', ')||'옷 정보 없음'}`;button.onclick=()=>void chooseBase(result);history.append(button);}}
  downloads.replaceChildren();status.textContent='';
  if(!state.fitSelections.length){status.textContent='피팅할 옷을 선택하면 기준 사진과 옷 사진을 준비할 수 있어요.';return;}
  try{
   const assets=fittingAssets(state.base||state.model||deps.defaultModel,state.base?'이전 피팅 결과':state.model?'나의 모델':'예시 모델',state.fitSelections,state.items);
   const intro=document.createElement('p');intro.textContent='사진마다 저장을 요청한 뒤 직접 첨부해 주세요. 실제 디스크 저장 완료는 브라우저에서 확인할 수 없습니다.';downloads.append(intro);
   for(const asset of assets){const button=document.createElement('button');button.type='button';button.className='text-btn';button.textContent=`↓ ${asset.label} (${asset.filename})`;button.onclick=async()=>{try{await requestDownload(asset,{download:browserDownload});status.textContent=`${asset.label}의 다운로드를 요청했어요.`;}catch{status.textContent=`${asset.label}을 읽거나 다운로드 요청을 하지 못했어요. 다시 시도해 주세요.`;}};downloads.append(button);}
  }catch(error){status.textContent=error instanceof Error?error.message:'사진을 준비하지 못했어요.';}
 }};
}
