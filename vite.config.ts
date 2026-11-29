import { defineConfig } from 'vitest/config';

// Relative base: the game is served from a sub-folder (axel-renard.fr/medieval/).
export default defineConfig({
  base: './',
  test: { environment: 'node' },
});
