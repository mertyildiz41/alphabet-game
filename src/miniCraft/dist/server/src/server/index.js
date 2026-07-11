// Server entry point. Starts the WebSocket game server.
import { createGameServer } from './server.js';
const PORT = parseInt(process.env.PORT ?? '8080', 10);
const _server = createGameServer(PORT);
console.log(`MiniCraft server listening on ws://localhost:${PORT}`);
// Graceful shutdown
process.on('SIGINT', () => _server.stop());
process.on('SIGTERM', () => _server.stop());
//# sourceMappingURL=index.js.map