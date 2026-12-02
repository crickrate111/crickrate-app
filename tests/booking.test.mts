import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, describeRefundTiers, prettyDate, rupees, time12, todayIST, toInstant } from '../src/features/booking/format.ts';
import { nextSelection, selectionSummary } from '../src/features/booking/selection.ts';

const slot = (h: number, status = 'free', price = 100000) => ({
  key: `${h * 60}-${h * 60 + 60}`,
  startMin: h * 60,
  endMin: h * 60 + 60,
  status,
  pricePaise: price,
});

test('turf selection grows, shrinks and never jumps over taken slots', () => {
  const slots = [slot(6), slot(7), slot(8), slot(9, 'booked'), slot(10)];
  const k = (h: number) => `${h * 60}-${h * 60 + 60}`;
  let sel = nextSelection(slots, [], k(6), 'turf');
  assert.deepEqual(sel, [k(6)]);
  sel = nextSelection(slots, sel, k(8), 'turf'); // extend over 7
  assert.deepEqual(sel, [k(6), k(7), k(8)]);
  sel = nextSelection(slots, sel, k(6), 'turf'); // tap the start: shrink
  assert.deepEqual(sel, [k(7), k(8)]);
  sel = nextSelection(slots, sel, k(10), 'turf'); // 9 is booked: start over at 10
  assert.deepEqual(sel, [k(10)]);
  sel = nextSelection(slots, sel, k(9), 'turf'); // booked slot can't be tapped
  assert.deepEqual(sel, [k(10)]);
  sel = nextSelection(slots, sel, k(10), 'turf'); // tap the only one: clear
  assert.deepEqual(sel, []);
});

test('ground selection is a single session', () => {
  const sessions = [
    { key: 'a', startMin: 420, endMin: 660, status: 'free', pricePaise: 400000 },
    { key: 'b', startMin: 420, endMin: 1080, status: 'free', pricePaise: 900000 },
  ];
  assert.deepEqual(nextSelection(sessions, [], 'a', 'ground'), ['a']);
  assert.deepEqual(nextSelection(sessions, ['a'], 'b', 'ground'), ['b']);
  assert.deepEqual(nextSelection(sessions, ['b'], 'b', 'ground'), []);
  assert.equal(selectionSummary(sessions, ['b'])?.pricePaise, 900000);
});

test('summary totals the range', () => {
  const slots = [slot(18, 'free', 150000), slot(19, 'free', 150000)];
  const s = selectionSummary(slots, slots.map((x) => x.key));
  assert.equal(s?.startMin, 1080);
  assert.equal(s?.endMin, 1200);
  assert.equal(s?.pricePaise, 300000);
  assert.equal(selectionSummary(slots, []), null);
});

test('formatting', () => {
  assert.equal(rupees(150000), '₹1,500');
  assert.equal(rupees(null), '—');
  assert.equal(time12('18:30'), '6:30 PM');
  assert.equal(time12('00:00'), '12:00 AM');
  assert.equal(todayIST(new Date('2026-12-04T18:31:00Z')), '2026-12-05');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(prettyDate('2026-12-05', '2026-12-05'), 'Today');
  assert.equal(prettyDate('2026-12-06', '2026-12-05'), 'Tomorrow');
  assert.equal(prettyDate('2026-12-08', '2026-12-05'), 'Tue, 8 Dec');
  assert.equal(toInstant('2026-12-05', 1080).toISOString(), '2026-12-05T12:30:00.000Z');
  assert.deepEqual(describeRefundTiers([{ hoursBefore: 0, percent: 0 }, { hoursBefore: 24, percent: 100 }]), [
    'Full refund if cancelled at least 24 h before',
    'No refund if cancelled later',
  ]);
});
