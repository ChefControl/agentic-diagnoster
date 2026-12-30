export type State = 'WARNING' | 'PART_1' | 'PART_2' | 'BLACKOUT' | 'PART_3' | 'EXIT';

/** Every legal move. "Leave room" is why each playable state can reach EXIT. */
const NEXT: Record<State, readonly State[]> = {
  WARNING: ['PART_1'],
  PART_1: ['PART_2', 'EXIT'],
  PART_2: ['BLACKOUT', 'EXIT'],
  BLACKOUT: ['PART_3', 'EXIT'],
  PART_3: ['EXIT'],
  EXIT: ['WARNING'],
};

export class StateMachine {
  constructor(
    public state: State,
    private readonly onEnter: (state: State, from: State) => void,
  ) {}

  go(to: State): void {
    const from = this.state;
    if (!NEXT[from].includes(to)) throw new Error(`Illegal transition ${from} > ${to}`);
    this.state = to;
    this.onEnter(to, from);
  }
}
