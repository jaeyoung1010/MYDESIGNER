import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from '../../server.mjs';

test('액세서리 피팅은 인증과 분류를 검증하고 두 사진을 전송한다', async t => {
 let calls=0, expectedCount=2;
 const server=createServer({keyStore:{exists:async()=>true,get:async()=> 'sk-test'},fetchImpl:async(url,options)=>{
  calls++; assert.equal(url,'https://api.openai.com/v1/images/edits'); assert.equal(options.body.getAll('image[]').length,expectedCount);
  assert.match(options.body.get('prompt'),/necklace on the neck/);
  return Response.json({data:[{b64_json:'aW1hZ2U='}]});
 }});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve)); t.after(()=>server.close());
 const origin=`http://127.0.0.1:${server.address().port}`, settings=await (await fetch(`${origin}/api/settings/openai`)).json();
 const image='data:image/png;base64,aW1hZ2U=';
 const post=(body,token=settings.token)=>fetch(`${origin}/api/accessory-fitting`,{method:'POST',headers:{origin,'content-type':'application/json','x-mydesigner-token':token},body:JSON.stringify(body)});
 assert.equal((await post({model:image,accessory:image,category:'목걸이'},'invalid')).status,403);
 assert.equal((await post({model:image,accessory:image,category:'신발'})).status,400);
 assert.equal((await post({model:image,accessory:'bad',category:'목걸이'})).status,400); assert.equal(calls,0);
 const response=await post({model:image,accessory:image,category:'목걸이'});
 assert.equal(response.status,200); assert.equal((await response.json()).image,image); assert.equal(calls,1);
 assert.equal((await post({model:image,items:[{category:'목걸이',photo:image},{category:'목걸이',photo:image}]})).status,400);
 expectedCount=4;
 const multi=await post({model:image,items:[{category:'안경',photo:image},{category:'귀걸이',photo:image},{category:'목걸이',photo:image}]});
 assert.equal(multi.status,200); assert.equal(calls,2);
});
