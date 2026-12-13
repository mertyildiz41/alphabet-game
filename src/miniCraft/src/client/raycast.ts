// Voxel raycasting: step through the grid to find the first solid block.
// Uses a DDA traversal. The reported `face` is the face of the hit block
// that the ray ENTERED through (so placement can offset outward from it).

import { CHUNK_HEIGHT, isSolidBlock } from '../core/constants.js';
import type { Vec3 } from '../core/vector.js';
import { normalize } from '../core/vector.js';

export interface RaycastHit {
  x: number;
  y: number;
  z: number;
  face: 'north' | 'south' | 'east' | 'west' | 'top' | 'bottom';
}

// Face naming convention (matches mesh-builder FACES):
//   north = -Z,  south = +Z,  west = -X,  east = +X,  bottom = -Y,  top = +Y
function faceForStep(axis: 'x' | 'y' | 'z', positive: boolean): RaycastHit['face'] {
  if (axis === 'x') return positive ? 'west' : 'east';
  if (axis === 'y') return positive ? 'bottom' : 'top';
  return positive ? 'north' : 'south';
}

export function raycast(
  getBlock: (x: number, y: number, z: number) => number,
  origin: Vec3,
  direction: Vec3,
  maxDistance = 6
): RaycastHit | null {
  const dir = normalize(direction);
  if (dir.x === 0 && dir.y === 0 && dir.z === 0) return null;

  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const dx = dir.x;
  const dy = dir.y;
  const dz = dir.z;

  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;

  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX = dx > 0 ? (x + 1 - origin.x) / dx : (origin.x - x) / -dx;
  let tMaxY = dy > 0 ? (y + 1 - origin.y) / dy : (origin.y - y) / -dy;
  let tMaxZ = dz > 0 ? (z + 1 - origin.z) / dz : (origin.z - z) / -dz;

  const MAX_STEPS = Math.ceil(maxDistance * 3);

  // lastFace is the face we most recently crossed INTO a cell through.
  // null at the start (origin cell). We set it each time we step.
  let lastFace: RaycastHit['face'] | null = null;

  for (let i = 0; i < MAX_STEPS; i++) {
    if (y >= 0 && y < CHUNK_HEIGHT) {
      const blockId = getBlock(x, y, z);
      if (isSolidBlock(blockId)) {
        let face = lastFace;
        if (face === null) {
          // Origin cell is solid (rare): fall back to the nearest exit face.
          // Whichever boundary is closest ahead determines the face we'd
          // cross, so the offset still points outward from the camera.
          if (tMaxX < tMaxY && tMaxX < tMaxZ) face = faceForStep('x', dx > 0);
          else if (tMaxY < tMaxX && tMaxY < tMaxZ) face = faceForStep('y', dy > 0);
          else face = faceForStep('z', dz > 0);
        }
        return { x, y, z, face };
      }
    }

    // Step to next voxel, recording the face we cross through.
    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        x += stepX;
        tMaxX += tDeltaX;
        lastFace = faceForStep('x', dx > 0);
      } else {
        z += stepZ;
        tMaxZ += tDeltaZ;
        lastFace = faceForStep('z', dz > 0);
      }
    } else {
      if (tMaxY < tMaxZ) {
        y += stepY;
        tMaxY += tDeltaY;
        lastFace = faceForStep('y', dy > 0);
      } else {
        z += stepZ;
        tMaxZ += tDeltaZ;
        lastFace = faceForStep('z', dz > 0);
      }
    }

    const dist = Math.sqrt(
      (x + 0.5 - origin.x) ** 2 +
      (y + 0.5 - origin.y) ** 2 +
      (z + 0.5 - origin.z) ** 2
    );
    if (dist > maxDistance) break;
  }

  return null;
}