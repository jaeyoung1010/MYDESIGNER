import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFittingPayload } from '../../dist/adapters/ai/fitting-request.js';
import { validateFittingRequest } from '../../server.mjs';

test('예시 파일 경로와 업로드된 사진을 모두 피팅 서버가 받는 데이터 URL로 변환한다', async () => {
 const loaded = [];
 const fetchImage = async url => { loaded.push(url); return new Response(new Blob(['sample-image'], { type: 'image/jpeg' })); };
 const encodeImage = async blob => `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
 const uploaded = 'data:image/png;base64,aW1hZ2U=';
 const items = [
  { id: 'top', name: '셔츠', type: '상의', photos: ['./public/wardrobe/generated/tops/tops-1.jpg'] },
  { id: 'pants', name: '바지', type: '하의', photos: [uploaded] },
 ];
 const payload = await buildFittingPayload('./public/assets/model-base.png', items, { fetchImage, encodeImage });
 assert.deepEqual(loaded.sort(), ['./public/assets/model-base.png', './public/wardrobe/generated/tops/tops-1.jpg'].sort());
 assert.equal(payload.items[1].photo, uploaded);
 const validated = validateFittingRequest(payload);
 assert.equal(validated.items.length, 2);
 assert.equal(validated.items[0].image.mime, 'image/jpeg');
 assert.equal(validated.items[0].image.buffer.toString(), 'sample-image');
 assert.equal(validated.items[1].image.mime, 'image/png');
});

test('사진을 읽지 못하거나 지원하지 않는 형식이면 피팅 요청 전에 중단한다', async () => {
 const item = { id: 'top', name: '셔츠', type: '상의', photos: ['./missing.jpg'] };
 await assert.rejects(buildFittingPayload('data:image/png;base64,aW1hZ2U=', [item], { fetchImage: async () => new Response('', { status: 404 }) }), /불러오지 못했어요/);
 await assert.rejects(buildFittingPayload('data:image/png;base64,aW1hZ2U=', [item], { fetchImage: async () => new Response(new Blob(['html'], { type: 'text/html' })) }), /PNG, JPEG 또는 WebP/);
});

test('실제 서버 사진과 문자 인코딩이 붙은 기존 이미지 응답도 피팅 서버에 전달한다', async t => {
 const { createServer } = await import('../../server.mjs');
 const { parseRecommendation } = await import('../../dist/domain/recommendation-parser.js');
 const { captureFittingContext, createFittingImport } = await import('../../dist/application/fitting/import.js');
 const server = createServer({keyStore: {exists: async () => true, get: async () => 'sk-test-key'}, fetchImpl: async () => Response.json({data: [{b64_json: 'aW1hZ2U='}]})});
 await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
 t.after(() => server.close());
 const origin = `http://127.0.0.1:${server.address().port}`;
 const image = await fetch(`${origin}/public/assets/model-base.png`);
 assert.equal(image.headers.get('content-type'), 'image/png');
 const encodeImage = async blob => `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
 const fetchImage = async url => url === 'legacy' ? new Response(new Blob(['photo'], {type: 'image/jpeg; charset=utf-8'})) : fetch(url);
 const items = [{id:'top',name:'셔츠',type:'상의',photos:['legacy']}];
 const draft = {schemaVersion:1,requestId:'request',items:[{id:'top',category:'상의'}],excludedItemIds:[],excludedCategories:[]};
 const recommendation = JSON.stringify({schemaVersion:1,requestId:'request',understood:[],uncertain:[],items:[{category:'하의',itemId:'top',reason:'추천'}],missingCategories:[],weatherReason:'날씨'});
 const selected = parseRecommendation(recommendation,draft,items).items;
 let state = {items,model:null,fitSelections:selected.map(item=>item.itemId),result:null};
 const sample = `${origin}/public/assets/model-base.png`;
 const context = captureFittingContext(state,sample);
 const payload = await buildFittingPayload(context.modelImage,context.selected,{fetchImage, encodeImage});
 const settings = await (await fetch(`${origin}/api/settings/openai`)).json();
 const result = await fetch(`${origin}/api/fitting`, {method:'POST', headers:{origin,'content-type':'application/json','x-mydesigner-token':settings.token}, body:JSON.stringify(payload)});
 assert.equal(result.status, 200);
 const generated = (await result.json()).image;
 assert.equal(generated, 'data:image/png;base64,aW1hZ2U=');
 const store = {read:()=>state,write:async(patch,guard)=>{guard?.();state={...state,...patch};return true;}};
 await createFittingImport(store,{next:()=> 'result'},{now:()=> 1},sample).use(context,{image:generated,original:new Blob(['image']),preview:new Blob(['image'])});
 assert.equal(state.result.image,generated);
 assert.equal(state.showOriginal,false);
});
