// Ambient Occlusion for voxel mesh vertices.
// For each face vertex, checks 3 neighboring block positions (two flanks
// and one diagonal) to determine how occluded that corner is.
//
// Usage from mesh-builder: call aoFactor(wx, y, wz, aoDiags, getBlock)
// where aoDiags comes from the precomputed FACES array.

import { CHUNK_HEIGHT, isOpaqueBlock } from '../core/constants.js';

/** World-space block lookup (same type as mesh-builder's BlockGetter). */
export type BlockGetter = (wx: number, wy: number, wz: number) => number;

/**
 * Compute AO shade multiplier (0‒1) for one vertex corner.
 *
 * For each of the 3 diag offsets, test whether the block at
 * (wx + dx, y + dy, wz + dz) is opaque.  Each hit darkens the
 * vertex by ~22 %, so 0 hits = 1.0,  3 hits = 0.34.
 *
 * The block directly in front of the face (along `dir`) is known
 * non-opaque — otherwise the face wouldn't be emitted at all.
 */
export function aoFactor(
  getBlock: BlockGetter,
  wx: number,
  y: number,
  wz: number,
  diags: readonly (readonly number[])[],
): number {
  let hits = 0;
  for (const [dx, dy, dz] of diags) {
    const ny = y + dy;
    if (ny < 0 || ny >= CHUNK_HEIGHT) continue;
    if (isOpaqueBlock(getBlock(wx + dx, ny, wz + dz))) hits++;
  }
  return 1 - hits * 0.22;
}