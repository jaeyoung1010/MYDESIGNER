import test from 'node:test';
import assert from 'node:assert/strict';
import { createWardrobe } from '../../dist/application/wardrobe/wardrobe.js';
import { createManualWeather } from '../../dist/application/weather/manual-weather.js';
const row = src => ({src, blob: null, preview: null});
function setup(initial = {}) {
 let state={items:[],fitSelections:[],selection:null,result:null,looks:[],...initial};
 let writes=0;
 const store={read:()=>state, write:async patch=>{writes++;state={...state,...patch};return true;}};
 return {store, state:()=>state, writes:()=>writes};
}
test('옷 등록은 유효성 확인 후 주입된 저장소와 ID를 이용한다',async()=>{
 const s=setup(), wardrobe=createWardrobe(s.store,{next:()=> 'new-id'});
 const item=await wardrobe.save({name:'  셔츠 ',type:'상의',url:'https://example.com',photos:[row('a')]});
 assert.equal(item.id,'new-id'); assert.equal(item.name,'셔츠'); assert.equal(s.state().items[0].url,'https://example.com/');
 for (const patch of [{name:'   '},{type:'없는 분류'},{url:'javascript:alert(1)'},{photos:[]},{photos:Array(7).fill(row('a'))}]) {
  await assert.rejects(()=>wardrobe.save({...{name:'셔츠',type:'상의',url:'',photos:[row('a')]},...patch}));
 }
 assert.equal(s.writes(),1);
});
test('수정과 삭제는 옛 코디와 피팅을 보존하고 현재 선택만 갱신한다',async()=>{
 const old={id:'x',name:'셔츠',type:'상의',photos:['a'],photoBlobs:[null],photoPreviews:[null],url:''};
 const look={selection:[{type:'상의',item:old}]}; const result={image:'fitting',itemIds:['x'],stale:false};
 const s=setup({items:[old],looks:[look],selection:[{type:'상의',item:old}],fitSelections:['x'],result});
 const wardrobe=createWardrobe(s.store,{next:()=> 'unused'});
 await wardrobe.save({id:'x',name:'바지',type:'하의',url:'',photos:[row('b')]});
 assert.equal(s.state().looks[0].selection[0].item.name,'셔츠');
 await wardrobe.remove('x');
 assert.deepEqual(s.state().items,[]); assert.deepEqual(s.state().fitSelections,[]);
 assert.equal(s.state().selection[0].item,null); assert.equal(s.state().looks[0].selection[0].item.photos[0],'a');
 assert.equal(s.state().result.image,'fitting'); assert.equal(s.state().result.stale,true);
});
test('저장 실패는 성공으로 반환하지 않으며 데이터가 바뀌지 않는다',async()=>{
 const s=setup(); s.store.write=async()=>false;
 const wardrobe=createWardrobe(s.store,{next:()=> 'x'});
 await assert.rejects(()=>wardrobe.save({name:'옷',type:'상의',url:'',photos:[row('a')]}));
 assert.deepEqual(s.state().items,[]);
});
test('수동 날씨는 숫자 경계를 검증하고 주입된 시각으로 저장한다',async()=>{
 const s=setup(); const weather=createManualWeather(s.store,{now:()=>123});
 for(const [temp,humidity] of [['-50','0'],['60','100']]) { await weather.apply({temp,humidity,condition:'맑음'}); assert.equal(s.state().weather.time,123); }
 for(const patch of [{temp:''},{temp:' '},{temp:'61'},{temp:'-51'},{humidity:''},{humidity:'101'},{humidity:'-1'},{condition:'태풍'}]) {
  await assert.rejects(()=>weather.apply({...{temp:'0',humidity:'50',condition:'비'},...patch}));
 }
 assert.equal(s.writes(),2);
});
