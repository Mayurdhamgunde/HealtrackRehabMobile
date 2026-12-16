/**
 * Shared constants, scoring tables, and formatting helpers for Rehab Sessions
 * (mirrors Web CreateSession, EditSession, MarkCompleteAppointment, SessionsDetails,
 * PhysicianAftercarePhase, CounselorAftercarePhase, and patientview).
 */

export const SYMPTOM_OPTIONS = [
  'tremors',
  'sweating',
  'nausea',
  'insomnia',
  'none',
] as const;

export const CRAVING_OPTIONS = [
  'none',
  'mild',
  'moderate',
  'strong',
  'overwhelming',
] as const;

export const COMPLIANCE_OPTIONS = [
  'resistant',
  'passive',
  'cooperative',
  'engaged',
  'proactive',
] as const;

export const APPETITE_OPTIONS = ['poor', 'fair', 'normal', 'good'] as const;

export const APPEARANCE_OPTIONS = [
  'dishevelled',
  'unkempt',
  'adequate',
  'well_groomed',
] as const;

export interface EmojiOption {
  label: string;
  value: string;
  emoji: string;
}

export const EMOTIONAL_OPTIONS: EmojiOption[] = [
  {label: 'Volatile', value: 'volatile', emoji: '🌋'},
  {label: 'Distressed', value: 'distressed', emoji: '😭'},
  {label: 'Unsettled', value: 'unsettled', emoji: '🌪️'},
  {label: 'Stable', value: 'stable', emoji: '🧘'},
  {label: 'Regulated', value: 'regulated', emoji: '☀️'},
];

export const SLEEP_OPTIONS: EmojiOption[] = [
  {label: 'None', value: 'none', emoji: '🚫'},
  {label: 'Poor', value: 'poor', emoji: '😫'},
  {label: 'Disturbed', value: 'disturbed', emoji: '😵‍💫'},
  {label: 'Fair', value: 'fair', emoji: '😌'},
  {label: 'Restful', value: 'restful', emoji: '😴'},
];

export const IMPRESSION_OPTIONS: EmojiOption[] = [
  {label: 'Concerning', value: 'concerning', emoji: '🚨'},
  {label: 'Below Exp.', value: 'below_expectations', emoji: '📉'},
  {label: 'Neutral', value: 'neutral', emoji: '😐'},
  {label: 'Positive', value: 'positive', emoji: '📈'},
  {label: 'Breakthrough', value: 'breakthrough', emoji: '🌟'},
];

export interface DomainScoreOption {
  value: number;
  label: string;
}

export type RecoveryDomainKey =
  | 'alcohol_drug_free'
  | 'physical_well_being'
  | 'family_relationships'
  | 'crime_free_status'
  | 'gainfully_employed'
  | 'financial_stability';

export type RecoveryDomainScores = Record<RecoveryDomainKey, number>;

export const EMPTY_RECOVERY_DOMAIN_SCORES: RecoveryDomainScores = {
  alcohol_drug_free: 0,
  physical_well_being: 0,
  family_relationships: 0,
  crime_free_status: 0,
  gainfully_employed: 0,
  financial_stability: 0,
};

export const DOMAIN_LABELS: Record<RecoveryDomainKey, string> = {
  alcohol_drug_free: 'Alcohol / drug-free life',
  physical_well_being: 'Physical well-being',
  family_relationships: 'Healthy relationship with family',
  crime_free_status: 'Crime-free status',
  gainfully_employed: 'Gainfully employed',
  financial_stability: 'Financial stability',
};

export const DETAILS_DOMAIN_LABELS: Record<RecoveryDomainKey, string> = {
  ...DOMAIN_LABELS,
  family_relationships: 'Family relationships',
};

export const CLIENT_COMPLAINT_LABELS: Record<string, string> = {
  craving: 'Craving',
  tremorous: 'Tremorous',
  insomnia: 'Insomnia',
  anorexia: 'Anorexia',
};

export const COUNSELLING_ISSUE_LABELS: Record<string, string> = {
  drug_free_life: 'Drug free life',
  financial_stability: 'Financial stability',
  physically_well_being: 'Physically well being',
  gainfully_employed: 'Gainfully employed',
  crime_free_life: 'Crime free life',
  healthy_family_relation: 'Healthy relation with family member',
  no_complaints: 'No complaints',
};

export function formatMappedChipLabel(
  value: string,
  labels: Record<string, string>,
): string {
  return labels[value] || value.replace(/_/g, ' ');
}

