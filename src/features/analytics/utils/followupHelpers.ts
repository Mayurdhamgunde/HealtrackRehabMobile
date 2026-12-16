import type {FollowUpPatientRecord} from '@/features/analytics/api/analyticsRepository';
import {formatLocalDateIso} from '@/utils/xlsxFileExporter';

export interface RiskMetaStyle {
  label: string;
  color: string;
  bg: string;
}

export const RISK_META_MAP: Record<string, RiskMetaStyle> = {
  Low: {label: 'Low risk', color: '#1E8E3E', bg: '#E6F4EA'},
  Moderate: {label: 'Moderate risk', color: '#B7791F', bg: '#FFF3D6'},
  High: {label: 'High risk', color: '#C2410C', bg: '#FFE4D1'},
  Critical: {label: 'Critical risk', color: '#C62828', bg: '#FDEAEA'},
  'Insufficient Data': {label: 'Risk pending', color: '#5F6368', bg: '#F1F3F4'},
};

const CLOSURE_COLOR_MAP: Record<string, string> = {
  incomplete: '#D97706',
  dropout: '#EF4444',
  refer: '#3B82F6',
  opd: '#8B5CF6',
  completed: '#007B8E',
};

/** Default follow-up window: today through today + 7 days matching Web `AfterCareSession.tsx`. */
export function getDefaultFollowUpDates(): {from: string; to: string} {
  const today = new Date();
  const nextWeek = new Date(today);
  nextWeek.setDate(today.getDate() + 7);
  return {
    from: formatLocalDateIso(today),
    to: formatLocalDateIso(nextWeek),
  };
}

/** Add `days` calendar days to a `YYYY-MM-DD` string. */
export function addDaysToIso(dateString: string, days: number): string {
  const [y, m, d] = dateString.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatLocalDateIso(dt);
}

/** Same day next month minus 1 day (`02 Dec -> 01 Jan`), clamping short months. */
export function getMonthWindowEnd(dateString: string): string {
  const [y, m, d] = dateString.split('-').map(Number);
  const daysInNextMonth = new Date(y, m + 1, 0).getDate();
  const dt = new Date(y, m, Math.min(d, daysInNextMonth));
  dt.setDate(dt.getDate() - 1);
  return formatLocalDateIso(dt);
}

/** Display `YYYY-MM-DD` as `DD-MM-YYYY` for the From/To date filter pills. */
export function formatFilterDateDdMmYyyy(isoStr?: string): string {
  if (!isoStr || !/^\d{4}-\d{2}-\d{2}/.test(isoStr)) return 'Select';
  const [y, m, d] = isoStr.slice(0, 10).split('-');
  return `${d}-${m}-${y}`;
}

/** Format ISO date as `"Dec 5, 2026"` matching Web `formatDateShort`. */
export function formatFollowUpDateShort(dateString?: string): string {
  if (!dateString) return 'N/A';
  const dt = new Date(dateString);
  if (Number.isNaN(dt.getTime())) return 'N/A';
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Format ISO date as `"Friday, Dec 5, 2026"` matching Web day section header. */
export function formatFollowUpDayHeading(dateString?: string): string {
  if (!dateString) return 'N/A';
  const dt = new Date(dateString);
  if (Number.isNaN(dt.getTime())) return 'N/A';
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/** Check whether a follow-up date falls strictly before midnight today. */
export function isFollowUpOverdue(dateString?: string): boolean {
  if (!dateString) return false;
  const followUpDate = new Date(dateString);
  if (Number.isNaN(followUpDate.getTime())) return false;
  followUpDate.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return followUpDate < today;
}

export function toPhoneDigits(phone?: string): string {
  return (phone || '').replace(/\D/g, '');
}

export function getClosureReasonColor(reason?: string): string {
  if (!reason) return '#131B2E';
  return CLOSURE_COLOR_MAP[reason.toLowerCase().trim()] || '#131B2E';
}

export interface FollowUpDaySection {
  dateKey: string;
  overdue: boolean;
  patients: FollowUpPatientRecord[];
}

/** Group flat patient follow-up rows by `YYYY-MM-DD`, sorted chronologically ascending. */
export function groupFollowUpsByDay(
  patients: FollowUpPatientRecord[],
): FollowUpDaySection[] {
  const map: Record<string, FollowUpPatientRecord[]> = {};
  for (const p of patients) {
    if (!p.follow_Up_Date) continue;
    const dt = new Date(p.follow_Up_Date);
    if (Number.isNaN(dt.getTime())) continue;
    const key = dt.toISOString().split('T')[0];
    if (!map[key]) map[key] = [];
    map[key].push(p);
  }
  return Object.keys(map)
    .sort()
    .map(dateKey => ({
      dateKey,
      overdue: isFollowUpOverdue(dateKey),
      patients: map[dateKey],
    }));
}

