// Server-side player entity.

export interface Player {
  id: string;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  name: string;
  lastActivity: number;
}

export function createPlayer(name: string): Player {
  return {
    id: `p_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    position: { x: 8, y: 70, z: 8 },
    rotation: { x: 0, y: 0, z: 0 },
    name,
    lastActivity: Date.now(),
  };
}