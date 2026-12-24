// Tiny Web Audio synth. The context is created on the first gesture, as browsers require.

const SCALE = [262, 330, 392, 494, 587];

export class Sound {
  muted: boolean;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  unlock() {
    if (!this.ctx) {
      if (!('AudioContext' in window)) return;
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.01);
  }

  start() {
    this.tone('sine', 196, 392, 0.22, 0.22);
  }

  jump(ring: number, dive: boolean) {
    if (dive) this.tone('triangle', 784, 196, 0.3, 0.26);
    else this.tone('triangle', SCALE[ring] * 0.85, SCALE[ring], 0.09, 0.3);
  }

  spark(multiplier: number, raised: boolean) {
    const base = 660 * 2 ** ((multiplier - 1) / 12);
    this.tone('sine', base, base, 0.09, 0.26);
    this.tone('sine', base * 1.5, base * 1.5, 0.16, 0.22, 0.06);
    if (raised) this.tone('sine', base * 2, base * 2, 0.22, 0.16, 0.12);
  }

  crash() {
    if (!this.ctx || !this.master) return;
    this.tone('square', 170, 38, 0.42, 0.2);
    const { ctx } = this;
    const length = Math.floor(ctx.sampleRate * 0.3);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    const gain = ctx.createGain();
    gain.gain.value = 0.35;
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start();
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, volume: number, delay = 0) {
    if (!this.ctx || !this.master) return;
    const at = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(this.master);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }
}
