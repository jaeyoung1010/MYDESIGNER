import { replaceSelection, modifiedOrigin } from '../application/recommendation/apply.js';
import type { Item } from '../application/wardrobe/wardrobe.js';
interface Slot {type:string;item:Item|null}
interface State {items:Item[];selection:Slot[]|null;result:({stale:boolean}&Record<string,unknown>)|null;applied:unknown}
interface Dependencies {read():State;write(patch:object,message:string,guard?:()=>void):Promise<boolean>;notify(message:string):void}
export function installSelection(deps:Dependencies):void {
 const dialog=document.createElement('dialog');dialog.setAttribute('aria-labelledby','chooseTitle');document.body.append(dialog);
 let selected:string|null=null;
 function open(index:number) {
  const state=deps.read(),slot=state.selection?.[index];if(!slot)return;selected=slot.item?.id??null;
  dialog.replaceChildren();const box=document.createElement('div');box.className='dialog-inner';dialog.append(box);
  const heading=document.createElement('h2');heading.id='chooseTitle';heading.textContent=`${slot.type} 교체`;box.append(heading);
  const text=document.createElement('p');text.textContent='같은 분류의 옷을 선택하고 적용해 주세요.';box.append(text);
  const options=document.createElement('div');box.append(options);
  const candidates=state.items.filter(item=>item.type===slot.type);
  if(!candidates.length){const empty=document.createElement('p');empty.textContent='이 분류의 옷이 없어요. 옷장에 추가해 주세요.';options.append(empty);}
  for(const item of candidates){const label=document.createElement('label'),radio=document.createElement('input');radio.type='radio';radio.name='replacement';radio.value=item.id;radio.checked=item.id===selected;radio.onchange=()=>{selected=item.id};label.append(radio,document.createTextNode(` ${item.name}`));options.append(label,document.createElement('br'));}
  const status=document.createElement('p');status.setAttribute('role','status');box.append(status);
  const controls=document.createElement('div');controls.className='buttons';box.append(controls);
  const apply=document.createElement('button');apply.type='button';apply.className='btn';apply.textContent='교체 적용';controls.append(apply);
  const cancel=document.createElement('button');cancel.type='button';cancel.className='btn light';cancel.textContent='취소';cancel.onclick=()=>dialog.close();controls.append(cancel);
  const add=document.createElement('button');add.type='button';add.className='btn light';add.textContent='옷장에 옷 추가';controls.append(add);
  apply.onclick=async()=>{try{const current=deps.read();if(!selected||!current.selection)throw new Error('교체할 옷을 선택해 주세요.');const selection=replaceSelection(current.selection,index,selected,current.items);apply.disabled=true;const applied=current.applied&&typeof current.applied==='object'?{...current.applied,origin:modifiedOrigin((current.applied as {origin?:unknown}).origin)}:current.applied;const item=current.items.find(x=>x.id===selected),previous=current.selection,previousResult=current.result;const guard=()=>{const latest=deps.read();if(latest.selection!==previous||latest.result!==previousResult||latest.items.find(x=>x.id===selected)!==item)throw new Error('선택이나 옷 정보가 변경되었습니다. 다시 선택해 주세요.');};if(await deps.write({selection,applied,result:current.result?{...current.result,stale:true}:null},'아이템을 변경했어요.',guard)){dialog.close();document.querySelector<HTMLButtonElement>(`#selection [data-swap="${index}"]`)?.focus();}}catch(error){status.textContent=error instanceof Error?error.message:'교체하지 못했어요.';}finally{apply.disabled=false;}};
  add.onclick=()=>{dialog.close();document.querySelector<HTMLButtonElement>('[data-page="closet"]')!.click();const modal=document.querySelector<HTMLDialogElement>('#modal')!;setTimeout(()=>{document.querySelector<HTMLButtonElement>('#addItem')!.click();modal.addEventListener('close',()=>{setTimeout(()=>{document.querySelector<HTMLButtonElement>('[data-page="today"]')!.click();open(index);},0);},{once:true});},0);};
  if(!dialog.open)dialog.showModal();
 }
 document.querySelector<HTMLElement>('#selection')!.onclick=event=>{const button=(event.target as Element).closest<HTMLButtonElement>('[data-swap]');if(button?.dataset.swap!==undefined)open(Number(button.dataset.swap));};
}
