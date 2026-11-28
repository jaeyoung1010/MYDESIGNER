/** The editorial entrance stays separate from the working fitting and wardrobe panels. */
export function installEditorialHome(): void {
  if (typeof document.querySelector !== 'function') return;
  const today = document.querySelector<HTMLElement>('#todayPage');
  const header = document.querySelector<HTMLElement>('.top');
  const weather = document.querySelector<HTMLElement>('.weather');
  if (!today || !header || !weather) return;
  const brand = header.querySelector<HTMLAnchorElement>('.brand');
  if (brand) { brand.dataset.page = 'home'; brand.href = '#home'; }

  const announcement = document.createElement('div');
  announcement.className = 'editorial-announcement';
  announcement.textContent = '당신의 옷장으로 완성하는 매일의 스타일';
  header.before(announcement);
  weather.id = 'daily-studio';

  const landing = document.createElement('div');
  landing.id = 'homePage';
  landing.className = 'editorial-home';
  const heroLooks = [
    ['editorial/home-look-01-harrington.png', '올리브 해링턴 재킷 룩'],
    ['editorial/home-look-02-harrington-pose.png', '네이비 스탠드칼라 재킷 룩'],
    ['editorial/home-look-03-henley.png', '블루 헨리넥 룩'],
    ['editorial/home-look-04-shirt-tie.png', '스트라이프 셔츠와 타이 룩'],
    ['editorial/home-look-05-knit-pleats.png', '니트와 플리츠 팬츠 룩'],
  ];
  const heroSlides = heroLooks.map(([file], index) => {
    const [nextFile] = heroLooks[(index + 1) % heroLooks.length];
    return `<div class="editorial-hero-slide${index === 0 ? ' is-active' : ''}"><img src="./public/assets/${file}" alt=""><img src="./public/assets/${nextFile}" alt=""></div>`;
  }).join('');
  const products = [
    ['tops/tops-1.jpg', '차분한 컬러의 상의'], ['tops/tops-2.jpg', '데일리 상의'],
    ['tops/tops-3.jpg', '편안한 니트'], ['tops/tops-4.jpg', '클래식 상의'],
    ['outerwear/outerwear-1.jpg', '가벼운 아우터'], ['outerwear/outerwear-2.jpg', '트러커 재킷'],
    ['bottoms/bottoms-1.jpg', '스트레이트 팬츠'], ['bottoms/bottoms-2.jpg', '데일리 팬츠'],
    ['outerwear/outerwear-3.jpg', '카디건 아우터'], ['outerwear/outerwear-4.jpg', '봄버 재킷'],
    ['shoes/shoes-1.jpg', '데일리 슈즈'], ['bags/bags-1.jpg', '데일리 가방'],
  ].map(([file, label]) => `<div class="editorial-product"><img src="./public/wardrobe/generated/${file}" alt="${label}" loading="lazy"></div>`).join('');
  landing.innerHTML = `
    <section class="editorial-hero" aria-labelledby="editorial-hero-title">
      <div class="editorial-hero-slides" aria-hidden="true">${heroSlides}</div>
      <div class="editorial-hero-content">
        <p>PERSONAL STYLE, EVERY DAY</p>
        <h1 id="editorial-hero-title">A wardrobe, uniquely yours.</h1>
        <a href="#today" data-page="today" class="editorial-hero-link">오늘의 코디</a>
      </div>
      <div class="editorial-hero-index" aria-hidden="true">01 <span></span> 05</div>
    </section>
    <section class="editorial-collection" aria-labelledby="editorial-collection-title">
      <div class="editorial-collection-heading">
        <p>CURATED FOR YOU</p>
        <h2 id="editorial-collection-title">THE WARDROBE EDIT</h2>
        <span>나의 취향을 채워가는 옷장</span>
        <button type="button" data-page="closet" class="editorial-view">내 옷장 보기</button>
      </div>
      <div class="editorial-viewport" tabindex="0" role="region" aria-label="옷 이미지 목록">
        <div class="editorial-track">
          <div class="editorial-products">${products}</div>
          <div class="editorial-products" aria-hidden="true">${products}</div>
        </div>
      </div>
      <div class="editorial-collection-footer"><button type="button" data-page="closet" class="editorial-outline">내 옷장 둘러보기</button></div>
    </section>
    <div class="editorial-section-label"><span>YOUR PERSONAL STYLING</span><h2>Make it your own.</h2><p>오늘의 날씨와 순간을 위한 나만의 스타일.</p></div>`;
  today.before(landing);
  const slides = Array.from(landing.querySelectorAll<HTMLElement>('.editorial-hero-slide'));
  if (slides.length > 1) {
    let active = 0;
    const showSlide = (next: number) => {
      slides[active]?.classList.remove('is-active');
      active = next % slides.length;
      slides[active]?.classList.add('is-active');
    };
    if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      window.setInterval(() => showSlide(active + 1), 5600);
    }
  }
}
