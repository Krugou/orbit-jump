import { ARM_TIME, HOP_WARNING, RINGS, type Debris, type Game, type GameEvent } from './game';
import { strokeText, textAspect } from './vector-text';

const TAU = Math.PI * 2;
const BEZEL = 0.94;
const TRAIL_LIFE = 0.6;

const GROUND = '#0b0c0c';
const LINE = '150, 172, 161';
const SATELLITE = '226, 255, 240';
const SPARK = '255, 196, 92';
const DEBRIS = '255, 98, 82';

interface Particle { x: number; y: number; vx: number; vy: number; age: number; life: number; color: string }
interface Pulse { x: number; y: number; age: number; life: number; size: number; color: string }
interface Label { x: number; y: number; age: number; text: string }

function glowSprite(color: string) {
  const size = 128;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const g = sprite.getContext('2d')!;
  const fill = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fill.addColorStop(0, `rgba(${color}, 0.55)`);
  fill.addColorStop(0.25, `rgba(${color}, 0.2)`);
  fill.addColorStop(0.6, `rgba(${color}, 0.045)`);
  fill.addColorStop(1, `rgba(${color}, 0)`);
  g.fillStyle = fill;
  g.fillRect(0, 0, size, size);
  return sprite;
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private unit = 1;
  private clock = 0;
  private shake = 0;
  private flash = 0;
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private trail: { x: number; y: number; t: number }[] = [];
  private particles: Particle[] = [];
  private pulses: Pulse[] = [];
  private labels: Label[] = [];
  private glow = { satellite: glowSprite(SATELLITE), spark: glowSprite(SPARK), debris: glowSprite(DEBRIS) };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
  }

  resize() {
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.unit = Math.max(40, Math.min(this.width / 2 - 10, this.height / 2 - 16)) / BEZEL;
    document.documentElement.style.setProperty('--dial-bottom', `${this.height / 2 + this.unit * BEZEL}px`);
  }

  handle(e: GameEvent) {
    if (e.type === 'start') {
      this.trail = [];
      this.labels = [];
    } else if (e.type === 'spark') {
      this.pulses.push({ x: e.x, y: e.y, age: 0, life: 0.4, size: e.raised ? 0.16 : 0.1, color: SPARK });
      this.labels.push({ x: e.x, y: e.y, age: 0, text: `+${e.points}` });
      this.burst(e.x, e.y, 9, 0.35, SPARK);
    } else if (e.type === 'crash') {
      this.flash = 1;
      this.shake = this.calm.matches ? 0 : 1;
      this.pulses.push({ x: e.x, y: e.y, age: 0, life: 0.7, size: 0.34, color: DEBRIS });
      this.burst(e.x, e.y, 34, 0.85, SATELLITE);
      this.burst(e.x, e.y, 16, 0.5, DEBRIS);
    }
  }

  private burst(x: number, y: number, count: number, speed: number, color: string) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const v = speed * (0.25 + Math.random() * 0.75);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 0.35 + Math.random() * 0.5, color });
    }
  }

  draw(game: Game, dt: number) {
    const { ctx, unit: u } = this;
    const frozen = game.hitStop > 0;
    this.clock += dt;
    this.advanceEffects(frozen ? 0 : dt);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = GROUND;
    ctx.fillRect(0, 0, this.width, this.height);

    const kick = this.shake ** 2 * Math.min(9, u * 0.03);
    ctx.translate(
      this.width / 2 + Math.sin(this.clock * 91) * kick,
      this.height / 2 + Math.cos(this.clock * 77) * kick,
    );
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const alive = game.state !== 'over';
    const sx = Math.cos(game.angle) * game.radius;
    const sy = Math.sin(game.angle) * game.radius;
    if (alive && !frozen) this.trail.push({ x: sx, y: sy, t: this.clock });
    while (this.trail.length && this.clock - this.trail[0].t > TRAIL_LIFE) this.trail.shift();

    this.drawDial(game, alive);
    this.drawCore(game);
    for (const s of game.sparks) {
      const a = game.sparkAngle(s);
      const fade = Math.min(1, s.age / 0.3) * Math.min(1, (s.life - s.age) / 2);
      this.drawSpark(Math.cos(a) * RINGS[s.ring] * u, Math.sin(a) * RINGS[s.ring] * u, fade, s.age);
    }
    for (const d of game.debris) this.drawDebris(game, d);
    this.drawTrail();
    if (alive) {
      if (game.state === 'playing' && game.jump >= 1 && !frozen) this.drawLanding(game);
      this.drawSatellite(sx * u, sy * u);
    }
    this.drawEffects();
  }

  private advanceEffects(dt: number) {
    this.shake = Math.max(0, this.shake - dt / 0.45);
    this.flash = Math.max(0, this.flash - dt / 0.3);
    const drag = Math.exp(-dt * 2.6);
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
    }
    for (const p of this.pulses) p.age += dt;
    for (const l of this.labels) l.age += dt;
    this.particles = this.particles.filter((p) => p.age < p.life);
    this.pulses = this.pulses.filter((p) => p.age < p.life);
    this.labels = this.labels.filter((l) => l.age < 0.8);
  }

  private drawDial(game: Game, alive: boolean) {
    const { ctx, unit: u } = this;

    // Radar beam: sweeps with the satellite, so it doubles as a sight line for the next jump.
    if (alive) {
      const beam = ctx.createConicGradient(game.angle, 0, 0);
      beam.addColorStop(0, `rgba(${LINE}, 0)`);
      beam.addColorStop(0.8, `rgba(${LINE}, 0)`);
      beam.addColorStop(1, `rgba(${LINE}, 0.1)`);
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.arc(0, 0, BEZEL * u, 0, TAU);
      ctx.arc(0, 0, RINGS[0] * u, 0, TAU, true);
      ctx.fill();
      ctx.strokeStyle = `rgba(${LINE}, 0.16)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(game.angle) * RINGS[0] * u, Math.sin(game.angle) * RINGS[0] * u);
      ctx.lineTo(Math.cos(game.angle) * BEZEL * u, Math.sin(game.angle) * BEZEL * u);
      ctx.stroke();
    }

    // Bezel graduations.
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${LINE}, 0.3)`;
    ctx.beginPath();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU;
      const inner = i % 18 === 0 ? 0.905 : i % 6 === 0 ? 0.918 : 0.93;
      ctx.moveTo(Math.cos(a) * inner * u, Math.sin(a) * inner * u);
      ctx.lineTo(Math.cos(a) * BEZEL * u, Math.sin(a) * BEZEL * u);
    }
    ctx.stroke();

    RINGS.forEach((r, i) => {
      const current = alive && i === game.ring;
      ctx.strokeStyle = `rgba(${LINE}, ${current ? 0.62 : 0.27})`;
      ctx.beginPath();
      ctx.arc(0, 0, r * u, 0, TAU);
      ctx.stroke();

      // Notches travel with the ring and show which way it turns.
      ctx.strokeStyle = `rgba(${LINE}, 0.5)`;
      ctx.beginPath();
      const notches = 3 + i;
      for (let n = 0; n < notches; n++) {
        const a = game.ringAngles[i] + (n / notches) * TAU;
        ctx.moveTo(Math.cos(a) * (r * u - 3), Math.sin(a) * (r * u - 3));
        ctx.lineTo(Math.cos(a) * (r * u + 3), Math.sin(a) * (r * u + 3));
      }
      ctx.stroke();
    });
  }

  private drawCore(game: Game) {
    const { ctx, unit: u } = this;
    if (game.state === 'ready') return;
    const text = String(game.score);
    const height = Math.min(0.12 * u, (0.31 * u) / textAspect(text));
    const combo = game.state === 'playing' && game.streak > 0;
    ctx.strokeStyle = `rgb(${SATELLITE})`;
    ctx.lineWidth = Math.max(1.3, u * 0.005);
    strokeText(ctx, text, 0, combo ? -0.03 * u : 0, height);
    if (!combo) return;

    ctx.strokeStyle = `rgb(${SPARK})`;
    ctx.lineWidth = Math.max(1.1, u * 0.004);
    strokeText(ctx, `×${game.multiplier}`, 0, 0.098 * u, 0.058 * u);
    // Time left to keep the chain alive.
    const left = Math.max(0, game.comboLeft / game.comboWindow);
    ctx.strokeStyle = `rgba(${SPARK}, 0.75)`;
    ctx.beginPath();
    ctx.arc(0, 0, 0.205 * u, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    ctx.stroke();
  }

  private halo(sprite: HTMLCanvasElement, x: number, y: number, radius: number, alpha: number) {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private drawSpark(x: number, y: number, fade: number, age: number) {
    const { ctx, unit: u } = this;
    const beat = 1 + Math.sin(age * 5) * 0.12;
    this.halo(this.glow.spark, x, y, 0.1 * u * beat, fade);
    const r = 0.027 * u * beat;
    ctx.fillStyle = `rgba(${SPARK}, ${fade})`;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const q = i % 2 ? r * 0.36 : r;
      ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    ctx.fill();
  }

  private drawDebris(game: Game, d: Debris) {
    const { ctx, unit: u } = this;
    const a = game.debrisAngle(d);
    const radius = game.debrisRadius(d);
    const x = Math.cos(a) * radius * u;
    const y = Math.sin(a) * radius * u;
    const fade = Math.min(1, d.life - d.age);

    if (d.hopIn !== null && d.armed && d.hopIn < HOP_WARNING) {
      // Telegraph the coming ring change.
      const to = RINGS[d.hopTo] * u;
      ctx.strokeStyle = `rgba(${DEBRIS}, 0.65)`;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(Math.cos(a) * to, Math.sin(a) * to);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    let size = 0.031 * u;
    ctx.lineWidth = Math.max(1.2, u * 0.0045);
    if (d.armed) {
      this.halo(this.glow.debris, x, y, 0.075 * u, 0.7 * fade);
      ctx.fillStyle = `rgba(${DEBRIS}, ${0.3 * fade})`;
      ctx.strokeStyle = `rgba(${DEBRIS}, ${fade})`;
    } else {
      // Still forming: a dashed outline closing in on its final size.
      const t = Math.min(1, d.age / ARM_TIME);
      size *= 1 + (1 - t) * 1.4;
      ctx.fillStyle = 'transparent';
      ctx.strokeStyle = `rgba(${DEBRIS}, ${0.15 + t * 0.4})`;
      ctx.setLineDash([2, 3]);
    }
    ctx.beginPath();
    for (let i = 0; i < d.sides; i++) {
      const v = d.age * d.spin + (i / d.sides) * TAU;
      ctx.lineTo(x + Math.cos(v) * size, y + Math.sin(v) * size);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawTrail() {
    const { ctx, unit: u } = this;
    ctx.lineCap = 'butt';
    for (const [width, alpha] of [[0.034, 0.13], [0.011, 0.75]]) {
      for (let i = 1; i < this.trail.length; i++) {
        const p = this.trail[i - 1];
        const q = this.trail[i];
        const t = 1 - (this.clock - q.t) / TRAIL_LIFE;
        ctx.strokeStyle = `rgba(${SATELLITE}, ${alpha * t * t})`;
        ctx.lineWidth = Math.max(0.6, width * u * (0.3 + 0.7 * t));
        ctx.beginPath();
        ctx.moveTo(p.x * u, p.y * u);
        ctx.lineTo(q.x * u, q.y * u);
        ctx.stroke();
      }
    }
    ctx.lineCap = 'round';
  }

  private drawLanding(game: Game) {
    const { ctx, unit: u } = this;
    const { angle, radius } = game.landing;
    ctx.strokeStyle = `rgba(${SATELLITE}, 0.55)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * radius * u, Math.sin(angle) * radius * u, 0.021 * u, 0, TAU);
    ctx.stroke();
  }

  private drawSatellite(x: number, y: number) {
    const { ctx, unit: u } = this;
    this.halo(this.glow.satellite, x, y, 0.13 * u, 1);
    ctx.fillStyle = this.flash > 0 ? '#ffffff' : `rgb(${SATELLITE})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.022 * u * (1 + this.flash * 0.7), 0, TAU);
    ctx.fill();
  }

  private drawEffects() {
    const { ctx, unit: u } = this;
    for (const p of this.pulses) {
      const t = p.age / p.life;
      ctx.strokeStyle = `rgba(${p.color}, ${(1 - t) ** 1.5})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x * u, p.y * u, p.size * u * (1 - (1 - t) ** 3), 0, TAU);
      ctx.stroke();
    }
    ctx.lineWidth = Math.max(1, u * 0.005);
    for (const p of this.particles) {
      ctx.strokeStyle = `rgba(${p.color}, ${1 - p.age / p.life})`;
      ctx.beginPath();
      ctx.moveTo(p.x * u, p.y * u);
      ctx.lineTo((p.x - p.vx * 0.04) * u, (p.y - p.vy * 0.04) * u);
      ctx.stroke();
    }
    ctx.lineWidth = 1.2;
    for (const l of this.labels) {
      const t = l.age / 0.8;
      ctx.strokeStyle = `rgba(${SPARK}, ${1 - t ** 2})`;
      strokeText(ctx, l.text, l.x * u, (l.y - 0.07 - t * 0.04) * u, Math.max(9, 0.038 * u));
    }
  }
}
