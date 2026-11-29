import { Container, type Sprite } from 'pixi.js';
import type { GameState } from '../sim/types';
import { sprite, type Textures } from './textures';

const MAX_SMOKE = 120;
const MAX_WEATHER = 300;

interface Particle { s: Sprite; life: number; max: number; vx: number; vy: number; grow: number }

/** Chimney smoke, the council fire and falling rain or snow. Pools are capped to stay light on phones. */
export class Effects {
  readonly smoke = new Container({ isRenderGroup: true });
  readonly sky = new Container();
  private puffs: Particle[] = [];
  private drops: (Particle & { kind: 'rain' | 'snow' })[] = [];
  private emitClock = 0;

  constructor(private tex: Textures) {}

  private spawnPuff(x: number, y: number, fire: boolean) {
    let p = this.puffs.find((q) => q.life <= 0);
    if (!p) {
      if (this.puffs.length >= MAX_SMOKE) return;
      p = { s: sprite(this.tex.puff), life: 0, max: 0, vx: 0, vy: 0, grow: 0 };
      this.smoke.addChild(p.s);
      this.puffs.push(p);
    }
    p.s.position.set(x + (Math.random() - 0.5) * 2, y);
    p.max = p.life = fire ? 0.6 + Math.random() * 0.4 : 2.5 + Math.random() * 1.5;
    p.vx = fire ? (Math.random() - 0.5) * 6 : 4 + Math.random() * 3;
    p.vy = fire ? -22 : -11 - Math.random() * 4;
    p.grow = fire ? -0.4 : 0.35;
    p.s.tint = fire ? (Math.random() < 0.5 ? 0xf2a33a : 0xffd36a) : 0xd9d4cc;
    p.s.scale.set(fire ? 0.45 : 0.35);
    p.s.visible = true;
  }

  update(state: GameState, chimneys: Map<number, { x: number; y: number }>, fires: Map<number, { x: number; y: number }>,
    dtMs: number, screen: { width: number; height: number }, winter: boolean): void {
    const dt = dtMs / 1000;
    this.emitClock += dt;
    if (this.emitClock > 0.12) {
      this.emitClock = 0;
      const occupied = new Set(state.villagers.map((v) => v.home));
      for (const [id, p] of chimneys) if (occupied.has(id) && Math.random() < (winter ? 0.6 : 0.3)) this.spawnPuff(p.x, p.y, false);
      for (const p of fires.values()) this.spawnPuff(p.x, p.y - 3, true);
    }
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.s.scale.set(Math.max(0.05, p.s.scale.x + p.grow * dt));
      p.s.alpha = 0.55 * (p.life / p.max);
    }
    this.updateWeather(state, dt, screen);
  }

  private updateWeather(state: GameState, dt: number, screen: { width: number; height: number }) {
    const kind = state.weather === 'rain' ? 'rain' : state.weather === 'snow' || state.weather === 'bitter' ? 'snow' : null;
    const wanted = kind ? (state.weather === 'bitter' ? MAX_WEATHER : MAX_WEATHER * 0.6) : 0;
    while (this.drops.length < wanted && kind) {
      const s = sprite(kind === 'rain' ? this.tex.drop : this.tex.flake);
      s.position.set(Math.random() * screen.width, Math.random() * screen.height);
      this.sky.addChild(s);
      this.drops.push({ s, kind, life: 1, max: 1, vx: 0, vy: 0, grow: 0 });
    }
    while (this.drops.length > wanted || (this.drops.length && this.drops[0].kind !== kind)) this.drops.pop()!.s.destroy();
    for (const d of this.drops) {
      if (d.kind === 'rain') { d.s.x -= 60 * dt; d.s.y += 420 * dt; d.s.alpha = 0.55; }
      else { d.s.x += Math.sin(d.s.y / 40 + d.s.x) * 12 * dt; d.s.y += 45 * dt; d.s.alpha = 0.85; }
      if (d.s.y > screen.height) { d.s.y = -10; d.s.x = Math.random() * (screen.width + 100); }
      if (d.s.x < -20) d.s.x = screen.width + 10;
    }
  }
}
