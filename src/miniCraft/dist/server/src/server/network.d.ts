export interface ClientMessage {
    type: 'JOIN' | 'MOVE' | 'BLOCK_CHANGE' | 'REQUEST_CHUNK';
    position?: {
        x: number;
        y: number;
        z: number;
    };
    rotation?: {
        x: number;
        y: number;
        z: number;
    };
    x?: number;
    y?: number;
    z?: number;
    blockId?: number;
    cx?: number;
    cz?: number;
}
export declare function parseMessage(data: string): ClientMessage | null;
//# sourceMappingURL=network.d.ts.map