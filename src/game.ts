// Pure simulation: no DOM, no canvas, no audio. Distances are in "dial units"
// (1 = the half-size of the playfield), angles in radians, time in seconds.

export const RINGS = [0.26, 0.405, 0.55, 0.695, 0.84] as const;
export const COMBO_STEP = 3;
export const MAX_MULTIPLIER = 8;
export const ARM_TIME = 0.9;
export const HOP_WARNING = 0.9;

const TAU = Math.PI * 2;
const LAST = RINGS.length - 1;
const JUMP_TIME = 0.15;
const DIVE_TIME = 0.32;
const HIT_DISTANCE = 0.045;
const PICKUP_DISTANCE = 0.062;
const HIT_STOP = 0.13;
const RESTART_LOCK = 0.25;
const HOP_TIME = 0.4;
/** Most debris groups each ring may hold; the core stays sparse so dives are fair. */
const RING_CAPS = [1, 2, 2, 3, 3];
/** Each ring turns at its own speed, in alternating directions. */
const RING_SPIN = [0.8, -0.55, 0.65, -0.9, 0.5];

export type State = 'ready' | 'playing' | 'over';
type Pattern = 'single' | 'pair' | 'chain' | 'drifter' | 'hopper';

/** Seconds into a run at which each debris pattern starts appearing. */
const UNLOCKS: [Pattern, number][] = [
  ['single', 0],
  ['pair', 12],
  ['chain', 25],
  ['drifter', 40],
  ['hopper', 60],
];

export interface Debris {
  group: number;
  ring: number;
  offset: number;
  sides: number;
  spin: number;
  age: number;
  life: number;
  armed: boolean;
  swing: number;
  /** Seconds until the next hop, or null when this piece never changes ring. */
  hopIn: number | null;
  hopTo: number;
  hopFrom: number;
  hopAge: number;
}

export interface Spark {
  ring: number;
  offset: number;
  age: number;
  life: number;
}

export type GameEvent =
  | { type: 'start' }
  | { type: 'jump'; ring: number; dive: boolean }
  | { type: 'spark'; x: number; y: number; points: number; multiplier: number; raised: boolean }
  | { type: 'crash'; x: number; y: number }
  | { type: 'over'; score: number };

export const wrap = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rand = (a: number, b: number) => lerp(a, b, Math.random());
const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

export class Game {
  state: State = 'ready';
  time = 0;
  score = 0;
  streak = 0;
  comboLeft = 0;
  hitStop = 0;

  angle = -Math.PI / 2;
  radius: number = RINGS[2];
  ring = 2;
  fromRing = 2;
  /** Progress through the current jump, 0..1; 1 means settled on a ring. */
  jump = 1;

  ringAngles = RINGS.map(() => rand(0, TAU));
  debris: Debris[] = [];
  sparks: Spark[] = [];

  private emit: (e: GameEvent) => void;
  private queued = false;
  private overAge = 0;
  private debrisTimer = 0;
  private sparkTimer = 0;
  private nextGroup = 0;

  constructor(emit: (e: GameEvent) => void) {
    this.emit = emit;
  }

