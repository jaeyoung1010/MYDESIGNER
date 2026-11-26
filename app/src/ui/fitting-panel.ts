import { changeFittingSelection } from '../application/fitting/selection.js';
import { fittingAssets, requestDownload, browserDownload } from '../adapters/ai/fitting-assets.js';
interface Item {id:string;name:string;type:string;photos:string[]}
interface State {items:Item[];fitSelections:string[];model:string|null;base:string|null;result:{stale:boolean}|null}
interface Dependencies {read():State;change(selection:string[]):void;render():void;defaultModel:string}
export function createFittingPanel(deps:Dependencies) {
 const list=document.querySelector<HTMLElement>('#fitList')!,downloads=document.querySelector<HTMLElement>('#downloads')!;
 list.onclick=event=>{const button=(event.target as Element).closest<HTMLButtonElement>('[data-fit]');if(!button?.dataset.fit)return;try{const state=deps.read();deps.change(changeFittingSelection(state.fitSelections,button.dataset.fit,state.items));deps.render();}catch(error){status.textContent=error instanceof Error?error.message:'옷을 선택하지 못했어요.';}};
 const status=document.createElement('p');status.id='fittingDownloadStatus';status.className='hint';status.setAttribute('role','status');downloads.after(status);
 return {render(){
  const state=deps.read();downloads.replaceChildren();status.textContent='';
  if(!state.fitSelections.length){status.textContent='피팅할 옷을 선택하면 기준 사진과 옷 사진을 준비할 수 있어요.';return;}
  try{
   const assets=fittingAssets(state.base||state.model||deps.defaultModel,state.base?'이전 피팅 결과':state.model?'나의 모델':'예시 모델',state.fitSelections,state.items);
   const intro=document.createElement('p');intro.textContent='사진마다 저장을 요청한 뒤 직접 첨부해 주세요. 실제 디스크 저장 완료는 브라우저에서 확인할 수 없습니다.';downloads.append(intro);
   for(const asset of assets){const button=document.createElement('button');button.type='button';button.className='text-btn';button.textContent=`↓ ${asset.label} (${asset.filename})`;button.onclick=async()=>{try{await requestDownload(asset,{download:browserDownload});status.textContent=`${asset.label}의 다운로드를 요청했어요.`;}catch{status.textContent=`${asset.label}을 읽거나 다운로드 요청을 하지 못했어요. 다시 시도해 주세요.`;}};downloads.append(button);}
  }catch(error){status.textContent=error instanceof Error?error.message:'사진을 준비하지 못했어요.';}
 }};
}
