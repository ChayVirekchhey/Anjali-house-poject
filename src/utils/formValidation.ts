import type { Language } from '../types';

export type FieldErrors<T extends string = string> = Partial<Record<T, string>>;

export function msg(lang: Language, en: string, km: string): string {
  return lang === 'km' ? km : en;
}

export function validateRequired(
  value: string | null | undefined,
  lang: Language,
  labelEn: string,
  labelKm: string
): string | undefined {
  if (!value || !String(value).trim()) {
    return lang === 'km' ? `សូមបញ្ចូល ${labelKm}។` : `${labelEn} is required.`;
  }
  return undefined;
}

export function validateMinLength(
  value: string | null | undefined,
  min: number,
  lang: Language,
  labelEn: string,
  labelKm: string
): string | undefined {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return lang === 'km' ? `សូមបញ្ចូល ${labelKm}។` : `${labelEn} is required.`;
  }
  if (trimmed.length < min) {
    return lang === 'km'
      ? `${labelKm} ត្រូវមានយ៉ាងតិច ${min} តួអក្សរ។`
      : `${labelEn} must be at least ${min} characters.`;
  }
  return undefined;
}

export function validateEmail(value: string | null | undefined, lang: Language): string | undefined {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return lang === 'km' ? 'សូមបញ្ចូលអ៊ីមែល។' : 'Email address is required.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return lang === 'km' ? 'ទម្រង់អ៊ីមែលមិនត្រឹមត្រូវទេ។' : 'Please enter a valid email address.';
  }
  return undefined;
}

export function validateNumberRange(
  value: string | number,
  min: number,
  max: number,
  lang: Language,
  labelEn: string,
  labelKm: string
): string | undefined {
  const raw = String(value).trim();
  if (!raw) {
    return lang === 'km' ? `សូមបញ្ចូល ${labelKm}។` : `${labelEn} is required.`;
  }
  const num = Number(raw);
  if (Number.isNaN(num) || num < min || num > max) {
    return lang === 'km'
      ? `${labelKm} ត្រូវតែនៅចន្លោះ ${min} ដល់ ${max}។`
      : `${labelEn} must be between ${min} and ${max}.`;
  }
  return undefined;
}

export function validateDateRange(
  startDate: string,
  endDate: string,
  lang: Language
): string | undefined {
  if (!startDate || !endDate) {
    return lang === 'km' ? 'សូមជ្រើសរើសថ្ងៃចាប់ផ្តើម និងថ្ងៃបញ្ចប់។' : 'Start and end dates are required.';
  }
  if (endDate < startDate) {
    return lang === 'km'
      ? 'ថ្ងៃបញ្ចប់មិនអាចមុនថ្ងៃចាប់ផ្តើមបានទេ។'
      : 'End date cannot be earlier than start date.';
  }
  return undefined;
}

export function validateTimeRangeSameDay(
  startDate: string,
  endDate: string,
  startTime: string,
  endTime: string,
  lang: Language
): string | undefined {
  if (!startTime || !endTime) {
    return lang === 'km' ? 'សូមជ្រើសរើសម៉ោងចាប់ផ្តើម និងម៉ោងបញ្ចប់។' : 'Start and end times are required.';
  }
  if (startDate === endDate && endTime <= startTime) {
    return lang === 'km'
      ? 'ម៉ោងបញ្ចប់ត្រូវតែក្រោយម៉ោងចាប់ផ្តើម។'
      : 'End time must be after start time on the same day.';
  }
  return undefined;
}

export function compactErrors<T extends string>(
  draft: Record<T, string | undefined>
): FieldErrors<T> {
  const out: FieldErrors<T> = {};
  (Object.keys(draft) as T[]).forEach((k) => {
    if (draft[k]) out[k] = draft[k];
  });
  return out;
}

export function hasFieldErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}
