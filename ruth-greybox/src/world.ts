import * as THREE from 'three';
import { content, type ObjectId } from './content';
import { box, group, mat, mesh, pill, rod } from './build';
import type { Block, Post } from './collide';
import { OBJECTS } from './objects';
import { textTexture } from './text';

const HALF_X = 6;
const HALF_Z = 4.5;
const HEIGHT = 3.7;
const DOOR = { x: 4.3, width: 1.1, height: 2.15 };
const ARC = { z: -1.9, radius: 3.2, aisle: 0.203 };
const CHAIRS = 14;
/** The back chair beside the aisle. The phone lies on it, and later it is the empty one. */
const PHONE_CHAIR = 6;

export const START = { x: 3.4, z: 3.5, yaw: -0.24 };
/** Past this line the player has gone through the door. */
export const DOOR_LINE = HALF_Z + 0.45;

/** Layer for the object in the hand, drawn last so it never sinks into a wall. */
export const HAND_LAYER = 1;

interface Lamp {
  light: THREE.Light;
  warm: THREE.Color;
  power: number;
}

interface Fade {
  value: number;
  target: number;
  rate: number;
}
const fade = (): Fade => ({ value: 0, target: 0, rate: 1 });
const step = (f: Fade, dt: number) => {
  const d = f.target - f.value;
  f.value += Math.sign(d) * Math.min(Math.abs(d), f.rate * dt);
};
const aim = (f: Fade, target: number, seconds: number) => {
  f.target = target;
  f.rate = seconds > 0 ? 1 / seconds : Infinity;
  if (seconds <= 0) f.value = target;
};

const COOL = new THREE.Color(0xbdd3ea);

export class World {
  readonly scene = new THREE.Scene();
  readonly objects = {} as Record<ObjectId, THREE.Group>;
  readonly blocks: Block[] = [];
  readonly posts: Post[] = [];
  readonly phonePosition: THREE.Vector3;
  readonly standPosition = new THREE.Vector3(0, 1.1, -2.2);

  private readonly lamps: Lamp[] = [];
  private readonly coolness = fade();
  private readonly captions = {} as Record<ObjectId, { sprite: THREE.Sprite; aspect: number; fade: Fade }>;
  private readonly chairs: THREE.Group[] = [];
  private readonly before = new THREE.Group();
  private readonly after = new THREE.Group();
  private readonly door = new THREE.Group();
  private readonly doorBlock: Block;
  private readonly screen: THREE.MeshBasicMaterial;
  private readonly screenLight: THREE.PointLight;
  private readonly rain: { lines: THREE.LineSegments; speeds: Float32Array };
  private readonly porchLight = new THREE.PointLight(0xe6ebf2, 7, 2.7, 1.3);
  private readonly handLight = new THREE.DirectionalLight(0xfff2df, 1.5);
  private phoneLit = false;
  private phoneT = 0;

