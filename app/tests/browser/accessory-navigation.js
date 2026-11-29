const result = document.querySelector('#result');
const frame = document.querySelector('#app');
const wait = () => new Promise(resolve => setTimeout(resolve, 30));
async function until(condition, message) {
  for (let i = 0; i < 300; i++) { if (condition()) return; await wait(); }
  throw new Error(`시간 초과: ${message}`);
}
const assert = (value, message) => { if (!value) throw new Error(message); };
async function run() {
  await until(() => frame.contentDocument?.querySelector('#accessoryTab') && frame.contentDocument?.querySelector('#saveFittingPhoto') && frame.contentWindow.eval('!!storeToken'), '앱 초기화');
  const w = frame.contentWindow, doc = frame.contentDocument;
  const canvas = document.createElement('canvas'); canvas.width = 3; canvas.height = 3;
  canvas.getContext('2d').fillRect(0, 0, 3, 3);
  const image = canvas.toDataURL('image/png');
  await w.update({items: [{id: 'test-glasses', name: '검사 안경', type: '안경', photos: [image]}]}, '');
  let calls = 0;
  const originalFetch = w.fetch.bind(w);
  w.fetch = async (url, options) => {
    if (url === '/api/settings/openai') return new Response(JSON.stringify({configured: true, token: 'test'}), {status: 200});
    if (url === '/api/accessory-fitting') { calls++; return new Response(JSON.stringify({image}), {status: 200}); }
    return originalFetch(url, options);
  };
  const tab = doc.querySelector('#accessoryTab'), stage = doc.querySelector('#accessoryModelImg');
  tab.click();
  await until(() => stage.complete && stage.naturalWidth > 0, '기준 모델 이미지 로드');
  assert(!stage.hidden && stage.complete && stage.naturalWidth > 0, '기준 모델 표시');
  const base = stage.getAttribute('src');
  doc.querySelector('.nav [data-page="closet"]').click();
  assert(stage.hidden, '다른 페이지에서 액세서리 모델 숨김');
  doc.querySelector('.nav [data-page="today"]').click();
  assert(tab.getAttribute('aria-selected') === 'true' && !stage.hidden && stage.getAttribute('src') === base, '페이지 복귀 시 기준 모델 표시');
  await until(() => doc.querySelector('[data-item-id="test-glasses"]'), '안경 목록');
  doc.querySelector('[data-item-id="test-glasses"]').click();
  doc.querySelector('#accessoryGenerate').click();
  await until(() => stage.getAttribute('src') === image, `모의 피팅 결과: ${doc.querySelector('#accessoryStatus').textContent}`);
  assert(calls === 1 && !doc.querySelector('#accessoryDownload').hidden, '피팅 생성과 다운로드 표시');
  doc.querySelector('.nav [data-page="closet"]').click();
  doc.querySelector('.nav [data-page="today"]').click();
  assert(!stage.hidden && stage.getAttribute('src') === image, '페이지 복귀 시 피팅 결과 유지');
  assert(doc.querySelector('#imageLabel').textContent === 'AI 액세서리 피팅' && !doc.querySelector('#accessoryDownload').hidden, '결과 안내 및 저장 버튼 유지');
  doc.querySelector('#fitTab').click();
  tab.click();
  assert(!stage.hidden && stage.getAttribute('src') === image, '다른 피팅 탭 복귀 시 결과 유지');
  doc.querySelector('#saveFittingPhoto').click();
  await until(() => w.eval('S.looks.some(look => look.kind === "fitting-photo" && look.imageLabel === "액세서리 피팅")'), '액세서리 피팅 저장');
  assert(doc.querySelector('#imageLabel').textContent === 'AI 액세서리 피팅', '저장 후 액세서리 피팅 안내 유지');
  doc.querySelector('.nav [data-page="saved"]').click();
  assert(doc.querySelector('#savedGrid img')?.getAttribute('src') === image, '액세서리 피팅 사진 표시');
  doc.querySelector('.nav [data-page="today"]').click();
  doc.querySelector('#accessoryRestore').click();
  assert(stage.getAttribute('src') === base && doc.querySelector('#accessoryDownload').hidden, '이전 모델로 돌아가기');
  assert(calls === 1, '화면 이동 중 추가 API 호출 없음');
  result.textContent = 'PASS: 기준 모델과 피팅 결과가 페이지 및 탭 이동 후 유지됨';
}
if (location.hostname !== 'localhost') result.textContent = 'FAIL: localhost 격리 환경에서만 실행하세요.';
else run().catch(error => { result.textContent = `FAIL: ${error.message}`; });
