import {formatShortDate} from '@/features/appointments/utils/sessionConstants';
import type {
  AbsentPatientRecord,
  CreateLectureSessionPayload,
  LectureSessionItem,
  SessionActivePatient,
  UpdateLectureSessionPayload,
} from '../api/groupsRepository';
import {getGroupPatientName} from './groupSessionHelpers';

export interface LectureValidationErrors {
  lecture_number?: string;
  topic_name?: string;
  counselor?: string;
}

export type CounselorMode = 'internal' | 'external';

/** Extract canonical patient identifier from an absent subdocument. */
export function getAbsentPatientId(item: AbsentPatientRecord): string {
  return String(item.patient_id || item.contactId || '');
}

/** Compute attendance counts and status flags matching Web & Backend schema. */
export function getLectureAttendanceStats(
  lecture: Partial<LectureSessionItem>,
): {
  totalCount: number;
  absentCount: number;
  attendedCount: number;
  ratePercent: number;
  isCancelled: boolean;
} {
  const totalCount = Math.max(0, Number(lecture.total_patients || 0));
  const absentCount = Array.isArray(lecture.absent_patients)
    ? lecture.absent_patients.length
    : 0;
  const rawAttended =
    typeof lecture.attendance_count === 'number'
      ? lecture.attendance_count
      : totalCount - absentCount;
  const attendedCount = Math.max(0, rawAttended);
  const ratePercent =
    totalCount > 0 ? Math.round((attendedCount / totalCount) * 100) : 100;
  const isCancelled = (lecture.status || '').toLowerCase() === 'cancelled';

  return {
    totalCount,
    absentCount,
    attendedCount,
    ratePercent,
    isCancelled,
  };
}

/** Format lecture display date preferring `lecture_date` over `createdAt` fallback. */
export function formatLectureDisplayDate(
  lecture: Partial<LectureSessionItem>,
): string {
  const raw =
    lecture.lecture_date ||
    lecture.date ||
    lecture.createdAt ||
    lecture.created_at;
  return raw ? formatShortDate(raw) : '-';
}

/** Validate Create Lecture Session form matching Web `CreateLectureSession.tsx`. */
export function validateCreateLectureForm(input: {
  lectureNumber: string;
  topicName: string;
  counselorType: CounselorMode;
  selectedDoctorId: string;
  externalCounselorName: string;
}): LectureValidationErrors {
  const errors: LectureValidationErrors = {};
  const trimmedNum = input.lectureNumber.trim();
  const parsedNum = Number(trimmedNum);
  if (!trimmedNum) {
    errors.lecture_number = 'Lecture number is required.';
  } else if (!Number.isInteger(parsedNum) || parsedNum <= 0) {
    errors.lecture_number = 'Enter a valid positive lecture number.';
  }

  if (!input.topicName.trim()) {
    errors.topic_name = 'Topic name is required.';
  }

  if (input.counselorType === 'internal' && !input.selectedDoctorId.trim()) {
    errors.counselor = 'Please select a counselor.';
  } else if (
    input.counselorType === 'external' &&
    !input.externalCounselorName.trim()
  ) {
    errors.counselor = 'External / guest name is required.';
  }

  return errors;
}

/** Validate Edit Lecture Session form matching Web `EditLectureSession.tsx`. */
export function validateEditLectureForm(input: {
  topicName: string;
}): Pick<LectureValidationErrors, 'topic_name'> {
  const errors: Pick<LectureValidationErrors, 'topic_name'> = {};
  if (!input.topicName.trim()) {
    errors.topic_name = 'Topic name is required.';
  }
  return errors;
}

/** Map absent patient IDs into Backend `{contactId, reason}` payload items. */
export function buildAbsentPatientsPayload(
  roster: SessionActivePatient[],
  absentIds: Set<string>,
  reasonsById?: Record<string, string>,
): Array<{contactId: string; reason: string}> {
  const seen = new Set<string>();
  const items: Array<{contactId: string; reason: string}> = [];

  roster.forEach(p => {
    if (p._id && absentIds.has(p._id) && !seen.has(p._id)) {
      seen.add(p._id);
      const customReason = reasonsById?.[p._id]?.trim();
      items.push({
        contactId: p._id,
        reason: customReason || 'Not provided',
      });
    }
  });

  // Preserve any absent ID that was not in active roster (e.g., edited legacy lecture)
  absentIds.forEach(id => {
    if (id && !seen.has(id)) {
      seen.add(id);
      const customReason = reasonsById?.[id]?.trim();
      items.push({
        contactId: id,
        reason: customReason || 'Not provided',
      });
    }
  });

  return items;
}

/** Format comma-separated absent client names for Web Logbook Output parity. */
export function formatAbsentClientNamesSummary(
  roster: SessionActivePatient[],
  absentIds: Set<string>,
  fallbackNamesById?: Record<string, string>,
): string {
  const names: string[] = [];
  const seen = new Set<string>();

  roster.forEach(p => {
    if (p._id && absentIds.has(p._id) && !seen.has(p._id)) {
      seen.add(p._id);
      names.push(getGroupPatientName(p));
    }
  });

  absentIds.forEach(id => {
    if (id && !seen.has(id)) {
      seen.add(id);
      names.push(fallbackNamesById?.[id] || 'Patient');
    }
  });

  return names.join(', ');
}

/** Build `POST /create/lecture/session` payload matching Web `CreateLectureSession.tsx`. */
export function buildCreateLecturePayload(input: {
  lectureNumber: string;
  topicName: string;
  description: string;
  counselorNotes: string;
  allPatients: SessionActivePatient[];
  absentPatientIds: Set<string>;
  counselorType: CounselorMode;
  selectedDoctorId: string;
  selectedDoctorName: string;
  externalCounselorName: string;
}): CreateLectureSessionPayload {
  const isExternal = input.counselorType === 'external';
  return {
    lecture_number: parseInt(input.lectureNumber.trim(), 10),
    topic_name: input.topicName.trim(),
    total_patients: input.allPatients.length,
    absent_patients: buildAbsentPatientsPayload(
      input.allPatients,
      input.absentPatientIds,
    ),
    description: input.description.trim(),
    counselor_notes: input.counselorNotes.trim(),
    is_external: isExternal,
    counselor_id: isExternal ? null : input.selectedDoctorId,
    counselor_name: isExternal
      ? input.externalCounselorName.trim()
      : input.selectedDoctorName.trim(),
  };
}

/** Build `PUT /lecture/session/:id` payload matching Web `EditLectureSession.tsx`. */
export function buildEditLecturePayload(input: {
  topicName: string;
  description: string;
  counselorNotes: string;
  roster: SessionActivePatient[];
  absentPatientIds: Set<string>;
  totalPatientsCount: number;
}): UpdateLectureSessionPayload {
  return {
    topic_name: input.topicName.trim(),
    total_patients: Math.max(input.totalPatientsCount, input.absentPatientIds.size),
    absent_patients: buildAbsentPatientsPayload(
      input.roster,
      input.absentPatientIds,
    ),
    description: input.description.trim(),
    counselor_notes: input.counselorNotes.trim(),
  };
}

