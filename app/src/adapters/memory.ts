import type { AppPorts, Repository, ExchangePort } from '../application/ports.js';
import type { ClothingItem, Model, SavedLook, WeatherSnapshot, ExchangeDraft } from '../domain/types.js';
function repository<T>(): Repository<T> {
  const values = new Map<string, T>();
  return { async get(id) { return values.get(id); }, async put(id, value) { values.set(id, value); }, async list() { return [...values.values()]; } };
}
function exchange(): ExchangePort {
  const drafts = repository<ExchangeDraft>();
  return { async prepare(draft) { await drafts.put(draft.id, draft); }, async list() { return drafts.list(); } };
}
export function createMemoryAdapters(): Omit<AppPorts, 'clock' | 'ids'> {
  const wardrobe=repository<ClothingItem>(), models=repository<Model>(), looks=repository<SavedLook>(), weather=repository<WeatherSnapshot>();
  const recommendations=exchange(), fittings=exchange();
  return { wardrobe, models, looks, weather, recommendations, fittings,
    backup: { async export() {
      const data={wardrobe:await wardrobe.list(),models:await models.list(),looks:await looks.list(),weather:await weather.list(),recommendations:await recommendations.list(),fittings:await fittings.list()};
      return new Blob([JSON.stringify(data)],{type:'application/json'});
    } } };
}
