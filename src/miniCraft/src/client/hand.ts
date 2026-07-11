// First-person hand + blocky hammer attached to the camera.
// The model follows the camera in world-space so it stays fixed in view.

import * as THREE from 'three';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** A blocky hand and hammer that follows the camera in first-person view. */
export class HandModel {
  private sceneRef: THREE.Scene;
  private camRef: THREE.PerspectiveCamera;
  /** World-space root that follows the camera position/rotation. */
  private root: THREE.Group;
  /** Local model group (offset in front, to the right, and slightly down). */
  private model: THREE.Group;

  private isSwinging = false;
  private swingTimer = 0;
  private walk = false;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.sceneRef = scene;
    this.camRef = camera;

    this.root = new THREE.Group();
    scene.add(this.root);

    this.model = new THREE.Group();
    this.root.add(this.model);

    // Hand local position: right + down + forward from the camera eye.
    this.model.position.set(0.3, -0.3, -0.45);
    this.model.rotation.set(0.25, -0.35, 0);

    this.buildHand();
  }

  /** Build the blocky arm + hand + hammer inside `this.model`. */
  private buildHand(): void {
    const skinColor = 0xffdbac;
    const skinMat = new THREE.MeshBasicMaterial({ color: skinColor });

    const handleMat = new THREE.MeshBasicMaterial({ color: 0x8b6914 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0x8c8c8c });

    // ── Forearm ──────────────────────────────────────
    // Thin rectangular bar extending from the hand toward the body.
    const forearm = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.55, 0.1),
      skinMat
    );
    forearm.position.set(-0.05, -0.32, 0.12);
    forearm.rotation.set(0.3, 0.25, 0.05);
    this.model.add(forearm);

    // ── Hand / Fist ───────────────────────────────────
    const fist = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.14, 0.15),
      skinMat
    );
    fist.position.set(0.02, 0.02, 0);
    this.model.add(fist);

    // ── Thumb (fleshy bump that shows where the hammer is gripped)
    const thumb = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.06, 0.04),
      skinMat
    );
    thumb.position.set(0.02, 0.04, 0.06);
    this.model.add(thumb);

    // ── Hammer Handle ─────────────────────────────────
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.5, 0.04),
      handleMat
    );
    handle.position.set(0.14, 0.28, -0.04);
    handle.rotation.set(-0.35, 0, 0.1);
    this.model.add(handle);

    // ── Hammer Head ─────────────────────────────────────
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.1, 0.14),
      headMat
    );
    head.position.set(0.16, 0.58, -0.16);
    this.model.add(head);

    // ── Hammer glow / enchantment sparkle (tiny dot on head)
    const sparkle = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.02, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xffffaa })
    );
    sparkle.position.set(0.2, 0.63, -0.16);
    this.model.add(sparkle);
  }

  /** Trigger the swing animation (call on left-click / break). */
  punch(): void {
    if (this.isSwinging) return;
    this.isSwinging = true;
    this.swingTimer = 0.22;
  }

  /** Toggle the walking bob. */
  setWalking(walking: boolean): void {
    this.walk = walking;
  }

  /** Show or hide the hand (hidden in third-person view). */
  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  /** Update position, rotation, and animation. Call each frame. */
  update(dt: number, elapsed: number): void {
    // Keep root locked to current camera transform (world-space).
    this.root.position.copy(this.camRef.position);
    this.root.quaternion.copy(this.camRef.quaternion);

    // ── Compute target local transforms (idle + bob + swing) ──
    let targetY = -0.3 + Math.sin(elapsed * 1.8) * 0.006;
    let targetRotX = 0.25 + Math.sin(elapsed * 1.4) * 0.008;
    let targetRotZ = -0.35 + Math.sin(elapsed * 2.2) * 0.012;

    if (this.walk) {
      // Aggressive walk bob.
      targetY += Math.sin(elapsed * 10) * 0.018;
      targetRotZ += Math.sin(elapsed * 8) * 0.035;
    }

    if (this.isSwinging) {
      this.swingTimer -= dt;
      if (this.swingTimer <= 0) {
        this.isSwinging = false;
        this.swingTimer = 0;
      } else {
        const t = this.swingTimer / 0.22; // 1 → 0
        const amp = Math.sin((1 - t) * Math.PI); // 0 → 1 → 0
        // swing forward (toward camera/screen) and upward
        targetRotX -= amp * 0.7;
        targetY += amp * 0.04;
      }
    }

    // Smooth interpolation toward target.
    this.model.position.y = lerp(this.model.position.y, targetY, dt * 12);
    this.model.rotation.x = lerp(this.model.rotation.x, targetRotX, dt * 12);
    this.model.rotation.z = lerp(this.model.rotation.z, targetRotZ, dt * 12);
  }

  /** Clean up geometries and materials and remove from the scene. */
  dispose(): void {
    this.model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
       } else {
          obj.material.dispose();
        }
      }
    });
    this.sceneRef.remove(this.root);
  }
}