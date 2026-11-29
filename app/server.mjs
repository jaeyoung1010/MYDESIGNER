import { createServer as createHttpServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';

const APP_ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const MAX_BODY_BYTES = 60 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGES = 7;
const DEFAULT_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-sunburst';
const RECOMMEND_MODEL = process.env.OPENAI_RECOMMEND_MODEL || 'gpt-4o-mini';
const ALLOWED_TYPES = new Set(['아우터', '상의', '하의', '신발', '모자', '가방']);
const MIME_EXTENSIONS = { 'text/html': '.html', 'text/css': '.css', 'application/javascript': '.js', 'text/javascript': '.js', 'application/json': '.json', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'font/woff2': '.woff2' };
const execFileAsync = promisify(execFile);
const KEYCHAIN_SERVICE = 'com.mydesigner.openai-api';
const KEYCHAIN_ACCOUNT = 'openai-api-key';

export function createKeyStore() {
  const args = ['-s', KEYCHAIN_SERVICE, '-a', KEYCHAIN_ACCOUNT];
  async function find(secret = false) {
    try { const result = await execFileAsync('/usr/bin/security', ['find-generic-password', ...args, ...(secret ? ['-w'] : [])], { timeout: 15000 }); return secret ? result.stdout.trim() : true; }
    catch (error) { if (error.code === 44) return secret ? null : false; throw new Error('Mac 키체인에 접근하지 못했어요. 키체인이 잠겨 있는지 확인해 주세요.'); }
  }
  return {
    exists: () => find(),
    get: () => find(true),
    async set(key) {
      if (!/^sk-[A-Za-z0-9_-]{10,512}$/.test(key)) throw Object.assign(new Error('올바른 OpenAI API 키를 입력해 주세요.'), { statusCode: 400 });
      await new Promise((resolve, reject) => {
        const child = spawn('/usr/bin/security', ['-i'], { stdio: ['pipe', 'ignore', 'ignore'] });
        let settled = false;
        const finish = error => { if (settled) return; settled = true; clearTimeout(timer); error ? reject(error) : resolve(); };
        const timer = setTimeout(() => { child.kill(); finish(new Error('키체인 저장 시간이 초과됐어요.')); }, 15000);
        child.on('error', () => finish(new Error('Mac 키체인을 열지 못했어요.')));
        child.on('close', code => finish(code === 0 ? null : new Error('Mac 키체인에 저장하지 못했어요.')));
        child.stdin.on('error', () => finish(new Error('Mac 키체인에 저장하지 못했어요.')));
        child.stdin.end(`add-generic-password -U -s ${KEYCHAIN_SERVICE} -a ${KEYCHAIN_ACCOUNT} -w ${key}\n`);
      });
    },
    async remove() { try { await execFileAsync('/usr/bin/security', ['delete-generic-password', ...args], { timeout: 15000 }); } catch (error) { if (error.code !== 44) throw new Error('키체인에서 연결을 해제하지 못했어요.'); } },
  };
}

function json(response, status, body) {
  const payload = JSON.stringify(body);
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(payload);
}

function parseDataUrl(value) {
  if (typeof value !== 'string') throw new Error('이미지 데이터가 올바르지 않아요.');
  const match = value.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
  if (!match) throw new Error('이미지는 PNG, JPEG 또는 WebP 데이터 URL이어야 해요.');
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2].replace(/[\r\n\s]/g, ''), 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new Error('이미지 크기는 8MB 이하여야 해요.');
  return { mime, buffer };
}

export function validateFittingRequest(body) {
  if (!body || typeof body !== 'object') throw new Error('피팅 요청을 읽지 못했어요.');
  const model = parseDataUrl(body.model);
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > MAX_IMAGES - 1) throw new Error('피팅할 옷을 하나 이상, 최대 6개까지 선택해 주세요.');
  const seenTypes = new Set();
  const items = body.items.map((item) => {
    if (!item || typeof item !== 'object' || typeof item.name !== 'string' || !ALLOWED_TYPES.has(item.type)) throw new Error('옷 분류가 올바르지 않아요.');
    if (seenTypes.has(item.type)) throw new Error('각 분류에서 한 가지씩만 선택해 주세요.');
    seenTypes.add(item.type);
    const image = parseDataUrl(item.photo);
    return { id: typeof item.id === 'string' ? item.id.slice(0, 120) : '', name: item.name.slice(0, 120), type: item.type, image };
  });
  return { model, items };
}

