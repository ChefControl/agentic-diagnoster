import { beforeEach, describe, expect, it } from 'vitest';
import { content, type ObjectId } from '../src/content';
import { Director, type PlayerFacts, type Stage } from '../src/director';

const IDS: ObjectId[] = ['sheet', 'tags', 'key', 'photo', 'machine'];
const T = content.timings;
const FAR: PlayerFacts = { phoneDistance: 9, standDistance: 9, throughDoor: false };

let d: Director;
let voices: Set<ObjectId>;
let captions: Set<ObjectId>;
let log: string[];
let facts: PlayerFacts;

beforeEach(() => {
  voices = new Set();
  captions = new Set();
  log = [];
  facts = { ...FAR };
  const set = <T>(s: Set<T>, v: T, on: boolean) => void (on ? s.add(v) : s.delete(v));
  const stage: Stage = {
    subtitle: (l) => void (l && log.push(`${l.speaker}: ${l.text}`)),
    voice: (id, on) => set(voices, id, on),
    caption: (id, on) => set(captions, id, on),
    rain: (l) => void log.push(`rain ${l}`),
    phone: (on) => void log.push(`phone ${on}`),
    buzz: () => {},
    cool: () => {},
    black: (on) => void log.push(`black ${on}`),
    dressForAfter: () => void log.push('dress'),
    breath: () => void log.push('breath'),
    choir: (on) => void log.push(`choir ${on}`),
    releaseHeld: () => d.putDown(),
    entered: (s) => void log.push(s),
  };
  d = new Director(content, stage);
});

const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 20); i++) d.update(0.05, facts);
};
const hold = (id: ObjectId, seconds: number) => {
  d.pickUp(id);
  run(seconds);
  d.putDown();
};
const toPart2 = () => {
  d.begin();
  for (const id of IDS) hold(id, 8);
  run(T.part1.chordHold + 0.2);
  expect(d.state).toBe('PART_2');
};
const toCaptions = () => {
  toPart2();
  facts.phoneDistance = 1;
  run(0.05);
  facts.phoneDistance = 9;
};
const allCaptions = T.part2.firstCaptionDelay + 4 * T.part2.captionGap + 0.2;

describe('Part 1', () => {
  it('plays each line and adds each voice once, permanently', () => {
    d.begin();
    hold('key', 8);
    hold('key', 8);
    expect(log.filter((l) => l.startsWith('Ruth'))).toHaveLength(1);
    expect([...voices]).toEqual(['key']);
  });

  it('never loses a line when objects are grabbed quickly', () => {
    d.begin();
    for (const id of IDS) hold(id, 0.2);
    run(40);
    expect(log.filter((l) => l.startsWith('Ruth'))).toHaveLength(5);
  });

  it('holds the full chord for 8 seconds only after the last object is put down', () => {
    d.begin();
    for (const id of IDS.slice(0, 4)) hold(id, 8);
    d.pickUp('machine');
    run(60);
    expect(d.state).toBe('PART_1');
    d.putDown();
    run(7.8);
    expect(d.state).toBe('PART_1');
    expect(voices.size).toBe(5);
    run(0.4);
    expect(d.state).toBe('PART_2');
  });
});

