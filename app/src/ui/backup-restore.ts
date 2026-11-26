import {exportBackup,validateBackup,summarizeState,type ImageCheck} from '../adapters/backup/portable.js';
import type {Token} from '../adapters/persistence/generation-store.js';
interface Store {load():Promise<{state:Record<string,any>|null;token:Token}>;stage(state:unknown,token:Token):Promise<string>;activate(generation:string,token:Token):Promise<Token>;discard(generation:string):Promise<void>}
interface Dependencies {store:Store;read():Record<string,unknown>;token():Token;isReadOnly():boolean;flush():Promise<unknown>;notify(message:string):void;restored():void;check:ImageCheck}
const counts=(s:ReturnType<typeof summarizeState>)=>`모델 ${s.models}개 · 옷 ${s.items}개 · 옷 사진 ${s.itemPhotos}장 · 코디 ${s.looks}개 · 피팅 ${s.fittings}개`;
export function installBackupRestore(deps:Dependencies):void {
 const exportButton=document.querySelector<HTMLButtonElement>('#exportData')!,card=exportButton.parentElement!;
 const intro=document.createElement('p');intro.className='hint';intro.textContent='백업에는 개인 사진과 코디·날씨·메모가 포함됩니다. 파일을 안전한 곳에 보관해 주세요.';exportButton.before(intro);
 const label=document.createElement('label');label.className='field';label.textContent='백업 또는 이전 JSON 선택';const file=document.createElement('input');file.type='file';file.accept='.json,application/json';file.id='restoreFile';label.append(file);card.append(label);
 const status=document.createElement('p');status.id='backupStatus';status.className='hint';status.setAttribute('role','status');card.append(status);
 const panel=document.createElement('section');panel.id='restorePreview';card.append(panel);
 let busy=false,staged:string|undefined;
 async function cleanup(){if(!staged)return;const old=staged;await deps.store.discard(old);if(staged===old)staged=undefined;}
 exportButton.onclick=async()=>{if(busy)return;busy=true;exportButton.disabled=true;try{await deps.flush();let source:unknown;
   if(deps.isReadOnly())source=structuredClone(deps.read());else{const latest=await deps.store.load(),token=deps.token();if(!latest.state||latest.token.generation!==token.generation||latest.token.revision!==token.revision)throw new Error('다른 탭에서 데이터가 변경되었습니다. 새로고침해 주세요.');source=latest.state;}
   const bundle=await exportBackup(source,{now:()=>new Date().toISOString()});await validateBackup(JSON.stringify(bundle),deps.check);const blob=new Blob([JSON.stringify(bundle)],{type:'application/json'}),url=URL.createObjectURL(blob);
   try{const anchor=document.createElement('a');anchor.href=url;anchor.download=`mydesigner-backup-${new Date().toISOString().slice(0,10)}.json`;anchor.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}status.textContent='백업 파일의 다운로드를 요청했어요. 저장 위치를 확인해 주세요.';
  }catch(error){status.textContent=error instanceof Error?error.message:'백업을 만들지 못했어요.';}finally{busy=false;exportButton.disabled=false;}};
 file.onchange=async()=>{const selected=file.files?.[0];file.value='';if(!selected||busy)return;busy=true;file.disabled=true;panel.replaceChildren();status.textContent='백업을 검증하고 있어요…';
  try{await cleanup();if(selected.size>512*1024*1024)throw new Error('512MB 이하의 백업 파일을 선택해 주세요.');const result=await validateBackup(await selected.text(),deps.check);await deps.flush();const token=deps.token(),current=counts(summarizeState(deps.read()));
   const heading=document.createElement('h3');heading.textContent='복원 미리보기';const details=document.createElement('p');details.textContent=`현재: ${current} / 복원할 내용: ${counts(result.summary)}`;const integrity=document.createElement('p');integrity.textContent=result.integrity==='sha256'?'백업 데이터와 사진의 SHA-256을 확인했습니다.':'이전 JSON: 해시가 없어 원본 무결성을 확인할 수 없습니다.';const warning=document.createElement('p');warning.textContent=result.warnings.join(' ');const prepare=document.createElement('button');prepare.type='button';prepare.className='btn light';prepare.textContent='복원할 데이터 준비';const cancel=document.createElement('button');cancel.type='button';cancel.className='btn light';cancel.textContent='취소';panel.append(heading,details,integrity,warning,prepare,cancel);status.textContent='내용을 확인한 뒤 복원을 준비해 주세요.';
   cancel.onclick=async()=>{if(busy)return;busy=true;cancel.disabled=true;try{await cleanup();panel.replaceChildren();status.textContent='복원을 취소했어요.';}catch{status.textContent='임시 데이터를 정리하지 못했어요. 다시 취소해 주세요.';}finally{busy=false;cancel.disabled=false;}};
   prepare.onclick=async()=>{if(busy)return;busy=true;prepare.disabled=true;cancel.disabled=true;file.disabled=true;try{
     staged=await deps.store.stage(result.state,token);const notice=document.createElement('p');notice.textContent='복원하면 현재 앱 데이터가 선택한 내용으로 교체됩니다. 기존 세대와 원본 v1 데이터는 보존됩니다. 확인 후 다른 탭에서 변경한 내용이 있으면 복원이 중단됩니다.';
     const confirmLabel=document.createElement('label'),confirm=document.createElement('input');confirm.type='checkbox';confirmLabel.append(confirm,document.createTextNode(' 교체 범위와 이전 데이터 보존을 확인했습니다.'));const apply=document.createElement('button');apply.type='button';apply.className='btn';apply.textContent='확인하고 복원';panel.append(notice,confirmLabel,apply);prepare.remove();status.textContent='별도 세대를 저장하고 다시 검증했어요. 최종 확인 후 전환합니다.';
     apply.onclick=async()=>{if(busy)return;if(!confirm.checked){status.textContent='교체 범위를 확인해 주세요.';return;}busy=true;apply.disabled=true;cancel.disabled=true;file.disabled=true;try{await deps.flush();await deps.store.activate(staged!,token);staged=undefined;status.textContent='복원했습니다. 새 데이터를 불러옵니다.';deps.restored();}catch(error){status.textContent=error instanceof Error?error.message:'복원하지 못했어요. 기존 데이터를 유지합니다.';apply.disabled=false;cancel.disabled=false;file.disabled=false;}finally{busy=false;}};
    }catch(error){status.textContent=error instanceof Error?error.message:'복원 준비에 실패했어요.';prepare.disabled=false;}finally{busy=false;cancel.disabled=false;file.disabled=false;}};
  }catch(error){status.textContent=error instanceof Error?error.message:'파일을 검증하지 못했어요.';}finally{busy=false;file.disabled=false;}
 };
}
