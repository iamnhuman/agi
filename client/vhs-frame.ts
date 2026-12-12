// Re-use the decoded portrait and output buffer for the entire hover.
// Each scanline reads a slightly different section of the original tape signal.
export function paintVhsFrame(source: ImageData, output: ImageData, seconds: number, calm: boolean) {
  const {width, height, data: input} = source;
  const pixels = output.data;
  const time = seconds * (calm ? .55 : 1);
  const strength = calm ? .45 : 1;
  const tracking = 1.12 - ((time * .39 + .31) % 1) * 1.24;
  const lock = Math.max(0, 1 - time * 2.4);
  const roll = Math.round(strength * (lock * Math.sin(time * 24) * height * .08 + Math.sin(time * 7)));
  let seed = Math.floor(seconds * 25) + 1;
  function noise() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  for (let y = 0; y < height; y++) {
    const v = y / height;
    const drift = v - tracking + .006 * Math.sin(time * 12);
    const band = Math.max(0, 1 - Math.abs(drift) / .069);
    const bottom = Math.max(0, (v - .958) / .042);
    const damage = strength * (band * band + .8 * bottom);
    const wave = .003 * Math.sin(v * 17 + time * 5) + .002 * Math.sin(v * 75 - time * 11);
    const tear = (.08 * damage + lock * .024 * strength) * (.5 + noise()) * Math.sin(drift * 62 + time * 8);
    const shift = Math.round(width * (strength * wave + tear) + (noise() - .5) * (1 + 11 * damage));
    const bleed = Math.round(width * (.006 + .024 * damage + .005 * lock) * strength);
    const line = ((y + roll + height) % height) * width;
    const gain = (y % 4 === 0 ? .81 : 1.025) + .045 * Math.sin(18 * v + time * 3) + .3 * damage;
    const streak = noise() < .032 + damage * .7 ? Math.floor(noise() * width) : -width;
    const length = width * (.025 + noise() * (.24 + damage * .42));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(width - 1, Math.max(0, x + shift));
      const i = (line + sx) * 4;
      const red = input[(line + Math.max(0, sx - bleed)) * 4];
      const blue = input[(line + Math.min(width - 1, sx + bleed)) * 4 + 2];
      const r = .45 * input[i] + .55 * red;
      const g = input[i + 1];
      const b = .45 * input[i + 2] + .55 * blue;
      const grain = (noise() - .5) * (23 + 190 * damage);
      const dropout = x >= streak && x < streak + length ? (1 - (x - streak) / length) * (80 + 130 * damage) : 0;
      const base = 7 + grain + dropout + .12 * (.3 * r + .6 * g + .1 * b);
      const out = (y * width + x) * 4;
      pixels[out] = base + gain * r * .88;
      pixels[out + 1] = base + gain * g * .90;
      pixels[out + 2] = base + gain * b * .91;
      pixels[out + 3] = input[i + 3];
    }
  }
}
