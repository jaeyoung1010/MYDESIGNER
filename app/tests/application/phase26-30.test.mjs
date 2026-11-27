import test from 'node:test';import assert from 'node:assert/strict';
import { fittingPrompt } from '../../dist/adapters/ai/fitting-prompt.js';
import { captureFittingContext, createFittingImport } from '../../dist/application/fitting/import.js';
import { createLookManager } from '../../dist/application/looks/save-look.js';
import { originalFittingBase } from '../../dist/application/fitting/history.js';
const image='data:image/png;base64,AAAA';
const items=[{id:'pants',name:'바지',type:'하의',photos:[image]},{id:'shirt',name:'셔츠',type:'상의',photos:[image]}];
const initial=()=>({items,model:null,modelId:'sample-model',base:null,baseResultId:null,result:null,fittingHistory:[],fitSelections:['pants'],selection:[{type:'하의',item:items[0]}],applied:{weather:{temp:12,condition:'맑음'},occasion:'일상',mood:'미니멀',note:'메모'},looks:[],showOriginal:false});
function setup(){let state=initial();const store={read:()=>state,write:async(patch,guard)=>{guard?.();state={...state,...patch};return true}};return {store,read:()=>state,set:patch=>state={...state,...patch}};}
test('원래 모델로 초기화하면 기준 사진을 표시하고 기존 피팅과 선택을 보존한다',()=>{
 const result={id:'f',image:'fitting',itemIds:['pants']};const state={...initial(),base:'fitting',baseResultId:'f',result,showOriginal:false};
 const next={...state,...originalFittingBase()};assert.equal(next.base,null);assert.equal(next.baseResultId,null);assert.equal(next.showOriginal,true);assert.equal(next.result,result);assert.deepEqual(next.fitSelections,['pants']);
});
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
test('같은 사진이어도 다른 모델의 피팅은 현재 모델의 기준이 될 수 없다',async()=>{
 const {selectFittingBase}=await import('../../dist/application/fitting/history.js');const s=initial();s.model='same';s.modelId='model-new';const old={id:'old',image:'fit',itemIds:[],modelId:'model-old',modelImage:'same'};assert.throws(()=>selectFittingBase(s,old,{next:()=> 'x'},'sample'),/다른 모델/);
});
test('코디 삭제가 대기하는 동안 다른 코디가 추가되면 삭제를 중단한다',async()=>{
 const {deleteLook}=await import('../../dist/application/looks/delete-look.js');let state={looks:[{id:'one'}]};let release;const gate=new Promise(r=>release=r);const store={read:()=>state,write:async(patch,guard)=>{await gate;guard();state={...state,...patch};return true}};
 const pending=deleteLook(store,'one');state.looks=[...state.looks,{id:'two'}];release();await assert.rejects(pending,/변경/);assert.equal(state.looks.length,2);
});
test('저장 대화상자를 연 후 코디가 바뀌면 이전 확인으로 저장하지 않는다',async()=>{
 const {lookStateSignature}=await import('../../dist/application/looks/save-look.js');const s=setup(),expected=lookStateSignature(s.read());s.set({selection:[{type:'상의',item:items[1]}]});const manager=createLookManager(s.store,{next:()=> 'x'},{now:()=>100},async()=>image,'sample');await assert.rejects(()=>manager.save('코디',true,expected),/변경/);assert.equal(s.read().looks.length,0);
});
test('저장 당시 조건과 원래 추천 조건이 달라져도 두 정보를 각각 보존한다',async()=>{
 const s=setup();s.set({weather:{temp:3,condition:'비'},occasion:'약속',mood:'클래식',note:'변경된 메모'});const manager=createLookManager(s.store,{next:()=> 'x'},{now:()=>100},async()=>image,'sample');await manager.save('코디',false);
 assert.equal(s.read().looks[0].conditions.weather.temp,3);assert.equal(s.read().looks[0].conditions.note,'변경된 메모');assert.equal(s.read().looks[0].applied.weather.temp,12);
});
