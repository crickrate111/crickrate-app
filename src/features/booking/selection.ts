/**
 * Which slots a tap selects. Turfs: a run of back-to-back free slots (tap
 * one, then extend by tapping the next; tapping an end shrinks it). Full
 * grounds: exactly one session.
 */
export type SelectableSlot = { key: string; startMin: number; endMin: number; status: string };

export function nextSelection(slots: SelectableSlot[], selected: string[], tapped: string, type: 'turf' | 'ground'): string[] {
  const slot = slots.find((s) => s.key === tapped);
  if (!slot || slot.status !== 'free') return selected;
  if (type === 'ground') return selected[0] === tapped ? [] : [tapped];

  const idx = slots.indexOf(slot);
  const chosen = slots.map((s, i) => (selected.includes(s.key) ? i : -1)).filter((i) => i >= 0);
  if (chosen.length === 0) return [tapped];
  const lo = Math.min(...chosen);
  const hi = Math.max(...chosen);

  if (idx === lo && lo === hi) return [];
  if (idx === lo) return slots.slice(lo + 1, hi + 1).map((s) => s.key);
  if (idx === hi) return slots.slice(lo, hi).map((s) => s.key);
  if (idx > lo && idx < hi) return [tapped];

  const range = slots.slice(Math.min(lo, idx), Math.max(hi, idx) + 1);
  const contiguous = range.every((s, i) => s.status === 'free' && (i === 0 || range[i - 1].endMin === s.startMin));
  return contiguous ? range.map((s) => s.key) : [tapped];
}

/** The selected range as one booking: start, end and total price. */
export function selectionSummary<T extends SelectableSlot & { pricePaise: number }>(slots: T[], selected: string[]) {
  const chosen = slots.filter((s) => selected.includes(s.key));
  if (chosen.length === 0) return null;
  return {
    first: chosen[0],
    last: chosen[chosen.length - 1],
    startMin: chosen[0].startMin,
    endMin: chosen[chosen.length - 1].endMin,
    pricePaise: chosen.reduce((sum, s) => sum + s.pricePaise, 0),
    count: chosen.length,
  };
}