  /** Smooth 0..1 ramp that never quite tops out. */
  get difficulty() {
    return this.state === 'ready' ? 0 : 1 - Math.exp(-this.time / 60);
  }
  get speed() {
    return lerp(1.5, 2.2, this.difficulty);
  }
  get multiplier() {
    return Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.streak / COMBO_STEP));
  }
  get comboWindow() {
    return lerp(6, 4.5, this.difficulty);
  }
  get nextRing() {
    return this.ring === LAST ? 0 : this.ring + 1;
  }
  get jumpTime() {
    return this.fromRing === LAST && this.ring === 0 ? DIVE_TIME : JUMP_TIME;
  }
  /** Where a jump made right now would touch down. */
  get landing() {
    const flight = this.ring === LAST ? DIVE_TIME : JUMP_TIME;
    return { angle: this.angle + this.speed * flight, radius: RINGS[this.nextRing] };
  }

  press() {
    if (this.state === 'playing') {
      if (this.hitStop > 0) return;
      if (this.jump < 1) this.queued = true;
      else this.leap();
    } else if (this.state === 'ready' || this.overAge > RESTART_LOCK) {
      this.start();
    }
  }

  step(dt: number) {
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      if (this.hitStop <= 0) {
        this.state = 'over';
        this.overAge = 0;
        this.emit({ type: 'over', score: this.score });
      }
      return;
    }

    if (this.state === 'over') {
      this.overAge += dt;
      this.turnRings(dt * 0.3);
      return;
    }

    this.turnRings(dt);
    this.moveSatellite(dt);
    if (this.state !== 'playing') return;

    this.time += dt;
    if (this.streak > 0) {
      this.comboLeft -= dt;
      if (this.comboLeft <= 0) this.streak = 0;
    }
    this.updateSparks(dt);
    this.updateDebris(dt);
  }

  debrisAngle(d: Debris) {
    return this.ringAngles[d.ring] + d.offset + d.swing * Math.sin(d.age * 1.5);
  }

  debrisRadius(d: Debris) {
    const t = Math.min(1, d.hopAge / HOP_TIME);
    return lerp(RINGS[d.hopFrom], RINGS[d.ring], t * t * (3 - 2 * t));
  }

  sparkAngle(s: Spark) {
    return this.ringAngles[s.ring] + s.offset;
  }

  private start() {
    this.state = 'playing';
    this.time = this.score = this.streak = this.comboLeft = 0;
    this.angle = -Math.PI / 2;
    this.ring = this.fromRing = 0;
    this.radius = RINGS[0];
    this.jump = 1;
    this.queued = false;
    this.debris = [];
    this.sparks = [];
    this.debrisTimer = 1;
    this.sparkTimer = 0;
    this.emit({ type: 'start' });
  }

  private leap() {
    const dive = this.ring === LAST;
    this.fromRing = this.ring;
    this.ring = this.nextRing;
    this.jump = 0;
    this.emit({ type: 'jump', ring: this.ring, dive });
  }

  private turnRings(dt: number) {
    const pace = lerp(0.25, 0.75, this.difficulty) * dt;
    RING_SPIN.forEach((spin, i) => (this.ringAngles[i] += spin * pace));
  }

  private moveSatellite(dt: number) {
    this.angle += this.speed * dt;
    if (this.jump >= 1) return;
    this.jump = Math.min(1, this.jump + dt / this.jumpTime);
    const t = this.jump;
    this.radius = lerp(RINGS[this.fromRing], RINGS[this.ring], t * t * (3 - 2 * t));
    if (t === 1 && this.queued) {
      this.queued = false;
      this.leap();
    }
  }

  private distanceTo(angle: number, radius: number) {
    return Math.sqrt(
      Math.max(0, radius ** 2 + this.radius ** 2 - 2 * radius * this.radius * Math.cos(angle - this.angle)),
    );
  }

  private updateSparks(dt: number) {
    this.sparks = this.sparks.filter((s) => {
      s.age += dt;
      const angle = this.sparkAngle(s);
      const radius = RINGS[s.ring];
      if (this.distanceTo(angle, radius) < PICKUP_DISTANCE) {
        const before = this.multiplier;
        this.streak++;
        this.comboLeft = this.comboWindow;
        const points = 10 * this.multiplier;
        this.score += points;
        this.emit({
          type: 'spark',
          x: Math.cos(angle) * radius,
          y: Math.sin(angle) * radius,
          points,
          multiplier: this.multiplier,
          raised: this.multiplier > before,
        });
        return false;
      }
      return s.age < s.life;
    });

    this.sparkTimer -= dt;
    if (this.sparkTimer <= 0 && this.sparks.length < 3) {
      this.sparkTimer = 0.7;
      this.spawnSpark();
    }
  }

  private updateDebris(dt: number) {
    for (const d of this.debris) {
      d.age += dt;
      d.hopAge += dt;
      const angle = this.debrisAngle(d);

      // Debris is harmless while it fades in, and never arms right on top of the player.
      if (!d.armed && d.age >= ARM_TIME) {
        const ahead = wrap(angle - this.angle);
        d.armed = d.ring !== this.ring || ahead > 0.9 || ahead < -0.4;
      }

      if (d.hopIn !== null && d.armed) {
        d.hopIn -= dt;
        if (d.hopIn <= 0) {
          d.hopFrom = d.ring;
          d.ring = d.hopTo;
          d.offset = angle - this.ringAngles[d.ring];
          d.hopAge = 0;
          d.hopTo = this.neighbour(d.ring);
          d.hopIn = rand(2.6, 3.6);
        }
      }

      // Jumps pass clean over debris; only a settled satellite can be hit.
      if (d.armed && this.jump >= 1 && this.distanceTo(angle, this.debrisRadius(d)) < HIT_DISTANCE) {
        this.hitStop = HIT_STOP;
        this.emit({ type: 'crash', x: Math.cos(this.angle) * this.radius, y: Math.sin(this.angle) * this.radius });
        return;
      }
    }
    this.debris = this.debris.filter((d) => d.age < d.life);

    this.debrisTimer -= dt;
    if (this.debrisTimer <= 0) {
      this.debrisTimer = lerp(1.5, 0.6, this.difficulty);
      const groups = new Set(this.debris.map((d) => d.group)).size;
      if (groups < Math.floor(lerp(3, 11, this.difficulty))) this.spawnDebris();
    }
  }

  private neighbour(ring: number) {
    // Hoppers stay off the core ring, where dives land.
    return pick([ring - 1, ring + 1].filter((r) => r >= 1 && r <= LAST));
  }

  private spawnDebris() {
    const open = RINGS.map((_, i) => i).filter(
      (i) => new Set(this.debris.filter((d) => d.ring === i).map((d) => d.group)).size < RING_CAPS[i],
    );
    if (!open.length) return;
    // Lean toward the player's ring so parking on one orbit is never safe.
    const ring = open.includes(this.ring) && Math.random() < 0.35 ? this.ring : pick(open);
    const unlocked = UNLOCKS.filter(([, at]) => this.time >= at).map(([p]) => p);
    let pattern = pick(unlocked);
    if (ring === 0 && pattern !== 'drifter') pattern = 'single';

    const spacing = 0.085 / RINGS[ring];
    const shape = { single: [0], pair: [0, Math.PI], chain: [-spacing, 0, spacing], drifter: [0], hopper: [0] }[pattern];

    for (let attempt = 0; attempt < 14; attempt++) {
      const base = rand(0, TAU);
      const offsets = shape.map((o) => base + o);
      const clear = offsets.every((o) =>
        this.debris.every((d) => d.ring !== ring || Math.abs(wrap(d.offset - o)) > 1.15),
      );
      if (!clear) continue;

      const group = this.nextGroup++;
      const life = rand(10, 16);
      const sides = pick([3, 4, 5]);
      const hops = pattern === 'hopper';
      for (const offset of offsets) {
        this.debris.push({
          group, ring, offset, life,
          sides: hops ? 4 : sides,
          spin: rand(-1.2, 1.2),
          age: 0,
          armed: false,
          swing: pattern === 'drifter' ? 0.42 : 0,
          hopIn: hops ? rand(1.6, 2.6) : null,
          hopTo: hops ? this.neighbour(ring) : ring,
          hopFrom: ring,
          hopAge: HOP_TIME,
        });
      }
      return;
    }
  }

  private spawnSpark() {
    const taken = new Set([this.ring, ...this.sparks.map((s) => s.ring)]);
    const ring = pick(RINGS.map((_, i) => i).filter((i) => !taken.has(i)));
    for (let attempt = 0; attempt < 14; attempt++) {
      const offset = rand(0, TAU);
      const clear = this.debris.every((d) => d.ring !== ring || Math.abs(wrap(d.offset - offset)) > 0.2 / RINGS[ring]);
      if (!clear) continue;
      this.sparks.push({ ring, offset, age: 0, life: 9 });
      return;
    }
  }
}
