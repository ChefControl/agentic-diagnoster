import type { Content, Line, ObjectId } from './content';
import { StateMachine, type State } from './machine';
import { Speech } from './speech';

/** Everything the rules can make happen in the room. No rule lives behind it. */
export interface Stage {
  subtitle(line: Line | null): void;
  voice(id: ObjectId, on: boolean, fade: number): void;
  rain(level: number, fade: number): void;
  caption(id: ObjectId, visible: boolean, fade: number): void;
  phone(lit: boolean): void;
  buzz(): void;
  /** 0 is the warm room, 1 is Part 2's slightly cooler one. */
  cool(amount: number, fade: number): void;
  black(on: boolean, fade: number): void;
  dressForAfter(): void;
  breath(): void;
  choir(on: boolean, fade: number): void;
  /** Return the held object to its place. Must call `putDown` on the director. */
  releaseHeld(): void;
  entered(state: State): void;
}

/** Where the player is, reported every frame. */
export interface PlayerFacts {
  phoneDistance: number;
  standDistance: number;
  throughDoor: boolean;
}

export interface Hold {
  id: ObjectId;
  seconds: number;
  /** Time held after Ruth's line had finished: holding for the hum alone. */
  afterLine: number;
  releasedBy: 'player' | 'limit' | 'left room';
}

type Part2Phase = 'ringing' | 'told' | 'micah' | 'dark';

/** The room's rules. Knows nothing of Three.js or Web Audio, so it can be tested. */
export class Director {
  readonly machine: StateMachine;
  readonly holds: Hold[] = [];
  held: ObjectId | null = null;

  private readonly speech: Speech;
  private t = 0;
  private heldFor = 0;

  // Part 1
  private readonly heard = new Set<ObjectId>();
  private chordFor: number | null = null;

  // Part 2
  private phase: Part2Phase = 'ringing';
  private phaseT = 0;
  private nextBuzz = 0;
  private readonly told = new Set<ObjectId>();
  private readonly reheld = new Set<ObjectId>();
  private quietFor = 0;
  private forced = false;

  // Blackout and Part 3
  private cueSpoken = false;
  private raisedAt: number | null = null;
  private singing = false;
  private leaving = false;

  constructor(
    private readonly content: Content,
    private readonly stage: Stage,
    start: State = 'WARNING',
  ) {
    this.speech = new Speech((line) => stage.subtitle(line));
    this.machine = new StateMachine(start, (state) => this.enter(state));
  }

  get state(): State {
    return this.machine.state;
  }

  get canPickUp(): boolean {
    if (this.held) return false;
    if (this.state === 'PART_1') return true;
    return this.state === 'PART_2' && (this.phase === 'ringing' || this.phase === 'told');
  }

  get canMove(): boolean {
    return this.state === 'PART_1' || this.state === 'PART_2' || (this.state === 'PART_3' && !this.leaving);
  }

  canRaiseHand(facts: PlayerFacts): boolean {
    return (
      this.state === 'PART_3' &&
      this.raisedAt === null &&
      !this.leaving &&
      facts.standDistance <= this.content.distances.stand
    );
  }

  begin(): void {
    this.machine.go('PART_1');
  }

  leaveRoom(): void {
    if (this.held) this.recordHold('left room');
    this.held = null;
    this.speech.stop();
    this.machine.go('EXIT');
  }

  pickUp(id: ObjectId): void {
    if (!this.canPickUp) return;
    this.held = id;
    this.heldFor = 0;
    const line = this.object(id).line;

    if (this.state === 'PART_1') {
      if (this.heard.has(id)) return;
      this.heard.add(id);
      this.stage.voice(id, true, this.content.timings.part1.voiceFadeIn);
      this.speech.enqueue(line);
      return;
    }

    const t = this.content.timings.part2;
    this.stage.caption(id, false, t.captionVanish);
    this.stage.voice(id, true, t.voiceReturn);
    this.speech.interrupt(line);
  }

  putDown(): void {
    const id = this.held;
    if (!id) return;
    if (this.state === 'PART_2') this.recordHold(this.forced ? 'limit' : 'player');
    this.held = null;

    // Before its caption has arrived, an object is still only Ruth's.
    if (this.state === 'PART_2' && this.told.has(id)) {
      this.reheld.add(id);
      this.speech.stop();
      this.silence(id);
    }
  }

  raiseHand(facts: PlayerFacts): void {
    if (!this.canRaiseHand(facts)) return;
    this.raisedAt = this.t;
    this.stage.breath();
  }

  update(dt: number, facts: PlayerFacts): void {
    this.t += dt;
    if (this.held) this.heldFor += dt;
    this.speech.update(dt);
    switch (this.state) {
      case 'PART_1':
        return this.updatePart1(dt);
      case 'PART_2':
        return this.updatePart2(dt, facts);
      case 'BLACKOUT':
        return this.updateBlackout();
      case 'PART_3':
        return this.updatePart3(facts);
    }
  }

