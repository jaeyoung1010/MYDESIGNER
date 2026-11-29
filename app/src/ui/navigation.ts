export type Page = 'home' | 'today' | 'lookbook' | 'closet' | 'saved' | 'settings';
export type Tab = 'style' | 'fitting' | 'accessories';
export interface NavigationView {
  showPage(page: Page): void;
  showTab(tab: Tab): void;
  scrollTop(): void;
  scrollToFitting(): void;
}
const pages: readonly string[] = ['home', 'today', 'lookbook', 'closet', 'saved', 'settings'];
export function createNavigation(view: NavigationView) {
  function selectTab(tab: Tab): void { view.showTab(tab); }
  return {
    go(page: string): boolean {
      if (!pages.includes(page)) return false;
      view.showPage(page as Page);
      view.scrollTop();
      return true;
    },
    selectTab,
    openFitting(): void { selectTab('fitting'); view.scrollToFitting(); }
  };
}
