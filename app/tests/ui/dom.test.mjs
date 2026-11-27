import test from 'node:test';
import assert from 'node:assert/strict';

class ElementStub {
  constructor(id, page) { this.id = id; this.dataset = page ? {page} : {}; this.hidden = false; this.attrs = {}; this.listeners = {}; this.active = false; this.classList = { toggle: (_, active) => { this.active = active; } }; }
  setAttribute(key, value) { this.attrs[key] = value; }
  removeAttribute(key) { delete this.attrs[key]; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  closest() { return this.dataset.page ? this : null; }
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
  click() { this.listeners.click?.({ target: this, preventDefault() {} }); }
  key(key) { this.listeners.keydown?.({ key, preventDefault() {} }); }
}
test('실제 화면 어댑터가 메뉴와 탭을 동기화한다', async () => {
  const ids = ['homePage','todayPage','closetPage','savedPage','settingsPage','styleTab','fitTab','stylePanel','fitPanel','openFitting'];
  const elements = Object.fromEntries(ids.map(id => [id, new ElementStub(id)]));
  const buttons = ['today','closet','saved','settings'].map(page => new ElementStub(page, page));
  const events = {};
  globalThis.Element = ElementStub;
  globalThis.document = { getElementById: id => elements[id], querySelectorAll: () => buttons, addEventListener: (name, fn) => { events[name] = fn; } };
  globalThis.window = { scrollTo() {} };
  try {
    await import('../../dist/ui/entry.js');
    assert.equal(elements.homePage.hidden, false);
    assert.equal(elements.todayPage.hidden, true);
    events.click({target: buttons[0], preventDefault() {}});
    assert.equal(elements.homePage.hidden, true);
    assert.equal(elements.todayPage.hidden, false);
    assert.equal(buttons[0].attrs['aria-current'], 'page');
    events.click({target: buttons[1], preventDefault() {}});
    assert.equal(elements.todayPage.hidden, true);
    assert.equal(elements.closetPage.hidden, false);
    assert.equal(buttons[1].attrs['aria-current'], 'page');
    assert.equal(buttons[0].attrs['aria-current'], undefined);
    elements.fitTab.click();
    assert.equal(elements.stylePanel.hidden, true);
    assert.equal(elements.fitPanel.hidden, false);
    assert.equal(elements.fitTab.attrs['aria-selected'], 'true');
    elements.fitTab.key('ArrowLeft');
    assert.equal(elements.stylePanel.hidden, false);
    assert.equal(elements.styleTab.focused, true);
    elements.styleTab.key('End');
    assert.equal(elements.fitTab.focused, true);
    assert.equal(elements.fitPanel.hidden, false);
    elements.fitTab.key('Home');
    assert.equal(elements.stylePanel.hidden, false);
    elements.openFitting.click();
    assert.equal(elements.fitPanel.scrolled, true);
  } finally { delete globalThis.document; delete globalThis.window; delete globalThis.Element; }
});
