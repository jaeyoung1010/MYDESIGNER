import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../../server.mjs';

test('옷 사진 정리는 인증과 입력을 검사하고 사진 한 장을 이미지 편집 API로 보낸다', async t => {
 let calls = 0;
 const server = createServer({keyStore:{exists:async()=>true,get:async()=> 'sk-test'},fetchImpl:async (url, options) => {
  calls++;
  assert.equal(url,'https://api.openai.com/v1/images/edits');
  assert.equal(options.body.getAll('image[]').length,1);
  assert.match(options.body.get('prompt'),/Preserve the original color/);
  return Response.json({data:[{b64_json:'aW1hZ2U='}]});
 }});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>server.close());
 const origin=`http://127.0.0.1:${server.address().port}`;
 const settings=await (await fetch(`${origin}/api/settings/openai`)).json();
 const post=(image,token=settings.token)=>fetch(`${origin}/api/wardrobe-image`,{method:'POST',headers:{origin,'content-type':'application/json','x-mydesigner-token':token},body:JSON.stringify({image})});
 assert.equal((await post('data:image/png;base64,aW1hZ2U=','wrong')).status,403);
 assert.equal((await post('data:text/plain;base64,aW1hZ2U=')).status,400);
 assert.equal(calls,0);
 const response=await post('data:image/png;base64,aW1hZ2U=');
 assert.equal(response.status,200);
 assert.equal((await response.json()).image,'data:image/png;base64,aW1hZ2U=');
 assert.equal(calls,1);
});
