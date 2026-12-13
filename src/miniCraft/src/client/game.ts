// Main game loop: physics, input, world updates, rendering.

import { RenderEngine } from './renderer.js';
import { FPSCamera } from './camera.js';
import { InputManager } from './input.js';
import { ClientWorld } from './world.js';
import { Inventory } from './inventory.js';
import { GameUI } from './ui.js';
import { NetworkClient } from './network.js';
import { raycast } from './raycast.js';
import { HandModel } from './hand.js';
import { CharacterModel } from './character.js';
import { RECIPES, craft } from './crafting.js';
import { BlockHighlight, ParticleSystem } from './effects.js';
import { SoundEngine } from './sound.js';
import { SkySystem } from './sky.js';
import {
  moveAndCollide,
  findSpawnY,
  PLAYER_COLLIDER,
} from './physics.js';
import { BLOCK_IDS } from '../core/constants.js';
import type { Vec3 } from '../core/vector.js';

// Tunable player/world parameters.
const GRAVITY = 28;
const JUMP_SPEED = 8.4;
const WALK_SPEED = 4.5;
const SPRINT_SPEED = 6.8;
const FLY_SPEED = 11;
const FLY_VERT_SPEED = 8;
const TERMINAL_VELOCITY = 50;
const VIEW_DISTANCE = 4;     // chunks loaded around the player
const UNLOAD_DISTANCE = 7;   // chunks beyond this are dropped
const SPAWN_SCAN_FROM = 120;

export class Game {
  private renderer: RenderEngine;
  private camera: FPSCamera;
  private input: InputManager;
  private world: ClientWorld;
  private inventory: Inventory;
  private ui: GameUI;
  private network: NetworkClient | null = null;
  private hand: HandModel;
  private character: CharacterModel;
  private highlight: BlockHighlight;
  private particles: ParticleSystem;
  private sound: SoundEngine;
  private sky: SkySystem;
  private remotePlayers: Map<string, CharacterModel> = new Map();
  private thirdPerson = false;
  private readonly THIRD_PERSON_DISTANCE = 4;
  private funFactMode = false;
  private stepTimer = 0;

  private running = false;
  private lastTime = 0;
  private elapsedTime = 0;

  // Player state: feet position + velocity. The eye is feet + eyeHeight.
  private feet: Vec3 = { x: 8, y: 70, z: 8 };
  private velocity: Vec3 = { x: 0, y: 0, z: 0 };
  private onGround = false;
  private fly = false;

  constructor(container: HTMLElement) {
    this.renderer = new RenderEngine();
    this.renderer.mount(container);

    this.hand = new HandModel(this.renderer.scene, this.renderer.camera);

    this.camera = new FPSCamera();
    this.input = new InputManager();
    this.world = new ClientWorld(this.renderer.scene);
    this.inventory = new Inventory();
    this.ui = new GameUI(container);

    // Player character. Hidden in first-person (we're inside its head);
    // shown when toggling to third-person view.
    this.character = new CharacterModel(this.renderer.scene);
    this.character.setVisible(false);

    // Visual & audio feedback + sky atmosphere
    this.highlight = new BlockHighlight(this.renderer.scene);
    this.particles = new ParticleSystem(this.renderer.scene);
    this.sound = new SoundEngine();
    this.sky = new SkySystem(this.renderer.scene);

    // Input wiring.
    this.input.onPlace = () => this.placeBlock();
    this.input.onBreak = () => this.breakBlock();
    this.input.onInventory = () => this.toggleCrafting();
    this.input.onSlotChange = (index) => this.inventory.selectSlot(index);

    // Bring the spawn area online so we can place the player on real ground.
    this.world.updateLoaded(0, 0, VIEW_DISTANCE, UNLOAD_DISTANCE, this.camera.yaw);
    this.feet.y = findSpawnY(
      (x, y, z) => this.world.getBlock(x, y, z),
      this.feet.x,
      this.feet.z,
      SPAWN_SCAN_FROM
    );

    // On-screen touch controls (built only on touch-capable devices).
    this.input.setupTouch(container, this.renderer.getCanvas());
    this.ui.onSelectSlot = (i) => this.selectHotbarSlot(i);
    this.ui.onHideCrafting = () => {
      this.input.setLookEnabled(true);
      this.input.setControlsVisible(true);
    };
    this.ui.onResetWorld = () => {
      this.world.resetSavedEdits();
      this.ui.showToast('World reset!');
    };
  }

  private selectHotbarSlot(i: number): void {
    this.inventory.selectSlot(i);
    this.input.setCurrentSlot(i);
  }

