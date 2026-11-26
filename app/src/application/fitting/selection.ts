interface Item {id:string;type:string}
export function changeFittingSelection(selection:readonly string[],id:string,items:readonly Item[]):string[] {
 const item=items.find(x=>x.id===id);if(!item||!['아우터','상의','하의','신발','모자','가방'].includes(item.type))throw new Error('피팅할 옷을 확인해 주세요.');
 const next=selection.filter(value=>{const current=items.find(x=>x.id===value);return current&&current.type!==item.type;});
 if(!selection.includes(id))next.push(id);return next;
}
