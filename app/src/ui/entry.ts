import { createNavigation, type NavigationView, type Page, type Tab } from './navigation.js';
import { installEditorialHome } from './editorial-home.js';
import { installLookbook, syncLookbook } from './lookbook.js';
import { installFittingZoom } from './fitting-zoom.js';
import { installOpenAISettings } from './openai-settings.js';

installEditorialHome();
installLookbook();
if (typeof document.querySelector === 'function') installFittingZoom();
if (typeof document.querySelector === 'function') installOpenAISettings();

const element = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element: ${id}`);
  return found as T;
};
const pageNames: Page[] = ['home', 'today', 'lookbook', 'closet', 'saved', 'settings'];
const styleTab = element<HTMLButtonElement>('styleTab');
const fitTab = element<HTMLButtonElement>('fitTab');
fitTab.textContent = '내 옷 입어보기';
const stylePanel = element('stylePanel');
const fitPanel = element('fitPanel');
const view: NavigationView = {
  showPage(page) {
    for (const name of pageNames) {
      const pageElement = document.getElementById(`${name}Page`);
      if (pageElement) pageElement.hidden = name !== page;
    }
    document.querySelectorAll<HTMLButtonElement>('.nav button').forEach(button => {
      const selected = button.dataset.page === page;
      button.classList.toggle('active', selected);
      if (selected) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    });
    const brand = document.querySelector?.<HTMLAnchorElement>('.brand');
    if (brand) { if (page === 'home') brand.setAttribute('aria-current', 'page'); else brand.removeAttribute('aria-current'); }
  },
  showTab(tab: Tab) {
    const fitting = tab === 'fitting';
    styleTab.setAttribute('aria-selected', String(!fitting));
    fitTab.setAttribute('aria-selected', String(fitting));
    styleTab.tabIndex = fitting ? -1 : 0;
    fitTab.tabIndex = fitting ? 0 : -1;
    stylePanel.hidden = fitting;
    fitPanel.hidden = !fitting;
  },
  scrollTop() { window.scrollTo({ top: 0, behavior: 'auto' }); },
  scrollToFitting() { fitPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
};
const navigation = createNavigation(view);
document.addEventListener('click', event => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const button = target.closest<HTMLElement>('[data-page]');
  if (button?.dataset.page && navigation.go(button.dataset.page)) {
    event.preventDefault();
    if (window.history && window.location?.hash !== `#${button.dataset.page}`) window.history.pushState(null, '', `#${button.dataset.page}`);
    if (button.dataset.page === 'lookbook') syncLookbook('lookbook');
  }
});
styleTab.addEventListener('click', () => navigation.selectTab('style'));
fitTab.addEventListener('click', () => navigation.selectTab('fitting'));
element('openFitting').addEventListener('click', () => navigation.openFitting());
for (const [button, other, tab] of [[styleTab, fitTab, 'fitting'], [fitTab, styleTab, 'style']] as const) {
  button.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault(); navigation.selectTab(tab); other.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault(); const first = event.key === 'Home';
      navigation.selectTab(first ? 'style' : 'fitting'); (first ? styleTab : fitTab).focus();
    }
  });
}
function showLocation(): void {
  const hash = window.location?.hash.slice(1);
  const page = hash === 'daily-studio' ? 'today' : hash?.startsWith('lookbook-') ? 'lookbook' : pageNames.find(name => name === hash) ?? 'home';
  view.showPage(page);
  if (page === 'lookbook') syncLookbook(hash ?? 'lookbook');
}
window.addEventListener?.('popstate', showLocation);
window.addEventListener?.('hashchange', () => {
  showLocation();
  if (window.location?.hash.startsWith('#lookbook')) window.scrollTo({ top: 0, behavior: 'auto' });
});
showLocation();
navigation.selectTab('style');
