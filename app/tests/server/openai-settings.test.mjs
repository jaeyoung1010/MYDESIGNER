import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../../server.mjs';

test('키를 안전하게 저장·사용·해제하고 외부 출처의 변경 요청을 거부한다', async t => {
  let stored = null;
  const keyStore = { exists: async () => !!stored, get: async () => stored, set: async value => { stored = value; }, remove: async () => { stored = null; } };
  let authorization;
  const server = createServer({ keyStore, fetchImpl: async (_url, options) => {
    authorization = options.headers.authorization;
    return Response.json({ data: [{ b64_json: 'ZmFrZQ==' }] });
  } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const origin = `http://127.0.0.1:${server.address().port}`;
  const getSettings = () => fetch(`${origin}/api/settings/openai`).then(response => response.json());
  const request = (path, body, token, requestOrigin = origin) => fetch(`${origin}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: requestOrigin, 'x-mydesigner-token': token }, body: JSON.stringify(body) });
  const initial = await getSettings();
  assert.equal(initial.configured, false);
  assert.equal((await request('/api/settings/openai', { action: 'connect', key: 'sk-example-test-key' }, initial.token, 'https://attacker.example')).status, 403);
  const connected = await request('/api/settings/openai', { action: 'connect', key: 'sk-example-test-key' }, initial.token);
  assert.deepEqual(await connected.json(), { configured: true, source: 'keychain' });
  const status = await getSettings();
  assert.equal(status.source, 'keychain');
  assert.ok(!JSON.stringify(status).includes('sk-example-test-key'));
  const image = 'data:image/png;base64,iVBORw0KGgo=';
  const fitting = await request('/api/fitting', { model: image, items: [{ id: '1', name: '상의', type: '상의', photo: image }] }, status.token);
  assert.equal(fitting.status, 200);
  assert.equal(authorization, 'Bearer sk-example-test-key');
  const disconnected = await request('/api/settings/openai', { action: 'disconnect' }, status.token);
  assert.equal((await disconnected.json()).configured, false);
  assert.equal(stored, null);
});
