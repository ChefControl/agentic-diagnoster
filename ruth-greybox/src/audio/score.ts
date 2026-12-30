import type { ObjectId } from '../content';

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "F#4" to hertz. */
export function hz(note: string): number {
  const m = /^([A-G])(#?)(\d)$/.exec(note);
  if (!m) throw new Error(`Bad note: ${note}`);
  const midi = STEPS[m[1]] + (m[2] ? 1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * The five hums of Part 1: G with an added ninth, widely spaced. Any subset is
 * consonant, so the chord is warm whatever order the player finds it in. The
 * photo is the lowest: "He played the low notes."
 */
export const CHORD: Record<ObjectId, string> = {
  photo: 'G2',
  key: 'D3',
  sheet: 'B3',
  tags: 'D4',
  machine: 'A4',
};

/** [note or null for a rest, length in beats] */
export type Note = [string | null, number];

export interface Part {
  name: string;
  notes: Note[];
  pan: number;
  level: number;
  /** Written, but nobody sings it. */
  missing?: true;
}

/**
 * An original eight-bar piece in G, four beats to the bar. It was written for
 * four parts and is performed by three. Ruth's part is the tune, and twice the
 * others stop for two beats to let her lead in: those beats are now silent.
 */
export const PIECE: { bpm: number; parts: Part[] } = {
  bpm: 60,
  parts: [
    {
      name: 'Ruth',
      missing: true,
      pan: 0,
      level: 0.3,
      notes: [
        ['D5', 2], ['B4', 1], ['A4', 1],
        ['B4', 3], ['G4', 1],
        ['G4', 2], ['A4', 1], ['B4', 1],
        ['A4', 2], ['D5', 1], ['E5', 1],
        ['F#5', 2], ['E5', 1], ['D5', 1],
        ['B4', 3], ['A4', 1],
        ['G4', 2], ['C5', 1], ['B4', 1],
        ['A4', 2], ['B4', 1], ['C5', 1],
      ],
    },
    {
      name: 'Alto',
      pan: -0.45,
      level: 0.3,
      notes: [
        ['D4', 3], ['E4', 1],
        ['D4', 4],
        ['E4', 4],
        ['D4', 2], [null, 2],
        ['D4', 2], ['F#4', 2],
        ['E4', 4],
        ['E4', 2], ['G4', 2],
        ['F#4', 2], [null, 2],
      ],
    },
    {
      name: 'Tenor',
      pan: 0.45,
      level: 0.3,
      notes: [
        ['B3', 4],
        ['B3', 2], ['G3', 2],
        ['G3', 2], ['B3', 2],
        ['A3', 2], [null, 2],
        ['A3', 2], ['B3', 2],
        ['B3', 4],
        ['G3', 2], ['C4', 2],
        ['A3', 2], [null, 2],
      ],
    },
    {
      name: 'Bass',
      pan: 0.08,
      level: 0.36,
      notes: [
        ['G2', 4],
        ['E3', 2], ['D3', 2],
        ['C3', 4],
        ['D3', 2], [null, 2],
        ['B2', 4],
        ['E3', 2], ['D3', 2],
        ['C3', 2], ['A2', 2],
        ['D3', 2], [null, 2],
      ],
    },
  ],
};

export function pieceSeconds(): number {
  const beats = PIECE.parts[0].notes.reduce((sum, [, b]) => sum + b, 0);
  return (beats * 60) / PIECE.bpm;
}
