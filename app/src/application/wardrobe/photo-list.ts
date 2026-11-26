export type PhotoAction = 'remove' | 'first' | 'up' | 'down';
export function updatePhotoOrder<T>(source: readonly T[], index: number, action: PhotoAction): T[] {
  const result = [...source];
  if (!Number.isInteger(index) || index < 0 || index >= result.length) return result;
  if (action === 'remove') result.splice(index, 1);
  else if (action === 'first') result.unshift(...result.splice(index, 1));
  else if (action === 'up' && index > 0) [result[index-1], result[index]] = [result[index], result[index-1]];
  else if (action === 'down' && index < result.length-1) [result[index+1], result[index]] = [result[index], result[index+1]];
  return result;
}
