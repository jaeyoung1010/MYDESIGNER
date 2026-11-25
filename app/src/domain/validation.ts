import { CATEGORIES, ValidationError, type Category } from './types.js';
export function validateName(value: unknown): string {
  if (typeof value !== 'string') throw new ValidationError('invalid_name');
  const name = value.trim();
  if (name.length < 1 || name.length > 50) throw new ValidationError('invalid_name');
  return name;
}
export function validateNote(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > 500) throw new ValidationError('invalid_note');
  return value;
}
export function validateCategory(value: unknown): Category {
  if (typeof value !== 'string' || !(CATEGORIES as readonly string[]).includes(value)) throw new ValidationError('invalid_category');
  return value as Category;
}
export function validateSourceUrl(value: unknown): string | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') throw new ValidationError('invalid_url');
  const input = value.trim();
  if (!input) return undefined;
  try {
    const url = new URL(input);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname || url.username || url.password) throw new Error();
    return url.href;
  } catch { throw new ValidationError('invalid_url'); }
}
