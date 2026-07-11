// Build Three.js BufferGeometry from chunk block data.

import * as THREE from 'three';
import { CHUNK_SIZE, CHUNK_HEIGHT, isOpaqueBlock } from '../core/constants.js';
import type { Chunk } from '../core/chunk.js';
import { getBlockColor } from './block-palette.js';
import { aoFactor, type BlockGetter } from './ao.js';

/**
 * Per-face definition. `dir` is the outward normal AND the offset to the
 * neighboring block used for occlusion culling. `brightness` is a baked
 * directional shade. `aoDiags` gives, for each corner vertex, the 3 world
 * offsets from that vertex to the blocks we check for ambient occlusion
 * (left-flank, right-flank, diagonal corner).
 */
const FACES = [
  {
    name: 'north' as const, dir: [0, 0, -1] as const, brightness: 0.8,
    corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] as const,
    aoDiags: [
      [[1, 0, 0], [0, 1, 0], [1, 1, 0]],   // vert 0
      [[-1, 0, 0], [0, 1, 0], [-1, 1, 0]],  // vert 1
      [[-1, 0, 0], [0, -1, 0], [-1, -1, 0]], // vert 2
      [[1, 0, 0], [0, -1, 0], [1, -1, 0]],   // vert 3
    ],
  },
  {
    name: 'south' as const, dir: [0, 0, 1] as const, brightness: 0.8,
    corners: [[1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]] as const,
    aoDiags: [
      [[-1, 0, 0], [0, 1, 0], [-1, 1, 0]],
      [[1, 0, 0], [0, 1, 0], [1, 1, 0]],
      [[1, 0, 0], [0, -1, 0], [1, -1, 0]],
      [[-1, 0, 0], [0, -1, 0], [-1, -1, 0]],
    ],
  },
  {
    name: 'west' as const, dir: [-1, 0, 0] as const, brightness: 0.6,
    corners: [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]] as const,
    aoDiags: [
      [[0, 0, -1], [0, 1, 0], [0, 1, -1]],
      [[0, 0, 1], [0, 1, 0], [0, 1, 1]],
      [[0, 0, 1], [0, -1, 0], [0, -1, 1]],
      [[0, 0, -1], [0, -1, 0], [0, -1, -1]],
    ],
  },
  {
    name: 'east' as const, dir: [1, 0, 0] as const, brightness: 0.6,
    corners: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]] as const,
    aoDiags: [
      [[0, 0, 1], [0, 1, 0], [0, 1, 1]],
      [[0, 0, -1], [0, 1, 0], [0, 1, -1]],
      [[0, 0, -1], [0, -1, 0], [0, -1, -1]],
      [[0, 0, 1], [0, -1, 0], [0, -1, 1]],
    ],
  },
  {
    name: 'bottom' as const, dir: [0, -1, 0] as const, brightness: 0.5,
    corners: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]] as const,
    aoDiags: [
      [[-1, 0, 0], [0, 0, -1], [-1, 0, -1]],
      [[1, 0, 0], [0, 0, -1], [1, 0, -1]],
      [[1, 0, 0], [0, 0, 1], [1, 0, 1]],
      [[-1, 0, 0], [0, 0, 1], [-1, 0, 1]],
    ],
  },
  {
    name: 'top' as const, dir: [0, 1, 0] as const, brightness: 1.0,
    corners: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] as const,
    aoDiags: [
      [[1, 0, 0], [0, 0, -1], [1, 0, -1]],
      [[-1, 0, 0], [0, 0, 1], [-1, 0, 1]],
      [[1, 0, 0], [0, 0, 1], [1, 0, 1]],
      [[-1, 0, 0], [0, 0, -1], [-1, 0, -1]],
    ],
  },
];

export function buildChunkMesh(chunk: Chunk, getBlock: BlockGetter): THREE.Mesh {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const baseX = chunk.cx * CHUNK_SIZE;
  const baseZ = chunk.cz * CHUNK_SIZE;
  let vertexIndex = 0;

  const colorCache = new Map<number, THREE.Color>();
  const getColor = (id: number): THREE.Color => {
    let c = colorCache.get(id);
    if (!c) {
      c = new THREE.Color(getBlockColor(id));
      colorCache.set(id, c);
    }
    return c;
  };

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const blockId = chunk.getBlock(x, y, z);
        if (blockId === 0) continue;

        const base = getColor(blockId);
        const wx = baseX + x;
        const wz = baseZ + z;

        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const ny = y + face.dir[1];
          if (ny >= 0 && ny < CHUNK_HEIGHT && isOpaqueBlock(getBlock(wx + face.dir[0], ny, wz + face.dir[2]))) continue;

          for (let v = 0; v < 4; v++) {
            const corner = face.corners[v];
            const px = x + corner[0];
            const py = y + corner[1];
            const pz = z + corner[2];

            positions.push(px, py, pz);
            normals.push(face.dir[0], face.dir[1], face.dir[2]);

            const ao = aoFactor(getBlock, wx, y, wz, face.aoDiags[v]);
            colors.push(
              base.r * face.brightness * ao,
              base.g * face.brightness * ao,
              base.b * face.brightness * ao
            );
          }

          indices.push(vertexIndex, vertexIndex + 1, vertexIndex + 2,
                       vertexIndex, vertexIndex + 2, vertexIndex + 3);
          vertexIndex += 4;
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = true;
  return mesh;
}