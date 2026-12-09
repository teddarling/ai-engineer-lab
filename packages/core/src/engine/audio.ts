/** The sample rate speech models expect. A mic gives 44.1 or 48 kHz. */
export const SPEECH_SAMPLE_RATE = 16_000;

/**
 * Converts recorded audio to what the model wants: one channel, 16 kHz. Channels are
 * averaged, then resampled with linear interpolation. Do it once, at the edge. A wrong
 * rate gives fast, chipmunk-like audio and nonsense transcripts.
 */
export const toMono16k = (channels: readonly Float32Array[], sampleRate: number): Float32Array => {
  const length = channels[0]?.length ?? 0;
  const mono = new Float32Array(length);
  for (const channel of channels) {
    for (let i = 0; i < length; i++) mono[i] = (mono[i] ?? 0) + (channel[i] ?? 0) / channels.length;
  }
  if (sampleRate === SPEECH_SAMPLE_RATE) return mono;

  const ratio = sampleRate / SPEECH_SAMPLE_RATE;
  const out = new Float32Array(Math.round(length / ratio));
  for (let i = 0; i < out.length; i++) {
    const at = i * ratio;
    const left = Math.floor(at);
    const right = Math.min(left + 1, length - 1);
    const t = at - left;
    out[i] = (mono[left] ?? 0) * (1 - t) + (mono[right] ?? 0) * t;
  }
  return out;
};

/**
 * Cuts quiet audio from both ends. Whisper can invent text on silence ("Thank you for
 * watching"), so don't send it any. Keeps `padMs` around the speech.
 */
export const trimSilence = (
  samples: Float32Array,
  opts: { readonly threshold?: number; readonly padMs?: number } = {},
): Float32Array => {
  const threshold = opts.threshold ?? 0.01;
  const pad = Math.round(((opts.padMs ?? 200) / 1000) * SPEECH_SAMPLE_RATE);
  let start = 0;
  while (start < samples.length && Math.abs(samples[start] ?? 0) < threshold) start++;
  if (start === samples.length) return new Float32Array(0); // all silence
  let end = samples.length;
  while (end > start && Math.abs(samples[end - 1] ?? 0) < threshold) end--;
  return samples.slice(Math.max(start - pad, 0), Math.min(end + pad, samples.length));
};
