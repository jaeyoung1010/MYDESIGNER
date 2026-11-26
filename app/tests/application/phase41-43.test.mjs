import test from 'node:test';
import assert from 'node:assert/strict';
import {searchClothes,sortLooks} from '../../dist/application/search.js';
import {compareEntries} from '../../dist/application/looks/compare.js';
import {listModels,addModel,selectModel,deleteModel} from '../../dist/application/model/manage-models.js';
const sample='./public/assets/model-base.png';
test('검색어와 분류를 함께 적용하고 정렬은 원본 배열을 바꾸지 않는다',()=>{
 const items=[{name:'Blue Shirt',type:'상의'},{name:'blue pants',type:'하의'}];
 assert.deepEqual(searchClothes(items,' BLUE ','상의'),[items[0]]);assert.deepEqual(searchClothes(items,'상의','전체'),[items[0]]);assert.deepEqual(searchClothes(items,'zzz','전체'),[]);
 const looks=[{time:2},{time:1}];assert.deepEqual(sortLooks(looks,'oldest'),[looks[1],looks[0]]);assert.deepEqual(looks.map(x=>x.time),[2,1]);assert.deepEqual(sortLooks(looks,'newest'),looks);
});
test('비교는 저장 시점의 사진과 조건을 사용하고 삭제된 옷을 표시한다',()=>{
 const item={id:'i',name:'예전 이름',type:'상의',photos:['image']};const look={id:'l',name:'저장',time:1,image:'look',selection:[{type:'상의',item}],applied:{occasion:'약속'}};
 const result=compareEntries([{kind:'look',value:look},{kind:'fitting',value:{id:'f',image:'fit',itemSnapshots:[item],modelId:'a'}}],[]);
 assert.equal(result[0].items[0].removed,true);assert.equal(result[0].items[0].name,'예전 이름');assert.equal(result[0].conditions.occasion,'약속');assert.equal(result[1].modelId,'a');assert.equal(look.selection[0].item.name,'예전 이름');
});
test('모델 A와 B를 추가하고 전환 및 삭제해도 기존 피팅을 보존한다',()=>{
 let state={model:null,looks:[],result:{id:'f',image:'fit',modelId:'sample-model'},modelHistory:[]};
 state={...state,...addModel(state,{id:'a',image:'data:a',blob:null,preview:null},sample)};
 state={...state,...addModel(state,{id:'b',image:'data:b',blob:null,preview:null},sample)};
 assert.equal(listModels(state).length,2);assert.equal(state.modelId,'b');assert.equal(state.result.id,'f');
 state={...state,...selectModel(state,'a',sample)};assert.equal(state.model,'data:a');assert.equal(state.result.modelId,'sample-model');assert.equal(state.showOriginal,true);
 assert.equal(deleteModel(state,'a',false,sample),null);state={...state,...deleteModel(state,'a',true,sample)};assert.equal(state.model,null);assert.equal(state.result.id,'f');assert.deepEqual(listModels(state).map(x=>x.id),['b']);
 assert.throws(()=>selectModel(state,'missing',sample));
});
test('기존 단일 모델을 라이브러리로 표시한다',()=>{assert.equal(listModels({model:'old',modelId:'legacy-id'})[0].id,'legacy-id');});
test('복수 모델은 백업 복원하며 잘못된 모델과 원본 불일치를 거부한다',async()=>{
 const {packState,unpackBundle}=await import('../../dist/adapters/backup/portable.js');
 const bytes=Uint8Array.from([1,2,3]),image='data:image/png;base64,AQID',blob=new Blob([bytes],{type:'image/png'});
 const state={items:[],looks:[],model:image,modelId:'a',modelBlob:blob,models:[{id:'a',image,blob,preview:null},{id:'b',image,blob,preview:null}]};
 const bundle=await packState(state,new Date(0).toISOString()),restored=await unpackBundle(bundle,async()=>{});assert.equal(restored.summary.models,2);assert.equal(restored.state.models[1].id,'b');
 const bad=structuredClone(state);bad.models[1].blob=new Blob([Uint8Array.from([7])],{type:'image/png'});await assert.rejects(()=>packState(bad,new Date(0).toISOString()).then(x=>unpackBundle(x,async()=>{})),/일치하지/);
 const duplicate=structuredClone(state);duplicate.models[1].id='a';await assert.rejects(()=>packState(duplicate,new Date(0).toISOString()).then(x=>unpackBundle(x,async()=>{})),/모델 목록/);
});
test('이미 선택한 모델을 다시 선택해도 피팅 기준을 잃지 않는다',()=>{
 const state={model:'data:a',modelId:'a',models:[{id:'a',image:'data:a',blob:null,preview:null}],result:{id:'f',image:'fit'},base:'fit',baseResultId:'f',showOriginal:false};
 const patch={...state,...selectModel(state,'a',sample)};assert.equal(patch.base,'fit');assert.equal(patch.baseResultId,'f');assert.equal(patch.showOriginal,false);assert.equal(patch.result.stale,undefined);
});
test('다른 모델의 피팅 이미지를 확인 후 저장하면 그 이미지의 모델을 기록한다',async()=>{
 const {createLookManager}=await import('../../dist/application/looks/save-look.js');const item={id:'i',name:'상의',type:'상의',photos:['photo']},state={items:[item],model:'b',modelId:'b',selection:[{type:'상의',item}],applied:{weather:{temp:10,condition:'맑음'},occasion:'약속',mood:'기본'},looks:[],result:{id:'f',image:'fit',itemIds:['i'],itemSnapshots:[item],modelId:'a',modelImage:'a'}};
 const store={read:()=>state,write:async patch=>{Object.assign(state,patch);return true}};const look=await createLookManager(store,{next:()=> 'look'},{now:()=>1},async()=> 'sample',sample).save('이름',true);assert.equal(look.modelId,'a');
});
