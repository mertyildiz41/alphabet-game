// Procedural 16x16 pixel-art texture atlas for all MiniCraft blocks.
// Generates an offscreen canvas atlas with per-face tile lookup (top, side, bottom).

import * as THREE from 'three';
import { BLOCK_COLORS, BLOCK_IDS } from '../core/constants.js';

const TILE_SIZE = 16;
const ATLAS_COLS = 16;
const ATLAS_ROWS = 8;

export type FaceKind = 'top' | 'side' | 'bottom';

export interface UVRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

/** Deterministic integer hash for crisp pixel noise. */
function pxHash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  if (a < 1) return `rgba(${clampByte(r)},${clampByte(g)},${clampByte(b)},${a})`;
  return `rgb(${clampByte(r)},${clampByte(g)},${clampByte(b)})`;
}

type TilePainter = (ctx: CanvasRenderingContext2D, ox: number, oy: number) => void;

function paintNoisy(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  hex: number,
  variance: number,
  seed: number,
  alpha = 1,
): void {
  const [br, bg, bb] = hexToRgb(hex);
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const n = (pxHash(x, y, seed) - 0.5) * 2 * variance;
      ctx.fillStyle = rgbStr(br + n, bg + n, bb + n, alpha);
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

function paintOre(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  oreHex: number,
  seed: number,
): void {
  paintNoisy(ctx, ox, oy, 0x848484, 18, seed);
  const [or, og, ob] = hexToRgb(oreHex);
  for (let y = 2; y < TILE_SIZE - 2; y++) {
    for (let x = 2; x < TILE_SIZE - 2; x++) {
      const h = pxHash(x, y, seed + 77);
      if (h > 0.84) {
        const d = (pxHash(x + 3, y - 2, seed) - 0.5) * 24;
        ctx.fillStyle = rgbStr(or + d, og + d, ob + d);
        ctx.fillRect(ox + x, oy + y, 1, 1);
        if (h > 0.91 && x + 1 < TILE_SIZE - 1) {
          ctx.fillRect(ox + x + 1, oy + y, 1, 1);
        }
      }
    }
  }
}

function paintBricks(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  brickHex: number,
  mortarHex: number,
  seed: number,
): void {
  paintNoisy(ctx, ox, oy, brickHex, 16, seed);
  const [mr, mg, mb] = hexToRgb(mortarHex);
  ctx.fillStyle = rgbStr(mr, mg, mb);
  for (let row = 0; row < 4; row++) {
    const y = row * 4;
    ctx.fillRect(ox, oy + y, TILE_SIZE, 1);
    const offset = (row % 2) * 4;
    for (let x = offset; x < TILE_SIZE; x += 8) {
      ctx.fillRect(ox + x, oy + y, 1, 4);
    }
  }
}

class TextureAtlas {
  public readonly texture: THREE.CanvasTexture;
  public readonly opaqueMaterial: THREE.MeshBasicMaterial;
  public readonly translucentMaterial: THREE.MeshBasicMaterial;

  private tileIndexByKey = new Map<string, number>();
  private blockFaceTiles = new Map<string, number>();
  private nextTile = 0;
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = ATLAS_COLS * TILE_SIZE;
    this.canvas.height = ATLAS_ROWS * TILE_SIZE;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to create 2D context for block texture atlas');
    }
    this.ctx = ctx;
    this.buildSpecialTiles();

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.needsUpdate = true;

    this.opaqueMaterial = new THREE.MeshBasicMaterial({
      map: this.texture,
      vertexColors: true,
      side: THREE.DoubleSide,
    });

    this.translucentMaterial = new THREE.MeshBasicMaterial({
      map: this.texture,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }

  private registerTile(key: string, painter: TilePainter): number {
    const existing = this.tileIndexByKey.get(key);
    if (existing !== undefined) return existing;
    const idx = this.nextTile++;
    const col = idx % ATLAS_COLS;
    const row = Math.floor(idx / ATLAS_COLS);
    painter(this.ctx, col * TILE_SIZE, row * TILE_SIZE);
    this.tileIndexByKey.set(key, idx);
    return idx;
  }

  private bindBlock(blockId: number, top: number, side: number, bottom: number): void {
    this.blockFaceTiles.set(`${blockId}:top`, top);
    this.blockFaceTiles.set(`${blockId}:side`, side);
    this.blockFaceTiles.set(`${blockId}:bottom`, bottom);
  }

  private bindAll(blockId: number, tile: number): void {
    this.bindBlock(blockId, tile, tile, tile);
  }

  private buildSpecialTiles(): void {
    // Dirt
    const dirt = this.registerTile('dirt', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x865936, 20, 1);
      // Small pebbles
      ctx.fillStyle = '#6c492c';
      ctx.fillRect(ox + 3, oy + 5, 2, 1);
      ctx.fillRect(ox + 11, oy + 12, 2, 2);
      ctx.fillStyle = '#9c714a';
      ctx.fillRect(ox + 7, oy + 9, 2, 1);
    });
    this.bindAll(BLOCK_IDS.DIRT, dirt);

    // Grass top & side
    const grassTop = this.registerTile('grass_top', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x59b246, 22, 2);
    });
    const grassSide = this.registerTile('grass_side', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x865936, 18, 3);
      for (let x = 0; x < TILE_SIZE; x++) {
        const depth = 3 + Math.floor(pxHash(x, 0, 4) * 3);
        for (let y = 0; y < depth; y++) {
          const n = (pxHash(x, y, 5) - 0.5) * 28;
          ctx.fillStyle = rgbStr(88 + n, 178 + n, 70 + n);
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    });
    this.bindBlock(BLOCK_IDS.GRASS, grassTop, grassSide, dirt);

    // Stone & Cobblestone & Stone Bricks
    const stone = this.registerTile('stone', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x868686, 18, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(ox + 2, oy + 4, 5, 1);
      ctx.fillRect(ox + 9, oy + 11, 5, 1);
    });
    this.bindAll(BLOCK_IDS.STONE, stone);

    const cobble = this.registerTile('cobble', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x767676, 26, 7);
      ctx.fillStyle = '#4f4f4f';
      ctx.fillRect(ox, oy + 5, TILE_SIZE, 1);
      ctx.fillRect(ox, oy + 11, TILE_SIZE, 1);
      ctx.fillRect(ox + 5, oy, 1, 6);
      ctx.fillRect(ox + 11, oy + 5, 1, 6);
      ctx.fillRect(ox + 3, oy + 11, 1, 5);
      ctx.fillRect(ox + 12, oy + 11, 1, 5);
    });
    this.bindAll(BLOCK_IDS.COBBLESTONE, cobble);

    const stoneBricks = this.registerTile('stone_bricks', (ctx, ox, oy) => {
      paintBricks(ctx, ox, oy, 0x909090, 0x5d5d5d, 8);
    });
    this.bindAll(BLOCK_IDS.STONE_BRICKS, stoneBricks);

    // Bricks
    const bricks = this.registerTile('bricks', (ctx, ox, oy) => {
      paintBricks(ctx, ox, oy, 0xa84737, 0xc9c2b8, 9);
    });
    this.bindAll(BLOCK_IDS.BRICKS, bricks);

    // Wood Planks
    const planks = this.registerTile('planks', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0xc79c63, 14, 10);
      ctx.fillStyle = '#8d6a3c';
      for (let y = 0; y < TILE_SIZE; y += 4) {
        ctx.fillRect(ox, oy + y, TILE_SIZE, 1);
      }
      ctx.fillRect(ox + 7, oy, 1, 4);
      ctx.fillRect(ox + 13, oy + 4, 1, 4);
      ctx.fillRect(ox + 4, oy + 8, 1, 4);
      ctx.fillRect(ox + 10, oy + 12, 1, 4);
    });
    this.bindAll(BLOCK_IDS.WOOD_PLANKS, planks);

    // Wood Log (bark side + rings top)
    const logSide = this.registerTile('log_side', (ctx, ox, oy) => {
      for (let x = 0; x < TILE_SIZE; x++) {
        const stripe = x % 3 === 0 ? -18 : x % 3 === 1 ? 8 : 0;
        for (let y = 0; y < TILE_SIZE; y++) {
          const n = (pxHash(x, y, 11) - 0.5) * 18 + stripe;
          ctx.fillStyle = rgbStr(110 + n, 78 + n * 0.8, 42 + n * 0.6);
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    });
    const logTop = this.registerTile('log_top', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0xc59f67, 12, 12);
      ctx.strokeStyle = '#6f4e28';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + 1, oy + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      ctx.strokeStyle = '#9a7542';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + 4, oy + 4, TILE_SIZE - 8, TILE_SIZE - 8);
      ctx.fillStyle = '#7f5d32';
      ctx.fillRect(ox + 7, oy + 7, 2, 2);
    });
    this.bindBlock(BLOCK_IDS.WOOD_LOG, logTop, logSide, logTop);

    // Leaves
    const leaves = this.registerTile('leaves', (ctx, ox, oy) => {
      for (let y = 0; y < TILE_SIZE; y++) {
        for (let x = 0; x < TILE_SIZE; x++) {
          const h = pxHash(x, y, 13);
          if (h < 0.22) {
            ctx.fillStyle = '#1c5f20';
          } else if (h < 0.65) {
            ctx.fillStyle = '#2e8b32';
          } else {
            ctx.fillStyle = '#44a942';
          }
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    });
    this.bindAll(BLOCK_IDS.LEAVES, leaves);

    // Sand & Clay
    const sand = this.registerTile('sand', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0xe8d59e, 16, 14);
    });
    this.bindAll(BLOCK_IDS.SAND, sand);

    const clay = this.registerTile('clay', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x9fa9b8, 14, 15);
    });
    this.bindAll(BLOCK_IDS.CLAY, clay);

    // Ores
    this.bindAll(BLOCK_IDS.COAL_ORE, this.registerTile('coal_ore', (c, x, y) => paintOre(c, x, y, 0x222222, 16)));
    this.bindAll(BLOCK_IDS.IRON_ORE, this.registerTile('iron_ore', (c, x, y) => paintOre(c, x, y, 0xd8af93, 17)));
    this.bindAll(BLOCK_IDS.GOLD_ORE, this.registerTile('gold_ore', (c, x, y) => paintOre(c, x, y, 0xfcee4b, 18)));
    this.bindAll(BLOCK_IDS.DIAMOND_ORE, this.registerTile('diamond_ore', (c, x, y) => paintOre(c, x, y, 0x4ae8e0, 19)));

    // Bedrock
    const bedrock = this.registerTile('bedrock', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x3a3a3a, 34, 20);
    });
    this.bindAll(BLOCK_IDS.BEDROCK, bedrock);

    // Crafting Table
    const craftTop = this.registerTile('craft_top', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0xb8844c, 12, 21);
      ctx.fillStyle = '#5c3c1e';
      ctx.fillRect(ox, oy, TILE_SIZE, 1);
      ctx.fillRect(ox, oy + 15, TILE_SIZE, 1);
      ctx.fillRect(ox, oy, 1, TILE_SIZE);
      ctx.fillRect(ox + 15, oy, 1, TILE_SIZE);
      // 3x3 grid lines
      ctx.fillRect(ox + 5, oy + 1, 1, 14);
      ctx.fillRect(ox + 10, oy + 1, 1, 14);
      ctx.fillRect(ox + 1, oy + 5, 14, 1);
      ctx.fillRect(ox + 1, oy + 10, 14, 1);
    });
    const craftSide = this.registerTile('craft_side', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0xa8743f, 12, 22);
      ctx.fillStyle = '#5c3c1e';
      ctx.fillRect(ox, oy, TILE_SIZE, 2);
      ctx.fillRect(ox + 7, oy + 2, 2, 14);
      // Little saw & hammer silhouettes
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(ox + 3, oy + 5, 2, 6);
      ctx.fillRect(ox + 11, oy + 5, 3, 2);
      ctx.fillStyle = '#6d4c41';
      ctx.fillRect(ox + 12, oy + 7, 1, 5);
    });
    this.bindBlock(BLOCK_IDS.CRAFTING_TABLE, craftTop, craftSide, planks);

    // Glass
    const glass = this.registerTile('glass', (ctx, ox, oy) => {
      ctx.fillStyle = 'rgba(200, 238, 255, 0.35)';
      ctx.fillRect(ox, oy, TILE_SIZE, TILE_SIZE);
      ctx.strokeStyle = 'rgba(220, 245, 255, 0.9)';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + 0.5, oy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(ox + 3, oy + 3, 3, 1);
      ctx.fillRect(ox + 3, oy + 4, 1, 2);
      ctx.fillRect(ox + 10, oy + 10, 2, 1);
    });
    this.bindAll(BLOCK_IDS.GLASS, glass);

    // Water
    const water = this.registerTile('water', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x2684e8, 14, 23);
      ctx.fillStyle = 'rgba(180, 230, 255, 0.35)';
      ctx.fillRect(ox + 2, oy + 3, 5, 1);
      ctx.fillRect(ox + 9, oy + 9, 5, 1);
      ctx.fillRect(ox + 4, oy + 13, 4, 1);
    });
    this.bindAll(BLOCK_IDS.WATER, water);

    // Cactus
    const cactusSide = this.registerTile('cactus_side', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x2e8b47, 16, 24);
      ctx.fillStyle = '#1e5c2e';
      for (let x = 2; x < TILE_SIZE; x += 4) {
        ctx.fillRect(ox + x, oy, 1, TILE_SIZE);
      }
      ctx.fillStyle = '#d9ead3';
      ctx.fillRect(ox + 1, oy + 4, 1, 1);
      ctx.fillRect(ox + 14, oy + 9, 1, 1);
      ctx.fillRect(ox + 5, oy + 12, 1, 1);
    });
    const cactusTop = this.registerTile('cactus_top', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x3aa154, 14, 25);
      ctx.strokeStyle = '#1e5c2e';
      ctx.strokeRect(ox + 1.5, oy + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
    });
    this.bindBlock(BLOCK_IDS.CACTUS, cactusTop, cactusSide, cactusTop);

    // Glowstone
    const glowstone = this.registerTile('glowstone', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0xffdf78, 30, 26);
      ctx.fillStyle = '#fff9c4';
      ctx.fillRect(ox + 3, oy + 3, 3, 3);
      ctx.fillRect(ox + 10, oy + 8, 3, 3);
    });
    this.bindAll(BLOCK_IDS.GLOWSTONE, glowstone);

    // Bookshelf
    const bookshelf = this.registerTile('bookshelf', (ctx, ox, oy) => {
      paintNoisy(ctx, ox, oy, 0x8c6239, 10, 27);
      const bookColors = ['#c62828', '#1565c0', '#2e7d32', '#f9a825', '#6a1b9a', '#ef6c00'];
      for (const shelfY of [2, 9]) {
        ctx.fillStyle = '#3e2723';
        ctx.fillRect(ox + 1, oy + shelfY, 14, 5);
        for (let x = 1; x < 15; x += 2) {
          ctx.fillStyle = bookColors[(x + shelfY) % bookColors.length];
          ctx.fillRect(ox + x, oy + shelfY, 2, 5);
        }
      }
    });
    this.bindBlock(BLOCK_IDS.BOOKSHELF, planks, bookshelf, planks);
  }

  /** Get UV coordinates for a block face, lazily generating a noisy tile if needed. */
  getFaceUV(blockId: number, face: FaceKind): UVRect {
    let idx = this.blockFaceTiles.get(`${blockId}:${face}`);
    if (idx === undefined) {
      const hex = BLOCK_COLORS[blockId] ?? 0xffffff;
      idx = this.registerTile(`generic_${blockId}`, (ctx, ox, oy) => {
        paintNoisy(ctx, ox, oy, hex, 16, blockId * 13 + 5);
      });
      this.bindAll(blockId, idx);
      this.texture.needsUpdate = true;
    }
    const col = idx % ATLAS_COLS;
    const row = Math.floor(idx / ATLAS_COLS);
    // Inset slightly by 0.001 to prevent bleeding across neighboring atlas tiles.
    const pad = 0.001;
    const u0 = col / ATLAS_COLS + pad;
    const u1 = (col + 1) / ATLAS_COLS - pad;
    // Canvas y=0 is top, WebGL v=1 is top
    const v1 = 1 - row / ATLAS_ROWS - pad;
    const v0 = 1 - (row + 1) / ATLAS_ROWS + pad;
    return { u0, v0, u1, v1 };
  }
}

let sharedAtlas: TextureAtlas | null = null;

export function getTextureAtlas(): TextureAtlas {
  if (!sharedAtlas) {
    sharedAtlas = new TextureAtlas();
  }
  return sharedAtlas;
}
