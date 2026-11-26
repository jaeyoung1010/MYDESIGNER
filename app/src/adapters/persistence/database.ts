import type { ModelBundle, ModelWriter } from '../../application/model/model-manager.js';
export const DB_NAME = 'mydesigner-v2';
export const DB_VERSION = 1;
export const STORE_NAMES = ['models','items','photos','weather','requests','recommendations','fittings','looks','exchangeDrafts','settings'] as const;
export type DataStore = Exclude<typeof STORE_NAMES[number], 'settings'>;
export const INITIAL_GENERATION = 'generation-1';
type Setting = { key: string; value: unknown };
type RecordValue = { id: string; generation: string; [key: string]: unknown };
export interface WriteOperation { store: DataStore; value: RecordValue }
export function openDatabase(factory: IDBFactory, name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, DB_VERSION);
    let rejected = false;
    request.onupgradeneeded = event => {
      const db = request.result;
      for (const name of STORE_NAMES) {
        if (db.objectStoreNames.contains(name)) continue;
        const store = name === 'settings' ? db.createObjectStore(name, { keyPath:'key' }) : db.createObjectStore(name, { keyPath:['generation','id'] });
        if (name !== 'settings') store.createIndex('generation','generation');
      }
      const settings = request.transaction!.objectStore('settings');
      if (event.oldVersion === 0) {
        settings.put({ key:'activeGeneration', value:INITIAL_GENERATION });
        settings.put({ key:'schemaVersion', value:DB_VERSION });
      }
    };
    request.onblocked = () => { rejected = true; reject(new Error('저장소 업그레이드가 차단되었습니다. 다른 탭을 닫아 주세요.')); };
    request.onerror = () => { rejected = true; reject(request.error ?? new Error('저장소를 열지 못했습니다.')); };
    request.onsuccess = () => {
      const db = request.result;
      if (rejected) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}
export function activeGeneration(db: IDBDatabase): Promise<string> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly'), request = tx.objectStore('settings').get('activeGeneration');
    request.onsuccess = () => { const value = (request.result as Setting | undefined)?.value; if (typeof value !== 'string' || !value) reject(new Error('활성 저장 세대를 확인할 수 없습니다.')); else resolve(value); };
    request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error ?? new Error('저장 세대 읽기가 중단되었습니다.'));
  });
}
export function writeBatch(db: IDBDatabase, expectedGeneration: string, operations: WriteOperation[], settings: Setting[] = []): Promise<void> {
  if (!expectedGeneration || operations.some(x => x.value.generation !== expectedGeneration) || settings.some(x => x.key === 'activeGeneration' || x.key === 'schemaVersion')) return Promise.reject(new Error('유효하지 않은 저장 요청입니다.'));
  return new Promise((resolve, reject) => {
    const stores = [...new Set(['settings', ...operations.map(operation => operation.store)])];
    const tx = db.transaction(stores, 'readwrite');
    let reason: Error | undefined;
    const store = tx.objectStore('settings'), read = store.get('activeGeneration'), managed = store.get('appStateManaged');
    let ready = 0;
    const check = () => {
      if (++ready !== 2) return;
      if (managed.result?.value === true) { reason = new Error('앱 저장소는 세대 저장 어댑터를 사용해야 합니다.'); tx.abort(); return; }
      if (read.result?.value !== expectedGeneration) { reason = new Error('저장 세대가 변경되었습니다. 다시 불러와 주세요.'); tx.abort(); return; }
      try {
        for (const op of operations) tx.objectStore(op.store).put(op.value);
        for (const setting of settings) store.put(setting);
      } catch (error) { reason = error instanceof Error ? error : new Error('저장하지 못했습니다.'); tx.abort(); }
    };
    read.onsuccess = check; managed.onsuccess = check;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(reason ?? tx.error ?? new Error('저장이 중단되었습니다.'));
    tx.onerror = () => { /* onabort reports the atomic failure */ };
  });
}
export function createModelWriter(db: IDBDatabase, generation: string): ModelWriter {
  return { async save(bundle: ModelBundle) {
    await writeBatch(db, generation, [
      {store:'photos',value:{...bundle.photo, preview:bundle.preview, generation}},
      {store:'models',value:{...bundle.model, generation}}
    ], [{key:'currentModelId',value:bundle.model.id}]);
  } };
}
