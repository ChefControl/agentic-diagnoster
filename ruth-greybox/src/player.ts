import * as THREE from 'three';
import { resolve } from './collide';
import type { World } from './world';

const SPEED = 1.45;
const EYE = 1.62;
const RADIUS = 0.24;
const LOOK = 0.0019;
const MAX_PITCH = 1.35;

const MOVES: Record<string, [number, number]> = {
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

/** Slow first-person walking. No jump, no bob. */
export class Player {
  yaw = 0;
  pitch = 0;
  private readonly down = new Set<string>();
  private readonly velocity = new THREE.Vector2();

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly world: World,
  ) {
    addEventListener('keydown', (e) => void (e.code in MOVES && this.down.add(e.code)));
    addEventListener('keyup', (e) => void this.down.delete(e.code));
  }

  placeAt(p: { x: number; z: number; yaw: number }): void {
    this.camera.position.set(p.x, EYE, p.z);
    this.yaw = p.yaw;
    this.pitch = 0;
    this.stop();
    this.aim();
  }

  stop(): void {
    this.down.clear();
    this.velocity.set(0, 0);
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx * LOOK;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * LOOK, -MAX_PITCH, MAX_PITCH);
    this.aim();
  }

  update(dt: number, canMove: boolean): void {
    const want = new THREE.Vector2();
    if (canMove) for (const code of this.down) want.add(new THREE.Vector2(...MOVES[code]));
    if (want.lengthSq() > 0) want.normalize().multiplyScalar(SPEED).rotateAround(new THREE.Vector2(), -this.yaw);
    this.velocity.lerp(want, 1 - Math.exp(-dt * 9));

    const p = this.camera.position;
    const steps = Math.ceil(dt / 0.04);
    for (let i = 0; i < steps; i++) {
      p.x += (this.velocity.x * dt) / steps;
      p.z += (this.velocity.y * dt) / steps;
      resolve(p, RADIUS, this.world.blocks, this.world.posts);
    }
  }

  private aim(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
