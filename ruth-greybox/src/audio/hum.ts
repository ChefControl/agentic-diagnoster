import { filter, gain, loop, random } from './noise';

/**
 * A few people humming one part.
 *
 * Each singer is a soft, rolled-off glottal wave with its own small detune,
 * slow vibrato, pitch drift and delay. Together they pass through the
 * resonances of a closed mouth: a strong low nasal formant, then two faint
 * ones, with a little breath underneath.
 */
export class Hum {
  readonly output: StereoPannerNode;
  private readonly level: GainNode;
  private readonly pitch: ConstantSourceNode;

  constructor(
    ctx: BaseAudioContext,
    noise: AudioBuffer,
    frequency: number,
    singers: number,
    seed: number,
  ) {
    const rnd = random(seed);
    const between = (a: number, b: number) => a + rnd() * (b - a);

    // One pitch signal drives every singer, so a part moves together.
    this.pitch = ctx.createConstantSource();
    this.pitch.offset.value = frequency;
    this.pitch.start();

    const wave = glottalWave(ctx);
    const throat = gain(ctx, 1 / Math.sqrt(singers));

    for (let i = 0; i < singers; i++) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      osc.frequency.value = 0;
      this.pitch.connect(osc.frequency);
      const spread = singers === 1 ? 0 : (i / (singers - 1)) * 2 - 1;
      osc.detune.value = spread * 7 + between(-2, 2);

      lfo(ctx, between(4.3, 5.2), between(7, 13)).connect(osc.detune);
      lfo(ctx, between(0.09, 0.22), between(4, 7)).connect(osc.detune);

      const swell = gain(ctx, 0.85);
      lfo(ctx, between(0.13, 0.33), 0.13).connect(swell.gain);

      const late = ctx.createDelay(0.1);
      late.delayTime.value = between(0, 0.045);
      osc.connect(swell).connect(late).connect(throat);
      osc.start();
    }

    this.level = gain(ctx, 0);
    const mouth: [BiquadFilterNode, number][] = [
      [filter(ctx, 'lowpass', 420, 0.5), 0.55],
      [filter(ctx, 'bandpass', 270, 1.6), 0.8],
      [filter(ctx, 'bandpass', 1080, 4), 0.42],
      [filter(ctx, 'bandpass', 2250, 5), 0.3],
    ];
    for (const [formant, amount] of mouth) {
      throat.connect(formant).connect(gain(ctx, amount)).connect(this.level);
    }
    loop(ctx, noise)
      .connect(filter(ctx, 'bandpass', 1500, 0.8))
      .connect(gain(ctx, 0.016))
      .connect(this.level);

    this.output = ctx.createStereoPanner();
    this.level.connect(this.output);
  }

  get gain(): AudioParam {
    return this.level.gain;
  }

  get frequency(): AudioParam {
    return this.pitch.offset;
  }

  get pan(): AudioParam {
    return this.output.pan;
  }
}

function lfo(ctx: BaseAudioContext, rate: number, depth: number): GainNode {
  const osc = ctx.createOscillator();
  osc.frequency.value = rate;
  osc.start();
  const amount = gain(ctx, depth);
  osc.connect(amount);
  return amount;
}

/** Harmonics falling at about 11 dB per octave: warm, with nothing to buzz. */
function glottalWave(ctx: BaseAudioContext): PeriodicWave {
  const harmonics = 24;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) imag[n] = 1 / Math.pow(n, 1.8);
  return ctx.createPeriodicWave(real, imag);
}
