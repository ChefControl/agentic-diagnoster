import type { Director } from './director';

/**
 * Playtest notes, shown on the exit screen only when the address ends in
 * `?playtest`. They answer the prototype's question: did the player keep
 * holding after Ruth had finished speaking? Kept in memory, never sent.
 */
export function playtestNotes(director: Director): HTMLElement {
  const pre = document.createElement('pre');
  pre.className = 'notes';
  const s = (n: number) => `${n.toFixed(1)}s`.padStart(7);
  const rows = director.holds.map(
    (h) => `${h.id.padEnd(8)} held ${s(h.seconds)}   after her line ended ${s(h.afterLine)}   ended by ${h.releasedBy}`,
  );
  const total = director.holds.reduce((sum, h) => sum + h.afterLine, 0);
  pre.textContent = [
    'PLAYTEST NOTES: holds in Part 2',
    ...(rows.length ? rows : ['none']),
    `total time held after her line ended ${s(total)}`,
  ].join('\n');
  return pre;
}
