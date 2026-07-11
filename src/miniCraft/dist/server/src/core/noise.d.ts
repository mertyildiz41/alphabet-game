/**
 * 2D value noise with smooth interpolation.
 * @param x World coordinate x
 * @param z World coordinate z
 * @param scale Frequency scale (higher = more detail)
 * @returns Noise value in [0, 1)
 */
export declare function noise2D(x: number, z: number, scale?: number): number;
/**
 * 3D value noise with smooth interpolation.
 * @param x World coordinate x
 * @param y World coordinate y
 * @param z World coordinate z
 * @param scale Frequency scale (higher = more detail)
 * @returns Noise value in [0, 1)
 */
export declare function noise3D(x: number, y: number, z: number, scale?: number): number;
/**
 * Fractal Brownian Motion: layered noise for more natural terrain.
 * @param x World x
 * @param z World z
 * @param octaves Number of noise layers
 * @param persistence Amplitude decay per octave
 * @returns Noise value in [0, 1)
 */
export declare function fbm2D(x: number, z: number, octaves?: number, persistence?: number): number;
//# sourceMappingURL=noise.d.ts.map