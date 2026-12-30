import * as THREE from 'three';
import './style.css';
import { AudioEngine } from './audio/engine';
import { content, support, type ObjectId } from './content';
import { Director, type PlayerFacts, type Stage } from './director';
import { Hand } from './hand';
import type { State } from './machine';
import { playtestNotes } from './notes';
import { Player } from './player';
import { supportPanel, UI } from './ui';
import { DOOR_LINE, HAND_LAYER, START, World } from './world';

const query = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
const ui = new UI();

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x0c131b);
renderer.autoClear = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;

const camera = new THREE.PerspectiveCamera(64, 1, 0.03, 40);
const world = new World();
const player = new Player(camera, world);
const hand = new Hand(camera, world);

let audio: AudioEngine | null = null;
let audioCtx: AudioContext | null = null;
let director: Director | null = null;
let paused = false;
let turning = false;
let hintLeft = 0;
let heldPromptLeft = 0;
let hasTurned = false;

// ---------------------------------------------------------------- the stage

const stage: Stage = {
  subtitle: (line) => ui.subtitle(line),
  voice: (id, on, fade) => audio!.voice(id, on, fade),
  rain: (level, fade) => audio!.rain(level, fade),
  caption: (id, visible, fade) => world.caption(id, visible, fade),
  phone: (lit) => world.phone(lit),
  buzz: () => audio!.buzz(),
  cool: (amount, fade) => world.cool(amount, fade),
  black: (on, fade) => ui.black(on, fade),
  dressForAfter: () => {
    world.dressForAfter();
    player.placeAt(START);
  },
  breath: () => audio!.breath(),
  choir: (on, fade) => audio!.choir(on, fade),
  releaseHeld: putDown,
  entered,
};

function entered(state: State): void {
  switch (state) {
    case 'WARNING':
      ui.show({
        text: content.warning.text,
        buttons: [
          [content.warning.enter, enterRoom],
          [content.warning.decline, showTitle],
        ],
      });
      break;
    case 'PART_1':
      hintLeft = content.timings.part1.controlsHintSeconds;
      ui.black(false, 2.5);
      break;
    case 'EXIT':
      showExit();
      break;
  }
}

function facts(): PlayerFacts {
  const p = camera.position;
  const flat = (v: THREE.Vector3) => Math.hypot(v.x - p.x, v.z - p.z);
  return {
    phoneDistance: flat(world.phonePosition),
    standDistance: flat(world.standPosition),
    throughDoor: p.z > DOOR_LINE,
  };
}

function putDown(): void {
  hand.release();
  director!.putDown();
}

// --------------------------------------------------------------- the screens

function showTitle(): void {
  director = null;
  ui.black(true, 0);
  ui.show({ heading: content.title.heading, buttons: [[content.title.begin, showWarning]] });
}

function showWarning(): void {
  director = new Director(content, stage);
  entered('WARNING');
}

function enterRoom(): void {
  // Sound can only start from a click, so the first Enter builds it.
  if (!audioCtx) {
    audioCtx = new AudioContext();
    audio = new AudioEngine(audioCtx);
  }
  void audioCtx.resume();
  audio!.reset(0.05);
  world.reset();
  hand.reset();
  player.placeAt(START);
  ui.black(true, 0);
  ui.hide();
  ui.dot(true);
  paused = false;
  director!.begin();
  void capture();
}

function showExit(): void {
  paused = false;
  turning = false;
  audio!.reset(1.5);
  void audioCtx!.resume();
  hand.reset();
  ui.black(true, 0);
  ui.setPrompt('', '');
  ui.dot(false);
  document.exitPointerLock();
  const extra = [supportPanel(support)];
  if (query.has('playtest')) extra.push(playtestNotes(director!));
  ui.show({
    text: content.exit.text,
    extra,
    buttons: [
      [content.exit.replay, replay],
      [content.exit.quit, showTitle],
    ],
  });
}

function replay(): void {
  showWarning();
}

// ----------------------------------------------------------- pause and mouse

const playing = () => director !== null && director.state !== 'WARNING' && director.state !== 'EXIT';

function pause(message = ''): void {
  if (!playing()) return;
  paused = true;
  turning = false;
  player.stop();
  void audioCtx!.suspend();
  ui.show({
    heading: content.pause.heading,
    text: message,
    over: true,
    buttons: [
      [content.pause.resume, () => void capture()],
      [content.pause.leave, () => director!.leaveRoom()],
    ],
  });
}

