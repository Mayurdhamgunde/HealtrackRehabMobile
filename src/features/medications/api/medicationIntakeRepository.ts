import apiClient from '@/services/api/apiClient';

export type MedicationSlot = 'morning' | 'afternoon' | 'evening' | 'night';
export type DoseStatus = 'Pending' | 'Taken' | 'Missed' | 'Skipped';
export type MarkDoseStatus = Exclude<DoseStatus, 'Pending'>;
export type RoundFilter = 'all' | 'due' | 'pending';

export interface RoundDose {
  slot: MedicationSlot;
  amount: number;
  status: DoseStatus;
  taken_at: string | null;
  recorded_by_name: string | null;
}

export interface RoundMedication {
  medication_id: string;
  drug_name: string;
  strength?: string;
  route?: string;
  instructions?: string;
  untrackable?: boolean;
  frequency?: string;
  doses: RoundDose[];
}

export interface RoundPrescription {
  prescription_id: string;
  prescription_number?: string;
  doctor_name?: string;
  medications: RoundMedication[];
}

export interface RoundSummary {
  total: number;
  taken: number;
  missed: number;
  skipped: number;
  pending: number;
}

export interface RoundPatient {
  patient_id: string;
  name: string;
  image: string | null;
  age: number | string | null;
  gender: string | null;
  uhid: string | null;
  prescriptions: RoundPrescription[];
  summary: RoundSummary;
}

export interface MedicationRoundPatientsResponse {
  date: string;
  patients: RoundPatient[];
  currentPage: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface LogDosePayload {
  prescription_id: string;
  medication_id: string;
  scheduled_date: string;
  slot: MedicationSlot;
  status: MarkDoseStatus;
  taken_at?: string;
  notes?: string;
}

export interface MedicationIntakeLog {
  _id?: string;
  prescription_id?: string;
  medication_id: string;
  scheduled_date?: string;
  slot: MedicationSlot;
  status: MarkDoseStatus;
  taken_at?: string | null;
  recorded_by_name?: string | null;
}

export interface AdherenceRow {
  medication_id: string;
  drug_name: string;
  expected: number;
  taken: number;
  missed: number;
  skipped: number;
  adherence_pct: number | null;
}

/**
 * Fetch paginated patients with active prescriptions and today's scheduled doses
 * for the Medication Round workflow.
 */
export async function getMedicationRoundPatients(params: {
  page?: number;
  limit?: number;
  filter?: RoundFilter;
  q?: string;
}): Promise<MedicationRoundPatientsResponse> {
  const res = await apiClient.get('/medication-round/patients', {
    params: {
      page: params.page ?? 1,
      limit: params.limit ?? 12,
      filter: params.filter ?? 'all',
      q: params.q ?? '',
    },
  });
  return {
    date: res.data?.date || '',
    patients: Array.isArray(res.data?.patients) ? res.data.patients : [],
    currentPage: Number(res.data?.currentPage) || 1,
    totalPages: Number(res.data?.totalPages) || 0,
    totalCount: Number(res.data?.totalCount) || 0,
    pageSize: Number(res.data?.pageSize) || 12,
    hasNextPage: Boolean(res.data?.hasNextPage),
    hasPrevPage: Boolean(res.data?.hasPrevPage),
  };
}

/**
 * Record or update a scheduled dose intake (Taken / Missed / Skipped).
 */
export async function logMedicationDose(
  payload: LogDosePayload,
): Promise<MedicationIntakeLog> {
  const res = await apiClient.post('/medication-intake', payload);
  return res.data?.intake;
}

/**
 * Fetch logged doses for a prescription, optionally bounded by YYYY-MM-DD dates.
 */
export async function getPrescriptionDoseLogs(
  prescriptionId: string,
  params?: {from?: string; to?: string},
): Promise<MedicationIntakeLog[]> {
  const res = await apiClient.get(
    `/medication-intake/prescription/${prescriptionId}`,
    {params},
  );
  return Array.isArray(res.data?.logs) ? res.data.logs : [];
}

/**
 * Fetch per-medication adherence totals up to today for a prescription.
 */
export async function getPrescriptionAdherence(
  prescriptionId: string,
): Promise<AdherenceRow[]> {
  const res = await apiClient.get(
    `/medication-intake/prescription/${prescriptionId}/adherence`,
  );
  return Array.isArray(res.data?.medications) ? res.data.medications : [];
}

