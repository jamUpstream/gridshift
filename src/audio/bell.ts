// A cast bell rings at several inharmonic frequencies. The closest pair
// creates a slow shimmer, while the high partials decay after the impact.
export const strikeInterval = 0.72;
export function bellStrike(rate: number) {
  const samples = new Float32Array(Math.ceil(rate * 1.85));
  // Frequency, peak level, decay time in seconds.
  const modes = [
    [367, 0.056, 0.32],
    [736, 0.145, 0.365],
    [739.4, 0.052, 0.31],
    [1097, 0.069, 0.235],
    [1492, 0.054, 0.24],
    [1956, 0.079, 0.165],
    [2639, 0.038, 0.092],
    [3411, 0.021, 0.055],
    [4397, 0.012, 0.037],
    [242, 0.066, 0.018],
    [3117, 0.036, 0.009],
  ];
  for (const [hz, gain, decay] of modes) {
    const step = (2 * Math.PI * hz) / rate;
    const fall = Math.exp(-1 / (rate * decay));
    let level = gain;
    for (let i = 0; i < samples.length; i++) {
      samples[i] += level * Math.sin(step * i);
      level *= fall;
    }
  }
  // Soft hammer contact, short reflected sound, and a silent buffer boundary.
  const echo = Math.round(0.069 * rate);
  for (let i = 0; i < samples.length; i++) {
    const fade = Math.min(
      1,
      i / (rate * 0.0025),
      (samples.length - i - 1) / (rate * 0.06),
    );
    samples[i] =
      (samples[i] + (i >= echo ? 0.11 * samples[i - echo] : 0)) * fade;
  }
  return samples;
}
