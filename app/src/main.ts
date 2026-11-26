import type { AppPorts } from './application/ports.js';
import type { Model } from './domain/types.js';
export function createApplication(ports: AppPorts) {
  return { models: { async createSample(photoId: string): Promise<Model> {
    const model: Model = { id: ports.ids.next(), photoId, label: '예시 모델', createdAt: ports.clock.now(), isSample: true };
    await ports.models.put(model.id, model);
    return model;
  } } };
}
