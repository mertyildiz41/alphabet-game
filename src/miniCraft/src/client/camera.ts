// First-person camera: yaw/pitch Euler angles. Position is the eye.

import type { Vec3 } from '../core/vector.js';
import { vec3, normalize, cross } from '../core/vector.js';

const UP: Vec3 = vec3(0, 1, 0);

export class FPSCamera {
  /** Eye position in world space (set each frame from the player's feet + eye height). */
  public position: Vec3 = vec3(0, 70, 0);
  public yaw = 0;   // around Y
  public pitch = 0;  // around X

  look(deltaX: number, deltaY: number, sensitivity = 0.0022): void {
    this.yaw -= deltaX * sensitivity;
    this.pitch -= deltaY * sensitivity;
    this.pitch = Math.max(-Math.PI / 2 + 0.001, Math.min(Math.PI / 2 - 0.001, this.pitch));
  }

  /** Full 3D look direction (used for aiming the raycast). */
  getForward(): Vec3 {
    const cosPitch = Math.cos(this.pitch);
    return normalize({
      x: Math.sin(this.yaw) * cosPitch,
      y: Math.sin(this.pitch),
      z: Math.cos(this.yaw) * cosPitch,
    });
  }

  /** Horizontal forward (yaw only) — used for walking so pitch doesn't affect speed. */
  getForwardFlat(): Vec3 {
    return normalize({ x: Math.sin(this.yaw), y: 0, z: Math.cos(this.yaw) });
  }

  /** Horizontal right, perpendicular to forward. */
  getRight(): Vec3 {
    return normalize(cross(this.getForwardFlat(), UP));
  }
}
