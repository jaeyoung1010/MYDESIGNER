interface Item {id:string;name:string;type:string;photos:string[]}
export interface FittingAsset {src:string;filename:string;label:string}
function extension(src:string):string {
 if(src.startsWith('data:image/png;'))return 'png';if(src.startsWith('data:image/jpeg;'))return 'jpg';if(src.startsWith('data:image/webp;'))return 'webp';
 if(src==='./public/assets/model-base.png')return 'png';throw new Error('지원하지 않는 사진 형식입니다.');
}
function safeName(name:string):string{return name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,50)||'옷';}
export function fittingAssets(base:string,baseLabel:string,selected:readonly string[],items:readonly Item[]):FittingAsset[] {
 if(!selected.length)throw new Error('피팅할 옷을 선택해 주세요.');
 const chosen=selected.map(id=>{const item=items.find(x=>x.id===id);if(!item)throw new Error('선택한 옷을 찾을 수 없습니다.');return item;});
 const assets:FittingAsset[]=[{src:base,filename:`기준-모델.${extension(base)}`,label:`기준 사진 · ${baseLabel}`}];
 for(const item of chosen){if(!item.photos.length||item.photos.length>6)throw new Error('옷 사진은 1~6장이어야 합니다.');item.photos.forEach((src,i)=>assets.push({src,filename:`${safeName(item.name)}-${i+1}.${extension(src)}`,label:`${item.name} · ${item.type} · 사진 ${i+1}`}));}
 return assets;
}
export async function requestDownload(asset:FittingAsset,port:{download(asset:FittingAsset):Promise<void>}):Promise<void>{await port.download(asset);}
export async function browserDownload(asset:FittingAsset):Promise<void>{
 const response=await fetch(asset.src);if(!response.ok)throw new Error('사진을 읽지 못했습니다.');const blob=await response.blob();if(!blob.size||!['image/png','image/jpeg','image/webp'].includes(blob.type))throw new Error('사진 파일을 확인할 수 없습니다.');
 const url=URL.createObjectURL(blob);try{const anchor=document.createElement('a');anchor.href=url;anchor.download=asset.filename;anchor.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
}
