import type { ClothingItem, Model, SavedLook, WeatherSnapshot, ExchangeDraft } from '../domain/types.js';
export interface Clock { now(): string }
export interface IdGenerator { next(): string }
export interface Repository<T> { get(id: string): Promise<T | undefined>; put(id: string, value: T): Promise<void>; list(): Promise<T[]> }
export interface ExchangePort { prepare(draft: ExchangeDraft): Promise<void>; list(): Promise<ExchangeDraft[]> }
export interface BackupPort { export(): Promise<Blob> }
export interface AppPorts {
  wardrobe: Repository<ClothingItem>; models: Repository<Model>; looks: Repository<SavedLook>;
  weather: Repository<WeatherSnapshot>; recommendations: ExchangePort; fittings: ExchangePort;
  backup: BackupPort; clock: Clock; ids: IdGenerator;
}