  constructor() {
    this.scene.add(this.before, this.after);
    this.buildShell();
    this.buildLights();
    this.buildChairs();
    this.buildFurniture();
    this.buildWallText();
    this.rain = this.buildRain();

    this.doorBlock = { minX: DOOR.x - DOOR.width / 2, maxX: DOOR.x + DOOR.width / 2, minZ: HALF_Z, maxZ: HALF_Z + 0.2 };

    const seat = this.chairs[PHONE_CHAIR].position;
    this.phonePosition = new THREE.Vector3(seat.x, 0.5, seat.z);
    this.screen = new THREE.MeshBasicMaterial({ color: 0x050608 });
    this.screenLight = new THREE.PointLight(0x9cc6ff, 0, 3.5, 1.5);
    const phone = group(
      box([0.085, 0.01, 0.17], mat(0x111215)),
      mesh(new THREE.BoxGeometry(0.076, 0.002, 0.156), this.screen, [0, 0.006, 0]),
      this.screenLight,
    );
    this.screenLight.position.y = 0.3;
    phone.position.set(seat.x, 0.478, seat.z);
    phone.rotation.y = 0.5;
    this.before.add(phone);

    for (const o of content.objects) {
      const spec = OBJECTS[o.id];
      const model = spec.build();
      model.rotation.order = 'YXZ';
      this.scene.add(model);
      this.objects[o.id] = model;
      this.sendHome(o.id);

      const { texture, aspect } = textTexture(o.caption, {
        width: 900,
        size: 54,
        color: '#e9f2fa',
        align: 'center',
        glow: 'rgba(10,18,28,0.95)',
      });
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 0, depthTest: false, toneMapped: false }),
      );
      sprite.center.set(0.5, 0);
      sprite.position.set(...spec.position);
      sprite.position.y += spec.captionHeight - 0.12;
      // Text over an object against a wall needs room to face the player.
      sprite.position.x = Math.min(sprite.position.x, HALF_X - 0.35);
      sprite.renderOrder = 5;
      this.scene.add(sprite);
      this.captions[o.id] = { sprite, aspect, fade: fade() };
    }

    this.scene.traverse((o) => {
      if (o instanceof THREE.Light && o !== this.handLight) o.layers.enable(HAND_LAYER);
    });
    this.reset();
  }

  /** The room as it is when the player first walks in. */
  reset(): void {
    this.before.visible = true;
    this.after.visible = false;
    this.phone(false);
    this.cool(0, 0);
    for (const id of Object.keys(this.captions) as ObjectId[]) {
      this.caption(id, false, 0);
      this.sendHome(id);
    }
    this.setDoor(false);
  }

  dressForAfter(): void {
    this.before.visible = false;
    this.after.visible = true;
    for (const id of Object.keys(this.captions) as ObjectId[]) this.caption(id, false, 0);
    this.setDoor(true);
  }

  sendHome(id: ObjectId): void {
    const { position, tilt, turn } = OBJECTS[id];
    this.objects[id].position.set(...position);
    this.objects[id].rotation.set(tilt, turn, 0);
  }

  caption(id: ObjectId, visible: boolean, seconds: number): void {
    aim(this.captions[id].fade, visible ? 1 : 0, seconds);
  }

  cool(amount: number, seconds: number): void {
    aim(this.coolness, amount, seconds);
  }

  phone(lit: boolean): void {
    this.phoneLit = lit;
    this.phoneT = 0;
  }

  update(dt: number, camera: THREE.Camera): void {
    step(this.coolness, dt);
    for (const { light, warm, power } of this.lamps) {
      light.color.copy(warm).lerp(COOL, this.coolness.value * 0.34);
      light.intensity = power * (1 - this.coolness.value * 0.14);
    }

    this.handLight.position.set(-0.3, 0.6, 0.4).applyQuaternion(camera.quaternion).add(camera.position);
    this.handLight.target.position.set(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position);

    this.phoneT += dt;
    const glow = this.phoneLit ? Math.min(1, this.phoneT * 3) * (0.9 + 0.1 * Math.sin(this.phoneT * 1.7)) : 0;
    this.screen.color.setRGB(0.02 + 0.72 * glow, 0.024 + 0.88 * glow, 0.03 + glow);
    this.screenLight.intensity = 5 * glow;

    for (const { sprite, aspect, fade } of Object.values(this.captions)) {
      step(fade, dt);
      const s = fade.value * fade.value * (3 - 2 * fade.value);
      sprite.visible = s > 0.001;
      sprite.material.opacity = s;
      // Grow a little with distance, so a caption can be read from across the room.
      const width = THREE.MathUtils.clamp(camera.position.distanceTo(sprite.position) * 0.36, 0.7, 2.9);
      sprite.scale.set(width, width / aspect, 1);
    }

    const p = this.rain.lines.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.rain.speeds.length; i++) {
      const fall = this.rain.speeds[i] * dt;
      const wrap = p.getY(i * 2) - fall < 0 ? HEIGHT : 0;
      p.setY(i * 2, p.getY(i * 2) - fall + wrap);
      p.setY(i * 2 + 1, p.getY(i * 2 + 1) - fall + wrap);
    }
    p.needsUpdate = true;
  }

  private setDoor(open: boolean): void {
    this.door.rotation.y = open ? 1.75 : 0;
    this.porchLight.visible = open;
    const at = this.blocks.indexOf(this.doorBlock);
    if (at >= 0) this.blocks.splice(at, 1);
    if (!open) this.blocks.push(this.doorBlock);
  }

  private solid(x: number, z: number, w: number, d: number): void {
    this.blocks.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  }

  private buildShell(): void {
    const plaster = mat(0xd9c6a5);
    const wood = mat(0x7b5534);
    const trim = mat(0x5f4129);
    const s = this.scene;
    const T = 0.2;

    s.add(box([HALF_X * 2, 0.1, HALF_Z * 2], mat(0x8a6239), [0, -0.05, 0]));
    const seams = mat(0x74502d);
    for (let x = -HALF_X + 0.6; x < HALF_X; x += 0.6) {
      const seam = box([0.012, 0.004, HALF_Z * 2], seams, [x, 0.001, 0]);
      seam.castShadow = false;
      s.add(seam);
    }
    s.add(box([HALF_X * 2, 0.1, HALF_Z * 2], mat(0xcbb998), [0, HEIGHT + 0.05, 0]));
    for (const x of [-3, 0, 3]) s.add(box([0.18, 0.2, HALF_Z * 2], wood, [x, HEIGHT - 0.1, 0]));

    // North and east walls.
    s.add(box([HALF_X * 2, HEIGHT, T], plaster, [0, HEIGHT / 2, -HALF_Z - T / 2]));
    s.add(box([T, HEIGHT, HALF_Z * 2], plaster, [HALF_X + T / 2, HEIGHT / 2, 0]));
    this.solid(0, -HALF_Z - 0.5, HALF_X * 2 + 2, 1);
    this.solid(HALF_X + 0.5, 0, 1, HALF_Z * 2 + 2);
    this.solid(-HALF_X - 0.5, 0, 1, HALF_Z * 2 + 2);

    // South wall, around the door.
    const doorL = DOOR.x - DOOR.width / 2;
    const doorR = DOOR.x + DOOR.width / 2;
    const south = (x0: number, x1: number, y0: number, y1: number) =>
      s.add(box([x1 - x0, y1 - y0, T], plaster, [(x0 + x1) / 2, (y0 + y1) / 2, HALF_Z + T / 2]));
    south(-HALF_X, doorL, 0, HEIGHT);
    south(doorR, HALF_X, 0, HEIGHT);
    south(doorL, doorR, DOOR.height, HEIGHT);
    const wall = (x0: number, x1: number) => this.solid((x0 + x1) / 2, HALF_Z + 1.5, x1 - x0, 3);
    wall(-HALF_X, doorL);
    wall(doorR, HALF_X + 1);

    // Door frame, and a leaf that swings out into the porch.
    for (const x of [doorL - 0.04, doorR + 0.04]) s.add(box([0.09, DOOR.height + 0.08, T + 0.06], trim, [x, DOOR.height / 2, HALF_Z + T / 2]));
    s.add(box([DOOR.width + 0.17, 0.09, T + 0.06], trim, [DOOR.x, DOOR.height + 0.04, HALF_Z + T / 2]));
    this.door.add(
      box([DOOR.width - 0.02, DOOR.height - 0.02, 0.05], wood, [-DOOR.width / 2, DOOR.height / 2, 0]),
      box([0.7, 0.6, 0.06], trim, [-DOOR.width / 2, 1.5, 0]),
      box([0.7, 0.75, 0.06], trim, [-DOOR.width / 2, 0.6, 0]),
      mesh(new THREE.SphereGeometry(0.035, 12, 10), mat(0xc9a24a), [-DOOR.width + 0.1, 1.02, -0.05]),
    );
    this.door.position.set(doorR - 0.01, 0, HALF_Z + 0.16);
    s.add(this.door);

    // Porch: just enough space to walk out into.
    const porch = mat(0x8f8a80);
    s.add(box([2.6, 0.1, 3], mat(0x5c564e), [DOOR.x + 0.3, -0.05, HALF_Z + T + 1.5]));
    s.add(box([2.6, HEIGHT, 0.1], porch, [DOOR.x + 0.3, HEIGHT / 2, HALF_Z + 3]));
    s.add(box([0.1, HEIGHT, 3], porch, [DOOR.x - 0.85, HEIGHT / 2, HALF_Z + 1.7]));
    s.add(box([0.1, HEIGHT, 3], porch, [DOOR.x + 1.55, HEIGHT / 2, HALF_Z + 1.7]));
    s.add(box([2.6, 0.1, 3], porch, [DOOR.x + 0.3, HEIGHT, HALF_Z + 1.7]));

    // West wall: three tall windows.
    const sill = 0.75;
    const top = 3.15;
    const halfW = 0.62;
    const centres = [-2.7, 0, 2.7];
    const west = (z0: number, z1: number, y0: number, y1: number) =>
      s.add(box([T, y1 - y0, z1 - z0], plaster, [-HALF_X - T / 2, (y0 + y1) / 2, (z0 + z1) / 2]));
    west(-HALF_Z, HALF_Z, 0, sill);
    west(-HALF_Z, HALF_Z, top, HEIGHT);
    let edge = -HALF_Z;
    for (const z of centres) {
      west(edge, z - halfW, sill, top);
      edge = z + halfW;
      const frame = mat(0xe4dac4);
      s.add(box([T + 0.12, 0.06, halfW * 2 + 0.16], frame, [-HALF_X - T / 2, sill, z]));
      s.add(box([0.05, 0.05, halfW * 2], frame, [-HALF_X - 0.1, 2.35, z]));
      s.add(box([0.05, top - sill, 0.05], frame, [-HALF_X - 0.1, (sill + top) / 2, z]));
      const glass = mesh(
        new THREE.PlaneGeometry(halfW * 2, top - sill),
        new THREE.MeshBasicMaterial({ color: 0x39536b, transparent: true, opacity: 0.35 }),
        [-HALF_X - 0.12, (sill + top) / 2, z],
        [0, Math.PI / 2, 0],
      );
      glass.castShadow = false;
      s.add(glass);
    }
    west(edge, HALF_Z, sill, top);

    // Skirting.
    s.add(box([HALF_X * 2, 0.14, 0.03], trim, [0, 0.07, -HALF_Z + 0.015]));
    s.add(box([0.03, 0.14, HALF_Z * 2], trim, [HALF_X - 0.015, 0.07, 0]));
    s.add(box([0.03, 0.14, HALF_Z * 2], trim, [-HALF_X + 0.015, 0.07, 0]));
    s.add(box([doorL + HALF_X, 0.14, 0.03], trim, [(doorL - HALF_X) / 2, 0.07, HALF_Z - 0.015]));
  }

  private lamp(light: THREE.Light): void {
    this.lamps.push({ light, warm: light.color.clone(), power: light.intensity });
    this.scene.add(light);
  }

  private buildLights(): void {
    this.lamp(new THREE.HemisphereLight(0xffecd4, 0x7a6350, 1.5));
    const shade = mat(0x6f5a3e, { side: THREE.DoubleSide });
    const bulb = new THREE.MeshBasicMaterial({ color: 0xfff0d2, toneMapped: false });
    for (const [x, z] of [[-3.4, 0.4], [0, -0.6], [3.4, 0.4]]) {
      const light = new THREE.PointLight(0xffd09a, 12, 11, 1.7);
      light.position.set(x, 2.55, z);
      this.lamp(light);
      const fitting = group(
        rod(0.012, 0.85, shade, [x, 3.25, z]),
        mesh(new THREE.ConeGeometry(0.26, 0.22, 24, 1, true), shade, [x, 2.78, z]),
        mesh(new THREE.SphereGeometry(0.075, 16, 12), bulb, [x, 2.68, z]),
      );
      fitting.traverse((o) => (o.castShadow = false));
      this.scene.add(fitting);
    }
    const key = new THREE.SpotLight(0xffd8a8, 30, 14, 1.25, 0.8, 1.5);
    key.position.set(0.3, 3.5, -0.8);
    key.target.position.set(0, 0, -0.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 5;
    this.scene.add(key.target);
    this.lamp(key);
    this.porchLight.position.set(DOOR.x + 0.2, 2.5, HALF_Z + 1.6);
    this.scene.add(this.porchLight);

    // Lights only what is in the hand, so it can be read anywhere in the room.
    this.handLight.layers.set(HAND_LAYER);
    this.scene.add(this.handLight, this.handLight.target);
  }

  private buildChairs(): void {
    const frame = mat(0x4b4a48);
    const seat = mat(0x9a6b3f);
    for (let i = 0; i < CHAIRS; i++) {
      const half = CHAIRS / 2;
      const span = Math.PI / 2 - ARC.aisle;
      const left = i < half;
      const f = left ? i / (half - 1) : (i - half) / (half - 1);
      const theta = left ? Math.PI - f * span : span - f * span;
      const x = ARC.radius * Math.cos(theta);
      const z = ARC.z + ARC.radius * Math.sin(theta);
      const leg = (sx: number, lean: number, length: number) =>
        rod(0.012, length, frame, [sx * 0.2, length / 2 - 0.02, 0], [lean, 0, 0]);
      const chair = group(
        box([0.42, 0.03, 0.4], seat, [0, 0.455, 0]),
        box([0.42, 0.2, 0.025], seat, [0, 0.79, 0.21], [0.1, 0, 0]),
        rod(0.012, 0.92, frame, [-0.215, 0.44, 0.09], [0.28, 0, 0]),
        rod(0.012, 0.92, frame, [0.215, 0.44, 0.09], [0.28, 0, 0]),
        leg(-1, -0.42, 0.52),
        leg(1, -0.42, 0.52),
        rod(0.01, 0.4, frame, [0, 0.16, 0.13], [0, 0, Math.PI / 2]),
      );
      chair.position.set(x, 0, z);
      chair.rotation.y = Math.PI / 2 - theta;
      this.scene.add(chair);
      this.chairs.push(chair);
      this.posts.push({ x, z, r: 0.25 });

      if (i === PHONE_CHAIR) continue;
      const left_behind = belongings(i);
      left_behind.position.copy(chair.position);
      left_behind.rotation.copy(chair.rotation);
      this.after.add(left_behind);
    }
  }

  private buildFurniture(): void {
    const s = this.scene;
    const metal = mat(0x35342f);

    // Music stand. The conductor stands north of it, facing the chairs.
    const { x, z } = this.standPosition;
    s.add(rod(0.014, 1.05, metal, [x, 0.55, z]));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      s.add(rod(0.011, 0.36, metal, [x + Math.sin(a) * 0.14, 0.09, z + Math.cos(a) * 0.14], [Math.cos(a) * 1.15, 0, -Math.sin(a) * 1.15]));
    }
    const desk = group(box([0.5, 0.33, 0.012], metal), box([0.5, 0.014, 0.05], metal, [0, -0.165, 0.025]));
    desk.rotation.order = 'YXZ';
    desk.rotation.set(-0.42, Math.PI, 0);
    desk.position.set(x, 1.185, z - 0.036);
    s.add(desk);
    this.posts.push({ x, z, r: 0.2 });

    const cardigan = buildCardigan();
    cardigan.position.set(x, 1.2, z - 0.03);
    this.after.add(cardigan);

    // Upright piano and stool.
    const lacquer = mat(0x4a2c1b);
    const ivory = mat(0xf2ead8);
    const ebony = mat(0x1d1815);
    const piano = group(
      box([1.5, 1.24, 0.34], lacquer, [0, 0.62, -0.13]),
      box([1.5, 0.12, 0.62], lacquer, [0, 0.66, 0.1]),
      box([1.32, 0.03, 0.16], ivory, [0, 0.735, 0.31]),
      box([0.09, 0.12, 0.3], lacquer, [-0.705, 0.76, 0.26]),
      box([0.09, 0.12, 0.3], lacquer, [0.705, 0.76, 0.26]),
      box([0.07, 0.62, 0.07], lacquer, [-0.68, 0.31, 0.35]),
      box([0.07, 0.62, 0.07], lacquer, [0.68, 0.31, 0.35]),
      box([1.56, 0.03, 0.4], lacquer, [0, 1.245, -0.12]),
    );
    for (let i = 0; i < 30; i++) {
      if ([2, 6].includes(i % 7)) continue;
      piano.add(box([0.02, 0.025, 0.09], ebony, [-0.62 + i * 0.044, 0.755, 0.27]));
    }
    piano.position.set(-3.3, 0, -4.12);
    s.add(piano);
    this.solid(-3.3, -4.05, 1.55, 0.95);
    s.add(group(box([0.62, 0.07, 0.32], mat(0x5a2f28), [-3.3, 0.5, -3.3]), ...[-1, 1].flatMap((a) =>
      [-1, 1].map((b) => rod(0.02, 0.47, lacquer, [-3.3 + a * 0.26, 0.235, -3.3 + b * 0.11])))));
    this.solid(-3.3, -3.3, 0.62, 0.32);

    // Table for the name tags.
    const wood = mat(0x8b6a48);
    const table = (tx: number, tz: number, w: number, d: number, h: number) => {
      s.add(box([w, 0.04, d], wood, [tx, h - 0.02, tz]));
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        s.add(box([0.045, h - 0.04, 0.045], wood, [tx + a * (w / 2 - 0.05), (h - 0.04) / 2, tz + b * (d / 2 - 0.05)]));
      }
      this.solid(tx, tz, w, d);
    };
    table(0.3, 4.05, 1.5, 0.6, 0.75);
    table(5.5, -3.6, 0.6, 0.7, 0.65);

    // Hook for the key.
    s.add(box([0.02, 0.12, 0.3], wood, [HALF_X - 0.01, 1.59, -1.3]));
    s.add(rod(0.006, 0.07, metal, [HALF_X - 0.05, 1.58, -1.3], [0, 0, Math.PI / 2]));
  }

  private buildWallText(): void {
    for (const [text, parent] of [
      [content.wallText.before, this.before],
      [content.wallText.after, this.after],
    ] as const) {
      const { texture, aspect } = textTexture(text, { width: 1024, size: 62, color: '#2b241c', background: '#f8f2e6', padding: 70 });
      const width = 1.7;
      const panel = mesh(
        new THREE.PlaneGeometry(width, width / aspect),
        new THREE.MeshLambertMaterial({ map: texture }),
        [HALF_X - 0.03, 1.62, 1.35],
        [0, -Math.PI / 2, 0],
      );
      const board = box([0.025, width / aspect, width], mat(0xefe6d3), [HALF_X - 0.0135, 1.62, 1.35]);
      parent.add(panel, board);
    }
  }

  private buildRain() {
    const count = 1500;
    const points = new Float32Array(count * 6);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // A third runs slowly down the glass; the rest falls outside.
      const onGlass = i % 3 === 0;
      const x = onGlass ? -HALF_X - 0.14 : -HALF_X - 0.3 - Math.random() * 2.4;
      const z = (Math.random() * 2 - 1) * (onGlass ? HALF_Z : HALF_Z + 7);
      const y = Math.random() * HEIGHT;
      const length = onGlass ? 0.03 + Math.random() * 0.07 : 0.16 + Math.random() * 0.14;
      points.set([x, y, z, x, y + length, z], i * 6);
      speeds[i] = onGlass ? 0.12 + Math.random() * 0.4 : 5.5 + Math.random() * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    const lines = new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ color: 0x9db8cf, transparent: true, opacity: 0.5 }),
    );
    lines.frustumCulled = false;
    this.scene.add(lines);
    return { lines, speeds };
  }
}

