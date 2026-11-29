import { createNavigation, type NavigationView, type Page, type Tab } from './navigation.js';
import { installEditorialHome } from './editorial-home.js';
import { installLookbook, syncLookbook } from './lookbook.js';
import { installFittingZoom } from './fitting-zoom.js';
import { installOpenAISettings } from './openai-settings.js';
import { installAccessoryFitting } from './accessory-fitting.js';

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
let accessoryTab: HTMLButtonElement | null = null;
let accessoryPanel: HTMLElement | null = null;
let leaveAccessory = () => {};
let enterAccessory = () => {};
if (typeof document.createElement === 'function') {
  accessoryTab = document.createElement('button');
  accessoryTab.id = 'accessoryTab'; accessoryTab.type = 'button'; accessoryTab.setAttribute('role', 'tab');
  accessoryTab.setAttribute('aria-controls', 'accessoryPanel'); accessoryTab.setAttribute('aria-selected', 'false');
  accessoryTab.textContent = '내 악세사리 착용하기'; fitTab.after(accessoryTab);
  accessoryPanel = document.createElement('div'); accessoryPanel.id = 'accessoryPanel'; accessoryPanel.className = 'card fit-area';
  accessoryPanel.setAttribute('role', 'tabpanel'); accessoryPanel.setAttribute('aria-labelledby', 'accessoryTab'); accessoryPanel.hidden = true;
  fitPanel.after(accessoryPanel);
  ({ enter: enterAccessory, leave: leaveAccessory } = installAccessoryFitting(accessoryPanel));
}
const view: NavigationView = {
  showPage(page) {
    if (page !== 'today') leaveAccessory();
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
    if (page === 'today' && accessoryTab?.getAttribute('aria-selected') === 'true') enterAccessory();
  },
  showTab(tab: Tab) {
    if (tab !== 'accessories') leaveAccessory();
    for (const [button, panel, name] of [[styleTab, stylePanel, 'style'], [fitTab, fitPanel, 'fitting'], [accessoryTab, accessoryPanel, 'accessories']] as const) {
      if (!button || !panel) continue;
      const selected = tab === name; button.setAttribute('aria-selected', String(selected)); button.tabIndex = selected ? 0 : -1; panel.hidden = !selected;
    }
    if (tab === 'accessories') enterAccessory();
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
accessoryTab?.addEventListener('click', () => navigation.selectTab('accessories'));
element('openFitting').addEventListener('click', () => navigation.openFitting());
const tabs: {button: HTMLButtonElement; name: Tab}[] = [{button:styleTab,name:'style'},{button:fitTab,name:'fitting'}];
if(accessoryTab) tabs.push({button:accessoryTab,name:'accessories'});
for (const [index, {button}] of tabs.entries()) {
  button.addEventListener('keydown', event => {
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (next >= 0) { event.preventDefault(); navigation.selectTab(tabs[next].name); tabs[next].button.focus(); }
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
