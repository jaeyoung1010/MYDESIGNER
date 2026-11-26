import test from 'node:test';import assert from 'node:assert/strict';
import { applyRecommendation, recommendationDifferences, replaceSelection } from '../../dist/application/recommendation/apply.js';
import { changeFittingSelection } from '../../dist/application/fitting/selection.js';
import { fittingAssets, requestDownload } from '../../dist/adapters/ai/fitting-assets.js';
const draft={schemaVersion:1,requestId:'r',createdAt:1,occasion:'출근',mood:'미니멀',note:'',weather:{temp:12,humidity:50,condition:'맑음',source:'직접 설정',time:10},items:[{id:'a',name:'셔츠',category:'상의'},{id:'b',name:'바지',category:'하의'}],excludedItemIds:[],excludedCategories:[],photoItemIds:[]};
const items=[{id:'a',name:'셔츠',type:'상의',photos:['data:image/png;base64,YQ==']},{id:'b',name:'바지',type:'하의',photos:['data:image/jpeg;base64,Yg==']},{id:'c',name:'상의2',type:'상의',photos:['data:image/webp;base64,Yw==']}];
const response=JSON.stringify({schemaVersion:1,requestId:'r',understood:['출근'],uncertain:[],items:[{category:'상의',itemId:'a',reason:'좋음'}],missingCategories:['하의'],weatherReason:'12도'});
test('검토 전 취소와 실패는 기존 결과를 유지하고 명시적 적용만 저장한다',async()=>{
 let state={items,weather:draft.weather,selection:[{type:'하의',item:items[1]}],result:{image:'old',stale:false},applied:{weather:draft.weather}};const store={read:()=>state,write:async patch=>{state={...state,...patch};return true}};
 assert.throws(()=>applyRecommendation(store,draft,'{'));assert.equal(state.selection[0].item.id,'b');
 await applyRecommendation(store,draft,response);assert.equal(state.selection.find(s=>s.type==='상의').item.id,'a');assert.equal(state.result.image,'old');assert.equal(state.result.stale,true);assert.equal(state.applied.origin,'chatgpt_manual');
});
test('날씨·옷 변경을 알리고 삭제한 옷은 적용을 막는다',()=>{const state={items:items.map(x=>x.id==='a'?{...x,name:'수정'}:x),weather:{...draft.weather,temp:2}};assert.deepEqual(recommendationDifferences(draft,state),['날씨가 변경되었습니다.','옷장 정보가 변경되었습니다.']);assert.throws(()=>applyRecommendation({read:()=>({...state,items:[]}),write:async()=>true},draft,response));});
test('교체는 같은 분류의 보유 옷만 허용하고 기존 참조를 변경하지 않는다',()=>{const original=[{type:'상의',item:items[0]}];const replaced=replaceSelection(original,0,'c',items);assert.equal(replaced[0].item.id,'c');assert.equal(original[0].item.id,'a');assert.throws(()=>replaceSelection(original,0,'b',items));assert.throws(()=>replaceSelection(original,0,'unknown',items));});
test('피팅은 분류별 한 옷만 바꾸고 다른 분류는 보존한다',()=>{let selection=changeFittingSelection([], 'a',items);selection=changeFittingSelection(selection,'b',items);assert.deepEqual(selection,['a','b']);selection=changeFittingSelection(selection,'c',items);assert.deepEqual(selection,['b','c']);selection=changeFittingSelection(selection,'c',items);assert.deepEqual(selection,['b']);});
test('기준과 옷 사진 순서·형식을 보존하고 실패를 알린다',async()=>{const assets=fittingAssets('data:image/jpeg;base64,YQ==','이전 피팅',['a','b'],items);assert.deepEqual(assets.map(a=>a.filename),['기준-모델.jpg','셔츠-1.png','바지-1.jpg']);let got;await requestDownload(assets[0],{download:async asset=>{got=asset}});assert.equal(got,assets[0]);await assert.rejects(()=>requestDownload(assets[0],{download:async()=>{throw Error('실패')}}));assert.throws(()=>fittingAssets('data:image/png;base64,YQ==','모델',[],items));});
test('검토 후 저장이 대기하는 동안 옷이 삭제되면 적용을 거부한다',async()=>{
 let state={items,weather:draft.weather,selection:[{type:'하의',item:items[1]}],result:null,applied:null};let release;const gate=new Promise(r=>release=r);
 const store={read:()=>state,write:async (patch,guard)=>{await gate;guard();state={...state,...patch};return true}};
 const operation=applyRecommendation(store,draft,response);state={...state,items:items.filter(x=>x.id!=='a')};release();await assert.rejects(operation,/삭제|변경/);assert.equal(state.selection[0].item.id,'b');
});
test('수동 조합 교체가 AI 추천으로 잘못 표시되지 않는다',async()=>{
 const {modifiedOrigin}=await import('../../dist/application/recommendation/apply.js');assert.equal(modifiedOrigin(undefined),undefined);assert.equal(modifiedOrigin('local'),'local');assert.equal(modifiedOrigin('chatgpt_manual'),'chatgpt_manual_modified');
});
test('요청 당시와 사진이 달라지면 옷장 변경을 알린다',async()=>{
 const {prepareRecommendation}=await import('../../dist/application/recommendation/prepare.js');
 const d=prepareRecommendation({...draft,items},{include:['a'],excludeItems:[],excludeCategories:[],photos:[]},{next:()=> 'r'},{now:()=>1});
 const changed=items.map(x=>x.id==='a'?{...x,photos:['data:image/png;base64,Yg==']}:x);assert.ok(recommendationDifferences(d,{items:changed,weather:d.weather}).includes('옷장 정보가 변경되었습니다.'));
});
