import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotImage } from '../../dist/ui/snapshot.js';

test('예시 모델은 내보내기에도 포함될 수 있도록 이미지 데이터로 저장한다', async () => {
  let calls = 0;
  const saved = await snapshotImage('./public/assets/model-base.png', './public/assets/model-base.png', async () => { calls++; return 'data:image/png;base64,YQ=='; });
  assert.equal(saved, 'data:image/png;base64,YQ==');
  assert.equal(calls, 1);
});
test('사용자 사진과 피팅 결과는 불필요한 변환 없이 보존한다', async () => {
  const saved = await snapshotImage('data:image/png;base64,Yg==', './public/assets/model-base.png', async () => { throw Error('unexpected'); });
  assert.equal(saved, 'data:image/png;base64,Yg==');
});
test('예시 사진을 읽지 못하면 저장에 성공한 것으로 처리하지 않는다', async () => {
  await assert.rejects(snapshotImage('sample', 'sample', async () => { throw Error('unavailable'); }));
});
