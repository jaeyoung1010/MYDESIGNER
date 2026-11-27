export function installFittingZoom(): void {
  const stage = document.querySelector<HTMLElement>('.stage-img');
  const image = document.querySelector<HTMLImageElement>('#modelImg');
  if (!stage || !image) return;
  const controls = document.createElement('div');
  controls.className = 'fitting-zoom'; controls.setAttribute('role', 'group'); controls.setAttribute('aria-label', '피팅 사진 확대 및 축소');
  controls.innerHTML = '<button type="button" aria-label="피팅 사진 축소">−</button><output aria-live="polite">100%</output><button type="button" aria-label="피팅 사진 확대">+</button><button type="button" aria-label="피팅 사진 원래 크기">초기화</button>';
  stage.append(controls);
  const buttons = controls.querySelectorAll<HTMLButtonElement>('button');
  const output = controls.querySelector<HTMLOutputElement>('output')!;
  let zoom = 100, x = 0, y = 0;
  let dragging: { id: number; startX: number; startY: number; x: number; y: number } | null = null;
  image.draggable = false;
  image.setAttribute('aria-label', '피팅 사진. 확대 후 드래그하거나 방향키로 이동할 수 있습니다.');
  const apply = () => {
    const extra = zoom / 100 - 1;
    const maxX = stage.clientWidth * extra / 2, maxY = stage.clientHeight * extra / 2;
    x = Math.max(-maxX, Math.min(maxX, x)); y = Math.max(-maxY, Math.min(maxY, y));
    image.style.transform = `translate(${x}px, ${y}px) scale(${zoom / 100})`;
    image.tabIndex = zoom > 100 ? 0 : -1; stage.classList.toggle('is-zoomed', zoom > 100);
    output.textContent = `${zoom}%`; buttons[0].disabled = zoom <= 100; buttons[1].disabled = zoom >= 200;
  };
  buttons[0].addEventListener('click', () => { zoom = Math.max(100, zoom - 25); apply(); });
  buttons[1].addEventListener('click', () => { zoom = Math.min(200, zoom + 25); apply(); });
  buttons[2].addEventListener('click', () => { zoom = 100; x = 0; y = 0; apply(); });
  image.addEventListener('pointerdown', event => {
    if (zoom <= 100 || event.button !== 0 || dragging) return;
    dragging = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x, y };
    image.setPointerCapture(event.pointerId); stage.classList.add('is-dragging'); event.preventDefault();
  });
  image.addEventListener('pointermove', event => { if (!dragging || event.pointerId !== dragging.id) return; x = dragging.x + event.clientX - dragging.startX; y = dragging.y + event.clientY - dragging.startY; apply(); });
  const endDrag = (event: PointerEvent) => { if (dragging?.id !== event.pointerId) return; dragging = null; stage.classList.remove('is-dragging'); };
  image.addEventListener('pointerup', endDrag); image.addEventListener('pointercancel', endDrag); image.addEventListener('lostpointercapture', endDrag);
  image.addEventListener('keydown', event => {
    if (zoom <= 100) return;
    const delta: Record<string, [number, number]> = { ArrowLeft:[35,0], ArrowRight:[-35,0], ArrowUp:[0,35], ArrowDown:[0,-35] };
    const move = delta[event.key]; if (!move) return; event.preventDefault(); x += move[0]; y += move[1]; apply();
  });
  window.addEventListener('resize', apply);
  apply();
}
