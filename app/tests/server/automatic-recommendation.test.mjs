import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../../server.mjs';

test('추천 요청을 키와 함께 전달하고 응답과 실패를 처리한다', async t => {
  const calls = [];
  const keyStore = { exists: async () => true, get: async () => 'sk-test-key', set: async () => {}, remove: async () => {} };
  const server = createServer({ keyStore, fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{"items":[]}' }] }] });
  } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  const settings = await (await fetch(`${origin}/api/settings/openai`)).json();
  const post = (body, token = settings.token) => fetch(`${origin}/api/recommendation`, { method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-mydesigner-token': token }, body: JSON.stringify(body) });
  assert.equal((await post({ prompt: 'JSON 추천' }, 'invalid')).status, 403);
  assert.equal((await post({ prompt: '' })).status, 400);
  const response = await post({ prompt: 'JSON 추천' });
  assert.deepEqual(await response.json(), { recommendation: '{"items":[]}' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.openai.com/v1/responses');
  assert.equal(calls[0].options.headers.authorization, 'Bearer sk-test-key');
  const request = JSON.parse(calls[0].options.body);
  assert.equal(request.store, false);
  assert.equal(request.text.format.type, 'json_schema');
});
