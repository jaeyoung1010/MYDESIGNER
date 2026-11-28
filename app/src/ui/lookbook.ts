const seasons = [
  { id: 'spring', name: 'SPRING', korean: '봄' },
  { id: 'summer', name: 'SUMMER', korean: '여름' },
  { id: 'autumn', name: 'AUTUMN', korean: '가을' },
  { id: 'winter', name: 'WINTER', korean: '겨울' },
] as const;

export function syncLookbook(hash: string): void {
  const page = document.getElementById('lookbookPage');
  if (!page) return;
  const season = seasons.find(item => hash === `lookbook-${item.id}`);
  const list = page.querySelector<HTMLElement>('.lookbook-list');
  const detail = page.querySelector<HTMLElement>('.lookbook-detail');
  if (!list || !detail) return;
  list.hidden = Boolean(season);
  detail.hidden = !season;
  if (season) {
    const title = detail.querySelector<HTMLElement>('.lookbook-detail-title');
    if (title) title.textContent = `2026 ${season.name} COLLECTION`;
    detail.setAttribute('aria-label', `2026 ${season.name} COLLECTION`);
    const grid = detail.querySelector<HTMLElement>('.lookbook-detail-grid');
    if (grid && grid.dataset.season !== season.id) {
      const views = [{ id: 'front', label: '정면' }, { id: 'side', label: '측면' }, { id: 'back', label: '후면' }];
      grid.innerHTML = Array.from({ length: 4 }, (_, index) => views.map(view => {
        const number = String(index + 1).padStart(2, '0');
        return `<img src="./public/assets/lookbook/${season.id}-${number}-${view.id}.png" alt="${season.korean} 코디 ${index + 1} ${view.label}" width="1024" height="1536" ${index > 0 ? 'loading="lazy"' : ''}>`;
      }).join('')).join('');
      grid.dataset.season = season.id;
    }
  }
}

export function installLookbook(): void {
  if (typeof document.querySelector !== 'function') return;
  const nav = document.querySelector<HTMLElement>('.nav');
  const today = document.querySelector<HTMLElement>('#todayPage');
  if (!nav || !today || document.getElementById('lookbookPage')) return;

  const closetButton = nav.querySelector<HTMLButtonElement>('[data-page="closet"]');
  const lookbookButton = document.createElement('button');
  lookbookButton.type = 'button';
  lookbookButton.dataset.page = 'lookbook';
  lookbookButton.lang = 'en';
  lookbookButton.textContent = 'Look Book';
  nav.insertBefore(lookbookButton, closetButton ?? null);

  const page = document.createElement('section');
  page.id = 'lookbookPage';
  page.hidden = true;
  page.innerHTML = `
    <div class="lookbook-list">
      <h1 lang="en">LOOK BOOK</h1>
      <p class="lookbook-list-intro">계절별 컬렉션을 만나보세요.</p>
      <div class="lookbook-archive">
        ${seasons.map((season, index) => `<article class="lookbook-collection">
          <a href="#lookbook-${season.id}" class="lookbook-collection-link">
            <div class="lookbook-cover"><img src="./public/assets/lookbook/${season.id}-01-front.png" alt="" width="1024" height="1536" ${index > 1 ? 'loading="lazy"' : ''}></div>
            <div class="lookbook-collection-caption" lang="en"><h2>2026 ${season.name} COLLECTION</h2><span>${season.name} 2026 &nbsp; ↗</span></div>
          </a>
        </article>`).join('')}
      </div>
    </div>
    <div class="lookbook-detail" hidden>
      <header class="lookbook-detail-header">
        <h1 class="lookbook-detail-title" lang="en"></h1>
        <p>MYDESIGNER / SEASONAL COLLECTION</p>
      </header>
      <div class="lookbook-detail-grid" aria-label="컬렉션 사진 영역">
      </div>
      <div class="lookbook-detail-footer"><a href="#lookbook" lang="en">← BACK TO LOOK BOOK</a></div>
    </div>`;
  today.before(page);
}
