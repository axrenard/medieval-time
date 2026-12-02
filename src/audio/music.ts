// The ambient music (Axel, 02/12): calm and medieval, composed as it plays (melody.ts) with the browser's own sound,
// no recording to load. A lute (or now and then a flute) plays short phrases in D dorian over a harp's arpeggios and a
// soft drone of a fifth, as a hurdy-gurdy would hold it, in the echo of a vaulted hall. It fades in and out, and rests
// while the game's page is hidden.
import { barChord, freqOf, phrase } from './melody';

const BEAT = 60 / 63; // a slow three-time
const BAR = 3 * BEAT;
const LEVEL = 0.85;
/** The harp's notes for a bar: root, fifth, octave (degrees of melody.ts); the drone's two low notes. */
const CHORDS = { D: [-7, -3, 0], C: [-8, -4, -1] } as const;
const DRONE = { D: [-14, -10], C: [-15, -11] } as const;

/** A plucked string (Karplus-Strong): a burst of soft noise ringing in a loop as long as the string, dying away. */
function pluck(ctx: BaseAudioContext, freq: number, seconds: number, damp: number): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * seconds), buf = ctx.createBuffer(1, n, sr), out = buf.getChannelData(0);
  const period = Math.max(2, Math.round(sr / freq)), ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
  for (let i = 1; i < period; i++) ring[i] = (ring[i] + ring[i - 1]) / 2; // a softer attack: a fingertip, not a pick
  let k = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[k], b = ring[(k + 1) % period];
    ring[k] = damp * (a + b) / 2;
    out[i] = a * Math.min(1, (n - i) / (sr * 0.3)); // no click at the end
    k = (k + 1) % period;
  }
  return buf;
}

/** The echo of a vaulted hall: two channels of noise dying away over a few seconds. */
function hall(ctx: BaseAudioContext, seconds = 2.8): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  }
  return buf;
}

/** The players, on a sound context (the speakers, or a recording): the hall, the drone, and what each bar and phrase plays. */
function band(ctx: BaseAudioContext, from: number) {
  const master = ctx.createGain(), bus = ctx.createGain(), verb = ctx.createConvolver(), wet = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  verb.buffer = hall(ctx);
  wet.gain.value = 0.32;
  bus.connect(master);
  bus.connect(verb).connect(wet).connect(master);
  // the drone: a low D and its fifth, soft and dark, breathing slowly
  const filter = ctx.createBiquadFilter(), dg = ctx.createGain(), lfo = ctx.createOscillator(), lfoDepth = ctx.createGain();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  lfo.frequency.value = 0.07;
  lfoDepth.gain.value = 120;
  lfo.connect(lfoDepth).connect(filter.frequency);
  dg.gain.value = 0.05;
  const drone = DRONE.D.map((d, k) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freqOf(d); o.detune.value = k ? 3 : -3; o.connect(filter); o.start(from); return o; });
  filter.connect(dg).connect(bus);
  lfo.start(from);

  const strings = new Map<string, AudioBuffer>();
  const string = (degree: number, seconds: number, damp: number) => {
    const key = `${degree}:${seconds}`;
    let b = strings.get(key);
    if (!b) { b = pluck(ctx, freqOf(degree), seconds, damp); strings.set(key, b); }
    return b;
  };
  const play = (buffer: AudioBuffer, at: number, gain: number) => {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer;
    g.gain.value = gain;
    src.connect(g).connect(bus);
    src.start(at);
  };
  const flute = (freq: number, at: number, dur: number, gain: number) => {
    const o = ctx.createOscillator(), vib = ctx.createOscillator(), depth = ctx.createGain(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = freq;
    vib.frequency.value = 4.8;
    depth.gain.value = freq * 0.004;
    vib.connect(depth).connect(o.frequency);
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.08);
    g.gain.setTargetAtTime(gain * 0.75, at + 0.08, 0.3);
    g.gain.setTargetAtTime(0, at + dur - 0.05, 0.12);
    o.connect(lp).connect(g).connect(bus);
    o.start(at); vib.start(at);
    o.stop(at + dur + 0.8); vib.stop(at + dur + 0.8);
  };

  let bar = 0, nextBar = from, nextPhrase = from + BAR;
  return {
    master,
    /** Plans the music up to this time: the bars (harp, drone), and the phrases (lute or flute) with their rests. */
    until(t: number) {
      while (nextBar < t) {
        const chord = barChord(bar, Math.random), at = nextBar;
        CHORDS[chord].forEach((d, k) => play(string(d, 3.5, 0.997), at + k * BEAT + Math.random() * 0.02, k === 0 ? 0.3 : 0.2));
        DRONE[chord].forEach((d, k) => drone[k].frequency.setTargetAtTime(freqOf(d), at, 0.6));
        bar++;
        nextBar += BAR;
      }
      while (nextPhrase < nextBar) {
        const byFlute = Math.random() < 0.3;
        let at = nextPhrase;
        for (const n of phrase(Math.random)) {
          const dur = n.beats * BEAT, human = Math.random() * 0.025;
          if (byFlute) flute(freqOf(n.degree), at + human, dur, 0.1);
          else play(string(n.degree, 2.6, 0.996), at + human, 0.34 + Math.random() * 0.08);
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
  let ctx: AudioContext | null = null, players: ReturnType<typeof band> | null = null;
  let timer: number | undefined, on = false;
  const onVisibility = () => { if (ctx && on) void (document.hidden ? ctx.suspend() : ctx.resume()); };
  return {
    start() {
      if (on) return;
      on = true;
      if (!ctx) {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        ctx = new Ctx();
        players = band(ctx, ctx.currentTime + 0.2);
        document.addEventListener('visibilitychange', onVisibility);
      }
      void ctx.resume();
      const now = ctx.currentTime, gain = players!.master.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(LEVEL, now + 4);
      const c = ctx;
      const tick = () => players!.until(c.currentTime + 2);
      tick();
      timer = window.setInterval(tick, 250);
    },
    stop() {
      if (!on || !ctx) { on = false; return; }
      on = false;
      window.clearInterval(timer);
      const c = ctx, now = c.currentTime, gain = players!.master.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + 1.5);
      // silent: the sound is let go, with what was already planned (none of it comes back when it starts again)
      window.setTimeout(() => {
        if (on || ctx !== c) return;
        void c.close();
        document.removeEventListener('visibilitychange', onVisibility);
        ctx = null;
        players = null;
      }, 1700);
    },
    playing: () => on,
  };
}

/** A recording of the music, for listening to it outside the game: so many seconds, faded in and out. */
export async function recordMusic(seconds: number, sampleRate = 44100): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const players = band(ctx, 0.2);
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
