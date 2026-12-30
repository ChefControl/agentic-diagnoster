/** Small seeded generator, so buffers are the same every run. */
export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function noiseBuffer(ctx: BaseAudioContext, seconds: number, seed: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(seconds * ctx.sampleRate), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rnd = random(seed);
  for (let i = 0; i < data.length; i++) data[i] = rnd() * 2 - 1;
  return buffer;
}

export function loop(ctx: BaseAudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.start();
  return source;
}

export function filter(
  ctx: BaseAudioContext,
  type: BiquadFilterType,
  frequency: number,
  q = 0.7,
): BiquadFilterNode {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
}

export function gain(ctx: BaseAudioContext, value: number): GainNode {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}

/** Move a parameter smoothly from wherever it is, arriving in about `fade` seconds. */
export function fadeTo(param: AudioParam, value: number, at: number, fade: number): void {
  param.cancelScheduledValues(at);
  param.setTargetAtTime(value, at, Math.max(fade, 0.02) / 4);
}

/** Impulse response for a mid-sized wooden hall: decaying noise that darkens. */
export function hallImpulse(ctx: BaseAudioContext): AudioBuffer {
  const seconds = 2.4;
  const length = Math.floor(seconds * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    const rnd = random(100 + c);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const smoothing = 0.45 - 0.38 * t;
      low += smoothing * (rnd() * 2 - 1 - low);
      data[i] = low * Math.pow(1 - t, 3.2) * Math.min(1, i / (0.012 * ctx.sampleRate));
    }
  }
  return buffer;
}