  private enter(state: State): void {
    const { timings, levels } = this.content;
    this.t = 0;
    this.cueSpoken = false;
    switch (state) {
      case 'PART_1':
        this.stage.rain(levels.rainPart1, 3);
        break;
      case 'PART_2':
        this.setPhase('ringing');
        this.nextBuzz = 0;
        this.stage.phone(true);
        break;
      case 'BLACKOUT':
        this.stage.black(true, 0);
        for (const o of this.content.objects) this.stage.voice(o.id, false, 0.1);
        this.stage.rain(levels.rainBlackout, timings.blackout.rainFade);
        break;
      case 'PART_3':
        this.stage.dressForAfter();
        this.stage.cool(0, 0);
        this.stage.rain(levels.rainPart3, timings.part3.lightsUp);
        this.stage.black(false, timings.part3.lightsUp);
        break;
    }
    this.stage.entered(state);
  }

  private updatePart1(dt: number): void {
    const everyoneHeard = this.heard.size === this.content.objects.length && this.speech.idle;
    if (this.chordFor === null) {
      if (everyoneHeard && !this.held) this.chordFor = 0;
      return;
    }
    this.chordFor += dt;
    if (this.chordFor >= this.content.timings.part1.chordHold && !this.held) this.machine.go('PART_2');
  }

  private updatePart2(dt: number, facts: PlayerFacts): void {
    const t = this.content.timings.part2;
    this.phaseT += dt;

    switch (this.phase) {
      case 'ringing':
        if (this.t >= this.nextBuzz) {
          this.stage.buzz();
          this.nextBuzz += t.phoneBuzzEvery;
        }
        if (facts.phoneDistance <= this.content.distances.phone || this.t >= t.phoneFallback) {
          this.setPhase('told');
          this.stage.rain(this.content.levels.rainPart2, t.rainFade);
          this.stage.cool(1, t.coolFade);
        }
        return;

      case 'told': {
        this.content.objects.forEach((o, i) => {
          if (this.told.has(o.id) || this.phaseT < t.firstCaptionDelay + i * t.captionGap) return;
          this.told.add(o.id);
          // A held object keeps its voice; its caption waits until it is put down.
          if (this.held !== o.id) this.silence(o.id);
        });

        const done = this.reheld.size === this.content.objects.length || this.phaseT >= t.softLimit;
        if (this.held) {
          this.quietFor = 0;
          if (this.phaseT >= t.softLimit + t.holdGrace) {
            this.forced = true;
            this.stage.releaseHeld();
          }
        } else if (done) {
          this.quietFor += dt;
          if (this.quietFor >= t.beatBeforeMicah) {
            this.setPhase('micah');
            this.speech.interrupt(this.content.lines.micah);
          }
        }
        return;
      }

      case 'micah':
        if (this.speech.idle) {
          this.setPhase('dark');
          this.stage.phone(false);
        }
        return;

      case 'dark':
        if (this.phaseT >= t.silenceAfterMicah) this.machine.go('BLACKOUT');
    }
  }

  private updateBlackout(): void {
    const t = this.content.timings.blackout;
    if (!this.cueSpoken && this.t >= t.neighbourDelay) {
      this.cueSpoken = true;
      this.speech.enqueue(this.content.lines.neighbour);
    }
    if (this.t >= t.seconds && this.speech.idle) this.machine.go('PART_3');
  }

  private updatePart3(facts: PlayerFacts): void {
    const t = this.content.timings.part3;
    if (this.leaving) {
      if (this.speech.idle) this.machine.go('EXIT');
      return;
    }
    if (facts.throughDoor) {
      this.leaving = true;
      this.speech.interrupt(this.content.lines.ruthLast);
      this.stage.choir(false, t.choirFadeOut);
      this.stage.black(true, this.content.lines.ruthLast.seconds);
      return;
    }
    if (!this.cueSpoken && this.t >= t.altoDelay) {
      this.cueSpoken = true;
      this.speech.enqueue(this.content.lines.alto);
    }
    if (this.raisedAt !== null && !this.singing && this.t >= this.raisedAt + t.breathSeconds) {
      this.singing = true;
      this.stage.choir(true, 0);
    }
  }

  private silence(id: ObjectId): void {
    const t = this.content.timings.part2;
    this.stage.caption(id, true, t.captionFade);
    this.stage.voice(id, false, t.voiceFadeOut);
  }

  private setPhase(phase: Part2Phase): void {
    this.phase = phase;
    this.phaseT = 0;
  }

  private recordHold(releasedBy: Hold['releasedBy']): void {
    if (this.state !== 'PART_2' || !this.held) return;
    this.holds.push({
      id: this.held,
      seconds: this.heldFor,
      afterLine: Math.max(0, this.heldFor - this.object(this.held).line.seconds),
      releasedBy,
    });
  }

  private object(id: ObjectId) {
    return this.content.objects.find((o) => o.id === id)!;
  }
}
