export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export function validatePhotoCount(count: number): void {
  if (!Number.isInteger(count) || count < 1 || count > 6) throw new Error('사진은 1~6장이어야 합니다.');
}
export function validatePhotoFile(file: { size: number; type: string }): void {
  if (!Number.isInteger(file.size) || file.size <= 0 || file.size > MAX_PHOTO_BYTES || !TYPES.includes(file.type)) {
    throw new Error('PNG, JPEG, WebP 형식의 15MB 이하 파일을 선택해 주세요.');
  }
}
