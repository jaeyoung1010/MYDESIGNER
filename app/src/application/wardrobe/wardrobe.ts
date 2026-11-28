import { validateName, validateCategory, validateSourceUrl } from '../../domain/validation.js';
import { validatePhotoCount } from '../../domain/photos.js';
import type { IdGenerator } from '../ports.js';
import { inferStyleTags, type StyleTag } from './style-tags.js';

export interface PhotoRow { src: string; blob: Blob | null; preview: Blob | null }
export interface Item { id: string; name: string; type: string; photos: string[]; styles?: StyleTag[]; photoBlobs?: (Blob | null)[]; photoPreviews?: (Blob | null)[]; url?: string }
export interface WardrobeState { items: Item[]; fitSelections: string[]; selection: { type: string; item: Item | null }[] | null; result: { stale: boolean } | null }
export interface WardrobeStore { read(): WardrobeState; write(patch: Partial<WardrobeState>): Promise<boolean> }
export interface ItemInput { id?: string; name: string; type: string; url: string; photos: PhotoRow[] }
export function createWardrobe(store: WardrobeStore, ids: IdGenerator) {
  return {
    async save(input: ItemInput): Promise<Item> {
      const name = validateName(input.name), type = validateCategory(input.type), url = validateSourceUrl(input.url) ?? '';
      validatePhotoCount(input.photos.length);
      if (input.photos.some(photo => !photo.src)) throw new Error('사진을 확인해 주세요.');
      const state = store.read();
      const existing = input.id ? state.items.find(item => item.id === input.id) : undefined;
      if (input.id && !existing) throw new Error('수정할 옷을 찾을 수 없습니다.');
      const item: Item = { ...existing, id: existing?.id ?? ids.next(), name, type, styles: inferStyleTags({name, type}), url,
        photos: input.photos.map(p => p.src), photoBlobs: input.photos.map(p => p.blob), photoPreviews: input.photos.map(p => p.preview) };
      const items = existing ? state.items.map(x => x.id === item.id ? item : x) : [item, ...state.items];
      const selected = state.selection?.some(slot => slot.item?.id === item.id) ?? false;
      const selection = state.selection?.map(slot => slot.item?.id === item.id ? { ...slot, item: slot.type === item.type ? item : null } : slot) ?? null;
      const fitSelections = existing && existing.type !== item.type ? state.fitSelections.filter(id => id !== item.id) : state.fitSelections;
      const result = state.result && (selected || state.fitSelections.includes(item.id)) ? { ...state.result, stale: true } : state.result;
      if (!await store.write({ items, selection, fitSelections, result })) throw new Error('저장하지 못했습니다.');
      return item;
    },
    async remove(id: string): Promise<void> {
      const state = store.read();
      if (!state.items.some(item => item.id === id)) throw new Error('삭제할 옷을 찾을 수 없습니다.');
      const selected = state.selection?.some(slot => slot.item?.id === id) ?? false;
      const selection = state.selection?.map(slot => slot.item?.id === id ? { ...slot, item: null } : slot) ?? null;
      const result = state.result && (selected || state.fitSelections.includes(id)) ? { ...state.result, stale: true } : state.result;
      if (!await store.write({ items: state.items.filter(item => item.id !== id), fitSelections: state.fitSelections.filter(value => value !== id), selection, result })) throw new Error('삭제하지 못했습니다.');
    }
  };
}
