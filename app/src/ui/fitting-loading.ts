let current = 0;

/** 새 요청이 이전 요청보다 늦게 끝나도 현재 진행 표시를 지우지 않습니다. */
export function showFittingLoading(message = '피팅 이미지를 만들고 있어요'): () => void {
 const stage = document.querySelector<HTMLElement>('.stage-img');
 if (!stage) return () => {};
 let overlay = stage.querySelector<HTMLElement>('.fitting-loading');
 if (!overlay) {
  overlay = document.createElement('div');
  overlay.className = 'fitting-loading';
  overlay.innerHTML = '<div class="fitting-loading-card"><span class="fitting-loading-kicker">PERSONAL FITTING</span><p role="status" aria-live="polite"></p><progress aria-label="피팅 이미지 생성 진행 중"></progress><span class="fitting-loading-note">완성까지 잠시 기다려 주세요.</span></div>';
  stage.append(overlay);
 }
 const token = ++current;
 overlay.querySelector('p')!.textContent = message;
 overlay.hidden = false;
 return () => { if (token === current && overlay) overlay.hidden = true; };
}
