import test from 'node:test';
import assert from 'node:assert/strict';
import { createNavigation } from '../../dist/ui/navigation.js';

test('다섯 화면 전환, 복귀 및 알 수 없는 페이지 거부', () => {
  const seen = [];
  const nav = createNavigation({ showPage: p => seen.push(p), showTab: () => {}, scrollTop: () => seen.push('top'), scrollToFitting: () => {} });
  for (const page of ['closet', 'saved', 'settings', 'today', 'lookbook']) assert.equal(nav.go(page), true);
  assert.equal(nav.go('unknown'), false);
  assert.deepEqual(seen, ['closet','top','saved','top','settings','top','today','top','lookbook','top']);
});
test('탭 이동과 피팅 바로가기에서 스크롤을 주입한다', () => {
  const seen = [];
  const nav = createNavigation({ showPage: () => {}, showTab: tab => seen.push(tab), scrollTop: () => {}, scrollToFitting: () => seen.push('scroll') });
  nav.selectTab('fitting'); nav.selectTab('style'); nav.openFitting();
  assert.deepEqual(seen, ['fitting', 'style', 'fitting', 'scroll']);
});
