import test from 'node:test';import assert from 'node:assert/strict';
import { parseRecommendation } from '../../dist/domain/recommendation-parser.js';
const draft={schemaVersion:1,requestId:'r1',items:[{id:'t',name:'셔츠',category:'상의'},{id:'s',name:'운동화',category:'신발'},{id:'p',name:'바지',category:'하의'}],excludedItemIds:['s'],excludedCategories:['모자']};
const owned=[{id:'t',type:'상의'},{id:'s',type:'신발'},{id:'p',type:'하의'}];
const valid={schemaVersion:1,requestId:'r1',understood:['면접'],uncertain:['정장 여부 확인'],items:[{category:'상의',itemId:'t',reason:'<img src=x onerror=alert(1)>'}],missingCategories:['신발'],weatherReason:'12도'};
const parse=(v,items=owned)=>parseRecommendation(typeof v==='string'?v:JSON.stringify(v),draft,items);
test('정상 응답은 구조화된 검토 자료로 반환한다',()=>{const result=parse(valid);assert.equal(result.items[0].reason,valid.items[0].reason);assert.deepEqual(result.uncertain,['정장 여부 확인']);});
test('잘린 JSON, 버전·요청 ID·필수 필드 오류를 거부한다',()=>{for(const value of ['{', {...valid,schemaVersion:2},{...valid,requestId:'old'},{...valid,uncertain:null},{...valid,weatherReason:''},{...valid,items:[]}])assert.throws(()=>parse(value));});
test('없는 옷, 삭제 옷, 중복·금지 대상을 거부하고 AI 분류 라벨은 옷장 기준으로 바로잡는다',()=>{
 for(const item of [{category:'상의',itemId:'absent',reason:'x'},{category:'신발',itemId:'s',reason:'x'}])assert.throws(()=>parse({...valid,items:[item]}));
 const normalized=parse({...valid,items:[{category:'하의',itemId:'t',reason:'x'}]});assert.equal(normalized.items[0].category,'상의');
 const normalizedPair=parse({...valid,items:[{category:'하의',itemId:'t',reason:'x'},{category:'상의',itemId:'p',reason:'x'}]});assert.deepEqual(normalizedPair.items.map(item=>item.category),['상의','하의']);
 assert.throws(()=>parse({...valid,items:[{category:'상의',itemId:'t',reason:'x'}]},[{...owned[0],type:'하의'},...owned.slice(1)]),/분류가 변경/);
 assert.throws(()=>parse({...valid,items:[valid.items[0],valid.items[0]]}));assert.throws(()=>parse(valid,[]));assert.throws(()=>parse({...valid,missingCategories:['없는 분류']}));
});
