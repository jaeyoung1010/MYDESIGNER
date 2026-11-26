import { createServer as createHttpServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const APP_ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const MAX_BODY_BYTES = 60 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGES = 7;
const DEFAULT_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-sunburst';
const ALLOWED_TYPES = new Set(['아우터', '상의', '하의', '신발', '모자', '가방']);
const MIME_EXTENSIONS = { 'text/html': '.html', 'text/css': '.css', 'application/javascript': '.js', 'text/javascript': '.js', 'application/json': '.json', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'font/woff2': '.woff2' };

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

export async function generateFittingImage(payload, fetchImpl = fetch) {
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
  const response = await fetchImpl('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = result?.error?.message || `OpenAI 이미지 요청이 실패했어요 (${response.status}).`;
    throw Object.assign(new Error(message), { statusCode: response.status >= 500 ? 502 : 400 });
  }
  const encoded = result?.data?.[0]?.b64_json;
  if (typeof encoded !== 'string' || !encoded) throw Object.assign(new Error('OpenAI가 피팅 이미지를 반환하지 않았어요.'), { statusCode: 502 });
  return `data:image/png;base64,${encoded}`;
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
    response.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-cache' });
    response.end(content);
  } catch { json(response, 404, { error: '파일을 찾지 못했어요.' }); }
}

export function createServer({ fetchImpl = fetch } = {}) {
  return createHttpServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/api/fitting' && request.method === 'GET') return json(response, 200, { configured: Boolean(process.env.OPENAI_API_KEY), model: DEFAULT_MODEL });
      if (url.pathname === '/api/fitting' && request.method === 'POST') {
        if (!process.env.OPENAI_API_KEY) return json(response, 503, { error: 'OPENAI_API_KEY가 설정되지 않았어요. 서버를 시작할 때 키를 넣어 주세요.' });
        const body = await readJson(request);
        const payload = validateFittingRequest(body);
        const image = await generateFittingImage(payload, fetchImpl);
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
