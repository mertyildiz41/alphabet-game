// Network message types for client-server communication.

export interface ClientMessage {
  type: 'JOIN' | 'MOVE' | 'BLOCK_CHANGE' | 'REQUEST_CHUNK';
  position?: { x: number; y: number; z: number };
  rotation?: { x: number; y: number; z: number };
  x?: number;
  y?: number;
  z?: number;
  blockId?: number;
  cx?: number;
  cz?: number;
}

export function parseMessage(data: string): ClientMessage | null {
  try {
    const parsed = JSON.parse(data) as ClientMessage;
    if (!parsed.type) return null;
    return parsed;
  } catch {
    return null;
  }
}
