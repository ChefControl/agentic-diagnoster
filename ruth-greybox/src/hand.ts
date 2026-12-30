import * as THREE from 'three';
import type { ObjectId } from './content';
import { OBJECTS } from './objects';
import { HAND_LAYER, type World } from './world';

const TURN = 0.006;
/** Beyond this, a put-down object is lowered out of sight instead of flying home. */
const NEARBY = 2.6;

const ease = (t: number) => t * t * (3 - 2 * t);

interface Travel {
  id: ObjectId;
  from: THREE.Vector3;
  fromTurn: THREE.Quaternion;
  t: number;
  /** Lowering out of view in camera space, rather than gliding home. */
  lower: boolean;
}

/** Finds the object in reach, and floats the held one in front of the camera. */
export class Hand {
  private id: ObjectId | null = null;
  private arrive = 0;
  private readonly startAt = new THREE.Vector3();
  private readonly startTurn = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  private readonly returning: Travel[] = [];

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly world: World,
  ) {}

  /** The object nearest the middle of the view, if one is close enough. */
  inReach(reach: number): ObjectId | null {
    const forward = this.camera.getWorldDirection(new THREE.Vector3());
    let best: ObjectId | null = null;
    let bestAngle = 0.4;
    for (const [id, object] of Object.entries(this.world.objects) as [ObjectId, THREE.Group][]) {
      if (this.returning.some((r) => r.id === id)) continue;
      const to = object.position.clone().sub(this.camera.position);
      if (to.length() > reach) continue;
      const angle = to.angleTo(forward);
      if (angle < bestAngle) {
        best = id;
        bestAngle = angle;
      }
    }
    return best;
  }

  take(id: ObjectId): void {
    const object = this.world.objects[id];
    this.id = id;
    this.arrive = 0;
    this.spin.setFromEuler(new THREE.Euler(OBJECTS[id].heldTilt ?? 0, 0, 0));
    this.startAt.copy(object.position);
    this.startTurn.copy(object.quaternion);
    setLayer(object, HAND_LAYER);
  }

  release(): void {
    if (!this.id) return;
    const object = this.world.objects[this.id];
    const lower = object.position.distanceTo(new THREE.Vector3(...OBJECTS[this.id].position)) > NEARBY;
    this.returning.push({ id: this.id, from: object.position.clone(), fromTurn: object.quaternion.clone(), t: 0, lower });
    this.id = null;
  }

  rotate(dx: number, dy: number): void {
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(dy * TURN, dx * TURN, 0));
    this.spin.premultiply(turn);
  }

  update(dt: number): void {
    if (this.id) {
      const object = this.world.objects[this.id];
      this.arrive = Math.min(1, this.arrive + dt / 0.55);
      const k = ease(this.arrive);
      object.position.lerpVectors(this.startAt, this.restingPoint(this.id, 0), k);
      object.quaternion.slerpQuaternions(this.startTurn, this.restingTurn(), k);
    }

    for (const r of [...this.returning]) {
      const object = this.world.objects[r.id];
      r.t = Math.min(1, r.t + dt / 0.65);
      const k = ease(r.t);
      if (r.lower) {
        object.position.copy(this.restingPoint(r.id, k * 0.6));
      } else {
        const { position, tilt, turn } = OBJECTS[r.id];
        const home = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, 'YXZ'));
        object.position.lerpVectors(r.from, new THREE.Vector3(...position), k);
        object.quaternion.slerpQuaternions(r.fromTurn, home, k);
      }
      if (r.t < 1) continue;
      this.returning.splice(this.returning.indexOf(r), 1);
      setLayer(object, 0);
      this.world.sendHome(r.id);
    }
  }

  reset(): void {
    this.release();
    this.returning.length = 0;
    for (const [id, object] of Object.entries(this.world.objects) as [ObjectId, THREE.Group][]) {
      setLayer(object, 0);
      this.world.sendHome(id);
    }
  }

  private restingPoint(id: ObjectId, drop: number): THREE.Vector3 {
    const point = new THREE.Vector3(0, -0.02 - drop, -OBJECTS[id].heldDistance);
    return point.applyQuaternion(this.camera.quaternion).add(this.camera.position);
  }

  private restingTurn(): THREE.Quaternion {
    return this.camera.quaternion.clone().multiply(this.spin);
  }
}

function setLayer(object: THREE.Object3D, layer: number): void {
  object.traverse((o) => {
    o.layers.set(layer);
    if (o instanceof THREE.Mesh) o.receiveShadow = layer === 0;
  });
}
