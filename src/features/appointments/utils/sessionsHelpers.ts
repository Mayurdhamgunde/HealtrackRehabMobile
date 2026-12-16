import type {TherapySessionItem} from '../api/sessionsRepository';
import {
  getLocalDateString,
  isSessionTerminated,
} from './sessionConstants';

export interface SessionDayGroup {
  dateStr: string;
  appointments: TherapySessionItem[];
}

export type SessionPrimaryAction = 'finish' | 'resume' | 'start' | null;

export interface SessionNavigationTarget {
  route:
    | 'ConsultationDetails'
    | 'CompleteConsultation'
    | 'SessionDetails'
    | 'MarkCompleteSession'
    | 'PlanDetails';
  params: Record<string, any>;
}

export interface MySessionStats {
  total: number;
  completed: number;
  upcoming: number;
}

/**
 * Parse a `YYYY-MM-DD` (or ISO) string into a local midnight Date.
 */
export function parseLocalDateOnly(dateStr: string): Date {
  const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const parts = clean.split('-').map(Number);
  if (parts.length === 3 && parts.every(n => !Number.isNaN(n))) {
    return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
  }
  const d = new Date(dateStr);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Add calendar days cleanly in local time without UTC shift issues.
 */
export function addDaysToLocalDate(dateStr: string, days: number): string {
  const dt = parseLocalDateOnly(dateStr);
  dt.setDate(dt.getDate() + days);
  return getLocalDateString(dt);
}

/**
 * Compute Web-matching initial All Sessions window (`today - 2` .. `today + 5`).
 */
export function getInitialSessionsDateWindow(
  todayStr: string = getLocalDateString(),
): {startDate: string; endDate: string} {
  return {
    startDate: addDaysToLocalDate(todayStr, -2),
    endDate: addDaysToLocalDate(todayStr, 5),
  };
}

/**
 * Compute next 7-day past or future window adjacent to currently loaded bounds.
 */
export function getAdjacentSessionsDateWindow(
  boundaryDateStr: string,
  direction: 'past' | 'future',
  daysCount: number = 7,
): {startDate: string; endDate: string} {
  if (direction === 'past') {
    return {
      startDate: addDaysToLocalDate(boundaryDateStr, -daysCount),
      endDate: addDaysToLocalDate(boundaryDateStr, -1),
    };
  }
  return {
    startDate: addDaysToLocalDate(boundaryDateStr, 1),
    endDate: addDaysToLocalDate(boundaryDateStr, daysCount),
  };
}

export function isPastSessionDate(
  dateStr: string,
  todayStr: string = getLocalDateString(),
): boolean {
  const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  return clean < todayStr;
}

export function isFutureSessionDate(
  dateStr: string,
  todayStr: string = getLocalDateString(),
): boolean {
  const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  return clean > todayStr;
}

/**
 * Format day header title matching Web `Appointments.tsx` (`Today`, `Tomorrow`, `Yesterday`, `Weekday, Mon D`).
 */
export function formatSessionDayHeading(
  dateStr: string,
  todayStr: string = getLocalDateString(),
): string {
  const yesterdayStr = addDaysToLocalDate(todayStr, -1);
  const tomorrowStr = addDaysToLocalDate(todayStr, 1);
  if (dateStr === todayStr) return 'Today';
  if (dateStr === tomorrowStr) return 'Tomorrow';
  if (dateStr === yesterdayStr) return 'Yesterday';

  const dt = parseLocalDateOnly(dateStr);
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format secondary day label (`Dec 11, 2026`).
 */
export function formatSessionDayDateLabel(dateStr: string): string {
  const dt = parseLocalDateOnly(dateStr);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Sort sessions within a day chronologically by `therepy_start_time`.
 */
export function sortSessionsByTime(
  list: TherapySessionItem[],
): TherapySessionItem[] {
  return [...list].sort((a, b) =>
    (a.therepy_start_time || '').localeCompare(b.therepy_start_time || ''),
  );
}

/**
 * Build contiguous chronological `SessionDayGroup[]` from `startDate..endDate` and backend map.
 */
export function buildDayBucketsFromMap(
  startDate: string,
  endDate: string,
  grouped: Record<string, TherapySessionItem[]> = {},
): SessionDayGroup[] {
  const result: SessionDayGroup[] = [];
  let cursor = startDate;
  let guard = 0;

  while (cursor <= endDate && guard < 120) {
    const raw = Array.isArray(grouped[cursor]) ? grouped[cursor] : [];
    const seen = new Set<string>();
    const deduped = raw.filter(item => {
      const id = item._id || item.id;
      if (!id) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });

    result.push({
      dateStr: cursor,
      appointments: sortSessionsByTime(deduped),
    });

    cursor = addDaysToLocalDate(cursor, 1);
    guard += 1;
  }

  return result;
}

/**
 * Merge newly fetched day buckets into existing timeline without duplicate dates.
 */
export function mergeDayGroups(
  existing: SessionDayGroup[],
  incoming: SessionDayGroup[],
  direction: 'past' | 'future',
): SessionDayGroup[] {
  const incomingDates = new Set(incoming.map(g => g.dateStr));
  const filteredExisting = existing.filter(g => !incomingDates.has(g.dateStr));
  const combined =
    direction === 'past'
      ? [...incoming, ...filteredExisting]
      : [...filteredExisting, ...incoming];
  return combined.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
}

/**
 * Filter day buckets cleanly when user enters a search query.
 * Keeps days that have matching sessions, preserving chronological order.
 */
export function filterDayGroupsByQuery(
  groups: SessionDayGroup[],
  query: string,
): SessionDayGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;

  return groups
    .map(g => ({
      dateStr: g.dateStr,
      appointments: g.appointments.filter(a => {
        const patient = (a.patient_name || '').toLowerCase();
        const doctor = (a.doctor_name || '').toLowerCase();
        const type = (a.therepy_type || '').toLowerCase();
        const status = (a.status || '').toLowerCase();
        const reason = (a.therapy_reason || '').toLowerCase();
        return (
          patient.includes(q) ||
          doctor.includes(q) ||
          type.includes(q) ||
          status.includes(q) ||
          reason.includes(q)
        );
      }),
    }))
    .filter(g => g.appointments.length > 0);
}

/**
 * Determine Web-matching status pill colors & display label for All/My Sessions.
 */
export function getSessionCardStatusStyle(status?: string): {
  label: string;
  bg: string;
  fg: string;
  dot: string;
} {
  const s = (status || '').toLowerCase();
  if (s === 'completed') {
    return {
      label: 'Completed',
      bg: '#DCFCE7',
      fg: '#15803D',
      dot: '#16A34A',
    };
  }
  if (s === 'in_progress') {
    return {
      label: 'In Progress',
      bg: '#FEF3C7',
      fg: '#B45309',
      dot: '#F59E0B',
    };
  }
  if (s === 'cancelled') {
    return {
      label: 'Cancelled',
      bg: '#FEE2E2',
      fg: '#B91C1C',
      dot: '#DC2626',
    };
  }
  if (s === 'no show') {
    return {
      label: 'No Show',
      bg: '#F3E8FF',
      fg: '#7E22CE',
      dot: '#8E24AA',
    };
  }
  if (s === 'pending_counselor') {
    return {
      label: 'Pending Counselor',
      bg: '#FEF3C7',
      fg: '#B45309',
      dot: '#F59E0B',
    };
  }
  if (s === 'pending_medical') {
    return {
      label: 'Pending Medical',
      bg: '#FEF3C7',
      fg: '#B45309',
      dot: '#F59E0B',
    };
  }
  if (s) {
    const label = status!
      .split('_')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
    return {
      label,
      bg: '#E6F4F6',
      fg: '#0D6E7A',
      dot: '#0D6E7A',
    };
  }
  return {
    label: 'Scheduled',
    bg: '#E6F4F6',
    fg: '#0D6E7A',
    dot: '#0D6E7A',
  };
}

/**
 * Determine Web-matching action button on All Sessions card (`Finish?`, `Resume`, `Start`, or none).
 */
export function getPrimaryActionType(
  status?: string,
  dateStr?: string,
  todayStr: string = getLocalDateString(),
): SessionPrimaryAction {
  if (!dateStr) return null;
  if (isSessionTerminated(status)) return null;
  if (isFutureSessionDate(dateStr, todayStr)) return null;
  if (isPastSessionDate(dateStr, todayStr)) return 'finish';
  if ((status || '').toLowerCase() === 'in_progress') return 'resume';
  return 'start';
}

/**
 * Determine WhatsApp reminder visibility matching Web `Appointments.tsx` line 504:
 * visible only when `!isSessionTerminated(status) && !isPastDate(day.date)`.
 */
export function canSendWhatsAppReminder(
  status?: string,
  dateStr?: string,
  todayStr: string = getLocalDateString(),
): boolean {
  if (!dateStr) return false;
  if (isSessionTerminated(status)) return false;
  if (isPastSessionDate(dateStr, todayStr)) return false;
  return true;
}

/**
 * Resolve navigation target matching Web `Appointments.tsx` & `MyAppointments.tsx`.
 */
export function getSessionNavigationTarget(
  appointment: TherapySessionItem,
  trigger: 'card' | 'action' | 'join',
): SessionNavigationTarget {
  const sessionId = appointment._id || appointment.id || '';
  const patientId = appointment.patient_id || appointment.contactId || '';

  if (appointment.is_consultation) {
    if (isSessionTerminated(appointment.status)) {
      return {
        route: 'ConsultationDetails',
        params: {
          consultationId: appointment.consultationId || sessionId,
        },
      };
    }
    return {
      route: 'CompleteConsultation',
      params: {
        patientId,
        appointmentId: sessionId,
        patientName: appointment.patient_name,
      },
    };
  }

  if (trigger === 'join') {
    return {
      route: 'SessionDetails',
      params: {
        sessionId,
        sessionTitle: appointment.therepy_type,
      },
    };
  }

  if (isSessionTerminated(appointment.status)) {
    return {
      route: 'SessionDetails',
      params: {
        sessionId,
        sessionTitle: appointment.therepy_type,
      },
    };
  }

  if (trigger === 'action') {
    return {
      route: 'MarkCompleteSession',
      params: {
        appointmentId: sessionId,
        appointment,
      },
    };
  }

  if (appointment.plan_id) {
    return {
      route: 'PlanDetails',
      params: {
        planId: appointment.plan_id,
        planName: appointment.therepy_type,
        patientId: patientId || undefined,
      },
    };
  }

  return {
    route: 'SessionDetails',
    params: {
      sessionId,
      sessionTitle: appointment.therepy_type,
    },
  };
}

/**
 * Keep backend `GET /appointments/getevents` today events safe around local midnight vs UTC server clock.
 */
export function filterMyTodaySessions(
  appointments: TherapySessionItem[],
  todayLocalStr: string = getLocalDateString(),
  todayUtcStr: string = new Date().toISOString().split('T')[0],
): TherapySessionItem[] {
  const matched = appointments.filter(a => {
    const d = (a.therepy_date || '').split('T')[0];
    if (!d) return false;
    return d === todayLocalStr || d === todayUtcStr;
  });
  return sortSessionsByTime(matched);
}

/**
 * Compute My Sessions KPI counts matching Web `MyAppointments.tsx`.
 */
export function computeMySessionStats(
  appointments: TherapySessionItem[],
): MySessionStats {
  let completed = 0;
  let upcoming = 0;

  appointments.forEach(a => {
    const s = (a.status || '').toLowerCase();
    if (s === 'completed') {
      completed += 1;
    } else if (
      !s ||
      s === 'in_progress' ||
      s === 'scheduled' ||
      s === 'rescheduled' ||
      s === 'pending_counselor' ||
      s === 'pending_medical'
    ) {
      upcoming += 1;
    }
  });

  return {
    total: appointments.length,
    completed,
    upcoming,
  };
}

/**
 * Resolve display recipient name matching Web `Appointments.tsx` WhatsApp button props.
 */
export function getWhatsAppRecipientName(
  appointment?: TherapySessionItem | null,
): string {
  return appointment?.patient_name || appointment?.doctor_name || 'Patient';
}

/**
 * Map WhatsApp reminder API errors to clear user-facing messages matching Web `WhatsappReminder.tsx`.
 */
export function formatWhatsAppReminderError(err: any): string {
  if (err?.response) {
    const status = err.response.status;
    const data = err.response.data;
    const detail = data?.details || data?.message;
    switch (status) {
      case 400:
        return `Bad Request: ${detail || 'Invalid request data'}`;
      case 401:
        return 'Unauthorized: Please check your authentication';
      case 403:
        return "Forbidden: You don't have permission to send reminders";
      case 404:
        return 'Not Found: WhatsApp reminder endpoint not found';
      case 422:
        return `Validation Error: ${detail || 'Invalid data provided'}`;
      case 500:
        return detail
          ? `Server Error: ${detail}`
          : 'Server Error: Please try again later';
      default:
        return `Server Error (${status}): ${detail || 'Unknown error'}`;
    }
  }
  if (err?.code === 'ECONNABORTED') {
    return 'Request Timeout: Server took too long to respond';
  }
  if (err?.request) {
    return 'Network Error: Unable to reach server. Please check your connection.';
  }
  return err?.message || 'Failed to send WhatsApp reminder. Please try again.';
}