describe('Part 2', () => {
  it('waits for the player to approach the phone, but not forever', () => {
    toPart2();
    run(T.part2.phoneFallback - 1);
    expect(captions.size).toBe(0);
    run(1 + allCaptions);
    expect(captions.size).toBe(5);
  });

  it('captions objects in order, about 4 seconds apart, silencing each', () => {
    toCaptions();
    run(T.part2.firstCaptionDelay + 0.1);
    expect([...captions]).toEqual(['sheet']);
    run(4);
    expect([...captions]).toEqual(['sheet', 'tags']);
    expect(voices.has('tags')).toBe(false);
    expect(voices.size).toBe(3);
  });

  it('gives back one voice while held, and only one', () => {
    toCaptions();
    run(allCaptions);
    expect(voices.size).toBe(0);
    d.pickUp('photo');
    d.pickUp('key');
    expect([...voices]).toEqual(['photo']);
    expect(captions.has('photo')).toBe(false);
    run(30);
    expect([...voices]).toEqual(['photo']);
    d.putDown();
    expect(voices.size).toBe(0);
    expect(captions.size).toBe(5);
  });

  it('does not caption an object that is in the hand', () => {
    toCaptions();
    d.pickUp('sheet');
    run(allCaptions);
    expect(captions.has('sheet')).toBe(false);
    expect(voices.has('sheet')).toBe(true);
    d.putDown();
    expect(captions.has('sheet')).toBe(true);
  });

  it('ends once all five have been held', () => {
    toCaptions();
    run(allCaptions);
    for (const id of IDS) hold(id, 3);
    run(T.part2.beatBeforeMicah + 0.2);
    expect(log.at(-1)).toMatch(/^Micah/);
    expect(d.canPickUp).toBe(false);
    run(content.lines.micah.seconds + 0.2);
    expect(log.at(-1)).toBe('phone false');
    run(T.part2.silenceAfterMicah + 0.2);
    expect(d.state).toBe('BLACKOUT');
  });

  it('ends after 150 seconds if nothing is held', () => {
    toCaptions();
    run(149);
    expect(log.some((l) => l.startsWith('Micah'))).toBe(false);
    run(1 + T.part2.beatBeforeMicah + 0.2);
    expect(log.some((l) => l.startsWith('Micah'))).toBe(true);
  });

  it('waits for a held object at the limit, for up to 60 more seconds', () => {
    toCaptions();
    run(140);
    d.pickUp('machine');
    run(69);
    expect(d.held).toBe('machine');
    expect(log.some((l) => l.startsWith('Micah'))).toBe(false);
    run(1.5);
    expect(d.held).toBe(null);
    expect(d.holds.at(-1)).toMatchObject({ id: 'machine', releasedBy: 'limit' });
  });

  it('lets the player change their mind in the pause before Micah', () => {
    toCaptions();
    run(151);
    d.pickUp('tags');
    run(20);
    expect(log.some((l) => l.startsWith('Micah'))).toBe(false);
  });

  it('records time held after the line has ended', () => {
    toCaptions();
    run(allCaptions);
    hold('tags', 14.5);
    expect(d.holds.at(-1)!.afterLine).toBeCloseTo(10, 1);
  });
});

describe('after', () => {
  const toPart3 = () => {
    toCaptions();
    run(150 + 30);
    expect(d.state).toBe('PART_3');
  };

  it('is dark for about 10 seconds with the neighbour, then relights', () => {
    toCaptions();
    run(150);
    while (d.state !== 'BLACKOUT') run(0.05);
    run(9.8);
    expect(d.state).toBe('BLACKOUT');
    expect(log.at(-1)).toMatch(/^Neighbour/);
    run(0.4);
    expect(d.state).toBe('PART_3');
  });

  it('breathes, then sings, once, and sings until the player leaves', () => {
    toPart3();
    facts.standDistance = 1;
    d.raiseHand(facts);
    d.raiseHand(facts);
    expect(log.at(-1)).toBe('breath');
    run(300);
    expect(log.filter((l) => l === 'breath')).toHaveLength(1);
    expect(log.filter((l) => l.startsWith('choir'))).toEqual(['choir true']);
    facts.throughDoor = true;
    run(0.1);
    expect(log.some((l) => l === 'Ruth: Good. Again on Thursday.')).toBe(true);
    run(content.lines.ruthLast.seconds + 0.2);
    expect(d.state).toBe('EXIT');
  });

  it('can be left from every playable state', () => {
    d.begin();
    d.pickUp('key');
    d.leaveRoom();
    expect(d.state).toBe('EXIT');
    expect(() => d.machine.go('PART_2')).toThrow();
  });
});
