import {captureFittingContext,createFittingImport,type FittingState} from '../application/fitting/import.js';
interface Dependencies {read():FittingState;write(patch:object,message:string,guard?:()=>void):Promise<boolean>;nextId():string;sample:string;fileData(file:File,done:(prepared:{original:Blob;preview:Blob})=>void):Promise<string>}
export function installFittingImport(deps:Dependencies):void {
 const field=document.querySelector<HTMLInputElement>('#resultFile')!,status=document.querySelector<HTMLElement>('#fitStatus')!;
 const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','fittingPreviewTitle');document.body.append(dialog);
 let url:string|undefined,busy=false;
 const release=()=>{if(url){URL.revokeObjectURL(url);url=undefined;}};const closePreview=()=>{release();dialog.close();};
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();else release();});dialog.addEventListener('close',()=>{if(!dialog.open)release();});
 field.onchange=async()=>{
  const file=field.files?.[0];field.value='';if(!file)return;
  try {
   const context=captureFittingContext(deps.read(),deps.sample);field.disabled=true;status.textContent='사진을 확인하고 있어요…';
   let prepared:{original:Blob;preview:Blob}|undefined;const image=await deps.fileData(file,p=>prepared=p);if(!prepared)throw new Error('사진을 준비하지 못했어요.');
   const captured=prepared;url=URL.createObjectURL(captured.preview);dialog.innerHTML='<div class="dialog-inner"><h2 id="fittingPreviewTitle">피팅 결과 미리보기</h2><p>아직 저장되지 않았어요. 확인한 뒤 이 결과를 사용할 수 있습니다.</p><img id="fittingPreviewImage" alt="선택한 피팅 결과 미리보기" style="max-width:100%;max-height:350px"><p id="fittingPreviewError" role="status" tabindex="-1"></p><div class="buttons"><button type="button" class="btn" id="useFitting">이 결과 사용</button><button type="button" class="btn light" id="cancelFitting" autofocus>취소</button></div></div>';
   dialog.querySelector<HTMLImageElement>('#fittingPreviewImage')!.src=url;
   dialog.querySelector<HTMLButtonElement>('#cancelFitting')!.onclick=()=>{if(!busy)closePreview();};
   dialog.querySelector<HTMLButtonElement>('#useFitting')!.onclick=async()=>{if(busy)return;busy=true;const button=dialog.querySelector<HTMLButtonElement>('#useFitting')!;button.disabled=true;
    try {const manager=createFittingImport({read:deps.read,write:(patch,guard)=>deps.write(patch,'피팅 결과를 저장했어요.',guard)},{next:deps.nextId},{now:Date.now},deps.sample);await manager.use(context,{image,original:captured.original,preview:captured.preview});closePreview();status.textContent='선택한 옷에 결과를 연결했어요.';}
    catch(error){const msg=dialog.querySelector<HTMLElement>('#fittingPreviewError')!;msg.textContent=error instanceof Error?error.message:'저장하지 못했어요.';msg.focus();}finally{busy=false;button.disabled=false;}
   };
   status.textContent='미리보기를 확인해 주세요.';dialog.showModal();
  }catch(error){status.textContent=error instanceof Error?error.message:'사진을 확인하지 못했어요.';}finally{field.disabled=false;}
 };
}