async function readJson(request) {
  let total = 0;
  const chunks = [];
  for await (const chunk of request) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) throw Object.assign(new Error('요청 이미지가 너무 커요.'), { statusCode: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('피팅 요청 JSON을 읽지 못했어요.'), { statusCode: 400 }); }
}

function extensionFor(mime) { return MIME_EXTENSIONS[mime] || '.bin'; }

export async function generateRecommendation(prompt, fetchImpl = fetch, apiKey = process.env.OPENAI_API_KEY) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 100000) throw Object.assign(new Error('추천 요청을 확인해 주세요.'), { statusCode: 400 });
  const stringArray = { type: 'array', items: { type: 'string' } };
  const schema = { type: 'object', additionalProperties: false, required: ['schemaVersion', 'requestId', 'understood', 'uncertain', 'items', 'missingCategories', 'weatherReason'], properties: {
    schemaVersion: { type: 'integer' }, requestId: { type: 'string' }, understood: stringArray, uncertain: stringArray,
    items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['category', 'itemId', 'reason'], properties: { category: { type: 'string' }, itemId: { type: 'string' }, reason: { type: 'string' } } } },
    missingCategories: stringArray, weatherReason: { type: 'string' },
  } };
  const response = await fetchImpl('https://api.openai.com/v1/responses', { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: RECOMMEND_MODEL, store: false, input: prompt, text: { format: { type: 'json_schema', name: 'wardrobe_recommendation', strict: true, schema } } }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result?.error?.message || `OpenAI 추천 요청이 실패했어요 (${response.status}).`), { statusCode: response.status >= 500 ? 502 : 400 });
  if (result.status !== 'completed') throw Object.assign(new Error('추천이 완료되지 않았어요. 다시 시도해 주세요.'), { statusCode: 502 });
  const text = result.output?.flatMap(item => item.content || []).find(item => item.type === 'output_text')?.text;
  if (typeof text !== 'string' || !text) throw Object.assign(new Error('추천 응답을 읽지 못했어요.'), { statusCode: 502 });
  return text;
}

export async function generateFittingImage(payload, fetchImpl = fetch, apiKey = process.env.OPENAI_API_KEY) {
  const form = new FormData();
  form.append('model', DEFAULT_MODEL);
  form.append('quality', process.env.OPENAI_IMAGE_QUALITY || 'medium');
  form.append('size', process.env.OPENAI_IMAGE_SIZE || '1024x1536');
  form.append('image[]', new Blob([payload.model.buffer], { type: payload.model.mime }), `model${extensionFor(payload.model.mime)}`);
  for (const item of payload.items) form.append('image[]', new Blob([item.image.buffer], { type: item.image.mime }), `${item.type}-${item.id || 'reference'}${extensionFor(item.image.mime)}`);
  const garments = payload.items.map((item) => `${item.type}: ${item.name}`).join(', ');
  form.append('prompt', [
    'Edit the first full-body reference photo into a realistic menswear fitting result.',
    'The same male model must genuinely wear the selected garments; preserve his face, glasses, body proportions, pose, lighting, background, and camera framing.',
    'Use the additional garment photos as visual references only. Do not paste, collage, or place product rectangles over the model.',
    'Change only the clothing, shoes, hat, and bag represented by the references. Make fabric, seams, drape, contact shadows, and occlusion natural.',
    'Show the complete head-to-toe model in one coherent photograph with no text, labels, logos, watermark, or duplicate limbs.',
    `Selected menswear: ${garments}.`,
  ].join(' '));
  const response = await fetchImpl('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { authorization: `Bearer ${apiKey}` }, body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = result?.error?.message || `OpenAI 이미지 요청이 실패했어요 (${response.status}).`;
    throw Object.assign(new Error(message), { statusCode: response.status >= 500 ? 502 : 400 });
  }
  const encoded = result?.data?.[0]?.b64_json;
  if (typeof encoded !== 'string' || !encoded) throw Object.assign(new Error('OpenAI가 피팅 이미지를 반환하지 않았어요.'), { statusCode: 502 });
  return `data:image/png;base64,${encoded}`;
}

