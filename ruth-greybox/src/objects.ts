import * as THREE from 'three';
import type { ObjectId } from './content';
import { box, group, mat, mesh, pill, rod } from './build';

/** Where an object lives, and how it sits in the hand. Every front faces +z. */
export interface ObjectSpec {
  build: () => THREE.Group;
  position: [number, number, number];
  /** Tilt back, then turn. */
  tilt: number;
  turn: number;
  captionHeight: number;
  heldDistance: number;
  /** Lean towards the player in the hand, for things seen from above. */
  heldTilt?: number;
}

const paper = 0xf3ead7;

function sheetTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 440;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f3ead7';
  g.fillRect(0, 0, 640, 440);
  g.strokeStyle = g.fillStyle = '#3a332c';
  for (let page = 0; page < 2; page++) {
    const x0 = 30 + page * 320;
    for (let s = 0; s < 4; s++) {
      const y0 = 50 + s * 95;
      g.lineWidth = 1.2;
      for (let l = 0; l < 5; l++) {
        g.beginPath();
        g.moveTo(x0, y0 + l * 9);
        g.lineTo(x0 + 260, y0 + l * 9);
        g.stroke();
      }
      for (let n = 0; n < 8; n++) {
        const x = x0 + 22 + n * 31;
        const y = y0 + 18 + Math.round(Math.sin(n * 1.7 + s * 2.1 + page) * 4) * 4.5;
        g.beginPath();
        g.ellipse(x, y, 6, 4.4, -0.35, 0, 7);
        g.fill();
        g.beginPath();
        g.moveTo(x + 5.5, y);
        g.lineTo(x + 5.5, y - 28);
        g.stroke();
      }
    }
  }
  // Ruth's pencil: breath marks, two rings, one underline.
  g.strokeStyle = '#b0432f';
  g.lineWidth = 3;
  const tick = (x: number, y: number) => {
    g.beginPath();
    g.moveTo(x - 7, y - 14);
    g.quadraticCurveTo(x + 5, y - 12, x - 3, y + 3);
    g.stroke();
  };
  [[130, 38], [225, 133], [440, 38], [530, 228], [160, 325]].forEach(([x, y]) => tick(x, y));
  for (const [x, y, rx] of [[92, 68, 34], [475, 162, 42]]) {
    g.beginPath();
    g.ellipse(x, y, rx, 30, -0.1, 0.2, 6.6);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(370, 388);
  g.lineTo(480, 392);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function sheet(): THREE.Group {
  const page = mat(paper);
  const map = sheetTexture();
  const print = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0x5a544a });
  return group(
    box([0.44, 0.3, 0.006], page, [0, 0, 0]),
    mesh(new THREE.PlaneGeometry(0.44, 0.3), print, [0, 0, 0.004]),
    box([0.004, 0.3, 0.004], mat(0xcbbfa6), [0, 0, 0.004]),
  );
}

function tags(): THREE.Group {
  const card = mat(0xa9805a);
  const g = group(
    box([0.3, 0.012, 0.2], card, [0, -0.05, 0]),
    box([0.3, 0.1, 0.012], card, [0, 0, 0.1]),
    box([0.3, 0.1, 0.012], card, [0, 0, -0.1]),
    box([0.012, 0.1, 0.2], card, [0.15, 0, 0]),
    box([0.012, 0.1, 0.2], card, [-0.15, 0, 0]),
  );
  const white = mat(0xf5efe2);
  const ink = mat(0x3d4a63);
  const bands = [0xb5543c, 0x4f7a6b, 0x4a6591, 0xc0923f];
  for (let i = 0; i < 9; i++) {
    const tag = group(
      box([0.1, 0.066, 0.004], white),
      box([0.1, 0.017, 0.005], mat(bands[i % 4]), [0, 0.025, 0.0005]),
      box([0.03 + ((i * 7) % 5) * 0.008, 0.006, 0.005], ink, [-0.008, -0.004, 0.0005]),
    );
    tag.position.set(-0.085 + (i % 3) * 0.085, 0.028 + (i % 2) * 0.012, -0.065 + Math.floor(i / 3) * 0.055);
    tag.rotation.set(-0.25, ((i % 3) - 1) * 0.12, ((i * 5) % 7) * 0.04 - 0.12);
    g.add(tag);
  }
  return g;
}

