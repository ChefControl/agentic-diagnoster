import type { ObjectId } from '../content';
import { Hum } from './hum';
import { fadeTo, filter, gain, hallImpulse, loop, noiseBuffer, random } from './noise';
import { CHORD, hz, PIECE, pieceSeconds } from './score';

const HUM_LEVEL: Record<ObjectId, number> = { photo: 0.14, key: 0.125, sheet: 0.115, tags: 0.105, machine: 0.085 };
const CHOIR_LEVEL = 0.46;

/** Every sound in the room, synthesised. Works in an OfflineAudioContext too. */
export class AudioEngine {
  private readonly out: GainNode;
  private readonly hall: GainNode;
  private readonly noise: AudioBuffer;
  private readonly hums = {} as Record<ObjectId, Hum>;
  private readonly rainLevel: GainNode;
  private readonly choirBus: GainNode;
  private readonly choirParts: { hum: Hum; part: (typeof PIECE.parts)[number] }[] = [];
  private nextLoop: number | null = null;

  constructor(readonly ctx: BaseAudioContext) {
    this.out = gain(ctx, 0.9);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 9;
    limiter.ratio.value = 6;
    this.out.connect(limiter).connect(ctx.destination);

    const reverb = ctx.createConvolver();
    reverb.buffer = hallImpulse(ctx);
    this.hall = gain(ctx, 0.5);
    this.hall.connect(reverb).connect(this.out);

    this.noise = noiseBuffer(ctx, 5, 1);

    let seed = 10;
    for (const [id, note] of Object.entries(CHORD) as [ObjectId, string][]) {
      const hum = new Hum(ctx, this.noise, hz(note), 3, seed++);
      hum.output.connect(this.out);
      hum.output.connect(this.hall);
      this.hums[id] = hum;
    }

    this.choirBus = gain(ctx, 0);
    this.choirBus.connect(this.out);
    this.choirBus.connect(this.hall);
    for (const part of PIECE.parts) {
      if (part.missing) continue;
      const hum = new Hum(ctx, this.noise, hz(part.notes[0][0]!), 4, seed++);
      hum.pan.value = part.pan;
      hum.output.connect(this.choirBus);
      this.choirParts.push({ hum, part });
    }

    this.rainLevel = gain(ctx, 0);
    this.rainLevel.connect(this.out);
    this.buildRain();
  }

  voice(id: ObjectId, on: boolean, fade: number): void {
    fadeTo(this.hums[id].gain, on ? HUM_LEVEL[id] : 0, this.ctx.currentTime, fade);
  }

  /** -1 is hard left, 1 is hard right. Keeps each hum gently at its object. */
  place(id: ObjectId, pan: number): void {
    this.hums[id].pan.setTargetAtTime(pan, this.ctx.currentTime, 0.1);
  }

  rain(level: number, fade: number): void {
    fadeTo(this.rainLevel.gain, level, this.ctx.currentTime, fade);
  }

  /** A phone vibrating on a chair: two dull pulses, felt more than heard. */
  buzz(): void {
    const { ctx } = this;
    for (const start of [0, 0.55]) {
      const at = ctx.currentTime + start;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 148;
      const level = gain(ctx, 0);
      level.gain.setTargetAtTime(0.11, at, 0.02);
      level.gain.setTargetAtTime(0, at + 0.32, 0.03);
      osc.connect(filter(ctx, 'lowpass', 500)).connect(level);
      level.connect(this.out);
      level.connect(this.hall);
      osc.start(at);
      osc.stop(at + 0.6);
    }
  }

  /** The choir breathing in together, about a second. */
  breath(): void {
    const { ctx } = this;
    const rnd = random(77);
    for (let i = 0; i < 6; i++) {
      const at = ctx.currentTime + rnd() * 0.14;
      const length = 0.85 + rnd() * 0.15;
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      const mouth = filter(ctx, 'bandpass', 800, 1.1);
      mouth.frequency.setValueAtTime(700 + rnd() * 200, at);
      mouth.frequency.linearRampToValueAtTime(1700 + rnd() * 500, at + length);
      const level = gain(ctx, 0);
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(0.2, at + length * 0.75);
      level.gain.linearRampToValueAtTime(0, at + length);
      const pan = ctx.createStereoPanner();
      pan.pan.value = rnd() * 1.4 - 0.7;
      source.connect(mouth).connect(level).connect(pan);
      pan.connect(this.out);
      pan.connect(this.hall);
      source.start(at, rnd() * 3);
      source.stop(at + length + 0.05);
    }
  }

