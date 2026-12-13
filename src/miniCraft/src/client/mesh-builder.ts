// Build Three.js BufferGeometry from chunk block data using the procedural texture atlas.

import * as THREE from 'three';
import { BLOCK_IDS, CHUNK_SIZE, CHUNK_HEIGHT, isOpaqueBlock } from '../core/constants.js';
import type { Chunk } from '../core/chunk.js';
import { aoFactor, type BlockGetter } from './ao.js';
import { getTextureAtlas, type FaceKind } from './textures.js';

const FACES = [
  {
    name: 'north' as const, kind: 'side' as FaceKind, dir: [0, 0, -1] as const, brightness: 0.84,
    corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] as const,
    aoDiags: [
      [[1, 0, 0], [0, 1, 0], [1, 1, 0]],
      [[-1, 0, 0], [0, 1, 0], [-1, 1, 0]],
      [[-1, 0, 0], [0, -1, 0], [-1, -1, 0]],
      [[1, 0, 0], [0, -1, 0], [1, -1, 0]],
    ],
  },
  {
    name: 'south' as const, kind: 'side' as FaceKind, dir: [0, 0, 1] as const, brightness: 0.84,
    corners: [[1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]] as const,
    aoDiags: [
      [[-1, 0, 0], [0, 1, 0], [-1, 1, 0]],
      [[1, 0, 0], [0, 1, 0], [1, 1, 0]],
      [[1, 0, 0], [0, -1, 0], [1, -1, 0]],
      [[-1, 0, 0], [0, -1, 0], [-1, -1, 0]],
    ],
  },
  {
    name: 'west' as const, kind: 'side' as FaceKind, dir: [-1, 0, 0] as const, brightness: 0.72,
    corners: [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]] as const,
    aoDiags: [
      [[0, 0, -1], [0, 1, 0], [0, 1, -1]],
      [[0, 0, 1], [0, 1, 0], [0, 1, 1]],
      [[0, 0, 1], [0, -1, 0], [0, -1, 1]],
      [[0, 0, -1], [0, -1, 0], [0, -1, -1]],
    ],
  },
  {
    name: 'east' as const, kind: 'side' as FaceKind, dir: [1, 0, 0] as const, brightness: 0.72,
    corners: [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]] as const,
    aoDiags: [
      [[0, 0, 1], [0, 1, 0], [0, 1, 1]],
      [[0, 0, -1], [0, 1, 0], [0, 1, -1]],
      [[0, 0, -1], [0, -1, 0], [0, -1, -1]],
      [[0, 0, 1], [0, -1, 0], [0, -1, 1]],
    ],
  },
  {
    name: 'bottom' as const, kind: 'bottom' as FaceKind, dir: [0, -1, 0] as const, brightness: 0.58,
    corners: [[0, 0, 1], [1, 0, 1], [1, 0, 0], [0, 0, 0]] as const,
    aoDiags: [
      [[-1, 0, 0], [0, 0, -1], [-1, 0, -1]],
      [[1, 0, 0], [0, 0, -1], [1, 0, -1]],
      [[1, 0, 0], [0, 0, 1], [1, 0, 1]],
      [[-1, 0, 0], [0, 0, 1], [-1, 0, 1]],
    ],
  },
  {
    name: 'top' as const, kind: 'top' as FaceKind, dir: [0, 1, 0] as const, brightness: 1.0,
    corners: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] as const,
    aoDiags: [
      [[1, 0, 0], [0, 0, -1], [1, 0, -1]],
      [[-1, 0, 0], [0, 0, 1], [-1, 0, 1]],
      [[1, 0, 0], [0, 0, 1], [1, 0, 1]],
      [[-1, 0, 0], [0, 0, -1], [-1, 0, -1]],
    ],
  },
];

interface MeshBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
  vertexIndex: number;
}

function createBuffers(): MeshBuffers {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [], vertexIndex: 0 };
}

function buildGeometry(buf: MeshBuffers): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
  geometry.setIndex(buf.indices);
  geometry.computeBoundingSphere();
  return geometry;
}

function isTranslucent(blockId: number): boolean {
  return blockId === BLOCK_IDS.WATER || blockId === BLOCK_IDS.GLASS;
}

export function buildChunkMesh(chunk: Chunk, getBlock: BlockGetter): THREE.Group {
  const atlas = getTextureAtlas();
  const opaque = createBuffers();
  const translucent = createBuffers();

  const baseX = chunk.cx * CHUNK_SIZE;
  const baseZ = chunk.cz * CHUNK_SIZE;

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_SIZE; z++) {
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const blockId = chunk.getBlock(x, y, z);
        if (blockId === BLOCK_IDS.AIR) continue;

        const wx = baseX + x;
        const wz = baseZ + z;
        const trans = isTranslucent(blockId);
        const buf = trans ? translucent : opaque;
        const isWater = blockId === BLOCK_IDS.WATER;
        const waterTopLower = isWater && y + 1 < CHUNK_HEIGHT && getBlock(wx, y + 1, wz) === BLOCK_IDS.AIR;

        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const ny = y + face.dir[1];
          const neighbor =
            ny >= 0 && ny < CHUNK_HEIGHT
              ? getBlock(wx + face.dir[0], ny, wz + face.dir[2])
              : BLOCK_IDS.AIR;

          // Cull faces against opaque neighbors, or between identical translucent blocks (e.g. water-to-water)
          if (isOpaqueBlock(neighbor)) continue;
          if (trans && neighbor === blockId) continue;

          const uv = atlas.getFaceUV(blockId, face.kind);
          const uvCoords: ReadonlyArray<readonly [number, number]> = [
            [uv.u0, uv.v0],
            [uv.u1, uv.v0],
            [uv.u1, uv.v1],
            [uv.u0, uv.v1],
          ];

          for (let v = 0; v < 4; v++) {
            const corner = face.corners[v];
            const px = x + corner[0];
            let py = y + corner[1];
            if (waterTopLower && corner[1] === 1) {
              py -= 0.12;
            }
            const pz = z + corner[2];

            buf.positions.push(px, py, pz);
            buf.normals.push(face.dir[0], face.dir[1], face.dir[2]);
            buf.uvs.push(uvCoords[v][0], uvCoords[v][1]);

            const ao = trans ? 1.0 : aoFactor(getBlock, wx, y, wz, face.aoDiags[v]);
            const shade = face.brightness * ao;
            buf.colors.push(shade, shade, shade);
          }

          const vi = buf.vertexIndex;
          buf.indices.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
          buf.vertexIndex += 4;
        }
      }
    }
  }

  const group = new THREE.Group();

  if (opaque.positions.length > 0) {
    const opaqueMesh = new THREE.Mesh(buildGeometry(opaque), atlas.opaqueMaterial);
    opaqueMesh.frustumCulled = true;
    group.add(opaqueMesh);
  }

  if (translucent.positions.length > 0) {
    const transMesh = new THREE.Mesh(buildGeometry(translucent), atlas.translucentMaterial);
    transMesh.frustumCulled = true;
    transMesh.renderOrder = 2;
    group.add(transMesh);
  }

  return group;
}