export const DOMAIN_OPTIONS: Record<RecoveryDomainKey, DomainScoreOption[]> = {
  alcohol_drug_free: [
    {value: 0, label: '0 = No news'},
    {value: 1, label: '1 = Continues to drink'},
    {value: 2, label: '2 = Substituting with drugs'},
    {value: 3, label: '3 = Severe relapses, sober'},
    {value: 4, label: '4 = Mild relapses, sober'},
    {value: 5, label: '5 = No relapse'},
  ],
  physical_well_being: [
    {value: 0, label: '0 = No news'},
    {
      value: 1,
      label:
        '1 = Persistent inability to function due to poor physical / psychological condition',
    },
    {
      value: 2,
      label: '2 = Unable to function most of the time due to poor condition',
    },
    {value: 3, label: '3 = Average health with transient problems'},
    {
      value: 4,
      label: '4 = Absent or minimal symptoms but functions well generally',
    },
    {value: 5, label: '5 = Superior functioning with no problems'},
  ],
  family_relationships: [
    {value: 0, label: '0 = No news'},
    {value: 1, label: '1 = Disowned by family'},
    {value: 2, label: '2 = By and large alienated from family'},
    {value: 3, label: '3 = Mixed or indifferent feelings'},
    {value: 4, label: '4 = Usually friendly, minor conflicts'},
    {value: 5, label: '5 = Highly supportive'},
  ],
  crime_free_status: [
    {value: 0, label: '0 = No news'},
    {value: 1, label: '1 = Arrest for illicit sale and production'},
    {value: 2, label: '2 = Arrest for violent behaviour'},
    {value: 3, label: '3 = Violent under intoxication (not arrested)'},
    {value: 4, label: '4 = Crime free'},
    {value: 5, label: '5 = Adopting higher values'},
  ],
  gainfully_employed: [
    {value: 0, label: '0 = No news'},
    {value: 1, label: '1 = Illegal employment'},
    {value: 2, label: '2 = Unemployed'},
    {value: 3, label: '3 = Irregular for work'},
    {value: 4, label: '4 = Mostly regular'},
    {value: 5, label: '5 = Regular for work and productive'},
  ],
  financial_stability: [
    {value: 0, label: '0 = No news'},
    {value: 1, label: '1 = Severe debts, difficult to repay'},
    {value: 2, label: '2 = Moderate level of debts, can be repaid'},
    {value: 3, label: '3 = No debts, no savings'},
    {value: 4, label: '4 = Average savings'},
    {value: 5, label: '5 = High level of savings'},
  ],
};

export function formatEnumLabel(val: string): string {
  return val.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/** Local YYYY-MM-DD without UTC off-by-one shifts. */
export function getLocalDateString(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Local HH:mm string. */
export function getLocalTimeString(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}`;
}

/** Compute Today + 28 days adjusted forward to the next Sunday (mirrors web Aftercare default). */
export function calculateDefaultAftercareDate(): string {
  const targetDate = new Date();
  targetDate.setDate(targetDate.getDate() + 28);
  const dayOfWeek = targetDate.getDay();
  const daysUntilSunday = (7 - dayOfWeek) % 7;
  targetDate.setDate(targetDate.getDate() + daysUntilSunday);
  return getLocalDateString(targetDate);
}

/** Extract HH:mm from ISO timestamp or HH:mm string. */
export function parseTimeHHMM(timeStr?: string): string {
  if (!timeStr) return '';
  if (timeStr.includes('T')) {
    const dt = new Date(timeStr);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toTimeString().slice(0, 5);
    }
    return timeStr.split('T')[1].slice(0, 5);
  }
  return timeStr.slice(0, 5);
}

export function calculateDurationMinutes(start: string, end: string): number {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some(n => Number.isNaN(n))) return 0;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 0;
}

export function calculateDurationLabel(start: string, end: string): string {
  const diffMinutes = calculateDurationMinutes(start, end);
  if (diffMinutes <= 0) return '0m';
  const h = Math.floor(diffMinutes / 60);
  const m = diffMinutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function formatLocalTime12h(timeStr?: string): string {
  if (!timeStr) return '--:--';
  try {
    const cleanTime = timeStr.includes('T')
      ? timeStr.split('T')[1].slice(0, 5)
      : timeStr;
    const [hourStr, minuteStr] = cleanTime.split(':');
    if (!hourStr || !minuteStr) return cleanTime.slice(0, 5);
    let hours = parseInt(hourStr, 10);
    if (Number.isNaN(hours)) return cleanTime.slice(0, 5);
    const minutes = minuteStr.substring(0, 2);
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
  } catch {
    return timeStr.slice(0, 5);
  }
}

/** Format YYYY-MM-DD as DD-MM-YYYY (matches web input[type="date"] display). */
export function formatDateDDMMYYYY(dateStr?: string): string {
  if (!dateStr) return '--';
  const cleanDate = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const parts = cleanDate.split('-');
  if (parts.length !== 3) return cleanDate;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  try {
    const cleanDate = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
    const parts = cleanDate.split('-').map(Number);
    if (parts.length === 3 && parts.every(n => !Number.isNaN(n))) {
      const dt = new Date(parts[0], parts[1] - 1, parts[2]);
      return dt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return cleanDate;
    return parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function isSessionTerminated(status?: string): boolean {
  if (!status) return false;
  const s = status.toLowerCase();
  return s === 'completed' || s === 'cancelled' || s === 'no show';
}

export function getSessionStatusDisplay(status?: string): string {
  if (!status) return 'PENDING';
  const s = status.toLowerCase();
  if (s === 'pending_counselor') return 'PENDING COUNSELOR';
  if (s === 'pending_medical') return 'PENDING MEDICAL';
  if (s === 'in_progress') return 'IN PROGRESS';
  if (s === 'no show') return 'NO SHOW';
  return status.toUpperCase();
}

export function getSessionStatusColors(status?: string): {
  bg: string;
  fg: string;
} {
  const s = (status || '').toLowerCase();
  if (s === 'completed') return {bg: '#DCFCE7', fg: '#15803D'};
  if (s === 'active') return {bg: '#DCFCE7', fg: '#15803D'};
  if (s === 'cancelled' || s === 'no show') return {bg: '#FEE2E2', fg: '#B91C1C'};
  if (s === 'pending_counselor' || s === 'pending_medical' || s === 'in_progress') {
    return {bg: '#FEF3C7', fg: '#B45309'};
  }
  if (s === 'scheduled') return {bg: '#E0F2FE', fg: '#0369A1'};
  return {bg: '#F1F5F9', fg: '#475569'};
}

