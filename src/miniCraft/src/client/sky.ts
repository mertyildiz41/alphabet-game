// Atmospheric sky: drifting blocky clouds, orbiting sun/moon, and day-night sky/fog blend.

import * as THREE from 'three';

const CLOUD_HEIGHT = 112;
const CLOUD_SPAN = 220;
const CLOUD_COUNT = 26;
const DAY_DURATION_SECONDS = 300; // 5-minute full day/night cycle

interface CloudPiece {
  mesh: THREE.Mesh;
  offsetX: number;
  offsetZ: number;
  speed: number;
}

const DAY_SKY = new THREE.Color(0x87ceeb);
const SUNSET_SKY = new THREE.Color(0xf29f67);
const NIGHT_SKY = new THREE.Color(0x131b36);

export class SkySystem {
  private scene: THREE.Scene;
  private clouds: CloudPiece[] = [];
  private cloudMat: THREE.MeshBasicMaterial;
  private sunMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  /** Time of day in [0, 1). 0.25 = noon, 0.5 = sunset, 0.75 = midnight, 0.0 = sunrise. */
  private timeOfDay = 0.22;
  private tempColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Fluffy blocky clouds
    this.cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const w = 10 + ((i * 7) % 16);
      const d = 6 + ((i * 11) % 12);
      const geo = new THREE.BoxGeometry(w, 2.4, d);
      const mesh = new THREE.Mesh(geo, this.cloudMat);
      const offsetX = (((i * 73) % CLOUD_SPAN) - CLOUD_SPAN / 2);
      const offsetZ = (((i * 137) % CLOUD_SPAN) - CLOUD_SPAN / 2);
      mesh.position.set(offsetX, CLOUD_HEIGHT + (i % 3) * 1.5, offsetZ);
      scene.add(mesh);
      this.clouds.push({
        mesh,
        offsetX,
        offsetZ,
        speed: 1.4 + (i % 4) * 0.35,
      });
    }

    // Blocky sun & moon
    this.sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(16, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff4a3, fog: false })
    );
    scene.add(this.sunMesh);

    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(11, 11, 11),
      new THREE.MeshBasicMaterial({ color: 0xdce6ff, fog: false })
    );
    scene.add(this.moonMesh);
  }

  /** Advance time of day by a quarter cycle (bound to 'T' key). */
  cycleTimeOfDay(): void {
    this.timeOfDay = (this.timeOfDay + 0.25) % 1;
  }

  update(dt: number, playerX: number, playerZ: number): void {
    this.timeOfDay = (this.timeOfDay + dt / DAY_DURATION_SECONDS) % 1;
    const angle = this.timeOfDay * Math.PI * 2; // 0 = east horizon, PI/2 = zenith

    // Orbit sun & moon around the player so they always stay in the far sky
    const orbitR = 260;
    const sunX = Math.cos(angle) * orbitR;
    const sunY = Math.sin(angle) * orbitR;
    this.sunMesh.position.set(playerX + sunX, 64 + sunY, playerZ - 80);
    this.moonMesh.position.set(playerX - sunX, 64 - sunY, playerZ - 80);

    // Smooth sky & fog color based on sun elevation (-1..1)
    const sunElev = Math.sin(angle);
    if (sunElev >= 0.25) {
      this.tempColor.copy(DAY_SKY);
    } else if (sunElev >= -0.1) {
      const t = (sunElev + 0.1) / 0.35; // 0 at horizon-below, 1 at day
      this.tempColor.copy(SUNSET_SKY).lerp(DAY_SKY, t);
    } else if (sunElev >= -0.35) {
      const t = (sunElev + 0.35) / 0.25;
      this.tempColor.copy(NIGHT_SKY).lerp(SUNSET_SKY, t);
    } else {
      this.tempColor.copy(NIGHT_SKY);
    }

    this.scene.background = this.tempColor.clone();
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this.tempColor);
    }

    // Tint clouds slightly darker at night, warm at sunset
    if (sunElev > 0.2) {
      this.cloudMat.color.setHex(0xffffff);
    } else if (sunElev > -0.15) {
      this.cloudMat.color.setHex(0xffd7b5);
    } else {
      this.cloudMat.color.setHex(0x475275);
    }

    // Drift clouds gently and wrap around player position
    const half = CLOUD_SPAN / 2;
    for (const c of this.clouds) {
      c.offsetX += c.speed * dt;
      if (c.offsetX > half) c.offsetX -= CLOUD_SPAN;
      c.mesh.position.x = playerX + c.offsetX;
      c.mesh.position.z = playerZ + c.offsetZ;
    }
  }
}
