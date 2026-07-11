// Server-side player entity.
export function createPlayer(name) {
    return {
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        position: { x: 8, y: 70, z: 8 },
        rotation: { x: 0, y: 0, z: 0 },
        name,
        lastActivity: Date.now(),
    };
}
//# sourceMappingURL=player.js.map