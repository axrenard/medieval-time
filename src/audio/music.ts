// The ambient music (Axel, 02/12): calm and medieval, composed as it plays (melody.ts), never twice the same, played on
// recorded instruments (the Versilian Community Sample Library, public domain, CC0: public/music/): a folk harp (now and
// then a recorder) plays short phrases in D dorian over the harp's own arpeggios and an organ's soft drone of a fifth, in
// the echo of a vaulted hall. It fades in and out, and rests while the game's page is hidden. The first synthesized
// strings sounded metallic (Axel, 03/12): only recordings now, and no psaltery (its metal strings ring too bright).
import { barChord, midiOf, phrase } from './melody';

const BEAT = 60 / 63; // a slow three-time
const BAR = 3 * BEAT;
const LEVEL = 1.1;
/** The harp's notes for a bar: root, fifth, octave (degrees of melody.ts); the organ's two low notes. */
const CHORDS = { D: [-7, -3, 0], C: [-8, -4, -1] } as const;
const DRONE = { D: [-14, -10], C: [-15, -11] } as const;

/** The recorded notes of each instrument (public/music/<instrument>-<note>.mp3, « s » for a sharp). */
const NOTES = {
  harp: ['C3', 'D3', 'E3', 'Fs3', 'Gs3', 'As3', 'C4', 'D4', 'E4', 'Fs4', 'Gs4', 'As4', 'C5', 'D5'],
  recorder: ['Gs3', 'As3', 'C4', 'D4', 'E4', 'Fs4', 'Gs4', 'As4', 'C5', 'D5', 'E5'],
  organ: ['C2', 'D2', 'Gs2', 'As2'],
};
type Instrument = keyof typeof NOTES;
const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiOfName = (n: string) => 12 * (Number(n.slice(-1)) + 1) + PITCH[n[0]] + (n[1] === 's' ? 1 : 0);

type Sampler = { midi: number; buffer: AudioBuffer }[];

/** Fetches and decodes every recorded note (about 1 Mo, once). */
async function loadSamplers(ctx: BaseAudioContext): Promise<Record<Instrument, Sampler>> {
  const base = import.meta.env.BASE_URL ?? './';
  const one = async (inst: Instrument, note: string) => {
    const res = await fetch(`${base}music/${inst}-${note}.mp3`);
    if (!res.ok) throw new Error(`music: ${inst}-${note} ${res.status}`);
    return { midi: midiOfName(note), buffer: await ctx.decodeAudioData(await res.arrayBuffer()) };
  };
  const entries = await Promise.all((Object.keys(NOTES) as Instrument[]).map(async (inst) => [inst, await Promise.all(NOTES[inst].map((n) => one(inst, n)))] as const));
  return Object.fromEntries(entries) as Record<Instrument, Sampler>;
}

/** The echo of a vaulted hall: noise dying away, its brightness first (stone and air soften what comes back late). */
function hall(ctx: BaseAudioContext, seconds = 2.6): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate), pre = Math.floor(ctx.sampleRate * 0.02);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let low = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / (n - pre), k = 0.5 - 0.47 * t; // a one-pole filter closing as the echo dies
      low += k * (Math.random() * 2 - 1 - low);
      d[i] = low * (1 - t) ** 2.5;
    }
  }
  return buf;
}

