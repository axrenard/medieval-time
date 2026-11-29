import { describe, expect, it } from 'vitest';
import { t } from '../src/i18n/t';

describe('t', () => {
  it('interpolates params', () => {
    expect(t('test.hello', { name: 'Aude' })).toBe('Bonjour Aude');
  });
  it('returns the key when missing', () => {
    expect(t('absent.key')).toBe('absent.key');
  });
});