let capturing = false;

/** Take the mouse. Browsers refuse for about a second after Esc, so keep asking. */
async function capture(): Promise<void> {
  if (capturing) return;
  capturing = true;
  const giveUp = performance.now() + 2500;
  try {
    while (playing() && document.pointerLockElement !== canvas) {
      try {
        await canvas.requestPointerLock();
        // Older browsers return nothing and report through an event instead.
        if (document.pointerLockElement !== canvas) await wait(120);
      } catch {
        await wait(200);
      }
      if (document.pointerLockElement === canvas) break;
      if (performance.now() > giveUp) return pause(content.pause.lockFailed);
    }
    if (!playing()) return document.exitPointerLock();
    paused = false;
    ui.hide();
    await audioCtx!.resume();
  } finally {
    capturing = false;
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && !paused) pause();
});
addEventListener('blur', () => {
  if (!paused && !capturing) pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !paused) pause();
});

const active = () => playing() && !paused && document.pointerLockElement === canvas;

document.addEventListener('mousemove', (e) => {
  if (!active()) return;
  if (turning && director!.held) {
    hand.rotate(e.movementX, e.movementY);
    hasTurned = true;
  } else player.look(e.movementX, e.movementY);
});
addEventListener('mousedown', () => void (turning = active()));
addEventListener('mouseup', () => void (turning = false));

addEventListener('keydown', (e) => {
  if (e.code !== 'KeyE' || e.repeat || !active()) return;
  const d = director!;
  if (d.held) return putDown();
  if (d.canRaiseHand(facts())) return d.raiseHand(facts());
  const id = d.canPickUp ? hand.inReach(content.distances.reach) : null;
  if (!id) return;
  hand.take(id);
  heldPromptLeft = content.timings.heldPromptSeconds;
  d.pickUp(id);
});

// ------------------------------------------------------------------ the loop

function updatePrompt(dt: number): void {
  const d = director!;
  // Nothing on screen but the subtitle in the blackout, or once she has said goodbye.
  ui.dot(d.canMove);
  if (!d.canMove) return ui.setPrompt('', '');
  hintLeft -= dt;
  const hint = hintLeft > 0 ? content.prompts.controls : '';
  heldPromptLeft -= dt;
  if (d.held) {
    // Then it goes away. A standing "Put down" would push players to let go.
    if (heldPromptLeft <= 0) return ui.setPrompt('', '');
    return ui.setPrompt('E', content.prompts.putDown, hasTurned ? '' : content.prompts.rotate, true);
  }
  if (d.canRaiseHand(facts())) return ui.setPrompt('E', content.prompts.raiseHand);
  const id = d.canPickUp ? hand.inReach(content.distances.reach) : null;
  if (id) return ui.setPrompt('E', `${content.prompts.pickUp}: ${nameOf(id)}`, hint);
  ui.setPrompt('', '', hint);
}

const nameOf = (id: ObjectId) => content.objects.find((o) => o.id === id)!.name;

/** Let each hum lean gently towards the object it belongs to. */
function placeHums(): void {
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  for (const [id, object] of Object.entries(world.objects) as [ObjectId, THREE.Group][]) {
    const to = object.position.clone().sub(camera.position).setY(0).normalize();
    audio!.place(id, director!.held === id ? 0 : to.dot(right) * 0.5);
  }
}

function render(): void {
  renderer.shadowMap.needsUpdate = true;
  renderer.clear();
  camera.layers.set(0);
  renderer.render(world.scene, camera);
  renderer.clearDepth();
  camera.layers.set(HAND_LAYER);
  renderer.render(world.scene, camera);
}

let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  if (!playing() || paused) return;
  player.update(dt, director!.canMove);
  director!.update(dt, facts());
  if (!playing()) return;
  hand.update(dt);
  world.update(dt, camera);
  audio!.update();
  placeHums();
  updatePrompt(dt);
  render();
}

function resize(): void {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  // Resizing clears the canvas, and the loop does not draw while paused.
  if (playing()) render();
}
addEventListener('resize', resize);
resize();
ui.dot(false);
showTitle();
requestAnimationFrame(frame);

// Handles for scripted playthroughs. Stripped from builds.
if (import.meta.env.DEV) {
  Object.assign(window, { ruth: { player, world, hand, camera, renderer, get director() { return director; }, get audio() { return audio; } } });
}