function key(): THREE.Group {
  const brass = mat(0xc9a24a);
  const ribbon = mat(0xc22f2a, { side: THREE.DoubleSide });
  return group(
    mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 20), brass, [0, -0.045, 0]),
    rod(0.0055, 0.085, brass, [0, -0.11, 0]),
    box([0.022, 0.009, 0.006], brass, [0.012, -0.145, 0]),
    box([0.016, 0.009, 0.006], brass, [0.009, -0.127, 0]),
    // A loop of ribbon, hanging from the hook.
    box([0.013, 0.115, 0.003], ribbon, [-0.007, 0.022, 0], [0, 0, -0.12]),
    box([0.013, 0.115, 0.003], ribbon, [0.007, 0.022, 0], [0, 0, 0.12]),
    box([0.013, 0.07, 0.003], ribbon, [0.018, -0.068, 0.006], [0, 0, 0.45]),
    box([0.013, 0.06, 0.003], ribbon, [-0.017, -0.063, 0.006], [0, 0, -0.45]),
  );
}

function photo(): THREE.Group {
  const wood = mat(0x5b3b25);
  const g = group(
    box([0.28, 0.22, 0.018], wood),
    box([0.24, 0.18, 0.004], mat(0xe6d5b4), [0, 0, 0.01]),
  );
  // Two children at a piano, seen from behind, in flat sepia shapes.
  const flat = (x: number, y: number, w: number, h: number, color: number, z = 0.014) =>
    g.add(box([w, h, 0.003], mat(color), [x, y, z]));
  flat(0, -0.075, 0.24, 0.03, 0xb79d74);
  flat(0, 0.005, 0.19, 0.085, 0x6d513a);
  flat(0, -0.028, 0.19, 0.011, 0xf0e6d0, 0.016);
  flat(0, -0.068, 0.15, 0.012, 0x4f3a29, 0.019);
  const child = (x: number, tall: number, shirt: number, hair: number) => {
    g.add(pill(0.019, 0.026 * tall, mat(shirt), [x, -0.036, 0.018]));
    g.add(mesh(new THREE.SphereGeometry(0.0165, 12, 10), mat(hair), [x, 0.012 + 0.012 * tall, 0.02]));
  };
  child(-0.034, 1, 0x8f8066, 0x6a4c33);
  child(0.034, 1.5, 0xc49a72, 0x855c37);
  g.children.forEach((c) => (c.castShadow = false));
  g.children[0].castShadow = true;
  // Strut at the back.
  g.add(box([0.05, 0.17, 0.006], wood, [0, -0.015, -0.035], [0.3, 0, 0]));
  return g;
}

function machine(): THREE.Group {
  const shell = mat(0x4a4540);
  const dark = mat(0x26231f);
  const pale = mat(0xbdb4a4);
  const g = group(
    box([0.26, 0.05, 0.19], shell, [0, 0, 0]),
    box([0.12, 0.006, 0.08], dark, [-0.05, 0.027, -0.03]),
    rod(0.014, 0.008, pale, [-0.078, 0.029, -0.03]),
    rod(0.014, 0.008, pale, [-0.022, 0.029, -0.03]),
    box([0.07, 0.006, 0.09], dark, [0.075, 0.027, -0.025]),
    mesh(new THREE.SphereGeometry(0.006, 10, 8), mat(0xff5a3c, { emissive: 0xd03a20 }), [0.105, 0.028, 0.055]),
  );
  for (let i = 0; i < 4; i++) g.add(box([0.032, 0.012, 0.022], pale, [-0.1 + i * 0.044, 0.028, 0.06]));
  return g;
}

export const OBJECTS: Record<ObjectId, ObjectSpec> = {
  sheet: { build: sheet, position: [0, 1.2, -2.25], tilt: -0.42, turn: Math.PI, captionHeight: 0.4, heldDistance: 0.55 },
  tags: { build: tags, position: [0.3, 0.807, 3.95], tilt: 0, turn: Math.PI, captionHeight: 0.36, heldDistance: 0.6, heldTilt: 0.75 },
  key: { build: key, position: [5.93, 1.5, -1.3], tilt: 0, turn: -Math.PI / 2, captionHeight: 0.32, heldDistance: 0.34 },
  photo: { build: photo, position: [-3.1, 1.36, -4.08], tilt: -0.14, turn: 0.12, captionHeight: 0.34, heldDistance: 0.42 },
  machine: { build: machine, position: [5.45, 0.675, -3.6], tilt: 0, turn: -Math.PI / 2, captionHeight: 0.38, heldDistance: 0.5, heldTilt: 0.8 },
};