  connect(serverUrl: string): void {
    this.network = new NetworkClient();
    const handlers = this.network.handlers;
    handlers.onInit = (_id, pos) => {
      this.feet.x = pos.x;
      this.feet.y = pos.y;
      this.feet.z = pos.z;
    };
    handlers.onPlayerJoin = (id) => {
      const character = new CharacterModel(this.renderer.scene);
      this.remotePlayers.set(id, character);
    };
    handlers.onPlayerLeave = (id) => {
      const character = this.remotePlayers.get(id);
      if (character) {
        character.dispose();
        this.remotePlayers.delete(id);
      }
    };
    handlers.onPlayerUpdate = (id, pos, rot) => {
      const character = this.remotePlayers.get(id);
      if (character) {
        character.setPosition(pos.x, pos.y, pos.z);
        character.setFacing(rot.y);
        // Update walking animation based on velocity if available
        character.update(this.elapsedTime, false);
      }
    };
    handlers.onBlockChange = (changes) => {
      for (const { x, y, z, blockId } of changes) {
        this.world.setBlock(x, y, z, blockId);
      }
    };
    handlers.onChunkReceived = () => {
      // Server-provided chunk data can be loaded if needed
      // For now we generate locally, but this enables server-authoritative chunks
    };
    this.network.connect(serverUrl);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  stop(): void {
    this.running = false;
  }

  private loop(time: number): void {
    if (!this.running) return;
    const dt = Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;

    this.update(dt);
    this.render();

    requestAnimationFrame((t) => this.loop(t));
  }

  private update(dt: number): void {
    // --- Look ---
    const look = this.input.poll();
    this.camera.look(look.dx, look.dy);

    // --- Fly toggle (edge) ---
    if (this.input.wasPressed('keyf')) {
      this.fly = !this.fly;
      this.velocity.y = 0;
      this.ui.showToast(this.fly ? '✈️ Fly mode ON' : '🚶 Walk mode');
    }

    // --- Fun facts toggle (edge) ---
    if (this.input.wasPressed('keyh')) {
      this.funFactMode = !this.funFactMode;
      this.ui.toggleFunFactMode(this.funFactMode);
      if (this.funFactMode) this.ui.showRandomFunFact();
    }

    // --- Time of day cycle (edge) ---
    if (this.input.wasPressed('keyt')) {
      this.sky.cycleTimeOfDay();
      this.ui.showToast('☀️ Time shifted');
    }

    // --- Sound mute toggle (edge) ---
    if (this.input.wasPressed('keym')) {
      const muted = this.sound.toggleMute();
      this.ui.showToast(muted ? '🔇 Sound muted' : '🔊 Sound ON');
    }

    // --- View toggle: first/third person (edge) ---
    if (this.input.wasPressed('keyv')) {
      this.thirdPerson = !this.thirdPerson;
      this.character.setVisible(this.thirdPerson);
      // In third-person the hand floats between camera and player — hide it.
      this.hand.setVisible(!this.thirdPerson);
    }

    // --- Horizontal wish direction (from yaw only) ---
    const forwardAmt = this.input.state.forward - this.input.state.backward;
    const strafeAmt = this.input.state.right - this.input.state.left;
    const fwd = this.camera.getForwardFlat();
    const right = this.camera.getRight();
    const wishX = fwd.x * forwardAmt + right.x * strafeAmt;
    const wishZ = fwd.z * forwardAmt + right.z * strafeAmt;

    const feetBlock = this.world.getBlock(
      Math.floor(this.feet.x),
      Math.floor(this.feet.y + 0.2),
      Math.floor(this.feet.z)
    );
    const inWater = feetBlock === BLOCK_IDS.WATER;

    if (this.fly) {
      // Free flight: no gravity, space/shift move vertically.
      const speed = (this.input.state.sprint ? SPRINT_SPEED * 1.5 : FLY_SPEED);
      this.velocity.x = wishX * speed;
      this.velocity.z = wishZ * speed;
      this.velocity.y = (this.input.state.jump - this.input.state.crouch) * FLY_VERT_SPEED;
      this.feet.x += this.velocity.x * dt;
      this.feet.y += this.velocity.y * dt;
      this.feet.z += this.velocity.z * dt;
      this.onGround = false;
    } else if (inWater) {
      // Swimming: gentle buoyancy + space to swim up.
      const speed = WALK_SPEED * 0.65;
      const targetVX = wishX * speed;
      const targetVZ = wishZ * speed;
      this.velocity.x += (targetVX - this.velocity.x) * Math.min(1, 6 * dt);
      this.velocity.z += (targetVZ - this.velocity.z) * Math.min(1, 6 * dt);
      if (this.input.state.jump > 0) {
        this.velocity.y = 3.6;
      } else {
        this.velocity.y -= GRAVITY * 0.18 * dt;
        if (this.velocity.y < -2.6) this.velocity.y = -2.6;
      }
      const result = moveAndCollide(
        (x, y, z) => this.world.getBlock(x, y, z),
        this.feet,
        this.velocity,
        PLAYER_COLLIDER,
        dt
      );
      this.feet = result.position;
      this.velocity = result.velocity;
      this.onGround = result.onGround;
    } else {
      // Walking: gravity + collision.
      const speed = this.input.state.sprint ? SPRINT_SPEED : WALK_SPEED;
      // Smoothly approach target horizontal velocity when grounded.
      const targetVX = wishX * speed;
      const targetVZ = wishZ * speed;
      const accel = this.onGround ? 14 : 4;
      this.velocity.x += (targetVX - this.velocity.x) * Math.min(1, accel * dt);
      this.velocity.z += (targetVZ - this.velocity.z) * Math.min(1, accel * dt);

      // Jump (edge-triggered so holding space doesn't auto-bounce forever).
      if (this.onGround && this.input.wasPressed('space')) {
        this.velocity.y = JUMP_SPEED;
        this.onGround = false;
      }

      // Gravity.
      this.velocity.y -= GRAVITY * dt;
      if (this.velocity.y < -TERMINAL_VELOCITY) this.velocity.y = -TERMINAL_VELOCITY;

      const result = moveAndCollide(
        (x, y, z) => this.world.getBlock(x, y, z),
        this.feet,
        this.velocity,
        PLAYER_COLLIDER,
        dt
      );
      this.feet = result.position;
      this.velocity = result.velocity;
      this.onGround = result.onGround;
    }

    // Clamp feet inside world height bounds.
    if (this.feet.y < -10) {
      this.feet.y = SPAWN_SCAN_FROM;
      this.velocity.y = 0;
    }

    // --- Camera follows the eye ---
    this.camera.position = {
      x: this.feet.x,
      y: this.feet.y + PLAYER_COLLIDER.eyeHeight,
      z: this.feet.z,
    };

    if (this.thirdPerson) {
      // Pull the camera back along the look direction so the player's
      // body is visible. Look at the eye so aiming still feels right.
      const fwd = this.camera.getForward();
      const camPos = {
        x: this.camera.position.x - fwd.x * this.THIRD_PERSON_DISTANCE,
        y: this.camera.position.y - fwd.y * this.THIRD_PERSON_DISTANCE + 0.5,
        z: this.camera.position.z - fwd.z * this.THIRD_PERSON_DISTANCE,
      };
      const lookDir = {
        x: this.camera.position.x - camPos.x,
        y: this.camera.position.y - camPos.y,
        z: this.camera.position.z - camPos.z,
      };
      this.renderer.updateCamera(camPos, lookDir);
    } else {
      this.renderer.updateCamera(this.camera.position, this.camera.getForward());
    }

    // --- Streaming: load around the player, unload far chunks ---
    const cx = Math.floor(this.feet.x / 16);
    const cz = Math.floor(this.feet.z / 16);
    this.world.updateLoaded(cx, cz, VIEW_DISTANCE, UNLOAD_DISTANCE, this.camera.yaw);

    // --- Target block highlight + coordinate display ---
    const hit = raycast(
      (x, y, z) => this.world.getBlock(x, y, z),
      this.camera.position,
      this.camera.getForward(),
      6
    );
    if (hit) {
      this.highlight.setTarget(hit.x, hit.y, hit.z);
      this.ui.setCoords(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      this.highlight.hide();
      this.ui.setCoords(this.camera.position.x, this.camera.position.y, this.camera.position.z);
    }

    // --- Sky, clouds, and particle effects ---
    this.sky.update(dt, this.feet.x, this.feet.z);
    this.particles.update(dt);

    // --- Hand + character animation + footsteps ---
    this.elapsedTime += dt;
    const isMoving =
      this.input.state.forward !== 0 ||
      this.input.state.backward !== 0 ||
      this.input.state.left !== 0 ||
      this.input.state.right !== 0;
    const walking = isMoving && this.onGround && !this.fly && !inWater;
    this.hand.setWalking(walking);
    this.hand.update(dt, this.elapsedTime);

    if (walking) {
      this.stepTimer += dt * (this.input.state.sprint ? 1.4 : 1);
      if (this.stepTimer >= 0.36) {
        this.stepTimer = 0;
        this.sound.playStep();
      }
    } else {
      this.stepTimer = 0.25;
    }

    // Update the player's own body (only rendered in third-person).
    this.character.setPosition(this.feet.x, this.feet.y, this.feet.z);
    this.character.setFacing(this.camera.yaw);
    this.character.update(this.elapsedTime, walking);

    // Send position to server if connected.
    if (this.network) {
      this.network.sendMove(
        { x: this.feet.x, y: this.feet.y, z: this.feet.z },
        { x: 0, y: this.camera.yaw, z: this.camera.pitch }
      );
    }

    this.ui.update(this.inventory);
    this.ui.setPlayTime(this.elapsedTime);
    this.ui.setStatus({
      flying: this.fly,
      muted: this.sound.muted,
      underwater: inWater && !this.fly,
      locked: document.pointerLockElement === document.body,
    });
    // Show fun facts periodically when in fun-fact mode
    if (this.funFactMode && Math.random() < 0.01) {
      this.ui.showRandomFunFact();
    }
    this.input.endFrame();
  }

  private render(): void {
    this.renderer.render();
  }

  private placeBlock(): void {
    const hit = raycast(
      (x, y, z) => this.world.getBlock(x, y, z),
      this.camera.position,
      this.camera.getForward(),
      6
    );
    if (!hit) return;

    // Right-click on a crafting table opens the crafting UI instead.
    const hitBlock = this.world.getBlock(hit.x, hit.y, hit.z);
    if (hitBlock === BLOCK_IDS.CRAFTING_TABLE) {
      this.openCrafting();
      return;
    }

    // Need a selected item to place.
    const selected = this.inventory.getSelectedItem();
    if (!selected || selected.count <= 0) return;
    const blockId = selected.blockId;

    const { face } = hit;
    // Place one block outward from the hit face.
    const dx = face === 'west' ? -1 : face === 'east' ? 1 : 0;
    const dy = face === 'bottom' ? -1 : face === 'top' ? 1 : 0;
    const dz = face === 'north' ? -1 : face === 'south' ? 1 : 0;

    const tx = hit.x + dx;
    const ty = hit.y + dy;
    const tz = hit.z + dz;
    if (this.overlapsPlayer(tx, ty, tz)) return;

    this.world.setBlock(tx, ty, tz, blockId);
    this.particles.spawnPlace(tx, ty, tz, blockId);
    this.sound.playPlace();
    // Notify server in multiplayer.
    if (this.network) {
      this.network.sendBlockChange(tx, ty, tz, blockId);
    }
    this.inventory.consumeSelected();
    this.hand.punch();
  }

  private toggleCrafting(): void {
    if (this.ui.isCraftingOpen()) {
      this.ui.hideCrafting();
    } else {
      this.openCrafting();
    }
  }

  private openCrafting(): void {
    // While the menu is up the camera shouldn't rotate and the on-screen
    // touch action buttons would otherwise break blocks behind the menu.
    this.input.setLookEnabled(false);
    this.input.setControlsVisible(false);
    this.ui.showCrafting(
      this.inventory,
      (recipeIndex) => this.onCraft(recipeIndex)
    );
  }

  private onCraft(recipeIndex: number): void {
    const recipe = RECIPES[recipeIndex];
    if (!recipe) return;
    if (craft(this.inventory, recipe)) {
      this.sound.playCraft();
    }
  }

  private breakBlock(): void {
    const hit = raycast(
      (x, y, z) => this.world.getBlock(x, y, z),
      this.camera.position,
      this.camera.getForward(),
      6
    );
    if (!hit) return;
    const blockId = this.world.getBlock(hit.x, hit.y, hit.z);
    // Keep the unbreakable bedrock.
    if (blockId === BLOCK_IDS.BEDROCK) return;
    this.world.setBlock(hit.x, hit.y, hit.z, BLOCK_IDS.AIR);
    this.particles.spawnBreak(hit.x, hit.y, hit.z, blockId);
    this.sound.playBreak();
    // Notify server in multiplayer.
    if (this.network) {
      this.network.sendBlockChange(hit.x, hit.y, hit.z, BLOCK_IDS.AIR);
    }

    // Gather the block into the inventory (skip fluids and air).
    if (
      blockId !== BLOCK_IDS.AIR &&
      blockId !== BLOCK_IDS.WATER &&
      blockId !== BLOCK_IDS.LAVA
    ) {
      this.inventory.addItem(blockId, 1);
    }
    this.hand.punch();
  }

  /** Would placing a block at (x,y,z) intersect the player's AABB? */
  private overlapsPlayer(bx: number, by: number, bz: number): boolean {
    const hw = PLAYER_COLLIDER.width / 2;
    const minX = this.feet.x - hw;
    const maxX = this.feet.x + hw;
    const minY = this.feet.y;
    const maxY = this.feet.y + PLAYER_COLLIDER.height;
    const minZ = this.feet.z - hw;
    const maxZ = this.feet.z + hw;
    return (
      bx + 1 > minX && bx < maxX &&
      by + 1 > minY && by < maxY &&
      bz + 1 > minZ && bz < maxZ
    );
  }
}
