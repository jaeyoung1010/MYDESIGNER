import test from 'node:test';
import assert from 'node:assert/strict';
import { validateName, validateNote, validateCategory, validateSourceUrl } from '../../dist/domain/validation.js';

test('이름을 정리하고 1~50자만 허용한다', () => {
  assert.equal(validateName('  셔츠  '), '셔츠');
  assert.equal(validateName('가'.repeat(50)).length, 50);
  for (const value of ['', '   ', '가'.repeat(51), null, 42]) assert.throws(() => validateName(value));
});
test('메모는 선택이며 500자 이내이다', () => {
  assert.equal(validateNote(undefined), '');
  assert.equal(validateNote('가'.repeat(500)).length, 500);
  assert.throws(() => validateNote('가'.repeat(501)));
  assert.throws(() => validateNote(null));
});
test('시안에 있는 분류만 허용한다', () => {
  for (const category of ['아우터', '상의', '하의', '신발', '모자', '가방', '기타']) assert.equal(validateCategory(category), category);
  for (const value of ['', '상의 ', '액세서리', null]) assert.throws(() => validateCategory(value));
});
test('선택 URL은 절대 http 또는 https 주소만 허용한다', () => {
  assert.equal(validateSourceUrl(''), undefined);
  assert.equal(validateSourceUrl(undefined), undefined);
  assert.equal(validateSourceUrl(' https://example.com/a '), 'https://example.com/a');
  for (const value of ['javascript:alert(1)', 'data:text/html,foo', '/relative', 'https://', null, 2]) assert.throws(() => validateSourceUrl(value));
});
