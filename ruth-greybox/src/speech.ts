import type { Line } from './content';

/**
 * One voice at a time. Lines are silent placeholders: a subtitle held for
 * `line.seconds`. When recordings exist, start and stop them where `show` is
 * called.
 */
export class Speech {
  private queue: Line[] = [];
  private current: Line | null = null;
  private left = 0;

  constructor(private readonly show: (line: Line | null) => void) {}

  get idle(): boolean {
    return !this.current && this.queue.length === 0;
  }

  /** Plays after anything already speaking, so no line is lost. */
  enqueue(line: Line): void {
    this.queue.push(line);
    if (!this.current) this.next();
  }

  /** Plays now, dropping anything already speaking. */
  interrupt(line: Line): void {
    this.queue = [line];
    this.next();
  }

  stop(): void {
    this.queue = [];
    if (this.current) this.next();
  }

  update(dt: number): void {
    if (!this.current) return;
    this.left -= dt;
    if (this.left <= 0) this.next();
  }

  private next(): void {
    this.current = this.queue.shift() ?? null;
    this.left = this.current?.seconds ?? 0;
    this.show(this.current);
  }
}