export async function generateWardrobeImage(image, fetchImpl = fetch, apiKey = process.env.OPENAI_API_KEY) {
  const photo = parseDataUrl(image);
  const form = new FormData();
  form.append('model', DEFAULT_MODEL);
  form.append('quality', process.env.OPENAI_IMAGE_QUALITY || 'medium');
  form.append('size', process.env.OPENAI_IMAGE_SIZE || '1024x1536');
  form.append('image[]', new Blob([photo.buffer], { type: photo.mime }), `garment${extensionFor(photo.mime)}`);
  form.append('prompt', 'Create a clean, realistic e-commerce catalog photograph of the single garment or accessory in the reference image. Isolate the actual item, remove the person, hanger and surrounding scene, and arrange the item naturally in a centered, complete front-facing product view on a plain white background. Preserve the original color, material, pattern, proportions, logos and distinctive construction as faithfully as possible. Do not invent details, add text, or include a mannequin.');
  const response = await fetchImpl('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { authorization: `Bearer ${apiKey}` }, body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result?.error?.message || `사진 정리에 실패했어요 (${response.status}).`), { statusCode: response.status >= 500 ? 502 : 400 });
  const encoded = result?.data?.[0]?.b64_json;
  if (typeof encoded !== 'string' || !encoded) throw Object.assign(new Error('정리된 사진을 받지 못했어요.'), { statusCode: 502 });
  return `data:image/png;base64,${encoded}`;
}

export async function generateAccessoryFitting(body, fetchImpl = fetch, apiKey = process.env.OPENAI_API_KEY) {
  const categories = { '안경': 'glasses on the face', '귀걸이': 'earrings on the ears', '목걸이': 'necklace on the neck' };
  const references = Array.isArray(body?.items) ? body.items : body?.category ? [{category:body.category,photo:body.accessory}] : [];
  if (!references.length || references.length > 3 || references.some(item => !item || !Object.hasOwn(categories,item.category)) || new Set(references.map(item=>item.category)).size !== references.length) throw Object.assign(new Error('각 액세서리 분류에서 하나씩 선택해 주세요.'), {statusCode:400});
  let model, accessories;
  try { model = parseDataUrl(body.model); accessories = references.map(item => parseDataUrl(item.photo)); }
  catch (error) { throw Object.assign(error, {statusCode:400}); }
  const form = new FormData();
  form.append('model', DEFAULT_MODEL); form.append('quality', process.env.OPENAI_IMAGE_QUALITY || 'medium');
  form.append('size', process.env.OPENAI_IMAGE_SIZE || '1024x1536');
  form.append('image[]', new Blob([model.buffer], {type:model.mime}), `model${extensionFor(model.mime)}`);
  accessories.forEach((accessory,index)=>form.append('image[]', new Blob([accessory.buffer], {type:accessory.mime}), `accessory-${index+1}${extensionFor(accessory.mime)}`));
  const instructions=references.map((item,index)=>`Reference image ${index+2}: ${categories[item.category]}`).join('; ');
  form.append('prompt', `Edit the first model photo to realistically wear the accessories from the following reference images. ${instructions}. Preserve the model's identity, face, body, pose, clothes, other accessories, background and framing. Match each reference accessory's shape, color, materials and details. Only change the selected accessories; do not add other items, text, collages or extra people.`);
  const response = await fetchImpl('https://api.openai.com/v1/images/edits', {method:'POST',headers:{authorization:`Bearer ${apiKey}`},body:form});
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw Object.assign(new Error(data?.error?.message || '액세서리 피팅을 만들지 못했어요.'), {statusCode:response.status >= 500 ? 502 : 400});
  if (typeof data?.data?.[0]?.b64_json !== 'string' || !data.data[0].b64_json) throw Object.assign(new Error('피팅 결과를 받지 못했어요.'), {statusCode:502});
  return `data:image/png;base64,${data.data[0].b64_json}`;
}

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  let relative = decodeURIComponent(url.pathname);
  if (relative === '/') relative = '/index.html';
  const candidate = path.resolve(APP_ROOT, `.${relative}`);
  if (candidate !== APP_ROOT && !candidate.startsWith(`${APP_ROOT}${path.sep}`)) return json(response, 403, { error: '허용되지 않은 경로예요.' });
  if (path.basename(candidate).startsWith('.env') || path.basename(candidate).startsWith('.')) return json(response, 404, { error: '파일을 찾지 못했어요.' });
  try {
    const info = await stat(candidate);
    if (!info.isFile()) return json(response, 404, { error: '파일을 찾지 못했어요.' });
    const content = await readFile(candidate);
    const ext = path.extname(candidate).toLowerCase();
    const type = Object.entries(MIME_EXTENSIONS).find(([, value]) => value === ext)?.[0] || 'application/octet-stream';
    const contentType = /^(text\/|application\/(javascript|json))/.test(type) ? `${type}; charset=utf-8` : type;
    response.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-cache' });
    response.end(content);
  } catch { json(response, 404, { error: '파일을 찾지 못했어요.' }); }
}

