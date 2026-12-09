// The building pictures, out of the main bundle (900 KB of SVG): their chunk is fetched as soon as the game's code runs,
// and stays in the browser's cache from one release to the next while the pictures do not change.
// shortcut: all are fetched at start, even those of ranks not reached; load per rank if the start gets slow.
export const SVGS: Record<string, string> = (await import('./artFiles')).SVGS;
