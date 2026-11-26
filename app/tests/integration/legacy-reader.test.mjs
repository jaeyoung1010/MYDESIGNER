import test from 'node:test';
import assert from 'node:assert/strict';
import { sameOrigin, inspectLegacy } from '../../dist/adapters/persistence/legacy-reader.js';
test('scheme, hostname, port가 모두 일치하고 불투명 origin이 아니어야 한다', () => {
  assert.equal(sameOrigin('http://localhost:80/a','http://localhost/b'), true);
  for (const other of ['http://127.0.0.1/a','http://localhost:4173/a','https://localhost/a','file:///a','null']) assert.equal(sameOrigin('http://localhost/a',other),false);
  assert.equal(sameOrigin('file:///a','file:///b'),false);
});
test('다른 origin이나 존재하지 않는 DB는 열지 않는다', async () => {
  let opens = 0;
  const db = { databases: async () => [], open() { opens++; throw Error('unexpected'); } };
  assert.equal((await inspectLegacy(db,'http://localhost:4173','http://localhost:8080')).status,'different-origin');
  assert.equal((await inspectLegacy(db,'http://localhost:4173','http://localhost:4173')).status,'missing');
  assert.equal(opens,0);
});
test('DB 목록을 안전하게 확인할 수 없으면 새 DB를 만들지 않는다', async () => {
  let opened = false; const db = { open() { opened = true; } };
  assert.equal((await inspectLegacy(db,'http://localhost','http://localhost')).status,'unsupported');
  assert.equal(opened,false);
});
test('기존 DB 열기가 차단된 후 늦게 성공해도 연결을 닫는다', async () => {
  let request, closed=false;
  const db={databases:async()=>[{name:'mydesigner-standalone-v1'}], open(){request={result:{close(){closed=true;}}};queueMicrotask(()=>request.onblocked());return request;}};
  await assert.rejects(inspectLegacy(db,'http://localhost','http://localhost'),/차단/);
  request.onsuccess();
  assert.equal(closed,true);
});
test('이관 체크리스트에 원본 옷·사진·코디·모델 수를 요약한다', async () => {
  const {readFile}=await import('node:fs/promises');
  const {summarizeLegacy}=await import('../../dist/adapters/persistence/legacy-reader.js');
  const state=JSON.parse(await readFile(new URL('../fixtures/legacy-state.json',import.meta.url)));
  assert.deepEqual(summarizeLegacy(state),{models:1,items:1,itemPhotos:1,looks:1,fitResults:0});
});
