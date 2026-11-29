import { validatePhotoCount, validatePhotoFile } from '../../domain/photos.js';
export interface DecodedImage { width: number; height: number; close(): void }
export type ImageDecoder = (file: Blob) => Promise<DecodedImage>;
export type ThumbnailMaker = (file: Blob, decoded: DecodedImage) => Promise<Blob>;
export type HeicConverter = (file: Blob) => Promise<Blob>;
async function detectFormat(file: Blob): Promise<string | null> {
  const b = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  if (b.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i) => b[i] === v)) return 'image/png';
  if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255) return 'image/jpeg';
  const text = (start: number, end: number) => String.fromCharCode(...b.slice(start,end));
  if (b.length >= 12 && text(0,4) === 'RIFF' && text(8,12) === 'WEBP') return 'image/webp';
  if (b.length >= 16 && text(4,8) === 'ftyp') {
    const boxSize = new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0);
    const heifBrands = new Set(['heic','heix','hevc','hevx','heim','heis','hevm','hevs','mif1','msf1']);
    if (boxSize >= 16 && boxSize <= file.size && (heifBrands.has(text(8,12)) || Array.from({length: Math.floor((Math.min(boxSize,b.length)-16)/4)},(_,i)=>text(16+i*4,20+i*4)).some(brand=>heifBrands.has(brand)))) return 'image/heic';
  }
  return null;
}
export async function browserConvertHeic(file: Blob): Promise<Blob> {
  try {
    const modulePath = '/node_modules/heic-to/dist/heic-to.js';
    const {heicTo} = await import(modulePath) as typeof import('heic-to');
    return await heicTo({blob:file,type:'image/jpeg',quality:0.9});
  } catch { throw new Error('HEIC 사진을 변환하지 못했어요. 사진이 손상되지 않았는지 확인해 주세요.'); }
}
export async function prepareImage(file: Blob, decode: ImageDecoder, thumbnail: ThumbnailMaker, convertHeic: HeicConverter = browserConvertHeic): Promise<{ original: Blob; preview: Blob }> {
  validatePhotoFile({size:file.size,type:'image/jpeg'});
  const type = await detectFormat(file);
  if (!type) throw new Error('사진 형식을 확인할 수 없어요. JPEG, PNG, WebP 또는 HEIC 사진을 선택해 주세요.');
  const original = type === 'image/heic' ? await convertHeic(file) : file.type === type ? file : new Blob([file],{type});
  validatePhotoFile(original);
  if (await detectFormat(original) !== original.type) throw new Error('사진을 올바른 형식으로 변환하지 못했어요.');
  let image: DecodedImage;
  try { image = await decode(original); } catch { throw new Error('사진을 열 수 없습니다. 손상되지 않은 파일을 선택해 주세요.'); }
  try {
    if (!image.width || !image.height) throw new Error('사진 크기를 확인할 수 없습니다.');
    const preview = await thumbnail(original, image);
    if (!preview.size || !preview.type.startsWith('image/')) throw new Error('미리보기를 만들지 못했습니다.');
    return { original, preview };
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
