// Blocky humanoid player character.
// Used for the player's own body in third-person view and for multiplayer others.

import * as THREE from 'three';

/** A blocky humanoid character made of simple BoxGeometry parts. */
export class CharacterModel {
  public readonly group: THREE.Group;
  private leftArm: THREE.Group;
  private rightArm: THREE.Group;
  private leftLeg: THREE.Group;
  private rightLeg: THREE.Group;
  private head: THREE.Group;
  private body: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    const skinMat = new THREE.MeshBasicMaterial({ color: 0xffc0a0 });
    const shirtMat = new THREE.MeshBasicMaterial({ color: 0xb22222 });
    const pantsMat = new THREE.MeshBasicMaterial({ color: 0x191970 });

    // ── Head (0.5 × 0.5 × 0.5) ────────────────────────
    this.head = new THREE.Group();
    const headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    this.head.add(headMesh);
    // Eyes (two tiny dark boxes on the front face)
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x332211 });
    const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.01), eyeMat);
    leftEye.position.set(-0.1, 0.05, 0.255);
    this.head.add(leftEye);
    const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.01), eyeMat);
    rightEye.position.set(0.1, 0.05, 0.255);
    this.head.add(rightEye);
    this.head.position.y = 1.6;
    this.group.add(this.head);

    // ── Body / Torso (0.5 × 0.6 × 0.25) ──────────────
    const bodyGeo = new THREE.BoxGeometry(0.5, 0.6, 0.25);
    this.body = new THREE.Mesh(bodyGeo, shirtMat);
    this.body.position.y = 1.05;
    this.group.add(this.body);

    // ── Left Arm (0.15 × 0.6 × 0.15) ────────────────
    this.leftArm = new THREE.Group();
    const leftArmMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.6, 0.15),
      skinMat
    );
    leftArmMesh.position.y = -0.3;
    this.leftArm.add(leftArmMesh);
    this.leftArm.position.set(-0.35, 1.25, 0);
    this.group.add(this.leftArm);

    // ── Right Arm ──
    this.rightArm = new THREE.Group();
    const rightArmMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.6, 0.15),
      skinMat
    );
    rightArmMesh.position.y = -0.3;
    this.rightArm.add(rightArmMesh);
    this.rightArm.position.set(0.35, 1.25, 0);
    this.group.add(this.rightArm);

    // ── Left Leg (0.15 × 0.6 × 0.15) ────────────────
    this.leftLeg = new THREE.Group();
    const leftLegMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.6, 0.15),
      pantsMat
    );
    leftLegMesh.position.y = -0.3;
    this.leftLeg.add(leftLegMesh);
    this.leftLeg.position.set(-0.15, 0.55, 0);
    this.group.add(this.leftLeg);

    // ── Right Leg ──
    this.rightLeg = new THREE.Group();
    const rightLegMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.6, 0.15),
      pantsMat
    );
    rightLegMesh.position.y = -0.3;
    this.rightLeg.add(rightLegMesh);
    this.rightLeg.position.set(0.15, 0.55, 0);
    this.group.add(this.rightLeg);
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  setPosition(x: number, y: number, z: number): void {
    this.group.position.set(x, y, z);
  }

  setFacing(yaw: number): void {
    this.group.rotation.y = yaw;
  }

  /** Update pose: head bob and limb swing. */
  update(time: number, isWalking: boolean): void {
    // Breathing (subtle head bob).
    this.head.position.y = 1.6 + Math.sin(time * 2.5) * 0.005;

    if (isWalking) {
      // Arms swing back and forth.
      const armAngle = Math.sin(time * 10) * 0.6;
      this.leftArm.rotation.x = armAngle;
      this.rightArm.rotation.x = -armAngle;

      // Legs swing opposite to the arm on the same side.
      const legAngle = Math.sin(time * 10) * 0.5;
      this.leftLeg.rotation.x = -legAngle;
      this.rightLeg.rotation.x = legAngle;
    } else {
      // Idle subtle sway.
      const idle = Math.sin(time * 1.5) * 0.05;
      this.leftArm.rotation.x = idle;
      this.rightArm.rotation.x = -idle;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
    }
  }

  /** Hide or show the whole character. */
  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}