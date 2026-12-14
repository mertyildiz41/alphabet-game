#!/usr/bin/env node
/**
 * MiniCraft PS3 <-> PC <-> Web Cross-Play Bridge Server (Zero Dependencies)
 *
 * - TCP :7777  -> PS3 Native Homebrew (PSL1GHT) & PC Native (SDL2/OpenGL)
 * - WS  :8080  -> Web Browser / GitHub Pages client (same ASCII line protocol)
 * - HTTP :8080 -> Optionally serves ../web/index.html locally
 */

const net = require('net');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const TCP_PORT = Number(process.env.TCP_PORT || 7777);
const WS_PORT = Number(process.env.WS_PORT || 8080);

const WORLD_SIZE_X = 256;
const WORLD_SIZE_Y = 32;
const WORLD_SIZE_Z = 256;

let nextPlayerId = 1;

/** @type {Map<number, { id: number, platform: string, name: string, x: number, y: number, z: number, yaw: number, pitch: number, sendLine: (line: string) => void }>} */
const players = new Map();

/** Authoritative block edits applied on top of deterministic world_generate() */
/** @type {Map<string, { x: number, y: number, z: number, blockId: number }>} */
const blockEdits = new Map();

/** Last 10 chat lines replayed to newly joining players */
/** @type {string[]} */
const lastChats = [];

function pushChat(chatLine) {
  lastChats.push(chatLine);
  if (lastChats.length > 10) lastChats.shift();
  broadcast(chatLine, -1);
}

function broadcast(line, excludeId = -1) {
  for (const [id, p] of players.entries()) {
    if (id === excludeId) continue;
    try {
      p.sendLine(line);
    } catch {
      /* client closing */
    }
  }
}

function formatPlayerLine(p) {
  return `PLAYER ${p.id} ${p.platform} ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)} ${p.yaw.toFixed(3)} ${p.pitch.toFixed(3)} ${p.walk.toFixed(2)} ${p.swing.toFixed(2)} ${p.held} ${p.flags}`;
}

function handleClientLine(player, rawLine) {
  const line = rawLine.trim();
  if (!line) return;
  const parts = line.split(/\s+/);
  const cmd = parts[0].toUpperCase();

  if (cmd === 'JOIN') {
    const platform = (parts[1] || 'PC').slice(0, 7).toUpperCase();
    const name = (parts[2] || `Player${player.id}`).slice(0, 16);
    player.platform = platform;
    player.name = name;
    console.log(`[+] Player #${player.id} joined (${platform} / ${name}) — total: ${players.size}`);
    broadcast(formatPlayerLine(player), player.id);
    pushChat(`CHAT SYS Server ${player.name} (${player.platform}) joined`);
    return;
  }

  if (cmd === 'CHAT') {
    const cleanMsg = line
      .slice(4)
      .replace(/[\r\n\t\x00-\x1f]/g, ' ')
      .trim()
      .slice(0, 72);
    if (!cleanMsg) return;
    console.log(`[CHAT] [${player.platform}] ${player.name}: ${cleanMsg}`);
    pushChat(`CHAT ${player.platform} ${player.name} ${cleanMsg}`);
    return;
  }

  if (cmd === 'MOVE' && parts.length >= 6) {
    const x = parseFloat(parts[1]);
    const y = parseFloat(parts[2]);
    const z = parseFloat(parts[3]);
    const yaw = parseFloat(parts[4]);
    const pitch = parseFloat(parts[5]);
    if (![x, y, z, yaw, pitch].every(Number.isFinite)) return;
    const walk = parts.length >= 7 ? parseFloat(parts[6]) : player.walk;
    const swing = parts.length >= 8 ? parseFloat(parts[7]) : 0;
    const held = parts.length >= 9 ? parseInt(parts[8], 10) : player.held;
    const flags = parts.length >= 10 ? parseInt(parts[9], 10) : 0;
    player.x = x;
    player.y = y;
    player.z = z;
    player.yaw = yaw;
    player.pitch = pitch;
    if (Number.isFinite(walk)) player.walk = walk;
    if (Number.isFinite(swing)) player.swing = Math.max(0, Math.min(1, swing));
    if (Number.isInteger(held)) player.held = held;
    if (Number.isInteger(flags)) player.flags = flags;
    broadcast(formatPlayerLine(player), player.id);
    return;
  }

  if (cmd === 'BLOCK' && parts.length >= 5) {
    const x = parseInt(parts[1], 10);
    const y = parseInt(parts[2], 10);
    const z = parseInt(parts[3], 10);
    const blockId = parseInt(parts[4], 10);
    if (
      !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z) || !Number.isInteger(blockId) ||
      x < 0 || x >= WORLD_SIZE_X || y < 1 || y >= WORLD_SIZE_Y || z < 0 || z >= WORLD_SIZE_Z ||
      blockId < 0 || blockId > 11
    ) {
      return;
    }
    blockEdits.set(`${x},${y},${z}`, { x, y, z, blockId });
    broadcast(`BLOCK ${x} ${y} ${z} ${blockId}`, player.id);
  }
}

