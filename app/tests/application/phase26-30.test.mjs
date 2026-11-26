import test from 'node:test';import assert from 'node:assert/strict';
import { fittingPrompt } from '../../dist/adapters/ai/fitting-prompt.js';
import { captureFittingContext, createFittingImport } from '../../dist/application/fitting/import.js';
import { createLookManager } from '../../dist/application/looks/save-look.js';
const image='data:image/png;base64,AAAA';
const items=[{id:'pants',name:'바지',type:'하의',photos:[image]},{id:'shirt',name:'셔츠',type:'상의',photos:[image]}];
const initial=()=>({items,model:null,modelId:'sample-model',base:null,baseResultId:null,result:null,fittingHistory:[],fitSelections:['pants'],selection:[{type:'하의',item:items[0]}],applied:{weather:{temp:12,condition:'맑음'},occasion:'일상',mood:'미니멀',note:'메모'},looks:[],showOriginal:false});
function setup(){let state=initial();const store={read:()=>state,write:async(patch,guard)=>{guard?.();state={...state,...patch};return true}};return {store,read:()=>state,set:patch=>state={...state,...patch}};}
test('요청문은 선택한 옷, 기준과 보존할 요소를 담는다',()=>{const text=fittingPrompt('이전 피팅 결과',[items[0]]);for(const word of ['이전 피팅','바지','하의','얼굴','배경','디테일'])assert.ok(text.includes(word));});
test('결과는 명시적으로 사용할 때만 저장하며 연속 피팅의 부모와 누적 옷을 기록한다',async()=>{
 const s=setup();let n=0;const manager=createFittingImport(s.store,{next:()=>`f${++n}`},{now:()=>100},'sample');
 const first=captureFittingContext(s.read(),'sample');assert.equal(s.read().result,null);await manager.use(first,{image,original:new Blob(['x']),preview:new Blob(['p'])});
 assert.equal(s.read().result.id,'f1');assert.equal(s.read().result.modelId,'sample-model');
 s.set({base:image,baseResultId:'f1',fitSelections:['shirt']});const next=captureFittingContext(s.read(),'sample');await manager.use(next,{image:'data:image/png;base64,BBBB',original:new Blob(['x']),preview:new Blob(['p'])});
 assert.equal(s.read().result.parentId,'f1');assert.deepEqual(s.read().result.itemSnapshots.map(x=>x.id),['pants','shirt']);assert.equal(s.read().fittingHistory[0].id,'f1');
});
test('미리보기 뒤 옷 변경 또는 저장 실패에서는 기존 결과가 유지된다',async()=>{
 const s=setup(),manager=createFittingImport(s.store,{next:()=> 'f'},{now:()=>100},'sample');const context=captureFittingContext(s.read(),'sample');s.set({fitSelections:['shirt']});await assert.rejects(()=>manager.use(context,{image,original:new Blob(),preview:new Blob()}));assert.equal(s.read().result,null);
 const ctx=captureFittingContext(s.read(),'sample');s.store.write=async()=>false;await assert.rejects(()=>manager.use(ctx,{image,original:new Blob(),preview:new Blob()}));assert.equal(s.read().result,null);
});
test('코디는 당시 조건과 사진을 스냅샷하고 실패 시 남기지 않는다',async()=>{
 const s=setup(),manager=createLookManager(s.store,{next:()=> 'look'},{now:()=>100},async()=>image,'sample');await manager.save(' 첫 코디 ',false);
 assert.equal(s.read().looks[0].name,'첫 코디');assert.equal(s.read().looks[0].applied.note,'메모');assert.equal(s.read().looks[0].image,image);assert.equal(s.read().looks[0].imageLabel,'기준 모델 · 예시');
 s.set({items:[{...items[0],name:'수정',photos:['changed']},items[1]]});assert.equal(s.read().looks[0].selection[0].item.name,'바지');
 s.store.write=async()=>false;await assert.rejects(()=>manager.save('두 번째',false));assert.equal(s.read().looks.length,1);
});
test('현재 조합과 다른 피팅은 사용자 확인 전 저장하지 않는다',async()=>{
 const s=setup();s.set({result:{id:'f',image,itemIds:['shirt'],itemSnapshots:[items[1]],modelId:'sample-model',modelImage:'sample',stale:true}});const manager=createLookManager(s.store,{next:()=> 'look'},{now:()=>100},async()=>image,'sample');
 await assert.rejects(()=>manager.save('코디',false));await manager.save('코디',true);assert.equal(s.read().looks[0].fittingStatus,'mismatch');
});
