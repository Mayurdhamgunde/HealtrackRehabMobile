import type {
  CreateGroupSessionPayload,
  SessionActivePatient,
} from '../api/groupsRepository';

export interface GroupLocationOption {
  _id: string;
  name: string;
  addressLink?: string;
}

export interface GroupSessionValidationErrors {
  patients?: string;
  location?: string;
  issue_dealt_with?: string;
  counselor_impression?: string;
}

/** Resolve full display name from Web `/session-patients/*` patient shape. */
export function getGroupPatientName(patient: Partial<SessionActivePatient>): string {
  const joined = [patient.patient_first_name, patient.patient_last_name]
    .filter(Boolean)
    .join(' ')
    .trim();
  return joined || patient.patient_name?.trim() || 'Patient';
}

/** Compute 1-2 uppercase avatar initials cleanly. */
export function getGroupPatientInitials(
  patient: Partial<SessionActivePatient>,
): string {
  const name = getGroupPatientName(patient);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (
    parts[0].charAt(0).toUpperCase() +
    parts[parts.length - 1].charAt(0).toUpperCase()
  );
}

/** Pick cleanest secondary metadata line without exposing raw Mongo IDs. */
export function getGroupPatientSubtitle(
  patient: Partial<SessionActivePatient>,
): string {
  if (patient.patient_email?.trim()) return patient.patient_email.trim();
  if (patient.UHID?.trim()) return `UHID ${patient.UHID.trim()}`;
  if (patient.patient_phone?.trim()) return patient.patient_phone.trim();
  return '';
}

/** Instant client-side patient filter fallback matching name, email, phone, and UHID. */
export function filterGroupPatientsLocally(
  patients: SessionActivePatient[],
  query: string,
): SessionActivePatient[] {
  const q = query.trim().toLowerCase();
  if (!q) return patients;
  return patients.filter(p => {
    const fullName = getGroupPatientName(p).toLowerCase();
    const email = (p.patient_email || '').toLowerCase();
    const phone = (p.patient_phone || '').toLowerCase();
    const uhid = (p.UHID || '').toLowerCase();
    return (
      fullName.includes(q) ||
      email.includes(q) ||
      phone.includes(q) ||
      uhid.includes(q)
    );
  });
}

/** Validate Conduct Group Session fields matching Web `CreateGroupSession.tsx`. */
export function validateGroupSessionForm(input: {
  selectedCount: number;
  location: GroupLocationOption | null;
  issueDealtWith: string;
  counselorImpression: string;
}): GroupSessionValidationErrors {
  const errors: GroupSessionValidationErrors = {};
  if (input.selectedCount <= 0) {
    errors.patients = 'Please select at least one patient.';
  }
  if (!input.location?._id) {
    errors.location = 'Please select a facility location.';
  }
  if (!input.issueDealtWith.trim()) {
    errors.issue_dealt_with = 'Topic / documentation is required.';
  }
  if (!input.counselorImpression.trim()) {
    errors.counselor_impression = 'Counselor impression is required.';
  }
  return errors;
}

/** Build backend-verified `POST /create/group/Session` payload (`session_number: 1`, `session_type: 'Group'`). */
export function buildCreateGroupSessionPayload(input: {
  selectedIds: string[];
  issueDealtWith: string;
  counselorImpression: string;
  location: GroupLocationOption;
}): CreateGroupSessionPayload {
  return {
    patients: input.selectedIds.map(id => ({contactId: id})),
    session_number: 1,
    session_type: 'Group',
    issue_dealt_with: input.issueDealtWith.trim(),
    counselor_impression: input.counselorImpression.trim(),
    location_id: input.location._id,
    location_name: input.location.name,
    location_address: input.location.addressLink,
  };
}

