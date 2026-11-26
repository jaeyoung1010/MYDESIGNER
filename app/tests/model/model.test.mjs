import test from 'node:test';
import assert from 'node:assert/strict';
import { createModelManager } from '../../dist/application/model/model-manager.js';
test('취소 시 기존 모델과 피팅 이력을 변경하지 않는다', async () => {
  let calls=0;
  const manager=createModelManager({ save: async () => calls++ },{ now:()=> 'fixed' },{ next:()=> 'id' });
  assert.equal(await manager.replace({confirmed:false, file:new Blob(['x'],{type:'image/png'}), preview:new Blob(['p'],{type:'image/png'})}),false);
  assert.equal(calls,0);
});
test('교체 시 사진 원본·미리보기·모델을 하나의 요청으로 저장한다', async () => {
  let saved; const ids=['photo-1','model-1'];
  const manager=createModelManager({ save: async bundle => {saved=bundle;} },{ now:()=> 'fixed' },{ next:()=>ids.shift() });
  const original=new Blob(['original'],{type:'image/png'}), preview=new Blob(['preview'],{type:'image/png'});
  assert.equal(await manager.replace({confirmed:true,file:original,preview}),true);
  assert.equal(saved.photo.blob,original); assert.equal(saved.preview,preview); assert.equal(saved.model.photoId,'photo-1'); assert.equal(saved.model.isSample,false);
});
test('저장 실패는 성공으로 처리하지 않는다', async () => {
  const manager=createModelManager({save:async()=>{throw Error('quota');}},{now:()=> 'fixed'},{next:()=> 'id'});
  await assert.rejects(manager.replace({confirmed:true,file:new Blob(['x'],{type:'image/png'}),preview:new Blob(['p'],{type:'image/png'})}));
});