function registerPlayer(defaultPlatform, sendLine) {
  const id = nextPlayerId++;
  const spawnX = Math.floor(WORLD_SIZE_X / 2) + ((id * 3) % 7) - 3;
  const spawnZ = Math.floor(WORLD_SIZE_Z / 2) + ((id * 5) % 7) - 3;
  const spawnY = 20;

  const player = {
    id,
    platform: defaultPlatform,
    name: `Player${id}`,
    x: spawnX,
    y: spawnY,
    z: spawnZ,
    yaw: 0,
    pitch: 0,
    walk: 0,
    swing: 0,
    held: 255,
    flags: 0,
    sendLine,
  };
  players.set(id, player);

  // Send welcome + current players + all saved block edits
  sendLine(`WELCOME ${id} ${spawnX.toFixed(2)} ${spawnY.toFixed(2)} ${spawnZ.toFixed(2)}`);
  for (const [otherId, other] of players.entries()) {
    if (otherId === id) continue;
    sendLine(formatPlayerLine(other));
  }
  for (const edit of blockEdits.values()) {
    sendLine(`BLOCK ${edit.x} ${edit.y} ${edit.z} ${edit.blockId}`);
  }
  for (const chatLine of lastChats) {
    sendLine(chatLine);
  }
  return player;
}

function unregisterPlayer(player) {
  if (!players.has(player.id)) return;
  players.delete(player.id);
  console.log(`[-] Player #${player.id} (${player.platform}) left — total: ${players.size}`);
  broadcast(`LEAVE ${player.id}`);
}

// ---------------------------------------------------------------------------
// 1. Raw TCP Server (PS3 Native Homebrew + PC Native SDL2/OpenGL)
// ---------------------------------------------------------------------------
const tcpServer = net.createServer((socket) => {
  socket.setNoDelay(true);
  let buf = '';
  const player = registerPlayer('TCP', (line) => {
    if (!socket.destroyed) socket.write(line + '\n');
  });

  socket.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    let nl;
    while ((nl = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      handleClientLine(player, line);
    }
    if (buf.length > 4096) buf = '';
  });

  socket.on('close', () => unregisterPlayer(player));
  socket.on('error', () => unregisterPlayer(player));
});

// ---------------------------------------------------------------------------
// 2. Minimal RFC 6455 WebSocket + HTTP Server (GitHub Pages / Web Client)
// ---------------------------------------------------------------------------
function encodeWsText(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

const httpServer = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    const htmlPath = path.join(__dirname, '..', 'web', 'index.html');
    fs.readFile(htmlPath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('web/index.html not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(data);
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('MiniCraft PS3/PC/Web Cross-Play Server Running\n');
});

httpServer.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  socket.setNoDelay(true);

  const player = registerPlayer('WEB', (line) => {
    if (!socket.destroyed) socket.write(encodeWsText(line));
  });

  let rxBuf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    rxBuf = Buffer.concat([rxBuf, chunk]);
    while (rxBuf.length >= 2) {
      const opcode = rxBuf[0] & 0x0f;
      const masked = (rxBuf[1] & 0x80) !== 0;
      let payloadLen = rxBuf[1] & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (rxBuf.length < 4) return;
        payloadLen = rxBuf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (rxBuf.length < 10) return;
        payloadLen = Number(rxBuf.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (rxBuf.length < offset + maskLen + payloadLen) return;

      const mask = masked ? rxBuf.subarray(offset, offset + 4) : null;
      offset += maskLen;
      const payload = Buffer.from(rxBuf.subarray(offset, offset + payloadLen));
      rxBuf = rxBuf.subarray(offset + payloadLen);

      if (mask) {
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= mask[i & 3];
        }
      }

      if (opcode === 0x8) {
        socket.end();
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        socket.write(Buffer.from([0x8a, 0x00]));
        continue;
      }
      if (opcode === 0x1) {
        const lines = payload.toString('utf8').split('\n');
        for (const l of lines) handleClientLine(player, l);
      }
    }
  });

  socket.on('close', () => unregisterPlayer(player));
  socket.on('error', () => unregisterPlayer(player));
});

function getLanIps() {
  const ips = [];
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const info of entries || []) {
      if (info.family === 'IPv4' && !info.internal) ips.push(info.address);
    }
  }
  return ips;
}

tcpServer.listen(TCP_PORT, '0.0.0.0', () => {
  httpServer.listen(WS_PORT, '0.0.0.0', () => {
    const ips = getLanIps();
    const lan = ips[0] || '127.0.0.1';
    console.log('====================================================');
    console.log('  MiniCraft Cross-Play Server (PS3 + PC + Web)');
    console.log('====================================================');
    console.log(`  PS3 / PC Native (TCP):  ${lan}:${TCP_PORT}`);
    console.log(`  GitHub Web Client (WS): ws://${lan}:${WS_PORT}`);
    console.log(`  Local Web Preview:      http://localhost:${WS_PORT}`);
    console.log('====================================================');
  });
});
