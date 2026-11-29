const result = document.querySelector('#result');
const frame = document.querySelector('#app');
const wait = () => new Promise(resolve => setTimeout(resolve, 30));
async function until(condition, message) {
  for (let i = 0; i < 300; i++) { if (condition()) return; await wait(); }
  throw new Error(`시간 초과: ${message}`);
}
const assert = (value, message) => { if (!value) throw new Error(message); };
async function run() {
  await until(() => frame.contentDocument?.querySelector('#generateSelectedFitting') && frame.contentWindow.eval('!!storeToken'), '앱 초기화');
  const w = frame.contentWindow;
  const doc = frame.contentDocument;
  const canvas = document.createElement('canvas'); canvas.width = 3; canvas.height = 3;
  canvas.getContext('2d').fillRect(0, 0, 3, 3);
  const image = canvas.toDataURL('image/png');
  const items = ['상의', '하의', '신발'].map((type, i) => ({ id: `test-${i}`, name: `검사 옷 ${i}`, type, photos: [image] }));
  items.push({ id: 'test-outer', name: '검사 아우터', type: '아우터', photos: [image] });
  await w.update({ items, fitSelections: [], result: null, model: image, base: null }, '');
  let calls = 0, payload;
  const originalFetch = w.fetch.bind(w);
  w.fetch = async (url, options) => {
    if (url === '/api/settings/openai') return new Response(JSON.stringify({ token: 'test' }), { status: 200 });
    if (url === '/api/fitting') { calls++; payload = JSON.parse(options.body); return new Response(JSON.stringify({ image }), { status: 200 }); }
    return originalFetch(url, options);
  };
  doc.querySelector('#fitTab').click();
  w.eval('globalThis.actualFitSave=save; save=async()=>{throw new Error("test storage failure")}');
  doc.querySelector('[data-fit-category="아우터"]').click();
  doc.querySelector('[data-fit="test-outer"]').click();
  assert(doc.querySelector('[data-fit="test-outer"]').getAttribute('aria-pressed') === 'true', '저장 실패 전에도 선택 즉시 표시');
  await until(() => doc.querySelector('#fitChoiceStatus').textContent.includes('저장하지 못했어요'), '저장 실패 안내');
  assert(doc.querySelector('[data-fit="test-outer"]').getAttribute('aria-pressed') === 'false', '저장 실패 시 표시 복원');
  w.eval('save=globalThis.actualFitSave');
  w.eval('globalThis.actualFitSave=save; save=()=>new Promise(resolve=>{globalThis.releaseFitWrite=resolve}).then(()=>globalThis.actualFitSave())');
  doc.querySelector('[data-fit-category="아우터"]').click();
  doc.querySelector('[data-fit="test-outer"]').click();
  assert(doc.querySelector('[data-fit="test-outer"]').getAttribute('aria-pressed') === 'true', '저장 대기 중 선택 즉시 표시');
  doc.querySelector('[data-fit="test-outer"]').click();
  assert(doc.querySelector('[data-fit="test-outer"]').getAttribute('aria-pressed') === 'false', '빠른 재선택 즉시 해제');
  doc.querySelector('[data-fit="test-outer"]').click();
  assert(doc.querySelector('[data-fit="test-outer"]').getAttribute('aria-pressed') === 'true', '빠른 재선택 즉시 복원');
  doc.querySelector('[data-fit-category="상의"]').click();
  doc.querySelector('[data-fit="test-0"]').click();
  assert(doc.querySelector('[data-fit="test-0"]').getAttribute('aria-pressed') === 'true', '저장 대기 중 연속 선택 즉시 표시');
  await until(() => typeof w.releaseFitWrite === 'function', '저장 대기');
  w.eval('save=globalThis.actualFitSave'); w.releaseFitWrite();
  await until(() => w.eval(`S.fitSelections.includes('test-outer') && S.fitSelections.includes('test-0')`), '연속 선택 저장');
  assert(calls === 0, '빠른 선택 시 API 호출 없음');
  await w.update({fitSelections: []}, '');
  for (const [index, type] of ['상의', '하의', '신발'].entries()) {
    doc.querySelector(`[data-fit-category="${type}"]`).click();
    doc.querySelector(`[data-fit="test-${index}"]`).click();
    await until(() => w.eval(`S.fitSelections.includes('test-${index}')`), `${type} 선택`);
    assert(calls === 0, '옷을 선택할 때 API 호출');
    if (index === 0) {
      doc.querySelector('#generateSelectedFitting').click();
      await until(() => doc.querySelector('#fitChoiceStatus').textContent.includes('선택해 주세요'), '필수 항목 안내');
      assert(calls === 0, '필수 항목 누락 시 API 호출');
    }
  }
  doc.querySelector('#generateSelectedFitting').click();
  doc.querySelector('#generateSelectedFitting').click();
  await until(() => calls === 1 && w.eval('!!S.result'), '피팅 결과 적용');
  assert(calls === 1, '중복 생성 요청');
  assert(payload.items.map(item => item.id).join(',') === 'test-0,test-1,test-2', '선택한 옷만 전송');
  assert(doc.querySelector('#modelImg').getAttribute('src') === image, '모델에 결과 표시');
  doc.querySelector('[data-fit-category="아우터"]').click();
  doc.querySelector('[data-fit="test-outer"]').click();
  await until(() => w.eval(`S.fitSelections.includes('test-outer')`), '선택 아우터');
  const clearOuter = doc.querySelector('[data-fit-clear="아우터"]');
  assert(clearOuter && !clearOuter.disabled, '선택된 선택 카테고리 해제 버튼');
  clearOuter.click();
  await until(() => !w.eval(`S.fitSelections.includes('test-outer')`), '아우터 선택 해제');
  assert(doc.querySelector('[data-fit-clear="아우터"]').disabled, '해제 후 선택 안함 버튼 비활성화');
  assert(calls === 1, '선택 해제 시 API 호출');
  result.textContent = 'PASS: 선택 시 무료, 필수 확인, 단일 생성, 선택 해제, 선택 옷 전송 및 결과 표시';
}
if (location.hostname !== 'localhost') result.textContent = 'FAIL: localhost 격리 환경에서만 실행하세요.';
else run().catch(error => { result.textContent = `FAIL: ${error.message}`; });
