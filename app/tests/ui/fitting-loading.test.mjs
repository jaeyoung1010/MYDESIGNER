import test from 'node:test';
import assert from 'node:assert/strict';
import { showFittingLoading } from '../../dist/ui/fitting-loading.js';

test('완료된 이전 요청이 진행 중인 새 피팅 표시를 닫지 않는다', () => {
 const paragraph = {textContent:''};
 let overlay;
 const stage = {querySelector:()=>overlay,append:node=>{overlay=node;}};
 const oldDocument = globalThis.document;
 globalThis.document = {querySelector:()=>stage,createElement:()=>({hidden:true,querySelector:()=>paragraph})};
 try {
  const finishFirst = showFittingLoading();
  assert.equal(overlay.hidden,false);
  const finishSecond = showFittingLoading('새 피팅을 만들고 있어요');
  finishFirst();
  assert.equal(overlay.hidden,false);
  assert.equal(paragraph.textContent,'새 피팅을 만들고 있어요');
  finishSecond();
  assert.equal(overlay.hidden,true);
 } finally { globalThis.document = oldDocument; }
});
