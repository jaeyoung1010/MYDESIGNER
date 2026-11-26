import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareImage, prepareImages } from '../../dist/adapters/platform/image-files.js';
const png = () => new Blob([new Uint8Array([137,80,78,71,13,10,26,10,1])],{type:'image/png'});
const decoder = async () => ({ width: 4, height: 3, close() {} });
const thumbnail = async () => new Blob(['preview'],{type:'image/png'});
test('올바른 원본을 보존하고 별도 미리보기를 만든다', async () => {
 const original=png(), result=await prepareImage(original,decoder,thumbnail);
 assert.equal(result.original,original); assert.notEqual(result.preview,original);
});
test('허위 형식 또는 손상된 파일은 거부한다', async () => {
 await assert.rejects(prepareImage(new Blob(['hello'],{type:'image/png'}),decoder,thumbnail));
 await assert.rejects(prepareImage(png(),async()=>{throw Error('decode');},thumbnail));
});
test('한 파일이라도 실패하면 묶음을 반환하지 않는다', async () => {
 let committed=false;
 await assert.rejects(prepareImages([png(),new Blob(['bad'],{type:'image/png'})],decoder,thumbnail).then(()=>{committed=true;}));
 assert.equal(committed,false);
});
