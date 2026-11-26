import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const hash = data => createHash('sha256').update(data).digest('hex');
const read = path => readFile(new URL(path, import.meta.url));
test('원본 시안의 마크업, 스타일, 모델 사진과 나머지 스크립트를 보존한다', async () => {
  const expected = JSON.parse(await read('../baseline/manifest.json'));
  let markup = (await read('../../index.html')).toString();
  markup = markup.replace('<a class="skip-link" href="#mainContent">본문 바로가기</a>', '')
    .replace('<main id="mainContent" class="wrap" tabindex="-1">', '<main class="wrap">')
    .replace('<link rel="stylesheet" href="./src/ui/style.css">', '<STYLE>')
    .replace('./public/assets/model-base.png', '<MODEL>')
    .replace('<script src="./src/legacy.js"></script><script type="module" src="./dist/ui/entry.js"></script>', '<SCRIPT>');
  assert.equal(hash(markup), expected.markup);
  const fullStyle = (await read('../../src/ui/style.css')).toString();
  const qaStyle = '\n/* 사진 다운로드 동작을 각각 구분하고 긴 이름도 화면에 맞춥니다. */\n.download-list{display:flex;flex-direction:column;align-items:flex-start;gap:8px}.download-list button{text-align:left;max-width:100%;overflow-wrap:anywhere;min-height:44px}.weather-text small,.download-list p,#deleteFittingTitle + p{word-break:keep-all;overflow-wrap:break-word}.section-head>div{min-width:0}.section-head p,.item-card p{overflow-wrap:anywhere}\n';
  assert.ok(fullStyle.endsWith(qaStyle));
  const style = fullStyle.slice(0, -qaStyle.length);
  const responsiveStyle = '\n/* 좁은 화면에서 조작 문구와 긴 이름이 잘리지 않도록 합니다. */\n#weatherEdit{flex:none;white-space:nowrap}.weather-left,.weather-text,.item-card,.setting-card,fieldset{min-width:0}.item-card h3,.saved-card h3,.dialog-inner,.setting-card{overflow-wrap:anywhere}\n';
  assert.ok(style.endsWith(responsiveStyle));
  const responsiveBase = style.slice(0, -responsiveStyle.length);
  const contrastStyle = '\n/* 보조 문구도 읽을 수 있도록 원래 색조를 유지하면서 대비를 높입니다. */\n.edition,.eyebrow,.intro p,.intro-right,.weather-text small,.sub,.stage-caption p,.card-description,.group-title span,.field span,.hint,.section-head p,.page-heading p,.empty,.item-card .tag,.item-card p,.saved-card p,.footer,.saved-banner p,.list-row small,.tabs button{color:#625e57}\n';
  assert.ok(responsiveBase.endsWith(contrastStyle));
  const accessibleStyle = responsiveBase.slice(0, -contrastStyle.length);
  const keyboardStyle = '\n/* 키보드 사용자는 반복 메뉴를 건너뛸 수 있습니다. */\n.skip-link{position:fixed;inset-block-start:0;inset-inline-start:0;transform:translateY(-120%);background:#1b1b19;color:#fff;padding:12px;z-index:100}\n.skip-link:focus{transform:translateY(0)}\n';
  assert.ok(accessibleStyle.endsWith(keyboardStyle));
  const baseStyle = accessibleStyle.slice(0, -keyboardStyle.length);
  const dialogStyle = '\n/* 다이얼로그에서 배경으로 스크롤이 이어지는 것을 방지한다. */\ndialog:modal { overscroll-behavior: contain; }\ndialog::backdrop { overflow: hidden; overscroll-behavior: contain; }\n';
  assert.ok(baseStyle.endsWith(dialogStyle));
  assert.equal(hash(baseStyle.slice(0, -dialogStyle.length)), expected.style);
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
