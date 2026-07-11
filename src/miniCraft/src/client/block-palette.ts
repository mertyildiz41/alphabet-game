// Client-side block visual properties (colors, materials).

import { BLOCK_COLORS, BLOCK_IDS } from '../core/constants.js';
import * as THREE from 'three';

/** Per-block Three.js material (solid, transparent, emissive). */
export function getBlockMaterial(blockId: number): THREE.MeshStandardMaterial | THREE.MeshBasicMaterial {
  if (blockId === 0) {
    return new THREE.MeshStandardMaterial({ transparent: true, opacity: 0 });
  }

  const color = BLOCK_COLORS[blockId] ?? 0xffffff;

  // Some blocks need special treatment
  if (blockId === BLOCK_IDS.WATER || blockId === BLOCK_IDS.GLASS || blockId === BLOCK_IDS.LEAVES) {
    return new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.6 });
  }

  if (blockId === BLOCK_IDS.LAVA || blockId === BLOCK_IDS.GLOWSTONE) {
    return new THREE.MeshBasicMaterial({ color });
  }

  if (blockId === BLOCK_IDS.LEAVES) {
    return new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.8 });
  }

  return new THREE.MeshStandardMaterial({ color });
}

/** Cached basic materials to avoid recreating them for shared geometry. */
export function getBlockColor(blockId: number): number {
  return BLOCK_COLORS[blockId] ?? 0xffffff;
}
