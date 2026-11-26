import test from 'node:test';
import assert from 'node:assert/strict';
import { createWeatherCoordinator, weatherAge, seasonForDate } from '../../dist/application/weather/weather-coordinator.js';
import { prepareRecommendation } from '../../dist/application/recommendation/prepare.js';
import { recommendationPrompt } from '../../dist/adapters/ai/manual-recommendation.js';
const current={temp:12,humidity:50,condition:'맑음',source:'직접 설정',time:1000};
test('늦은 자동 날씨보다 수동 적용이 우선하고 저장까지 유지된다',async()=>{
 let resolve; const pending=new Promise(r=>resolve=r);let saved=current;
 const c=createWeatherCoordinator({fetch:()=>pending},{write:async weather=>{saved=weather;return true}},{now:()=>5000});
 const automatic=c.refresh(); await c.manual({temp:3,humidity:80,condition:'비',source:'직접 설정',time:5000});resolve({...current,temp:20});
 assert.equal(await automatic,false);assert.equal(saved.temp,3);
});
test('관측 시각 기준 60분 경과와 기기 월의 계절을 구분한다',()=>{
 assert.equal(weatherAge({...current,observedAt:1000},3601000),true);assert.equal(weatherAge(current,3600999),false);
 assert.deepEqual([0,2,5,8,11].map(m=>seasonForDate(new Date(2026,m,15))),['겨울','봄','여름','가을','겨울']);
});
test('추천 준비는 조건·실제 ID·제외 목록을 스냅샷하고 위치와 사진 데이터를 내보내지 않는다',()=>{
 const state={weather:current,occasion:'출근',mood:'미니멀',note:'면접',items:[{id:'top-1',name:'셔츠',type:'상의',photos:['data:secret']},{id:'shoe-2',name:'운동화',type:'신발',photos:['data:secret2']}],latitude:37};
 const draft=prepareRecommendation(state,{include:['top-1','shoe-2'],excludeItems:['shoe-2'],excludeCategories:['모자'],photos:['top-1']},{next:()=> 'req-1'},{now:()=>123});
 state.items[0].name='변경';assert.equal(draft.items[0].name,'셔츠');assert.equal(draft.requestId,'req-1');
 const prompt=recommendationPrompt(draft);for(const value of ['12','면접','top-1','shoe-2','requestId','schemaVersion','모자'])assert.ok(prompt.includes(value));
 assert.doesNotMatch(prompt,/data:secret|latitude|37/);assert.throws(()=>prepareRecommendation({...state,weather:null},{include:['top-1'],excludeItems:[],excludeCategories:[],photos:[]},{next:()=> 'x'},{now:()=>0}));
 assert.throws(()=>prepareRecommendation(state,{include:[],excludeItems:[],excludeCategories:[],photos:[]},{next:()=> 'x'},{now:()=>0}));
});

test('자동 저장 중 수동 적용이 시작되면 수동 저장이 마지막이고 자동 결과는 완료로 알리지 않는다',async()=>{
 let release; const gate=new Promise(r=>release=r);let saved;let first=true;
 const c=createWeatherCoordinator({fetch:async()=>({...current,temp:20})},{write:async value=>{if(first){first=false;await gate}saved=value;return true}},{now:()=>5000});
 const auto=c.refresh();await new Promise(r=>setTimeout(r,0));const manual=c.manual({...current,temp:3});release();
 assert.equal(await auto,false);assert.equal(await manual,true);assert.equal(saved.temp,3);
});
test('빈 메모와 발표·상견례·면접 문구를 요청 자료에 보존한다',()=>{
 const base={weather:current,occasion:'일상',mood:'자유롭게',items:[{id:'x',name:'셔츠',type:'상의',photos:['data:image/png;base64,YQ==']}]};const choices={include:['x'],excludeItems:[],excludeCategories:[],photos:[]};
 for(const note of ['', '오늘은 발표가 있어', '오늘은 상견례가 있어', '엔비디아 면접이 있어, 신중히 선택해줘']){const draft=prepareRecommendation({...base,note},choices,{next:()=> 'r'},{now:()=>1});assert.equal(draft.note,note);if(note)assert.ok(recommendationPrompt(draft).includes(note));}
});
