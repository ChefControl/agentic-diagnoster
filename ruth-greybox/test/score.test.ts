import { expect, it } from 'vitest';
import { CHORD, hz, PIECE, pieceSeconds } from '../src/audio/score';

const beats = (i: number) => PIECE.parts[i].notes.reduce((n, [, b]) => n + b, 0);

it('gives every part the same length, so the loop lines up', () => {
  PIECE.parts.forEach((_, i) => expect(beats(i)).toBe(32));
  expect(pieceSeconds()).toBe(32);
});

it('leaves exactly one part out, and leaves gaps only it would fill', () => {
  expect(PIECE.parts.filter((p) => p.missing).map((p) => p.name)).toEqual(['Ruth']);
  const at = (i: number, beat: number) => {
    let t = 0;
    for (const [note, b] of PIECE.parts[i].notes) if ((t += b) > beat) return note;
  };
  for (const beat of [14, 15, 30, 31]) {
    expect(at(0, beat)).not.toBeNull();
    for (const i of [1, 2, 3]) expect(at(i, beat)).toBeNull();
  }
});

it('uses real notes', () => {
  expect(hz('A4')).toBe(440);
  for (const n of [...Object.values(CHORD), ...PIECE.parts.flatMap((p) => p.notes.map(([x]) => x ?? 'A4'))]) {
    expect(hz(n)).toBeGreaterThan(60);
  }
});
