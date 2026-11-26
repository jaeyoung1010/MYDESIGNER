import test from 'node:test';
import assert from 'node:assert/strict';
import { generateFittingImage, validateFittingRequest } from '../../server.mjs';

const png = 'data:image/png;base64,iVBORw0KGgo=';
const item = (type, id = type) => ({ id, name: `${type} 샘플`, type, photo: png });

test('피팅 요청은 기준 모델과 분류별 참고 사진을 검증한다', () => {
  const payload = validateFittingRequest({ model: png, items: [item('아우터'), item('상의'), item('하의'), item('신발'), item('모자'), item('가방')] });
  assert.equal(payload.items.length, 6);
  assert.equal(payload.model.mime, 'image/png');
  assert.throws(() => validateFittingRequest({ model: png, items: [item('상의'), item('상의', 'duplicate')] }), /각 분류/);
  assert.throws(() => validateFittingRequest({ model: png, items: [{ ...item('상의'), photo: 'https://example.com/item.png' }] }), /데이터 URL/);
});

test('이미지 편집 요청은 여러 image[] 참고 사진과 프롬프트를 보낸다', async () => {
  const calls = [];
  const response = await generateFittingImage(validateFittingRequest({ model: png, items: [item('아우터'), item('하의')] }), async (url, init) => {
    calls.push({ url, init });
    const names = [];
    for (const [key, value] of init.body.entries()) names.push([key, value.name || value]);
    assert.equal(url, 'https://api.openai.com/v1/images/edits');
    assert.equal(names.filter(([key]) => key === 'image[]').length, 3);
    assert.match(names.find(([key]) => key === 'prompt')[1], /Selected menswear/);
    return new Response(JSON.stringify({ data: [{ b64_json: 'ZmFrZQ==' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  assert.equal(calls.length, 1);
  assert.equal(response, 'data:image/png;base64,ZmFrZQ==');
});
