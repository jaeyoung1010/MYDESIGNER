export function searchClothes<T extends {name:string;type:string}>(items:T[],query:string,category:string):T[]{
 const text=query.trim().normalize('NFKC').toLocaleLowerCase();
 return items.filter(item=>(category==='전체'||item.type===category)&&(!text||`${item.name} ${item.type}`.normalize('NFKC').toLocaleLowerCase().includes(text)));
}
export function sortLooks<T extends {time:number}>(looks:T[],order:'newest'|'oldest'):T[]{return [...looks].sort((a,b)=>order==='oldest'?a.time-b.time:b.time-a.time);}
