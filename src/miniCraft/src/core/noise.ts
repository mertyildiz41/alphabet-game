// Deterministic noise for terrain generation (client and server)

function hash(x: number, y: number, z: number): number {
  let h = 0x811c9dc5;
  const data = [x, y, z];
  for (const n of data) {
    h ^= n & 0xff;
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    h ^= (n >> 8) & 0xff;
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    h ^= (n >> 16) & 0xff;
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    h ^= (n >> 24) & 0xff;
    h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
  }
  return (h >>> 0) / 4294967296; // normalize to [0, 1)
}

function lerp(a: number, b: number, t: number): number {
  return a + t * (b - a);
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * 2D value noise with smooth interpolation.
 * @param x World coordinate x
 * @param z World coordinate z
 * @param scale Frequency scale (higher = more detail)
 * @returns Noise value in [0, 1)
 */
export function noise2D(x: number, z: number, scale: number = 1): number {
  const sx = x * scale;
  const sz = z * scale;
  const ix = Math.floor(sx);
  const iz = Math.floor(sz);
  const fx = smooth(sx - ix);
  const fz = smooth(sz - iz);

  const a = hash(ix, iz, 0);
  const b = hash(ix + 1, iz, 0);
  const c = hash(ix, iz + 1, 0);
  const d = hash(ix + 1, iz + 1, 0);

  const ab = lerp(a, b, fx);
  const cd = lerp(c, d, fx);

  return lerp(ab, cd, fz);
}

/**
 * 3D value noise with smooth interpolation.
 * @param x World coordinate x
 * @param y World coordinate y
 * @param z World coordinate z
 * @param scale Frequency scale (higher = more detail)
 * @returns Noise value in [0, 1)
 */
export function noise3D(x: number, y: number, z: number, scale: number = 1): number {
  const sx = x * scale;
  const sy = y * scale;
  const sz = z * scale;
  const ix = Math.floor(sx);
  const iy = Math.floor(sy);
  const iz = Math.floor(sz);
  const fx = smooth(sx - ix);
  const fy = smooth(sy - iy);
  const fz = smooth(sz - iz);

  const c000 = hash(ix, iy, iz);
  const c100 = hash(ix + 1, iy, iz);
  const c010 = hash(ix, iy + 1, iz);
  const c110 = hash(ix + 1, iy + 1, iz);
  const c001 = hash(ix, iy, iz + 1);
  const c101 = hash(ix + 1, iy, iz + 1);
  const c011 = hash(ix, iy + 1, iz + 1);
  const c111 = hash(ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);

  const y0 = lerp(x00, x10, fy);
  const y1 = lerp(x01, x11, fy);

  return lerp(y0, y1, fz);
}

/**
 * Fractal Brownian Motion: layered noise for more natural terrain.
 * @param x World x
 * @param z World z
 * @param octaves Number of noise layers
 * @param persistence Amplitude decay per octave
 * @returns Noise value in [0, 1)
 */
export function fbm2D(x: number, z: number, octaves: number = 4, persistence: number = 0.5): number {
  let total = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxValue = 0;

  for (let i = 0; i < octaves; i++) {
    total += noise2D(x, z, frequency * 0.01) * amplitude;
    maxValue += amplitude;
    amplitude *= persistence;
    frequency *= 2;
  }

  return total / maxValue;
}
