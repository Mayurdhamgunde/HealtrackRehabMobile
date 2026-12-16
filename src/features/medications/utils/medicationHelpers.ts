import type {
  MedicationSlot,
  RoundDose,
  RoundPatient,
  RoundSummary,
} from '@/features/medications/api/medicationIntakeRepository';

export type IdLike = string | {$oid: string};
export type DateLike = string | {$date: string};

export interface ScheduleLike {
  frequency?: string;
  duration?: string;
  start_date?: DateLike;
  end_date?: DateLike;
}

export interface TrackableMedicationLike {
  _id?: IdLike;
  drug_name: string;
  strength?: string;
  route?: string;
  instructions?: string;
  frequency?: string;
  duration?: string;
  start_date?: DateLike;
  end_date?: DateLike;
  schedules?: ScheduleLike[];
}

export interface TrackablePrescriptionLike {
  _id?: IdLike;
  prescription_date?: DateLike;
  date?: DateLike;
  medications?: TrackableMedicationLike[];
}

export interface ScheduleWindow {
  frequency: string;
  start: string | null;
  end: string | null;
}

export const SLOTS: Array<{key: MedicationSlot; label: string}> = [
  {key: 'morning', label: 'Morning'},
  {key: 'afternoon', label: 'Afternoon'},
  {key: 'evening', label: 'Evening'},
  {key: 'night', label: 'Night'},
];

export const SLOT_ORDER: MedicationSlot[] = [
  'morning',
  'afternoon',
  'evening',
  'night',
];

export const SLOT_LABEL: Record<MedicationSlot, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
};

const PART_RE = '\\d+(?:\\.\\d+)?(?:\\/\\d+)?';
const FREQ_RE = new RegExp(`^${PART_RE}(?:-${PART_RE}){2,3}$`);

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Extract string ID from raw string or Mongo extended-JSON `{$oid}` wrapper. */
export function idOf(v?: IdLike | null): string {
  if (!v) return '';
  return typeof v === 'string' ? v : v.$oid || '';
}

/** Extract `YYYY-MM-DD` key from ISO date string or Mongo extended-JSON `{$date}`. */
export function dateKeyOf(v?: DateLike | null): string | null {
  if (!v) return null;
  const raw = typeof v === 'string' ? v : v.$date;
  return raw ? raw.slice(0, 10) : null;
}

/** Return clinic-local `YYYY-MM-DD` string matching Web/IST calendar formatting. */
export function localDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Shift a `YYYY-MM-DD` key forward/backward by `delta` calendar days. */
export function shiftDateKey(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return localDateKey(new Date(y, m - 1, d + delta));
}

/** Format `YYYY-MM-DD` as `"Friday, 4 December 2026"` matching Web Round header. */
export function formatPrettyFullDate(key?: string | null): string {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return 'Today';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** Format `YYYY-MM-DD` as `"Fri, 4 Dec 2026"` matching Web Intake Tracker. */
export function formatPrettyShortDate(key?: string | null): string {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return '';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Format timestamp ISO string in 12h/clinic format matching Web `fmtTime`. */
export function formatIntakeTime(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function partToNumber(part: string): number {
  if (part.includes('/')) {
    const [a, b] = part.split('/').map(Number);
    return b ? a / b : 0;
  }
  return Number(part);
}

/**
 * Parse strings like `"1/2-0-0-1"` or `"1-0-1"` into per-slot numbers, or null
 * when frequency cannot be mapped cleanly to time slots.
 */
export function parseFrequency(
  freq?: string,
): Record<MedicationSlot, number> | null {
  const f = freq?.trim();
  if (!f || !FREQ_RE.test(f)) return null;
  const parts = f.split('-').map(partToNumber);
  return {
    morning: parts[0] || 0,
    afternoon: parts[1] || 0,
    evening: parts[2] || 0,
    night: parts[3] || 0,
  };
}

/** Render fractional doses matching Web (`0.5 -> ½`, `0.25 -> ¼`, `1.5 -> 1½`). */
export function formatDoseAmount(n: number): string {
  const whole = Math.floor(n);
  const frac = n - whole;
  const glyphMap: Record<string, string> = {
    '0.25': '¼',
    '0.5': '½',
    '0.75': '¾',
  };
  const glyph = glyphMap[frac.toFixed(2).replace(/0$/, '')];
  if (frac === 0) return String(whole);
  if (glyph) return whole ? `${whole}${glyph}` : glyph;
  return String(Number(n.toFixed(2)));
}

/**
 * Resolve sequential schedule phases into bounded date windows matching Web
 * `MedicationIntakeTracker.tsx` and backend `medicationIntakeController.js`.
 */
export function resolveScheduleWindows(
  med: TrackableMedicationLike,
  prescriptionDate?: DateLike,
): ScheduleWindow[] {
  const raw: ScheduleLike[] = med.schedules?.length
    ? med.schedules
    : [
        {
          frequency: med.frequency || '',
          duration: med.duration,
          start_date: med.start_date,
          end_date: med.end_date,
        },
      ];

  let cursor = dateKeyOf(med.start_date) || dateKeyOf(prescriptionDate);

  return raw.map(s => {
    const days = parseInt(s.duration || '', 10);
    const start = dateKeyOf(s.start_date) || cursor;
    const end =
      dateKeyOf(s.end_date) ||
      (start && days > 0 ? shiftDateKey(start, days - 1) : null);
    cursor = end ? shiftDateKey(end, 1) : cursor;
    return {frequency: s.frequency || '', start, end};
  });
}

/** Find the schedule window active on `date` (`YYYY-MM-DD`). */
export function scheduleForDate(
  med: TrackableMedicationLike,
  date: string,
  prescriptionDate?: DateLike,
): ScheduleWindow | undefined {
  return resolveScheduleWindows(med, prescriptionDate).find(
    w => (!w.start || date >= w.start) && (!w.end || date <= w.end),
  );
}

/** Compute live per-patient dose tallies across all prescriptions on this card. */
export function summarizePatientRound(patient: RoundPatient): RoundSummary {
  const summary: RoundSummary = {
    total: 0,
    taken: 0,
    missed: 0,
    skipped: 0,
    pending: 0,
  };
  for (const rx of patient.prescriptions || []) {
    for (const med of rx.medications || []) {
      for (const dose of med.doses || []) {
        summary.total += 1;
        if (dose.status === 'Taken') summary.taken += 1;
        else if (dose.status === 'Missed') summary.missed += 1;
        else if (dose.status === 'Skipped') summary.skipped += 1;
        else summary.pending += 1;
      }
    }
  }
  return summary;
}

/** Sort doses into consistent Morning -> Afternoon -> Evening -> Night order. */
export function sortDosesBySlot(doses: RoundDose[]): RoundDose[] {
  return [...doses].sort(
    (a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot),
  );
}

/** Derive 1-2 letter uppercase initials matching Web `RoundPatientCard`. */
export function getPatientInitials(name?: string | null): string {
  return (
    (name || '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(s => s[0].toUpperCase())
      .join('') || '?'
  );
}

export type AdherenceLevel = 'good' | 'mid' | 'low';

export function getAdherenceLevel(pct: number): AdherenceLevel {
  if (pct >= 80) return 'good';
  if (pct >= 50) return 'mid';
  return 'low';
}

export function extractMedicationApiError(
  err: any,
  fallback: string,
): string {
  return (
    err?.response?.data?.msg ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