export function createServer({ fetchImpl = fetch, keyStore = createKeyStore() } = {}) {
  const csrfToken = randomBytes(32).toString('hex');
  return createHttpServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      if (url.pathname.startsWith('/api/')) {
        if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(request.headers.host || '')) return json(response, 403, { error: '로컬 주소에서만 사용할 수 있어요.' });
        if (request.method !== 'GET' && (request.headers.origin !== `http://${request.headers.host}` || request.headers['x-mydesigner-token'] !== csrfToken || !request.headers['content-type']?.startsWith('application/json'))) return json(response, 403, { error: '요청을 확인할 수 없어요. 페이지를 새로고침해 주세요.' });
      }
      if (url.pathname === '/api/settings/openai' && request.method === 'GET') {
        const stored = await keyStore.exists();
        return json(response, 200, { configured: stored || Boolean(process.env.OPENAI_API_KEY), source: stored ? 'keychain' : process.env.OPENAI_API_KEY ? 'environment' : null, token: csrfToken });
      }
      if (url.pathname === '/api/settings/openai' && request.method === 'POST') {
        const body = await readJson(request);
        if (body.action === 'connect') { if (typeof body.key !== 'string') return json(response, 400, { error: 'API 키를 입력해 주세요.' }); await keyStore.set(body.key.trim()); return json(response, 200, { configured: true, source: 'keychain' }); }
        if (body.action === 'disconnect') { await keyStore.remove(); return json(response, 200, { configured: Boolean(process.env.OPENAI_API_KEY), source: process.env.OPENAI_API_KEY ? 'environment' : null }); }
        return json(response, 400, { error: '요청을 확인해 주세요.' });
      }
      if (url.pathname === '/api/fitting' && request.method === 'GET') return json(response, 200, { configured: await keyStore.exists() || Boolean(process.env.OPENAI_API_KEY), model: DEFAULT_MODEL });
      if (url.pathname === '/api/recommendation' && request.method === 'POST') {
        const apiKey = await keyStore.get() || process.env.OPENAI_API_KEY;
        if (!apiKey) return json(response, 503, { error: '설정 화면에서 OpenAI API 키를 연결해 주세요.' });
        const body = await readJson(request);
        return json(response, 200, { recommendation: await generateRecommendation(body.prompt, fetchImpl, apiKey) });
      }
      if (url.pathname === '/api/wardrobe-image' && request.method === 'POST') {
        const apiKey = await keyStore.get() || process.env.OPENAI_API_KEY;
        if (!apiKey) return json(response, 503, { error: '설정 화면에서 OpenAI API 키를 연결해 주세요.' });
        const body = await readJson(request);
        let image;
        try { image = parseDataUrl(body?.image); } catch (error) { return json(response, 400, { error: error.message }); }
        const dataUrl = `data:${image.mime};base64,${image.buffer.toString('base64')}`;
        return json(response, 200, { image: await generateWardrobeImage(dataUrl, fetchImpl, apiKey) });
      }
      if (url.pathname === '/api/accessory-fitting' && request.method === 'POST') {
        const apiKey = await keyStore.get() || process.env.OPENAI_API_KEY;
        if (!apiKey) return json(response, 503, {error:'설정 화면에서 OpenAI API 키를 연결해 주세요.'});
        const body = await readJson(request);
        return json(response, 200, {image:await generateAccessoryFitting(body, fetchImpl, apiKey)});
      }
      if (url.pathname === '/api/fitting' && request.method === 'POST') {
        const apiKey = await keyStore.get() || process.env.OPENAI_API_KEY;
        if (!apiKey) return json(response, 503, { error: '설정 화면에서 OpenAI API 키를 연결해 주세요.' });
        const body = await readJson(request);
        const payload = validateFittingRequest(body);
        const image = await generateFittingImage(payload, fetchImpl, apiKey);
        return json(response, 200, { image, model: DEFAULT_MODEL });
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') return json(response, 405, { error: '지원하지 않는 요청이에요.' });
      return serveStatic(request, response);
    } catch (error) { json(response, error.statusCode || 500, { error: error.message || '서버 오류가 발생했어요.' }); }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer().listen(PORT, '127.0.0.1', () => console.log(`MYDESIGNER server listening on http://127.0.0.1:${PORT}`));
}
