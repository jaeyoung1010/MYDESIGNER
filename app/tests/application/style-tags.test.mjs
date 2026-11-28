import test from 'node:test';
import assert from 'node:assert/strict';
import { inferStyleTags, STYLE_TAGS } from '../../dist/application/wardrobe/style-tags.js';

test('옷 이름과 분류로 대표 스타일 태그를 자동 판별한다', () => {
  const tags = inferStyleTags({name:'러스트 코듀로이 트러커 재킷', type:'아우터'});
  assert.deepEqual(tags, ['캐주얼','스트릿','빈티지']);
  assert.ok(tags.every(tag => STYLE_TAGS.includes(tag)));
});

test('기존 옷장 데이터에도 최소 두 개의 스타일 태그를 제공한다', () => {
  const tags = inferStyleTags({name:'이름 없는 옷', type:'상의'});
  assert.ok(tags.length >= 2);
  assert.deepEqual(inferStyleTags({name:'셔츠',type:'상의',styles:['포멀','댄디']}), ['포멀','댄디']);
});
