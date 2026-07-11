// Shared type definitions used by both client and server

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type BlockFace = 'north' | 'south' | 'east' | 'west' | 'top' | 'bottom';

export interface Block {
  id: number;
  name: string;
  isSolid: boolean;
  isTransparent: boolean;
  color?: number;
  texture?: string;
}

export interface ChunkData {
  cx: number;
  cz: number;
  blocks: Uint8Array; // 16 * 128 * 16 flat array, one byte per block
}

export interface BlockChange {
  x: number;
  y: number;
  z: number;
  blockId: number;
}

export interface PlayerState {
  id: string;
  position: Vec3;
  rotation: Vec3;
  heldBlockId: number;
  selectedSlot: number;
}

export interface ServerWorldUpdate {
  players: PlayerState[];
  blockChanges: BlockChange[];
}

export type Direction = 'up' | 'down' | 'north' | 'south' | 'east' | 'west';

export interface ChunkPos {
  x: number;
  z: number;
}

export interface WorldPos {
  x: number;
  y: number;
  z: number;
}
