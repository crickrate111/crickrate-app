import type { BookingStatus, RefundTier } from './api';

/** "₹1,500" from paise. */
export function rupees(paise: number | null | undefined): string {
  if (paise == null) return '—';
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

const IST_OFFSET_MS = 330 * 60_000;

/** Today's date in India as YYYY-MM-DD. */
export function todayIST(now = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The real moment a booking's minute falls on (operating-day minutes can pass midnight). */
export function toInstant(date: string, minute: number): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) + (minute - 330) * 60_000);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dateParts(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return { weekday: WEEKDAYS[d.getUTCDay()], day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()] };
}

/** "Sat, 5 Dec" (or "Today"/"Tomorrow"). */
export function prettyDate(date: string, today = todayIST()): string {
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  const p = dateParts(date);
  return `${p.weekday}, ${p.day} ${p.month}`;
}

/** "18:30" → "6:30 PM". Wraps past midnight. */
export function time12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const STATUS_TEXT: Record<BookingStatus, string> = {
  pending_payment: 'Awaiting payment',
  requested: 'Waiting for venue',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  rejected: 'Declined',
  expired: 'Expired',
};

export function statusColor(status: BookingStatus): 'success' | 'warning' | 'live' | 'muted' {
  if (status === 'confirmed') return 'success';
  if (status === 'requested' || status === 'pending_payment') return 'warning';
  if (status === 'completed') return 'muted';
  return 'live';
}

/** "Free cancellation up to 24 h before · 50% refund up to 6 h before · …" */
export function describeRefundTiers(tiers: RefundTier[]): string[] {
  return [...tiers]
    .sort((a, b) => b.hoursBefore - a.hoursBefore)
    .map((t) => {
      const when = t.hoursBefore === 0 ? 'until the start time' : `at least ${t.hoursBefore} h before`;
      return t.percent === 100 ? `Full refund if cancelled ${when}` : t.percent === 0 ? `No refund if cancelled later` : `${t.percent}% refund if cancelled ${when}`;
    });
}
