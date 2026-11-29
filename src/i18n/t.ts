import { fr } from './fr';

export function t(key: string, params?: Record<string, string | number>): string {
  const s = fr[key];
  if (s === undefined) return key;
  return params ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : s;
}
