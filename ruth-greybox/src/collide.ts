export interface Block {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
export interface Post {
  x: number;
  z: number;
  r: number;
}

/** Push a circle out of everything solid. Sliding along walls falls out of this. */
export function resolve(p: { x: number; z: number }, radius: number, blocks: Block[], posts: Post[]): void {
  for (let pass = 0; pass < 3; pass++) {
    for (const b of blocks) {
      const nx = Math.max(b.minX, Math.min(p.x, b.maxX));
      const nz = Math.max(b.minZ, Math.min(p.z, b.maxZ));
      const dx = p.x - nx;
      const dz = p.z - nz;
      const d = Math.hypot(dx, dz);
      if (d >= radius || d === 0) continue;
      p.x = nx + (dx / d) * radius;
      p.z = nz + (dz / d) * radius;
    }
    for (const o of posts) {
      const dx = p.x - o.x;
      const dz = p.z - o.z;
      const d = Math.hypot(dx, dz);
      const min = o.r + radius;
      if (d >= min || d === 0) continue;
      p.x = o.x + (dx / d) * min;
      p.z = o.z + (dz / d) * min;
    }
  }
}
