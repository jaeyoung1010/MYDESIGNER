import test from 'node:test';import assert from 'node:assert/strict';import {IDBFactory} from 'fake-indexeddb';
import {exportBackup,validateBackup} from '../../dist/adapters/backup/portable.js';
import {createGenerationStore} from '../../dist/adapters/persistence/generation-store.js';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=';
const state=()=>({items:[{id:'shirt',name:'셔츠',type:'상의',photos:[png],photoBlobs:[new Blob([Uint8Array.from(atob(png.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/png'})],url:''}],looks:[{id:'look',name:'코디',image:png,selection:[{type:'상의',item:{id:'shirt',name:'셔츠',type:'상의',photos:[png]}}],applied:{weather:{temp:12,condition:'맑음'},occasion:'일상',mood:'자유롭게'}}],model:null,weather:null,selection:null,applied:null,fitSelections:[],result:null,base:null,occasion:'일상',mood:'자유롭게',filter:'전체'});
const imageCheck=async()=>{};
test('이미지와 Blob을 해시 백업에 보존하고 구조·참조를 검증해 복원한다',async()=>{
 const source=state(),backup=await exportBackup(source,{now:()=> '2026-11-26T00:00:00.000Z'});const result=await validateBackup(JSON.stringify(backup),imageCheck);
 assert.equal(result.integrity,'sha256');assert.equal(result.summary.items,1);assert.equal(result.state.items[0].photos[0],png);assert.equal(await result.state.items[0].photoBlobs[0].text(),await source.items[0].photoBlobs[0].text());assert.equal(result.state.looks[0].selection[0].item.id,'shirt');
});
test('손상·형식·버전·해시·누락 참조를 거부하고 레거시는 해시 없음을 표시한다',async()=>{
 const source=state(),backup=await exportBackup(source,{now:()=> 'fixed'});
 await assert.rejects(()=>validateBackup('{',imageCheck));await assert.rejects(()=>validateBackup(JSON.stringify({...backup,version:99}),imageCheck));
 const changed=structuredClone(backup);changed.assets[0].data='AA==';await assert.rejects(()=>validateBackup(JSON.stringify(changed),imageCheck));
 const missing=structuredClone(backup);missing.assets=[];await assert.rejects(()=>validateBackup(JSON.stringify(missing),imageCheck));
 const legacy=structuredClone(source);legacy.items[0].photoBlobs=[{}];const result=await validateBackup(JSON.stringify({version:1,data:legacy}),imageCheck);assert.equal(result.integrity,'unverified');assert.equal(result.state.items[0].photoBlobs[0],null);
});
test('다른 탭 변경은 충돌로 거부하고 비활성 세대는 검증·확인 전까지 활성화되지 않는다',async()=>{
 const factory=new IDBFactory();const a=await createGenerationStore(factory,'test-concurrency'),b=await createGenerationStore(factory,'test-concurrency');
 await a.bootstrap(state());await b.load();let before=await a.load();const first=structuredClone(before.state);first.occasion='출근';await a.save(first,before.token);
 const late=structuredClone(before.state);late.occasion='약속';await assert.rejects(()=>b.save(late,before.token),/변경|충돌/);
 before=await a.load();const staged=await a.stage({...before.state,occasion:'격식'},before.token);assert.equal((await a.load()).state.occasion,'출근');
 await b.load().then(x=>b.save({...x.state,mood:'클래식'},x.token));await assert.rejects(()=>a.activate(staged,before.token),/변경|충돌/);assert.equal((await a.load()).state.mood,'클래식');
 const current=await a.load(),stage2=await a.stage({...current.state,occasion:'격식'},current.token);await a.activate(stage2,current.token);assert.equal((await a.load()).state.occasion,'격식');
 await assert.rejects(()=>a.save(current.state,current.token),/변경|충돌/);assert.equal((await a.readGeneration(current.token.generation)).state.mood,'클래식');a.close();b.close();
});
test('비활성 적재 중 용량 오류가 나면 이전 활성 세대가 유지된다',async()=>{
 const {IDBObjectStore}=await import('fake-indexeddb');const factory=new IDBFactory();const store=await createGenerationStore(factory,'test-quota');await store.bootstrap(state());const before=await store.load();const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(...args){if(this.name==='photos')throw new DOMException('quota','QuotaExceededError');return put.apply(this,args)};
 try{await assert.rejects(()=>store.stage({...before.state,occasion:'변경'},before.token));}finally{IDBObjectStore.prototype.put=put}
 const after=await store.load();assert.deepEqual(after.token,before.token);assert.equal(after.state.occasion,before.state.occasion);store.close();
});
test('레거시 이관은 원본을 바꾸지 않고 모델·사진 순서·코디·피팅을 보존한다',async()=>{
 const {prepareLegacyMigration}=await import('../../dist/adapters/persistence/migrate-v1.js');const source=state();source.model=png;source.items[0].photos=[png,png];source.items[0].photoBlobs=[source.items[0].photoBlobs[0],source.items[0].photoBlobs[0]];source.fittingHistory=[{id:'f1',image:png,itemIds:['shirt']}];source.result={id:'f2',parentId:'f1',image:png,itemIds:['shirt']};
 const original=structuredClone(source),migrated=await prepareLegacyMigration(source,{},imageCheck);assert.equal(migrated.summary.itemPhotos,2);assert.equal(migrated.summary.fittings,2);assert.equal(migrated.state.result.parentId,'f1');assert.deepEqual(migrated.state.items[0].photos,original.items[0].photos);assert.equal(source.result.parentId,'f1');
});
test('존재하지 않는 피팅 부모와 이미지 본문 불일치를 복원 전에 거부한다',async()=>{
 const source=state();source.result={id:'f2',parentId:'missing',image:png,itemIds:['shirt']};const brokenParent=await exportBackup(source,{now:()=> 'fixed'});await assert.rejects(()=>validateBackup(JSON.stringify(brokenParent),imageCheck),/부모|참조/);
 const bad=state();bad.items[0].photoBlobs=[new Blob(['not same'],{type:'image/png'})];const brokenPhoto=await exportBackup(bad,{now:()=> 'fixed'});await assert.rejects(()=>validateBackup(JSON.stringify(brokenPhoto),imageCheck),/사진|일치/);
});
test('구형 저장 어댑터가 활성 앱 세대의 데이터를 버전 확인 없이 수정하지 못한다',async()=>{
 const {openDatabase,writeBatch}=await import('../../dist/adapters/persistence/database.js');const factory=new IDBFactory();const store=await createGenerationStore(factory,'test-old-writer');await store.bootstrap(state());const current=await store.load(),db=await openDatabase(factory,'test-old-writer');
 await assert.rejects(()=>writeBatch(db,current.token.generation,[{store:'items',value:{generation:current.token.generation,id:'rogue'}}]),/저장|어댑터/);db.close();store.close();
});
test('미검증 세대 및 중단된 복원은 활성 데이터로 전환되지 않는다',async()=>{
 const {openDatabase}=await import('../../dist/adapters/persistence/database.js');const factory=new IDBFactory(),store=await createGenerationStore(factory,'test-interrupted');await store.bootstrap(state());const before=await store.load();const stage=await store.stage({...before.state,occasion:'격식'},before.token);store.close();
 const reopened=await createGenerationStore(factory,'test-interrupted');assert.equal((await reopened.load()).state.occasion,'일상');const db=await openDatabase(factory,'test-interrupted');await new Promise((resolve,reject)=>{const tx=db.transaction('settings','readwrite'),s=tx.objectStore('settings'),r=s.get(`stage:${stage}`);r.onsuccess=()=>s.put({key:`stage:${stage}`,value:{...r.result.value,status:'staged'}});tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});await assert.rejects(()=>reopened.activate(stage,before.token),/검증|변경/);assert.equal((await reopened.load()).state.occasion,'일상');db.close();reopened.close();
});
test('두 탭의 같은 옷 수정에서 늦은 저장은 거부된다',async()=>{
 const factory=new IDBFactory(),first=await createGenerationStore(factory,'test-item-conflict'),second=await createGenerationStore(factory,'test-item-conflict');await first.bootstrap(state());const a=await first.load(),b=await second.load();a.state.items[0].name='먼저 저장';b.state.items[0].name='늦은 수정';await first.save(a.state,a.token);await assert.rejects(()=>second.save(b.state,b.token),/충돌|변경/);assert.equal((await first.load()).state.items[0].name,'먼저 저장');first.close();second.close();
});
test('옷을 삭제해도 저장된 코디 사진은 유지하고 참조가 없을 때만 사진을 정리한다',async()=>{
 const {openDatabase}=await import('../../dist/adapters/persistence/database.js');const factory=new IDBFactory(),store=await createGenerationStore(factory,'test-references');await store.bootstrap(state());let current=await store.load();const old=current.state.items[0].photos[0];const without={...current.state,items:[],fitSelections:[],selection:null};await store.save(without,current.token);current=await store.load();assert.equal(current.state.looks[0].selection[0].item.photos[0],old);
 await store.save({...current.state,looks:[]},current.token);current=await store.load();const db=await openDatabase(factory,'test-references');const photos=await new Promise((resolve,reject)=>{const tx=db.transaction('photos'),r=tx.objectStore('photos').index('generation').getAll(current.token.generation);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});assert.equal(photos.length,0);db.close();store.close();
});
test('해시를 다시 계산한 파일도 자산 목록을 우회한 인라인 이미지를 거부한다',async()=>{
 const backup=await exportBackup(state(),{now:()=> 'fixed'});backup.state.items[0].photos[0]=png;const data=new TextEncoder().encode(JSON.stringify(backup.state));backup.stateSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');await assert.rejects(()=>validateBackup(JSON.stringify(backup),imageCheck),/이미지|자산/);
});
test('DB 목록 API가 없어도 원본 DB를 새로 만들지 않고 안전하게 확인한다',async()=>{
 const {readLegacySource}=await import('../../dist/adapters/persistence/migrate-v1.js');const factory=new IDBFactory(),facade={open:factory.open.bind(factory)};const result=await readLegacySource(facade,'http://127.0.0.1:4173');assert.equal(result.status,'missing');assert.equal((await factory.databases()).some(x=>x.name==='mydesigner-standalone-v1'),false);
});
test('해시가 맞아도 화면에서 사용할 수 없는 모델·날씨·코디 구조는 거부한다',async()=>{
 for(const patch of [{model:{broken:true}},{weather:{temp:'bad'}},{fittingHistory:{}},{looks:[{...state().looks[0],conditions:{weather:null}}]},{selection:[{type:'상의',item:{id:'shirt',type:'상의',name:'x',photos:['bad']}}]}]){
  const bundle=await exportBackup({...state(),...patch},{now:()=> 'fixed'});await assert.rejects(()=>validateBackup(JSON.stringify(bundle),imageCheck));
 }
});
test('사진 미리보기로 위장한 비이미지 Blob은 거부한다',async()=>{
 const input=state();input.items[0].photoPreviews=[new Blob(['not an image'],{type:'application/octet-stream'})];const bundle=await exportBackup(input,{now:()=> 'fixed'});await assert.rejects(()=>validateBackup(JSON.stringify(bundle),imageCheck),/이미지|사진/);
});
test('중단된 임시 세대만 목록화해 정리하고 이전 활성 세대는 보존한다',async()=>{
 const factory=new IDBFactory(),store=await createGenerationStore(factory,'test-recovery');await store.bootstrap(state());const current=await store.load();const pending=await store.stage({...current.state,occasion:'중단'},current.token);store.close();
 const reopened=await createGenerationStore(factory,'test-recovery');assert.ok((await reopened.listPending()).some(x=>x.generation===pending));await reopened.discard(pending);assert.equal((await reopened.listPending()).length,0);assert.equal((await reopened.load()).state.occasion,'일상');await assert.rejects(()=>reopened.discard(current.token.generation),/활성|임시/);reopened.close();
});
test('현재 코디의 위조된 옷 스냅샷과 동일 분류 중복 피팅을 거부한다',async()=>{
 const spoof=state();spoof.selection=[{type:'상의',item:{...spoof.items[0],name:'다른 이름'}}];spoof.applied={weather:{temp:12,condition:'맑음'},occasion:'일상',mood:'자유롭게'};const first=await exportBackup(spoof,{now:()=> 'fixed'});await assert.rejects(()=>validateBackup(JSON.stringify(first),imageCheck),/코디|참조/);
 const duplicate=state();duplicate.items.push({...duplicate.items[0],id:'shirt2'});duplicate.fitSelections=['shirt','shirt2'];const second=await exportBackup(duplicate,{now:()=> 'fixed'});await assert.rejects(()=>validateBackup(JSON.stringify(second),imageCheck),/피팅|분류/);
});
test('레거시의 삭제·수정된 현재 선택은 원본 스냅샷을 보존하며 이관 경고를 표시한다',async()=>{
 const source=state();source.selection=[{type:'상의',item:{...source.items[0],name:'이전 이름'}}];source.applied={weather:{temp:12,condition:'맑음'},occasion:'일상',mood:'자유롭게'};source.fitSelections=['deleted','shirt'];
 const legacy=await validateBackup(JSON.stringify({version:1,data:source}),imageCheck);assert.ok(legacy.warnings.some(x=>x.includes('선택')));assert.equal(legacy.state.selection[0].item.name,'셔츠');assert.equal(legacy.state.legacyUnresolvedSelections[0].item.name,'이전 이름');assert.deepEqual(legacy.state.fitSelections,['shirt']);
});
test('활성 세대 갱신 중 사진 저장이 실패하면 삭제된 기존 기록까지 롤백된다',async()=>{
 const {IDBObjectStore}=await import('fake-indexeddb');const factory=new IDBFactory(),store=await createGenerationStore(factory,'test-save-failure');await store.bootstrap(state());const before=await store.load(),put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(...args){if(this.name==='photos')throw new DOMException('quota','QuotaExceededError');return put.apply(this,args)};
 try{await assert.rejects(()=>store.save({...before.state,occasion:'변경'},before.token));}finally{IDBObjectStore.prototype.put=put}
 const after=await store.load();assert.equal(after.state.occasion,before.state.occasion);assert.equal(after.state.items[0].photos[0],png);assert.deepEqual(after.token,before.token);store.close();
});
