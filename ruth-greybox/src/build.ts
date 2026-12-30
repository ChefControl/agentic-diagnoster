import * as THREE from 'three';

/** Shorthand for greybox geometry. */

type Vec3 = [number, number, number];

export const mat = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra });

export function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: Vec3 = [0, 0, 0],
  rotation: Vec3 = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.rotation.set(...rotation);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export const box = (size: Vec3, material: THREE.Material, position?: Vec3, rotation?: Vec3) =>
  mesh(new THREE.BoxGeometry(...size), material, position, rotation);

export const rod = (radius: number, length: number, material: THREE.Material, position?: Vec3, rotation?: Vec3) =>
  mesh(new THREE.CylinderGeometry(radius, radius, length, 12), material, position, rotation);

export const pill = (radius: number, length: number, material: THREE.Material, position?: Vec3, rotation?: Vec3) =>
  mesh(new THREE.CapsuleGeometry(radius, length, 4, 10), material, position, rotation);

export function group(...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.add(...children);
  return g;
}
