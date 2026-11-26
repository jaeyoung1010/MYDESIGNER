import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../../dist/main.js';
import { createMemoryAdapters } from '../../dist/adapters/memory.js';
test('주입한 시계·ID·저장소로 모델을 만들고 조회한다', async () => {
  const adapters = createMemoryAdapters();
  const app = createApplication({ ...adapters, clock: { now: () => '2026-11-26T00:00:00.000Z' }, ids: { next: () => 'model-1' } });
  const model = await app.models.createSample('photo-1');
  assert.deepEqual(model, { id:'model-1', photoId:'photo-1', label:'예시 모델', createdAt:'2026-11-26T00:00:00.000Z', isSample:true });
  assert.deepEqual(await adapters.models.get('model-1'), model);
});
test('수동 교환 대역은 준비한 요청을 보관한다', async () => {
 const adapters=createMemoryAdapters();
 const draft={id:'draft-1',kind:'recommendation',status:'draft',requestSnapshot:{},promptVersion:'1',createdAt:'fixed'};
 await adapters.recommendations.prepare(draft);
 assert.deepEqual(await adapters.recommendations.list(),[draft]);
 assert.deepEqual(await adapters.fittings.list(),[]);
});
test('도메인 계층은 브라우저 저장소와 UI에 의존하지 않는다', async () => {
 const {readFile,readdir}=await import('node:fs/promises');
 const dir=new URL('../../src/domain/',import.meta.url);
 for (const name of await readdir(dir)) {
   if (!name.endsWith('.ts')) continue;
   const text=await readFile(new URL(name,dir),'utf8');
   assert.doesNotMatch(text,/\b(?:document|window|indexedDB|fetch)\b/);
 }
});
test('메모리 백업 대역은 준비된 자료를 JSON으로 내보낸다', async () => {
 const adapters=createMemoryAdapters(); await adapters.wardrobe.put('item',{id:'item',name:'셔츠'});
 const backup=await adapters.backup.export();
 assert.equal(backup.type,'application/json');
 assert.equal(JSON.parse(await backup.text()).wardrobe[0].name,'셔츠');
});
