// Installing the game as a web app (Axel, 02/12): Chrome, Edge and Android offer it through an event we keep for the home page's
// button; an iPhone or an iPad has no such event, only « Sur l'écran d'accueil » in Safari's share menu, which we explain.

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

/** At start: keep the browser's offer to install for later (the home page's button), and hear when it is done. */
export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallPrompt; changed(); });
  window.addEventListener('appinstalled', () => { deferred = null; installed = true; changed(); });
}

const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const apple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** ready: the browser can install it now; ios: by hand, from Safari's share menu; none: already installed, or not offered here. */
export function installState(): 'ready' | 'ios' | 'none' {
  if (installed || standalone()) return 'none';
  if (deferred) return 'ready';
  return apple() ? 'ios' : 'none';
}

/** Shows the browser's own install window; true if the player accepted. */
export async function install(): Promise<boolean> {
  const p = deferred;
  if (!p) return false;
  deferred = null;
  await p.prompt();
  const { outcome } = await p.userChoice;
  changed();
  return outcome === 'accepted';
}

/** Called when the state above may have changed (the offer arrives late, or the game was installed); returns the unsubscribe. */
export function onInstallChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
