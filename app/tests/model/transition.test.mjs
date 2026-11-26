import test from 'node:test';
import assert from 'node:assert/strict';
import { modelTransition, recordFitting } from '../../dist/application/model/transition.js';
test('모델 변경시 기존 피팅과 이전 모델을 보존하고 새 모델을 표시한다', () => {
 const previous={model:'data:old',result:{image:'data:fit',itemIds:['shirt'],stale:false},base:'data:fit'};
 const next=modelTransition(previous,'data:new','sample');
 assert.equal(next.model,'data:new'); assert.equal(next.result.image,'data:fit');
 assert.equal(next.result.modelImage,'data:old'); assert.equal(next.result.stale,true); assert.equal(next.base,null); assert.equal(next.showOriginal,true);
 assert.equal(previous.result.stale,false);
});
test('예시 복귀 후 새 피팅은 이전 결과를 기록한다', () => {
 const state={model:null,result:{image:'old',itemIds:['a'],modelImage:'sample'},fittingHistory:[]};
 const patch=recordFitting(state,{image:'new',itemIds:['b']},'sample');
 assert.equal(patch.fittingHistory.length,1); assert.equal(patch.fittingHistory[0].image,'old');
 assert.equal(patch.result.modelImage,'sample'); assert.equal(patch.showOriginal,false);
});
test('모델 교체 때 원래 Blob과 미리보기 이력을 보존한다', () => {
 const original=new Blob(['old'],{type:'image/png'}), preview=new Blob(['preview'],{type:'image/png'});
 const state={model:'data:old',modelBlob:original,modelPreview:preview,result:null};
 const patch=modelTransition(state,'data:new','sample');
 assert.equal(patch.modelHistory.length,1); assert.equal(patch.modelHistory[0].blob,original); assert.equal(patch.modelHistory[0].preview,preview);
});