  choir(on: boolean, fade: number): void {
    const now = this.ctx.currentTime;
    fadeTo(this.choirBus.gain, on ? CHOIR_LEVEL : 0, now, fade);
    if (on) {
      this.nextLoop = now + 0.05;
      this.update();
    } else {
      this.nextLoop = null;
    }
  }

  /** Call every frame. Writes the next pass of the piece well before it is due. */
  update(): void {
    while (this.nextLoop !== null && this.nextLoop < this.ctx.currentTime + 4) {
      this.schedulePiece(this.nextLoop);
      this.nextLoop += pieceSeconds();
    }
  }

  /** Back to silence, for a fresh visit. */
  reset(fade: number): void {
    for (const id of Object.keys(this.hums) as ObjectId[]) this.voice(id, false, fade);
    this.rain(0, fade);
    this.choir(false, fade);
    const quiet = this.ctx.currentTime + fade;
    for (const { hum } of this.choirParts) {
      hum.gain.cancelScheduledValues(quiet);
      hum.frequency.cancelScheduledValues(quiet);
      hum.gain.setTargetAtTime(0, quiet, 0.05);
    }
  }

  /**
   * The singers never stop between passes; only their pitch and loudness are
   * scheduled. So the loop point is just another note.
   */
  private schedulePiece(start: number): void {
    const beat = 60 / PIECE.bpm;
    for (const { hum, part } of this.choirParts) {
      let t = start;
      let resting = true;
      for (const [note, beats] of part.notes) {
        if (note === null) {
          hum.gain.setTargetAtTime(0, t - 0.12, 0.13);
          resting = true;
        } else if (resting) {
          hum.frequency.setTargetAtTime(hz(note), t - 0.03, 0.015);
          hum.gain.setTargetAtTime(part.level, t, 0.16);
          resting = false;
        } else {
          // Lean out of one note and into the next, on one breath.
          hum.gain.setTargetAtTime(part.level * 0.7, t - 0.14, 0.05);
          hum.frequency.setTargetAtTime(hz(note), t - 0.03, 0.035);
          hum.gain.setTargetAtTime(part.level, t + 0.02, 0.14);
        }
        t += beats * beat;
      }
    }
  }

  private buildRain(): void {
    const { ctx } = this;
    // Steady wash on the roof.
    const wash = loop(ctx, noiseBuffer(ctx, 7, 2));
    wash
      .connect(filter(ctx, 'lowpass', 1100))
      .connect(filter(ctx, 'highpass', 180))
      .connect(gain(ctx, 0.24))
      .connect(this.rainLevel);
    // Finer hiss outside the glass.
    loop(ctx, noiseBuffer(ctx, 5.3, 3))
      .connect(filter(ctx, 'bandpass', 3200, 0.5))
      .connect(gain(ctx, 0.036))
      .connect(this.rainLevel);
    // Separate drops on the sill.
    loop(ctx, this.dropsBuffer())
      .connect(filter(ctx, 'lowpass', 3800))
      .connect(gain(ctx, 0.3))
      .connect(this.rainLevel);
  }

  private dropsBuffer(): AudioBuffer {
    const { sampleRate } = this.ctx;
    const seconds = 11;
    const length = seconds * sampleRate;
    const buffer = this.ctx.createBuffer(2, length, sampleRate);
    const rnd = random(5);
    const channels = [buffer.getChannelData(0), buffer.getChannelData(1)];
    for (let d = 0; d < seconds * 26; d++) {
      const start = Math.floor(rnd() * length);
      const pitch = 700 + rnd() * rnd() * 2600;
      const size = 0.08 + Math.pow(rnd(), 4) * 0.6;
      const side = rnd();
      const decay = 0.004 + rnd() * 0.012;
      const span = Math.floor(decay * 7 * sampleRate);
      for (let i = 0; i < span; i++) {
        const t = i / sampleRate;
        const s = Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t / decay) * Math.min(1, t / 0.001) * size;
        // Wrap, so a drop falling at the end of the loop is not cut off.
        const at = (start + i) % length;
        channels[0][at] += s * (1 - side);
        channels[1][at] += s * side;
      }
    }
    return buffer;
  }
}
