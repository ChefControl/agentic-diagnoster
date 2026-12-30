import * as THREE from 'three';

interface TextStyle {
  width: number;
  size: number;
  color: string;
  align?: 'left' | 'center';
  background?: string;
  glow?: string;
  padding?: number;
}

const FONT = 'Georgia, "Times New Roman", serif';

/** Word-wrapped text on a canvas texture. `aspect` is width over height. */
export function textTexture(text: string, style: TextStyle): { texture: THREE.CanvasTexture; aspect: number } {
  const { width, size, color, align = 'left', background, glow, padding = size * 0.6 } = style;
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = `${size}px ${FONT}`;
  g.font = font;

  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > width - padding * 2 && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);

  const leading = size * 1.35;
  canvas.width = width;
  canvas.height = Math.ceil(lines.length * leading + padding * 2);
  g.font = font;
  g.textBaseline = 'middle';
  g.textAlign = align;
  if (background) {
    g.fillStyle = background;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  g.fillStyle = color;
  if (glow) {
    g.shadowColor = glow;
    g.shadowBlur = size * 0.4;
  }
  const x = align === 'center' ? width / 2 : padding;
  // Twice, so the soft dark edge is strong enough to read against a lamp.
  for (let pass = 0; pass < (glow ? 2 : 1); pass++) {
    lines.forEach((l, i) => g.fillText(l, x, padding + leading * (i + 0.5)));
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, aspect: canvas.width / canvas.height };
}
