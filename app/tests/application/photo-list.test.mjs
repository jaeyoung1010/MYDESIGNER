import test from 'node:test';
import assert from 'node:assert/strict';
import { updatePhotoOrder } from '../../dist/application/wardrobe/photo-list.js';
test('사진·원본·미리보기의 인덱스를 함께 유지한다',()=>{
 let rows=[{src:'A',blob:1,preview:'a'},{src:'B',blob:2,preview:'b'},{src:'C',blob:3,preview:'c'}];
 rows=updatePhotoOrder(rows,2,'first'); assert.deepEqual(rows.map(x=>x.blob),[3,1,2]);
 rows=updatePhotoOrder(rows,1,'down'); assert.deepEqual(rows.map(x=>x.preview),['c','b','a']);
 rows=updatePhotoOrder(rows,0,'remove'); assert.deepEqual(rows.map(x=>x.src),['B','A']);
});
test('잘못된 인덱스나 동작으로 항목을 잃지 않는다',()=>{
 const rows=['a','b']; assert.deepEqual(updatePhotoOrder(rows,-1,'remove'),rows);
 assert.deepEqual(updatePhotoOrder(rows,8,'first'),rows); assert.deepEqual(updatePhotoOrder(rows,0,'up'),rows);
});
