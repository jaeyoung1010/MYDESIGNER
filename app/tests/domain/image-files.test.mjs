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
test('확장자와 다른 HEIC 사진을 JPEG로 변환해 디코딩하고 저장한다', async () => {
 const heic = new Blob([new Uint8Array([0,0,0,16,102,116,121,112,104,101,105,99,0,0,0,0])],{type:'image/jpeg'});
 const jpeg = new Blob([new Uint8Array([255,216,255,0])],{type:'image/jpeg'});
 let decoded, converted;
 const result = await prepareImage(heic,async file=>{decoded=file;return {width:4,height:3,close(){}};},thumbnail,async file=>{converted=file;return jpeg;});
 assert.equal(converted,heic); assert.equal(decoded,jpeg); assert.equal(result.original,jpeg);
});
test('JPEG로 잘못 표기된 PNG는 실제 이미지 형식으로 저장한다', async () => {
 const mislabeled = new Blob([png()],{type:'image/jpeg'});
 const result=await prepareImage(mislabeled,decoder,thumbnail);
 assert.equal(result.original.type,'image/png'); assert.deepEqual(new Uint8Array(await result.original.arrayBuffer()),new Uint8Array(await mislabeled.arrayBuffer()));
});
test('HEIC 변환 결과가 이미지가 아니면 저장하지 않는다', async () => {
 const heic = new Blob([new Uint8Array([0,0,0,16,102,116,121,112,104,101,105,99,0,0,0,0])],{type:'image/heic'});
 await assert.rejects(prepareImage(heic,decoder,thumbnail,async()=>new Blob(['bad'],{type:'image/jpeg'})));
});
