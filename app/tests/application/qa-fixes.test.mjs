import test from 'node:test';
import assert from 'node:assert/strict';
import {deleteFitting} from '../../dist/application/fitting/delete.js';
import {recommendationReasons} from '../../dist/application/recommendation/reasons.js';
import {modelDisplayName} from '../../dist/application/model/model-display.js';
const image='data:image/png;base64,AQID';
const item={id:'top',name:'셔츠',type:'상의',photos:[image]};
function store(initial){let state=initial;let fails=false;return {read:()=>state,set:s=>{state=s},fail:()=>{fails=true},write:async(patch,guard)=>{guard?.();if(fails)return false;state={...state,...patch};return true}}}
test('피팅 부모를 삭제하면 자식과 저장 코디는 보존하고 끊긴 관계와 기준을 명시한다',async()=>{
 const parent={id:'p',image,itemIds:['top']},child={id:'c',image,itemIds:['top'],parentId:'p'},look={id:'l',fittingSnapshot:parent,image};const s=store({items:[item],model:null,fitSelections:['top'],result:child,fittingHistory:[parent],base:image,baseResultId:'p',looks:[look]});
 assert.equal(await deleteFitting(s,parent,false),false);assert.equal(s.read().fittingHistory.length,1);
 await deleteFitting(s,parent,true);assert.equal(s.read().fittingHistory.length,0);assert.equal(s.read().result.parentId,null);assert.equal(s.read().result.parentDeleted,true);assert.equal(s.read().base,null);assert.equal(s.read().looks[0].fittingSnapshot.id,'p');
});
test('현재 피팅 삭제와 실패·대기 중 상태 변경은 기존 데이터를 보호한다',async()=>{
 const fit={id:'f',image,itemIds:[]},original={items:[],model:null,fitSelections:[],result:fit,fittingHistory:[],base:null};const s=store(original);s.fail();await assert.rejects(()=>deleteFitting(s,fit,true));assert.equal(s.read(),original);
 const t=store(original);const captured=t.read();t.set({...captured,result:{id:'new',image,itemIds:[]}});await assert.rejects(()=>deleteFitting(t,fit,true,captured),/변경|찾을/);assert.equal(t.read().result.id,'new');
});
test('삭제한 피팅의 자식은 내보내기와 복원에서도 유지된다',async()=>{
 const {packState,unpackBundle}=await import('../../dist/adapters/backup/portable.js');const p={id:'p',image,itemIds:[]},c={id:'c',image,itemIds:[],parentId:'p'};const s=store({items:[],looks:[],model:null,fitSelections:[],result:c,fittingHistory:[p]});await deleteFitting(s,p,true);const bundle=await packState(s.read(),new Date(0).toISOString());const restored=await unpackBundle(bundle,async()=>{});assert.equal(restored.state.result.parentDeleted,true);assert.equal(restored.state.result.parentId,null);
});
test('추천 이유는 날씨와 동일한 옷만 표시하고 교체 또는 수정한 옷은 명시한다',()=>{
 const applied={origin:'chatgpt_manual',response:{weatherReason:'12도 보온',items:[{category:'상의',itemId:'top',reason:'발표에 단정함'}]},recommendationSnapshots:[item]};
 let result=recommendationReasons(applied,{type:'상의',item});assert.equal(result.weather,'12도 보온');assert.equal(result.item,'발표에 단정함');
 result=recommendationReasons(applied,{type:'상의',item:{...item,id:'other'}});assert.match(result.item,/교체/);result=recommendationReasons(applied,{type:'상의',item:{...item,name:'수정'}});assert.match(result.item,/변경/);
});
test('모델 이름은 식별자 대신 예시·현재 모델·삭제됨·미확인을 구분한다',()=>{
 assert.equal(modelDisplayName('sample-model',[]),'기준 모델 · 예시');assert.equal(modelDisplayName('x',[{id:'x'}]),'모델 1');assert.equal(modelDisplayName('x',[]),'삭제되었거나 확인할 수 없는 모델');assert.equal(modelDisplayName(undefined,[]),'모델 정보 없음');assert.equal(modelDisplayName('x',[],'모델 2'),'모델 2 · 삭제됨');
});
test('ID 없는 이전 피팅도 삭제하고 다른 현재 결과를 보존한다',async()=>{
 const old={image,itemIds:[]},current={id:'current',image,itemIds:[]};const s=store({items:[],model:null,fitSelections:[],fittingHistory:[old],result:current,base:image,baseResultId:null});await deleteFitting(s,old,true);assert.equal(s.read().result,current);assert.equal(s.read().fittingHistory.length,0);assert.equal(s.read().base,null);
});
test('삭제 쓰기 직전에 기준이 바뀌면 경합을 거부한다',async()=>{
 const target={id:'f',image,itemIds:[]},initial={items:[],model:null,fitSelections:[],fittingHistory:[target],result:null,base:null,baseResultId:null};let state=initial;const store={read:()=>state,write:async(patch,guard)=>{state={...state,base:image,baseResultId:'f'};guard();state={...state,...patch};return true}};await assert.rejects(()=>deleteFitting(store,target,true),/변경/);assert.equal(state.fittingHistory.length,1);assert.equal(state.baseResultId,'f');
});
test('기존 데이터에 추천 당시 옷 스냅샷이 없으면 변경 확인을 안내한다',()=>{
 const applied={origin:'chatgpt_manual',response:{weatherReason:'날씨 이유',items:[{category:'상의',itemId:'top',reason:'추천 이유'}]}};assert.match(recommendationReasons(applied,{type:'상의',item}).item,/변경 여부/);
});
test('현재 피팅 삭제 시 모델로 돌아가고 저장 코디는 그대로 유지한다',async()=>{
 const fit={id:'f',image,itemIds:['top']},look={id:'l',fittingSnapshot:fit,image};const s=store({items:[item],model:null,fitSelections:['top'],result:fit,fittingHistory:[],base:null,looks:[look]});await deleteFitting(s,fit,true);assert.equal(s.read().result,null);assert.equal(s.read().showOriginal,true);assert.equal(s.read().looks[0],look);
});
