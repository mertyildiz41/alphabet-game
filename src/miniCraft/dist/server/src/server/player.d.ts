export interface Player {
    id: string;
    position: {
        x: number;
        y: number;
        z: number;
    };
    rotation: {
        x: number;
        y: number;
        z: number;
    };
    name: string;
    lastActivity: number;
}
export declare function createPlayer(name: string): Player;
//# sourceMappingURL=player.d.ts.map