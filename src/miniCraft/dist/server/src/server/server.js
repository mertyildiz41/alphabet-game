// WebSocket server for multiplayer.
import { WebSocketServer } from 'ws';
import { ServerWorld } from './world.js';
import { parseMessage } from './network.js';
export function createGameServer(port) {
    const wss = new WebSocketServer({ port });
    const world = new ServerWorld();
    const players = new Map();
    wss.on('connection', (ws) => {
        const player = world.createPlayer();
        players.set(player.id, player);
        // Send initial state
        ws.send(JSON.stringify({
            type: 'INIT',
            id: player.id,
            position: player.position,
        }));
        ws.on('message', (data) => {
            try {
                const raw = data.toString();
                const msg = parseMessage(raw);
                if (!msg)
                    return;
                switch (msg.type) {
                    case 'MOVE': {
                        if (msg.position) {
                            player.position = msg.position;
                            if (msg.rotation)
                                player.rotation = msg.rotation;
                        }
                        break;
                    }
                    case 'BLOCK_CHANGE': {
                        if (msg.x === undefined || msg.y === undefined || msg.z === undefined || msg.blockId === undefined)
                            return;
                        const { x, y, z, blockId } = msg;
                        world.setBlock(x, y, z, blockId);
                        broadcast(wss, JSON.stringify({
                            type: 'BLOCKS_CHANGED',
                            changes: [{ x, y, z, blockId }],
                        }));
                        break;
                    }
                    case 'REQUEST_CHUNK': {
                        if (msg.cx === undefined || msg.cz === undefined)
                            return;
                        const blocks = world.getChunkBlocks(msg.cx, msg.cz);
                        if (blocks) {
                            ws.send(JSON.stringify({ type: 'CHUNK', cx: msg.cx, cz: msg.cz, blocks }));
                        }
                        break;
                    }
                }
            }
            catch (err) {
                console.error('Error handling message:', err);
            }
        });
        ws.on('close', () => {
            world.removePlayer(player.id);
            players.delete(player.id);
            broadcast(wss, JSON.stringify({ type: 'PLAYER_LEAVE', id: player.id }));
        });
    });
    // Tick loop: send player updates
    const tickInterval = setInterval(() => {
        const updates = Array.from(players.values()).map(p => ({
            id: p.id,
            position: p.position,
            rotation: p.rotation,
        }));
        broadcast(wss, JSON.stringify({
            type: 'PLAYER_UPDATE',
            players: updates,
        }));
    }, 50);
    return {
        stop() {
            clearInterval(tickInterval);
            wss.close();
        },
    };
}
function broadcast(wss, message) {
    wss.clients.forEach((client) => {
        if (client.readyState === 1) { // WebSocket.OPEN
            client.send(message);
        }
    });
}
//# sourceMappingURL=server.js.map