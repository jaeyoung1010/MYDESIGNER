import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, STORE_NAMES, DB_VERSION } from '../../dist/adapters/persistence/database.js';
test('차단된 업그레이드는 즉시 실패하고 나중에 열려도 연결을 닫는다', async () => {
 let request, closed=false;
 const factory={open(name,version){ assert.equal(version,DB_VERSION); request={result:{close(){closed=true;}}}; queueMicrotask(()=>request.onblocked()); return request; }};
 await assert.rejects(openDatabase(factory,'test-db'),/차단/);
 request.onsuccess(); assert.equal(closed,true);
});
test('저장소 종류가 계획서와 일치한다', () => {
 assert.deepEqual(STORE_NAMES,['models','items','photos','weather','requests','recommendations','fittings','looks','exchangeDrafts','settings']);
});
