// AABB voxel collision and movement.

import { isSolidBlock } from '../core/constants.js';
import type { Vec3 } from '../core/vector.js';

export interface Collider {
  width: number;   // full width across x and z
  height: number;  // full height across y
  eyeHeight: number; // eye offset from feet (sets camera)
}

export const PLAYER_COLLIDER: Collider = {
  width: 0.6,
  height: 1.8,
  eyeHeight: 1.62,
};

/** Max distance moved per collision sub-step, in blocks. Keeps us from tunneling. */
const MAX_STEP = 0.2;
/** Step-up height: lets the player walk up single-block ledges without jumping. */
const STEP_HEIGHT = 0.55;

export type BlockGetter = (x: number, y: number, z: number) => number;

export interface MoveResult {
  position: Vec3;   // feet position
  velocity: Vec3;
  onGround: boolean;
}

/** True if the player's AABB (centered over feet xz, spanning height) hits a solid block. */
function collides(getBlock: BlockGetter, feet: Vec3, collider: Collider): boolean {
  const hw = collider.width / 2;
  const minX = Math.floor(feet.x - hw);
  const maxX = Math.floor(feet.x + hw);
  const minY = Math.floor(feet.y);
  const maxY = Math.floor(feet.y + collider.height);
  const minZ = Math.floor(feet.z - hw);
  const maxZ = Math.floor(feet.z + hw);

  for (let y = minY; y <= maxY; y++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        if (isSolidBlock(getBlock(x, y, z))) return true;
      }
    }
  }
  return false;
}

/**
 * Move `feet` by `velocity * dt` against the voxel world, resolving
 * collisions per axis. Snaps cleanly to the ground (no hovering) and
 * steps up single-block ledges so the player can walk hills.
 */
export function moveAndCollide(
  getBlock: BlockGetter,
  feet: Vec3,
  velocity: Vec3,
  collider: Collider,
  dt: number
): MoveResult {
  const pos: Vec3 = { x: feet.x, y: feet.y, z: feet.z };
  const vel: Vec3 = { x: velocity.x, y: velocity.y, z: velocity.z };
  let onGround = false;

  const maxDisp =
    Math.max(Math.abs(vel.x), Math.abs(vel.y), Math.abs(vel.z)) * dt;
  const steps = Math.max(1, Math.ceil(maxDisp / MAX_STEP));
  const stepDt = dt / steps;

  for (let s = 0; s < steps; s++) {
    // --- X axis (with step-up attempt) ---
    pos.x += vel.x * stepDt;
    if (collides(getBlock, pos, collider)) {
      const raised: Vec3 = { x: pos.x, y: pos.y + STEP_HEIGHT, z: pos.z };
      if (vel.x !== 0 && !collides(getBlock, raised, collider)) {
        pos.y = raised.y; // step up onto the ledge
      } else {
        pos.x -= vel.x * stepDt;
        vel.x = 0;
      }
    }

    // --- Z axis (with step-up attempt) ---
    pos.z += vel.z * stepDt;
    if (collides(getBlock, pos, collider)) {
      const raised: Vec3 = { x: pos.x, y: pos.y + STEP_HEIGHT, z: pos.z };
      if (vel.z !== 0 && !collides(getBlock, raised, collider)) {
        pos.y = raised.y;
      } else {
        pos.z -= vel.z * stepDt;
        vel.z = 0;
      }
    }

    // --- Y axis (snap to ground / ceiling) ---
    const movingDown = vel.y < 0;
    pos.y += vel.y * stepDt;
    if (collides(getBlock, pos, collider)) {
      if (movingDown) {
        // Landed: rest feet on top of the block we penetrated.
        pos.y = Math.floor(pos.y) + 1;
        onGround = true;
      } else {
        // Hit ceiling going up: just stop.
        pos.y -= vel.y * stepDt;
      }
      vel.y = 0;
    }
  }

  return { position: pos, velocity: vel, onGround };
}

/** Find the surface Y (feet rest height) at a world column by scanning down from above. */
export function findSpawnY(getBlock: BlockGetter, x: number, z: number, fromY: number): number {
  for (let y = fromY; y >= 0; y--) {
    if (isSolidBlock(getBlock(Math.floor(x), y, Math.floor(z)))) {
      return y + 1;
    }
  }
  return fromY;
}