const CLOTH = [0x4a5a6b, 0x7a4b3a, 0x5d6b4c, 0x8c7a5a, 0x3e4450, 0x86525e, 0x51707a, 0x9a7440, 0x5b4a63, 0x6b6660, 0x44604f, 0x93604a, 0x394f6b, 0x77705a];

/** What each singer left on their chair: a coat, a scarf or a bag. */
function belongings(i: number): THREE.Group {
  const cloth = mat(CLOTH[i % CLOTH.length]);
  const accent = mat(CLOTH[(i * 5 + 3) % CLOTH.length]);
  switch (i % 3) {
    case 0:
      return group(
        box([0.46, 0.5, 0.05], cloth, [0, 0.68, 0.265], [0.1, 0, 0]),
        box([0.44, 0.24, 0.04], cloth, [0, 0.8, 0.165], [0.1, 0, 0]),
        box([0.45, 0.05, 0.14], cloth, [0, 0.915, 0.225]),
        pill(0.045, 0.36, cloth, [-0.25, 0.68, 0.25], [0.05, 0, -0.08]),
        pill(0.045, 0.36, cloth, [0.25, 0.68, 0.25], [0.05, 0, 0.1]),
      );
    case 1:
      return group(
        box([0.13, 0.03, 0.12], cloth, [0.08, 0.905, 0.22]),
        box([0.13, 0.46, 0.022], cloth, [0.08, 0.69, 0.255], [0.08, 0, 0.03]),
        box([0.13, 0.3, 0.022], cloth, [0.08, 0.76, 0.175], [0.08, 0, -0.04]),
        box([0.132, 0.05, 0.024], accent, [0.075, 0.52, 0.243], [0.08, 0, 0.03]),
        box([0.132, 0.05, 0.024], accent, [0.075, 0.66, 0.165], [0.08, 0, -0.04]),
      );
    default:
      return group(
        box([0.32, 0.22, 0.13], cloth, [0, 0.58, 0.03], [0.08, 0.15, 0]),
        box([0.322, 0.05, 0.132], accent, [0, 0.665, 0.037], [0.08, 0.15, 0]),
        mesh(new THREE.TorusGeometry(0.085, 0.01, 8, 18, Math.PI), accent, [0, 0.69, 0.04], [0.08, 0.15, 0]),
      );
  }
}

