import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const hash = data => createHash('sha256').update(data).digest('hex');
const read = path => readFile(new URL(path, import.meta.url));
test('원본 시안의 마크업, 스타일, 모델 사진과 나머지 스크립트를 보존한다', async () => {
  const expected = JSON.parse(await read('../baseline/manifest.json'));
  let markup = (await read('../../index.html')).toString();
  markup = markup.replace('<link rel="stylesheet" href="./src/ui/style.css">', '<STYLE>')
    .replace('./public/assets/model-base.png', '<MODEL>')
    .replace('<script src="./src/legacy.js"></script><script type="module" src="./dist/ui/entry.js"></script>', '<SCRIPT>');
  assert.equal(hash(markup), expected.markup);
  assert.equal(hash(await read('../../src/ui/style.css')), expected.style);
  assert.equal(hash(await read('../../public/assets/model-base.png')), expected.model);
  let legacy = (await read('../../src/legacy.js')).toString();
  const changes = JSON.parse(await read('../baseline/legacy-changes.json'));
  for (const change of changes) { assert.ok(legacy.includes(change.new)); legacy = legacy.replace(change.new, change.old); }
  assert.match(legacy, /snapshotImage\(/);
  const originalSave = "let look={id:uid(),name,time:Date.now(),selection:JSON.parse(JSON.stringify(S.selection)),applied:{...S.applied},image:$('#modelImg').getAttribute('src'),imageLabel:$('#imageLabel').textContent};";
  const restored = legacy.replace(/let image;try\{const \{snapshotImage\}=await import\('\.\.\/dist\/ui\/snapshot\.js'\);.*?image,imageLabel:\$\('#imageLabel'\)\.textContent\};/, originalSave);
  assert.notEqual(restored, legacy);
  assert.equal(hash(restored), expected.legacy);
  assert.equal((markup.match(/id="modelImg"/g) ?? []).length, 1);
});
