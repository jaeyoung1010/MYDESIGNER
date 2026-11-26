import test from 'node:test';import assert from 'node:assert/strict';
import { createOpenMeteo } from '../../dist/adapters/weather/open-meteo.js';
const ok={current:{temperature_2m:12.3,relative_humidity_2m:55,weather_code:3,time:1700000000}};
test('좌표를 제한해 전송하고 정상 응답과 관측 시각을 확인한다',async()=>{
 let url;const provider=createOpenMeteo({position:async()=>({latitude:37.12345,longitude:127.12345})},async u=>{url=u;return {ok:true,json:async()=>ok}});
 const w=await provider.fetch();assert.match(url,/latitude=37.123/);assert.match(url,/longitude=127.123/);assert.equal(w.condition,'흐림');assert.equal(w.observedAt,1700000000000);
});
test('권한 거부, 네트워크 오류, 알 수 없는 코드·누락 값을 거부한다',async()=>{
 const position={position:async()=>({latitude:1,longitude:2})};
 await assert.rejects(()=>createOpenMeteo({position:async()=>{throw Error('denied')}},async()=>{}).fetch());
 await assert.rejects(()=>createOpenMeteo(position,async()=>{throw Error('offline')}).fetch());
 for(const value of [{...ok.current,weather_code:999},{...ok.current,temperature_2m:null},{...ok.current,time:null}])await assert.rejects(()=>createOpenMeteo(position,async()=>({ok:true,json:async()=>({current:value})})).fetch());
});
test('응답 본문이 지연되어도 제한 시간 뒤 중단된다',async()=>{
 const {browserFetch}=await import('../../dist/adapters/weather/open-meteo.js');const original=globalThis.fetch;
 globalThis.fetch=async (_url,options)=>({ok:true,json:()=>new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Error('timeout'))))});
 try {const response=await browserFetch('https://example.test',10);await assert.rejects(()=>response.json(),/시간이 초과/);} finally {globalThis.fetch=original}
});
