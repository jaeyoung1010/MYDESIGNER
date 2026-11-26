import type { Clock, IdGenerator } from '../ports.js';
import type { Model, Photo, ImageMime } from '../../domain/types.js';
import { validatePhotoFile } from '../../domain/photos.js';
export interface ModelBundle { model: Model; photo: Photo; preview: Blob }
export interface ModelWriter { save(bundle: ModelBundle): Promise<void> }
export function createModelManager(writer: ModelWriter, clock: Clock, ids: IdGenerator) {
  return { async replace(input: { confirmed: boolean; file: Blob; preview: Blob }): Promise<boolean> {
    if (!input.confirmed) return false;
    validatePhotoFile(input.file);
    const createdAt = clock.now(), photoId = ids.next();
    const photo: Photo = { id: photoId, blob: input.file, mime: input.file.type as ImageMime, size: input.file.size, createdAt };
    const model: Model = { id: ids.next(), photoId, label: '나의 기준 모델', createdAt, isSample: false };
    await writer.save({ model, photo, preview: input.preview });
    return true;
  } };
}
