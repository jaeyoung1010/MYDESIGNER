export function modelDisplayName(id:string|undefined,models:readonly {id:string}[],snapshot?:string):string {
 if(id==='sample-model')return '기준 모델 · 예시';
 if(!id)return '모델 정보 없음';
 const index=models.findIndex(model=>model.id===id);
 if(index>=0)return snapshot??`모델 ${index+1}`;
 return snapshot?`${snapshot} · 삭제됨`:'삭제되었거나 확인할 수 없는 모델';
}
