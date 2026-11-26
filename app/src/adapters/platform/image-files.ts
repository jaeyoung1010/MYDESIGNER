import { validatePhotoCount, validatePhotoFile } from '../../domain/photos.js';
export interface DecodedImage { width: number; height: number; close(): void }
export type ImageDecoder = (file: Blob) => Promise<DecodedImage>;
export type ThumbnailMaker = (file: Blob, decoded: DecodedImage) => Promise<Blob>;
async function matchesSignature(file: Blob): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (file.type === 'image/png') return b.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i) => b[i] === v);
  if (file.type === 'image/jpeg') return b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (file.type === 'image/webp') return b.length >= 12 && String.fromCharCode(...b.slice(0,4)) === 'RIFF' && String.fromCharCode(...b.slice(8,12)) === 'WEBP';
  return false;
}
export async function prepareImage(file: Blob, decode: ImageDecoder, thumbnail: ThumbnailMaker): Promise<{ original: Blob; preview: Blob }> {
  validatePhotoFile(file);
  if (!await matchesSignature(file)) throw new Error('사진 형식이 파일 내용과 일치하지 않습니다.');
  let image: DecodedImage;
  try { image = await decode(file); } catch { throw new Error('사진을 열 수 없습니다. 손상되지 않은 파일을 선택해 주세요.'); }
  try {
    if (!image.width || !image.height) throw new Error('사진 크기를 확인할 수 없습니다.');
    const preview = await thumbnail(file, image);
    if (!preview.size || !preview.type.startsWith('image/')) throw new Error('미리보기를 만들지 못했습니다.');
    return { original: file, preview };
  } finally { image.close(); }
}
export async function prepareImages(files: Blob[], decode: ImageDecoder, thumbnail: ThumbnailMaker) {
  validatePhotoCount(files.length);
  const prepared = [];
  for (const file of files) prepared.push(await prepareImage(file, decode, thumbnail));
  return prepared;
}
export async function browserDecode(file: Blob): Promise<ImageBitmap> { return createImageBitmap(file); }
export async function browserThumbnail(_file: Blob, image: DecodedImage): Promise<Blob> {
  const scale = Math.min(1, 512 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('미리보기를 만들 수 없습니다.');
  context.drawImage(image as ImageBitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('미리보기를 만들 수 없습니다.')), 'image/png'));
}
