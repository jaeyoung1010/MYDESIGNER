export const CATEGORIES = ['아우터', '상의', '하의', '신발', '모자', '가방', '안경', '귀걸이', '목걸이', '기타'] as const;
export type Category = typeof CATEGORIES[number];
export type Identifier = string;
export type Timestamp = string;
export type ImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

export interface Model { id: Identifier; photoId: Identifier; label: string; createdAt: Timestamp; isSample: boolean }
export interface ClothingItem { id: Identifier; name: string; category: Category; photoIds: Identifier[]; sourceUrl?: string; createdAt: Timestamp; updatedAt: Timestamp }
export interface Photo { id: Identifier; blob: Blob; mime: ImageMime; size: number; createdAt: Timestamp }
export interface WeatherSnapshot { tempC: number; humidity: number; condition: string; source: 'manual' | 'automatic'; observedAt: Timestamp; appliedAt: Timestamp }
export interface StyleRequest { id: Identifier; occasion: string; mood: string; note: string; weather: WeatherSnapshot; createdAt: Timestamp }
export interface ItemSnapshot { id: Identifier; name: string; category: Category; photoIds: Identifier[] }
export interface Recommendation { id: Identifier; requestId: Identifier; itemIds: Identifier[]; reasons: string[]; unavailable: string[]; origin: 'chatgpt_manual' | 'local'; status: 'candidate' | 'confirmed' }
export interface FittingResult { id: Identifier; modelId: Identifier; baseResultId?: Identifier; itemSnapshots: ItemSnapshot[]; photoId: Identifier; origin: 'imported'; createdAt: Timestamp }
export interface SavedLook { id: Identifier; name: string; createdAt: Timestamp; itemSnapshots: ItemSnapshot[]; weatherSnapshot: WeatherSnapshot; occasion: string; mood: string; modelPhotoId: Identifier; fittingResultId?: Identifier; imageLabel: string }
export interface FittingRequestSnapshot { modelId: Identifier; baseResultId?: Identifier; itemSnapshots: ItemSnapshot[] }
interface ExchangeDraftBase { id: Identifier; status: 'draft' | 'ready' | 'completed'; promptVersion: string; createdAt: Timestamp }
export type ExchangeDraft = ExchangeDraftBase & (
  | { kind: 'recommendation'; requestSnapshot: StyleRequest }
  | { kind: 'fitting'; requestSnapshot: FittingRequestSnapshot }
);
export type ValidationCode = 'invalid_name' | 'invalid_note' | 'invalid_category' | 'invalid_url';
export class ValidationError extends Error {
  constructor(public readonly code: ValidationCode) { super(code); this.name = 'ValidationError'; }
}
