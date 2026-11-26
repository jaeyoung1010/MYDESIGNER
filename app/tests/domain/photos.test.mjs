import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePhotoCount, validatePhotoFile, MAX_PHOTO_BYTES } from '../../dist/domain/photos.js';
const file = (size, type = 'image/png') => ({ size, type });
test('사진은 1~6장이고 7장은 거부한다', () => {
  assert.doesNotThrow(() => validatePhotoCount(1));
  assert.doesNotThrow(() => validatePhotoCount(6));
  for (const n of [0, 7, -1, 1.5]) assert.throws(() => validatePhotoCount(n));
});
test('PNG·JPEG·WebP와 15MB 이하의 비어 있지 않은 파일을 허용한다', () => {
  for (const type of ['image/png','image/jpeg','image/webp']) assert.doesNotThrow(() => validatePhotoFile(file(MAX_PHOTO_BYTES, type)));
  for (const x of [file(0), file(MAX_PHOTO_BYTES + 1), file(1,'image/gif'), file(-1)]) assert.throws(() => validatePhotoFile(x));
});