/** Ruth's cardigan, hung over the back of the stand. Its front faces the chairs. */
function buildCardigan(): THREE.Group {
  const wool = mat(0x7c3f34);
  const rib = mat(0x653229);
  const button = mat(0xe9d9b5);
  const g = group(
    box([0.56, 0.05, 0.12], wool, [0, 0.17, 0.06]),
    box([0.27, 0.56, 0.035], wool, [-0.142, -0.1, 0.13], [-0.05, 0, 0]),
    box([0.27, 0.56, 0.035], wool, [0.142, -0.1, 0.13], [-0.05, 0, 0]),
    box([0.52, 0.34, 0.03], wool, [0, 0.0, -0.04], [0.42, 0, 0]),
    pill(0.048, 0.4, wool, [-0.31, -0.08, 0.1], [0, 0, -0.1]),
    pill(0.048, 0.4, wool, [0.31, -0.08, 0.1], [0, 0, 0.1]),
    box([0.56, 0.05, 0.042], rib, [0, -0.37, 0.142], [-0.05, 0, 0]),
    box([0.03, 0.54, 0.042], rib, [0, -0.1, 0.133], [-0.05, 0, 0]),
  );
  for (let i = 0; i < 4; i++) {
    g.add(mesh(new THREE.SphereGeometry(0.011, 10, 8), button, [0, 0.08 - i * 0.12, 0.148 + i * 0.006]));
  }
  return g;
}
