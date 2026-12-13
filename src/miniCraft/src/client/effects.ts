// Visual feedback: 3D target block outline and block break/place particle bursts.

import * as THREE from 'three';
import { BLOCK_COLORS } from '../core/constants.js';

/** Wireframe box highlighting the block under the player's crosshair. */
export class BlockHighlight {
  private mesh: THREE.LineSegments;

  constructor(scene: THREE.Scene) {
    const box = new THREE.BoxGeometry(1.008, 1.008, 1.008);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    const mat = new THREE.LineBasicMaterial({
      color: 0x111111,
      transparent: true,
      opacity: 0.78,
    });
    this.mesh = new THREE.LineSegments(edges, mat);
    this.mesh.visible = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  setTarget(x: number, y: number, z: number): void {
    this.mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    this.mesh.visible = true;
  }

  hide(): void {
    this.mesh.visible = false;
  }
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

/** Lightweight 3D cube particle bursts for breaking and placing blocks. */
export class ParticleSystem {
  private scene: THREE.Scene;
  private particles: Particle[] = [];
  private sharedGeo: THREE.BoxGeometry;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.sharedGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  }

  spawnBreak(bx: number, by: number, bz: number, blockId: number): void {
    const color = BLOCK_COLORS[blockId] ?? 0xffffff;
    const count = 12;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.position.set(
        bx + 0.15 + Math.random() * 0.7,
        by + 0.15 + Math.random() * 0.7,
        bz + 0.15 + Math.random() * 0.7,
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 1.5 + Math.random() * 3.2,
        vz: (Math.random() - 0.5) * 4.2,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
      });
    }
  }

  spawnPlace(bx: number, by: number, bz: number, blockId: number): void {
    const color = BLOCK_COLORS[blockId] ?? 0xffffff;
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.scale.setScalar(0.65);
      mesh.position.set(
        bx + 0.2 + Math.random() * 0.6,
        by + 0.2 + Math.random() * 0.6,
        bz + 0.2 + Math.random() * 0.6,
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 1.8,
        vy: 0.6 + Math.random() * 1.2,
        vz: (Math.random() - 0.5) * 1.8,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.12,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 14 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 4 * dt;
      const scale = Math.max(0.05, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(scale);
    }
  }
}
