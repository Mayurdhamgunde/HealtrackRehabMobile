import type {
  ActivePlanItem,
  CompletedPlansTimeFilter,
} from '@/features/plans/api/plansRepository';

export interface ClosureBadgeConfig {
  color: string;
  label: string;
}

export const TIME_FILTER_OPTIONS: Array<{
  key: CompletedPlansTimeFilter;
  label: string;
}> = [
  {key: 'all', label: 'All Time'},
  {key: 'thisMonth', label: 'This Month'},
  {key: 'lastMonth', label: 'Last Month'},
  {key: 'thisYear', label: 'This Year'},
  {key: 'custom', label: 'Custom Range'},
];

const CLOSURE_CONFIG_MAP: Record<string, ClosureBadgeConfig> = {
  incomplete: {color: '#F59E0B', label: 'Incomplete'},
  dropout: {color: '#EF4444', label: 'Dropout'},
  refer: {color: '#3B82F6', label: 'Referred'},
  opd: {color: '#8B5CF6', label: 'OPD'},
  completed: {color: '#16A34A', label: 'Completed'},
};

/** Resolve closure outcome badge color and label matching Web `CompletedPlansList.tsx`. */
export function getClosureConfig(reason?: string): ClosureBadgeConfig {
  const key = (reason || 'completed').toLowerCase().trim();
  return CLOSURE_CONFIG_MAP[key] || CLOSURE_CONFIG_MAP.completed;
}

/** Format an ISO timestamp as `DD-MM-YYYY`, or `-` when absent/invalid. */
export function formatPlanDateDdMmYyyy(isoString?: string | null): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Day-based progress percentage for active plans matching Web `ActivePlansList.tsx`:
 * compares midnight-local today against `[therapy_start, therapy_end]`.
 */
export function calculateActiveDayProgress(
  start?: string,
  end?: string,
): number {
  if (!start || !end) return 0;
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0;
  const total = endMs - startMs;
  if (total <= 0) return 100;
  const todayMidnight = new Date().setHours(0, 0, 0, 0);
  const elapsed = todayMidnight - startMs;
  return Math.min(Math.max(Math.round((elapsed / total) * 100), 0), 100);
}

/**
 * Day-based progress percentage for closed/completed plans matching Web
 * `CompletedPlansList.tsx`: caps at `closure_date` if closed earlier than `therapy_end`.
 */
export function calculateCompletedDayProgress(
  start?: string,
  end?: string,
  status?: string,
  closureDate?: string,
): number {
  if (!start || !end) return 0;
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0;
  const total = endMs - startMs;
  if (total <= 0) return 100;

  let targetMs = Date.now();
  if (closureDate || String(status || '').toLowerCase() === 'completed') {
    if (closureDate) {
      const closedMs = new Date(closureDate).getTime();
      if (!Number.isNaN(closedMs)) {
        if (closedMs < endMs) {
          targetMs = closedMs;
        } else {
          return 100;
        }
      }
    } else {
      return 100;
    }
  }

  const elapsed = targetMs - startMs;
  return Math.min(Math.max(Math.round((elapsed / total) * 100), 0), 100);
}

/** Compute normalized progress & status color/label for a plan in either list mode. */
export function getPlanPresentation(
  plan: ActivePlanItem,
  mode: 'active' | 'completed',
): {
  progress: number;
  accentColor: string;
  label: string;
  badgeText: string;
  badgeSubText?: string;
  isCompletedStatus: boolean;
} {
  if (mode === 'completed') {
    const cfg = getClosureConfig(plan.closure_reason);
    const progress = calculateCompletedDayProgress(
      plan.therapy_start,
      plan.therapy_end,
      plan.status,
      plan.closure_date,
    );
    return {
      progress,
      accentColor: cfg.color,
      label: cfg.label,
      badgeText: cfg.label.toUpperCase(),
      isCompletedStatus: true,
    };
  }

  const isCompletedStatus =
    String(plan.status || '').toLowerCase() === 'completed';
  const progress = isCompletedStatus
    ? 100
    : calculateActiveDayProgress(plan.therapy_start, plan.therapy_end);
  const daysLeft =
    plan.days_remaining === undefined || plan.days_remaining < 0
      ? 0
      : plan.days_remaining;

  return {
    progress,
    accentColor: isCompletedStatus ? '#16A34A' : '#007B8E',
    label: isCompletedStatus ? 'Completed' : 'Progress',
    badgeText: isCompletedStatus ? 'DONE' : String(daysLeft),
    badgeSubText: isCompletedStatus ? undefined : 'DAYS\nLEFT',
    isCompletedStatus,
  };
}

