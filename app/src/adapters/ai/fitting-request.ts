interface FittingRequestItem { id: string; name: string; type: string; photos: string[] }
type FetchImage = (url: string, options?: { signal?: AbortSignal }) => Promise<Response>;
type EncodeImage = (blob: Blob) => Promise<string>;

const imageDataPattern = /^data:image\/(?:png|jpeg|jpg|webp);base64,/i;

function readImage(blob: Blob): Promise<string> {
 return new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('사진을 읽지 못했어요.'));
  reader.onerror = () => reject(new Error('사진을 읽지 못했어요.'));
  reader.readAsDataURL(blob);
 });
}

export async function fittingImageData(source: string, options: { fetchImage?: FetchImage; encodeImage?: EncodeImage; signal?: AbortSignal } = {}): Promise<string> {
 if (typeof source !== 'string' || !source) throw new Error('피팅에 필요한 사진이 없어요.');
 if (imageDataPattern.test(source)) return source;
 if (source.startsWith('data:')) throw new Error('피팅 사진은 PNG, JPEG 또는 WebP 형식이어야 해요.');
 const response = await (options.fetchImage ?? fetch)(source, { signal: options.signal });
 if (!response.ok) throw new Error('피팅 사진을 불러오지 못했어요.');
 const blob = await response.blob();
 const mime = blob.type.split(';', 1)[0].trim().toLowerCase();
 if (!/^image\/(png|jpeg|jpg|webp)$/.test(mime)) throw new Error('피팅 사진은 PNG, JPEG 또는 WebP 형식이어야 해요.');
 if (!blob.size || blob.size > 8 * 1024 * 1024) throw new Error('피팅 사진은 각각 8MB 이하여야 해요.');
 return (options.encodeImage ?? readImage)(blob.slice(0, blob.size, mime === 'image/jpg' ? 'image/jpeg' : mime));
}

export async function buildFittingPayload(model: string, items: FittingRequestItem[], options: { fetchImage?: FetchImage; encodeImage?: EncodeImage; signal?: AbortSignal } = {}) {
 const [modelData, ...photos] = await Promise.all([fittingImageData(model, options), ...items.map(item => fittingImageData(item.photos[0], options))]);
 return { model: modelData, items: items.map((item, index) => ({ id: item.id, name: item.name, type: item.type, photo: photos[index] })) };
}
