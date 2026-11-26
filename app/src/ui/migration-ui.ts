import type {summarizeState} from '../adapters/backup/portable.js';
export function confirmMigration(summary:ReturnType<typeof summarizeState>,warnings:string[]):Promise<boolean>{
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','migrationTitle');dialog.innerHTML='<div class="dialog-inner"><h2 id="migrationTitle">기존 데이터 이관</h2><p>기존 브라우저 데이터는 보존합니다. 이관 후에는 새 저장소를 사용하며 이전 시안과 자동으로 동기화되지 않습니다. 이관 전 기존 시안의 다른 탭을 닫아 주세요.</p><p id="migrationCounts"></p><p id="migrationWarnings" role="status"></p><div class="buttons"><button type="button" class="btn" id="migrationAccept">확인하고 이관</button><button type="button" class="btn light" id="migrationLater" autofocus>나중에</button></div></div>';
  dialog.querySelector<HTMLElement>('#migrationCounts')!.textContent=`모델 ${summary.models}개 · 옷 ${summary.items}개 · 옷 사진 ${summary.itemPhotos}장 · 코디 ${summary.looks}개 · 피팅 ${summary.fittings}개`;
  dialog.querySelector<HTMLElement>('#migrationWarnings')!.textContent=warnings.join(' ');
  document.body.append(dialog);let done=false;const finish=(answer:boolean)=>{if(done)return;done=true;dialog.close();dialog.remove();resolve(answer);};
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish(false);});dialog.querySelector<HTMLButtonElement>('#migrationAccept')!.onclick=()=>finish(true);dialog.querySelector<HTMLButtonElement>('#migrationLater')!.onclick=()=>finish(false);dialog.showModal();
 });
}
