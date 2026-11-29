import { describe, expect, it } from 'vitest';
import { cleanName } from '../../src/ui/foundModal';

describe('cleanName', () => {
  it('keeps a typed name, tidied', () => {
    expect(cleanName('  Bois   Joli ', 'X')).toBe('Bois Joli');
  });
  it('falls back to the suggestion when empty or too long', () => {
    expect(cleanName('   ', 'Hautecombe')).toBe('Hautecombe');
    expect(cleanName('a'.repeat(31), 'Hautecombe')).toBe('Hautecombe');
  });
});
