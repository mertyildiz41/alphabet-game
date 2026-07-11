# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MiniCraft is a Web 3D voxel crafting game (like Minecraft without mobs) written in TypeScript. It features a Three.js-based renderer, deterministic terrain generation, block placing/breaking, a hotbar/inventory system, and a WebSocket-based multiplayer server.

## Common Commands

### Development
- `npm run dev` — Start Vite dev server for the client (port 3000)
- `npm run dev:server` — Start the multiplayer WebSocket server with auto-reload (tsx watch, port 8080)
- `npm run server` — Start the server without watch mode
- `npm run typecheck` — Run TypeScript type checking for both client and server
- `npm run lint` — Run ESLint on the entire codebase
- `npm run lint:fix` — Fix auto-fixable lint issues

### Testing
- `npm test` — Run all Vitest tests once
- `npm run test:watch` — Run tests in watch mode
- `npm run test:ui` — Run tests with Vitest UI

### Building
- `npm run build:client` — Build the client for production (Vite, outputs to `dist/client/`)
- `npm run build:server` — Compile server TypeScript to `dist/server/`
- `npm run build` — Build both client and server
- `npm run preview` — Preview the productionWar production client build

## Architecture

### Module Layout

The codebase is split into three modules under `src/`:

- **`src/core/`** — Shared, platform-agnostic logic. Contains world generation, chunk data structures, block definitions, vector math, and noise. This code runs on both the client and the server, so it must remain free of `window`/`document` or Node.js-only APIs.
- **`src/client/`** — Browser-side code. Contains the Three.js renderer, input handling, camera, UI, mesh builders, and the WebSocket network client. The `Game` class in `game.ts` orchestrates the main loop.
- **`src/server/`** — Node.js WebSocket server. Handles multiplayer connections, broadcasts player positions, and authoritatively manages block changes.

### Build System

- **Client** is built with Vite (`vite.config.ts`). It bundles TypeScript for the browser. Vite resolves `@core/*` and `@client/*` aliases.
- **Server** is run directly with `tsx` (which transpiles TypeScript on the fly). It uses standard Node.js resolution. Because of this, server source files use **relative imports** (`../core/...`) rather than path aliases.
- **Type checking** uses two `tsconfig.json` files. The base `tsconfig.json` targets the browser (with `DOM` libs), while `tsconfig.server.json` extends it and targets Node.js (no DOM libs).

### Terrain and World Model

The world is divided into **chunk columns** of size 16×128×16 (`CHUNK_SIZE × CHUNK_HEIGHT × CHUNK_SIZE`).

- Terrain generation is **deterministic** and lives in `src/core/world.ts`. Both the client and server generate the same chunks from the same `(cx, cz)` inputs. This is critical for correctness in multiplayer.
- `ChunkMap` (in `src/core/world.ts`) is the primary storage for loaded chunk data. It contains a `getOrCreate()` method that lazily generates chunks via `generateChunk()`.
- Block IDs and their properties (solid, transparent, color) are defined in `src/core/constants.ts`.

### Rendering

- `src/client/renderer.ts` sets up the Three.js `WebGLRenderer`, `PerspectiveCamera`, `Scene`, and lights.
- `src/client/mesh-builder.ts` creates a `BufferGeometry` for each loaded chunk. It only emits triangles for block faces adjacent to air (occlusion culling), which keeps triangle counts low.
- `ClientWorld` (in `src/client/world.ts`) manages the link between logical chunk data and Three.js `Mesh` instances. When a chunk is modified, `rebuildChunk()` disposes the old mesh and creates a new one.
- `FPSCamera` in `src/client/camera.ts` manages yaw/pitch Euler angles and produces a Three.js-compatible look direction.

### Game Loop and Input

- `Game` (`src/client/game.ts`) runs a `requestAnimationFrame` loop that processes input, updates physics, loads nearby chunks, and renders.
- `InputManager` (`src/client/input.ts`) handles keyboard, mouse, and pointer-lock for FPS look. It exposes a `poll()` method that returns accumulated look deltas.
- Movement is basic physics: WASD for movement, space to jump, shift to sprint, F to toggle fly mode. No complex collision is implemented; players are kept above y=65 (ground).

### Block Interaction (Raycasting)

- The `raycast()` function in `src/client/raycast.ts` performs voxel grid traversal (DDA-style) from the camera along the look direction. It returns the first solid block hit and the face that was intersected.
- **Left-click** breaks a block (sets to air). **Right-click** places the currently selected block type adjacent to the hit face.
- The `Inventory` class (`src/client/inventory.ts`) manages hotbar slots. The hotbar UI reflects the currently selected block.

### Multiplayer Protocol

The server in `src/server/server.ts` uses the `ws` library. Messages are simple JSON objects:

- `JOIN` — Sent by the client after connecting. The server responds with `INIT` (assigns `playerId` and spawn position).
- `MOVE` — Client sends its position/rotation. The server broadcasts `PLAYER_UPDATE` to all connected clients.
- `BLOCK_CHANGE` — When a client places or breaks a block, it sends `BLOCK_CHANGE`. The server validates and broadcasts `BLOCKS_CHANGED`.
- `REQUEST_CHUNK` — Client requests a chunk from the server. The server sends `CHUNK` with the raw block data.

`ServerWorld` (`src/server/world.ts`) is the server-side authoritative world state. It stores block modifications from players and persists them alongside procedurally generated terrain.

### Important Conventions

- Use `.js` extensions in TypeScript imports (e.g., `import { ... } from './chunk.js'`). The project uses `"module": "ESNext"` with `"moduleResolution": "bundler"`, and the final transpilation (via Vite or tsx) handles the resolution.
- Do not add DOM-dependent code to `src/core/` or `src/server/`.
- The server does not use path aliases (like `@core`). Use relative paths.