/** The players, on a sound context (the speakers, or a recording): what each bar and each phrase plays. */
function band(ctx: BaseAudioContext, samplers: Record<Instrument, Sampler>, from: number) {
  const master = ctx.createGain(), bus = ctx.createGain(), verb = ctx.createConvolver(), wet = ctx.createGain();
  master.gain.value = 0;
  // a little air on top: the recordings are warm, the melody must sing over the drone
  const air = ctx.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = 2500;
  air.gain.value = 2;
  air.connect(ctx.destination);
  master.connect(air);
  verb.buffer = hall(ctx);
  wet.gain.value = 0.22;
  bus.connect(master);
  bus.connect(verb).connect(wet).connect(master);

  /** A note: the recording nearest in pitch, tuned to it; held as asked, or let ring. */
  const play = (inst: Instrument, midi: number, at: number, gain: number, env?: { attack: number; hold: number; release: number }) => {
    const s = samplers[inst].reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = s.buffer;
    src.playbackRate.value = 2 ** ((midi - s.midi) / 12);
    src.connect(g).connect(bus);
    src.start(at);
    if (env) {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain, at + env.attack);
      g.gain.setValueAtTime(gain, at + env.attack + env.hold);
      g.gain.linearRampToValueAtTime(0, at + env.attack + env.hold + env.release);
      src.stop(at + env.attack + env.hold + env.release + 0.05);
    } else g.gain.value = gain;
  };

  let bar = 0, nextBar = from, nextPhrase = from + BAR;
  return {
    master,
    /** Plans the music up to this time: the bars (harp, organ), and the phrases (harp or recorder) with their rests. */
    until(t: number) {
      while (nextBar < t) {
        const chord = barChord(bar, Math.random), at = nextBar;
        CHORDS[chord].forEach((d, k) => play('harp', midiOf(d), at + k * BEAT + Math.random() * 0.02, k === 0 ? 0.36 : 0.3));
        // the organ, a bar at a time, each fading into the next
        for (const d of DRONE[chord]) play('organ', midiOf(d), Math.max(0, at - 0.4), 0.06, { attack: 0.8, hold: BAR - 0.4, release: 0.9 });
        bar++;
        nextBar += BAR;
      }
      while (nextPhrase < nextBar) {
        const byRecorder = Math.random() < 0.35;
        let at = nextPhrase;
        for (const n of phrase(Math.random)) {
          const dur = n.beats * BEAT, human = Math.random() * 0.025;
          if (byRecorder) play('recorder', midiOf(n.degree), at + human, 0.3, { attack: 0.05, hold: Math.max(0.1, dur - 0.12), release: 0.25 });
          else play('harp', midiOf(n.degree), at + human, 0.62 + Math.random() * 0.1);
          at += dur;
        }
        nextPhrase = at + (1 + Math.floor(Math.random() * 2)) * BAR;
      }
    },
  };
}

export interface Music {
  start(): void;
  stop(): void;
  playing(): boolean;
}

export function createMusic(): Music {
  let ctx: AudioContext | null = null, players: ReturnType<typeof band> | null = null, loading: Promise<void> | null = null;
  let timer: number | undefined, on = false;
  const onVisibility = () => { if (ctx && on) void (document.hidden ? ctx.suspend() : ctx.resume()); };
  const fadeTo = (level: number, seconds: number) => {
    if (!ctx || !players) return;
    const now = ctx.currentTime, gain = players.master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(level, now + seconds);
  };
  const play = () => {
    if (!on || !ctx || !players) return;
    fadeTo(LEVEL, 4);
    const c = ctx, p = players;
    const tick = () => p.until(c.currentTime + 2);
    tick();
    window.clearInterval(timer);
    timer = window.setInterval(tick, 250);
  };
  return {
    start() {
      if (on) return;
      on = true;
      if (!ctx) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const c = (ctx = new Ctx());
        document.addEventListener('visibilitychange', onVisibility);
        // the instruments come first (a moment, once); the music starts as soon as they are here
        loading = loadSamplers(c).then((s) => { if (ctx === c) { players = band(c, s, c.currentTime + 0.2); play(); } })
          .catch((e) => console.warn('music: the instruments could not be loaded', e));
      }
      void ctx.resume();
      if (players) play();
      void loading;
    },
    stop() {
      if (!on) return;
      on = false;
      window.clearInterval(timer);
      if (!ctx) return;
      fadeTo(0, 1.5);
      // silent: the sound is let go, with what was already planned (none of it comes back when it starts again)
      const c = ctx;
      window.setTimeout(() => {
        if (on || ctx !== c) return;
        void c.close();
        document.removeEventListener('visibilitychange', onVisibility);
        ctx = null;
        players = null;
        loading = null;
      }, 1700);
    },
    playing: () => on,
  };
}

/** A recording of the music, for listening to it outside the game: so many seconds, faded in and out. */
export async function recordMusic(seconds: number, sampleRate = 44100): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const players = band(ctx, await loadSamplers(ctx), 0.2);
  players.master.gain.setValueAtTime(0, 0);
  players.master.gain.linearRampToValueAtTime(LEVEL, 4);
  players.master.gain.setValueAtTime(LEVEL, seconds - 4);
  players.master.gain.linearRampToValueAtTime(0, seconds);
  players.until(seconds);
  return ctx.startRendering();
}

let shared: Music | null = null;
/** The one music of the page (going back to the home page and into a game must not start a second one). */
export const theMusic = (): Music => (shared ??= createMusic());

/** Whether the page has been touched yet (browsers let sound start only after that). */
export const canSound = () => !!(navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
