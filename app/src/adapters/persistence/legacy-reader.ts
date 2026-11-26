const LEGACY_DB = 'mydesigner-standalone-v1';
export function sameOrigin(first: string, second: string): boolean {
  try { const a = new URL(first).origin, b = new URL(second).origin; return a !== 'null' && b !== 'null' && a === b; } catch { return false; }
}
type Inspection = { status: 'different-origin' | 'missing' | 'unsupported' } | { status: 'available'; state: unknown };
export async function inspectLegacy(factory: IDBFactory, currentUrl: string, originalUrl: string): Promise<Inspection> {
  if (!sameOrigin(currentUrl, originalUrl)) return { status: 'different-origin' };
  if (typeof factory.databases !== 'function') return { status: 'unsupported' };
  const databases = await factory.databases();
  if (!databases.some(db => db.name === LEGACY_DB)) return { status: 'missing' };
  return new Promise((resolve, reject) => {
    const request = factory.open(LEGACY_DB);
    let blocked = false;
    request.onupgradeneeded = () => request.transaction?.abort();
    request.onerror = () => reject(request.error ?? new Error('기존 저장소를 읽지 못했습니다.'));
    request.onblocked = () => { blocked = true; reject(new Error('기존 저장소가 차단되었습니다.')); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      if (!db.objectStoreNames.contains('data')) { db.close(); reject(new Error('기존 저장소 형식이 다릅니다.')); return; }
      const transaction = db.transaction('data', 'readonly');
      const read = transaction.objectStore('data').get('state');
      read.onsuccess = () => resolve({ status:'available', state:read.result });
      read.onerror = () => reject(read.error);
      transaction.oncomplete = () => db.close();
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}
export function summarizeLegacy(input: unknown) {
  if (!input || typeof input !== 'object') throw new Error('이전 저장 데이터 형식이 올바르지 않습니다.');
  const state = input as Record<string, unknown>;
  if (!Array.isArray(state.items) || !Array.isArray(state.looks)) throw new Error('이전 저장 데이터의 옷장 또는 코디 형식이 올바르지 않습니다.');
  let itemPhotos = 0;
  for (const item of state.items) {
    if (!item || typeof item !== 'object' || !Array.isArray((item as {photos?:unknown}).photos)) throw new Error('이전 옷 사진 형식이 올바르지 않습니다.');
    itemPhotos += (item as {photos:unknown[]}).photos.length;
  }
  const history = Array.isArray(state.fittingHistory) ? state.fittingHistory.length : 0;
  return { models: state.model ? 1 : 0, items:state.items.length, itemPhotos, looks:state.looks.length, fitResults:history + (state.result ? 1 : 0) };
}
