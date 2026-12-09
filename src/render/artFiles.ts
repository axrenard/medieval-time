// The buildings drawn apart (scripts/art/*.mjs) as isometric SVG pictures, by name: <type> or <type>-<variant>.
// Only imported by art.ts, dynamically: they make a chunk of their own.
export const SVGS = Object.fromEntries(Object.entries(import.meta.glob('./art/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
  .map(([path, svg]) => [path.slice(6, -4), svg]));
