export function installOpenAISettings(): void {
  const grid = document.querySelector<HTMLElement>('#settingsPage .settings-grid');
  if (!grid) return;
  const card = document.createElement('section');
  card.className = 'setting-card';
  card.innerHTML = `<h2 id="openaiHeading">OpenAI 연결</h2>
    <p class="hint" id="openaiHelp">API 키는 이 Mac의 키체인에 보관됩니다. 키를 저장한 뒤 옷을 선택하면 피팅 이미지 생성이 시작되어 모델과 옷 사진이 OpenAI로 전송되고 API 사용 요금이 발생할 수 있어요. 키 저장만으로는 유효성이나 잔액이 확인되지 않습니다.</p>
    <p class="hint"><a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">API 키 만들기 ↗</a> · <a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noopener noreferrer">결제 및 충전 ↗</a></p>
    <form id="openaiForm" action="/api/settings/openai" method="post" aria-labelledby="openaiHeading">
      <label class="field" for="openaiKey">OpenAI API 키<input id="openaiKey" name="key" type="password" autocomplete="new-password" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="openaiHelp openaiStatus" required></label>
      <div class="buttons"><button class="btn" type="submit">키 저장하기</button><button class="btn light" id="openaiDisconnect" type="button" hidden>연결 해제</button></div>
    </form><p class="hint" id="openaiStatus" role="status">연결 상태를 확인하고 있어요.</p>`;
  grid.prepend(card);
  const form = card.querySelector<HTMLFormElement>('#openaiForm')!;
  const input = card.querySelector<HTMLInputElement>('#openaiKey')!;
  const button = card.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const disconnect = card.querySelector<HTMLButtonElement>('#openaiDisconnect')!;
  const status = card.querySelector<HTMLElement>('#openaiStatus')!;
  let token = '';
  function show(data: { configured: boolean; source: string | null }): void {
    disconnect.hidden = data.source !== 'keychain';
    status.textContent = data.source === 'keychain' ? '키가 저장되어 있어요. 실제 사용 가능 여부는 피팅을 실행할 때 확인됩니다.' : data.source === 'environment' ? '서버 환경 변수로 키가 설정되어 있어요.' : '연결된 API 키가 없어요.';
    button.textContent = data.source === 'keychain' ? '키 변경하기' : '키 저장하기';
  }
  async function refresh(): Promise<void> {
    const response = await fetch('/api/settings/openai', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '연결 상태를 확인하지 못했어요.');
    token = data.token; show(data);
  }
  async function send(body: object): Promise<void> {
    if (!token) await refresh();
    const response = await fetch('/api/settings/openai', { method: 'POST', headers: { 'content-type': 'application/json', 'x-mydesigner-token': token }, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했어요.');
    input.value = ''; show(data);
  }
  form.addEventListener('submit', async event => {
    event.preventDefault(); button.disabled = true; disconnect.disabled = true;
    try { await send({ action: 'connect', key: input.value }); }
    catch (error) { status.textContent = error instanceof Error ? error.message : '키를 저장하지 못했어요.'; }
    finally { button.disabled = false; disconnect.disabled = false; }
  });
  disconnect.addEventListener('click', async () => {
    button.disabled = true; disconnect.disabled = true;
    try { await send({ action: 'disconnect' }); }
    catch (error) { status.textContent = error instanceof Error ? error.message : '연결을 해제하지 못했어요.'; }
    finally { button.disabled = false; disconnect.disabled = false; }
  });
  void refresh().catch(error => { status.textContent = error instanceof Error ? error.message : '연결 상태를 확인하지 못했어요.'; });
}
