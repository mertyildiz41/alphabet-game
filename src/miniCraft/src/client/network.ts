// WebSocket client for multiplayer communication.

import type { BlockChange } from '../core/types.js';

type ServerMessage =
  | { type: 'INIT'; id: string; position: { x: number; y: number; z: number } }
  | { type: 'PLAYER_JOIN'; id: string; position: { x: number; y: number; z: number } }
  | { type: 'PLAYER_LEAVE'; id: string }
  | { type: 'PLAYER_UPDATE'; id: string; position: { x: number; y: number; z: number }; rotation: { x: number; y: number; z: number } }
  | { type: 'BLOCKS_CHANGED'; changes: BlockChange[] }
  | { type: 'CHUNK'; cx: number; cz: number; blocks: number[] };

export interface GameNetworking {
  onPlayerJoin: ((id: string) => void) | null;
  onPlayerLeave: ((id: string) => void) | null;
  onPlayerUpdate: ((id: string, position: { x: number; y: number; z: number }, rotation: { x: number; y: number; z: number }) => void) | null;
  onBlockChange: ((changes: BlockChange[]) => void) | null;
  onChunkReceived: ((cx: number, cz: number, blocks: number[]) => void) | null;
  onConnect: (() => void) | null;
  onDisconnect: (() => void) | null;
  onInit: ((id: string, pos: { x: number; y: number; z: number }) => void) | null;
}

export class NetworkClient {
  private ws: WebSocket | null = null;
  private callbacks: GameNetworking = {
    onPlayerJoin: null,
    onPlayerLeave: null,
    onPlayerUpdate: null,
    onBlockChange: null,
    onChunkReceived: null,
    onConnect: null,
    onDisconnect: null,
    onInit: null,
  };

  get handlers() {
    return this.callbacks;
  }

  connect(url: string): void {
    this.ws = new WebSocket(url);

    this.ws.addEventListener('open', () => {
      console.log('Connected to server');
      this.callbacks.onConnect?.();
      this.ws!.send(JSON.stringify({ type: 'JOIN' }));
    });

    this.ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data) as ServerMessage;
        this.handleMessage(msg);
      } catch (err) {
        console.error('Failed to parse server message:', err);
      }
    });

    this.ws.addEventListener('close', () => {
      console.log('Disconnected from server');
      this.callbacks.onDisconnect?.();
    });

    this.ws.addEventListener('error', (err) => {
      console.error('WebSocket error:', err);
    });
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  sendMove(position: { x: number; y: number; z: number }, rotation: { x: number; y: number; z: number }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'MOVE', position, rotation }));
  }

  sendBlockChange(x: number, y: number, z: number, blockId: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'BLOCK_CHANGE', x, y, z, blockId }));
  }

  requestChunk(cx: number, cz: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'REQUEST_CHUNK', cx, cz }));
  }

  private handleMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'INIT': {
        this.callbacks.onInit?.(msg.id, msg.position);
        break;
      }
      case 'PLAYER_JOIN': {
        this.callbacks.onPlayerJoin?.(msg.id);
        break;
      }
      case 'PLAYER_LEAVE': {
        this.callbacks.onPlayerLeave?.(msg.id);
        break;
      }
      case 'PLAYER_UPDATE': {
        this.callbacks.onPlayerUpdate?.(msg.id, msg.position, msg.rotation);
        break;
      }
      case 'BLOCKS_CHANGED': {
        this.callbacks.onBlockChange?.(msg.changes);
        break;
      }
      case 'CHUNK': {
        this.callbacks.onChunkReceived?.(msg.cx, msg.cz, msg.blocks);
        break;
      }
    }
  }
}
