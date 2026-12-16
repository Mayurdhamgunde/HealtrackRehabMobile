import apiClient from '@/services/api/apiClient';

export const DRUG_TYPES = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Cream',
  'Drops',
  'Inhaler',
  'Other',
] as const;

export const MEAL_TIMINGS = ['Before Lunch', 'After Lunch'] as const;

export const STRENGTH_PRESETS = [
  '100mg',
  '250mg',
  '500mg',
  '1g',
  '5ml',
  '10ml',
] as const;

export const DOSE_VALUE_OPTIONS = ['0', '1/2', '1', '1 1/2', '2'] as const;
export const DEFAULT_FREQUENCY_PATTERN = '0-0-0-0';

export interface DrugItem {
  _id: string;
  drug_name: string;
  generic_name: string;
  drug_type: string; // Tablet | Capsule | Syrup | Injection | Cream | Drops | Inhaler | Other
  strength: string;
  meal_timing?: string;
}

export interface MedicineItem {
  medicineName: string;
  strength: string;
  route: string; // Oral | IV | IM | Sublingual | Topical | Inhalation
  frequency: string; // e.g. 1-0-1, 1-0-0, 0-0-1, TDS, BD, PRN
  duration: string; // e.g. 5 days, 14 days, 1 month
  quantity?: string; // e.g. 10 tablets
}

export interface TemplateScheduleItem {
  frequency: string;
  duration: string;
  start_date?: string;
  end_date?: string;
  quantity?: string;
}

export interface TemplateMedicationItem {
  drug_id?: string;
  drug_name: string;
  generic_name?: string;
  drug_type?: string;
  strength?: string;
  route?: string;
  instructions?: string;
  schedules: TemplateScheduleItem[];
  dose_amount?: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  quantity?: string;
}

export interface PrescriptionTemplateVitals {
  weight?: string;
  bp?: string;
}

export interface PrescriptionTemplate {
  _id: string;
  template_name: string;
  created_by_doctor_id?: string;
  created_by_doctor_name?: string;
  vitals?: PrescriptionTemplateVitals;
  medications: TemplateMedicationItem[];
  medicines?: MedicineItem[];
  diagnosis?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PrescriptionTemplatePayload {
  template_name: string;
  vitals?: PrescriptionTemplateVitals;
  medications: TemplateMedicationItem[];
  diagnosis?: string;
  notes?: string;
}

export interface CreatePrescriptionPayload {
  patientId: string;
  appointmentId?: string | null;
  prescriptionDate: string;
  vitals?: {
    weight?: string;
    bp?: string;
  };
  medicines: MedicineItem[];
  notes?: string;
}

export interface PrescriptionRecord {
  _id: string;
  patientId?: string;
  patient_id?: string;
  prescriptionDate?: string;
  date?: string;
  vitals?: {
    weight?: string;
    bp?: string;
  };
  medicines?: MedicineItem[];
  notes?: string;
  doctor_name?: string;
}

export function extractMedicineError(err: unknown, fallback: string): string {
  const e = err as {
    response?: {data?: {msg?: string; message?: string; error?: string}};
    message?: string;
  };
  return (
    e?.response?.data?.msg ||
    e?.response?.data?.error ||
    e?.response?.data?.message ||
    e?.message ||
    fallback
  );
}

/**
 * Search drugs in the clinic formulary / master list (`GET /search/drug`).
 * Matches Web MedicineMaster.tsx & Backend drugController.js (`search`, `page`, `limit`, `drug_type`).
 */
export async function searchDrugs(
  search: string = '',
  page: number = 1,
  limit: number = 10,
  drugType?: string,
): Promise<{drugs: DrugItem[]; total: number; pages: number; page: number}> {
  const res = await apiClient.get('/search/drug', {
    params: {
      search: search.trim() || undefined,
      page,
      limit,
      drug_type: drugType || undefined,
    },
  });
  const list = res.data?.drugs || res.data?.data || [];
  const drugs = Array.isArray(list) ? list : [];
  const total = res.data?.pagination?.total ?? res.data?.total ?? drugs.length;
  const pages = Math.max(
    res.data?.pagination?.pages ?? res.data?.pages ?? 1,
    1,
  );
  const currentPage = res.data?.pagination?.page ?? page;
  return {drugs, total, pages, page: currentPage};
}

/**
 * Add a new drug to the clinic master inventory
 */
export async function createDrug(drug: {
  drug_name: string;
  generic_name: string;
  drug_type: string;
  strength?: string;
  meal_timing?: string;
}): Promise<DrugItem> {
  const res = await apiClient.post('/drug/create', drug);
  return res.data?.drug ?? res.data;
}

/**
 * Update an existing drug in the clinic inventory
 */
export async function updateDrug(
  id: string,
  drug: {
    drug_name: string;
    generic_name: string;
    drug_type: string;
    strength?: string;
    meal_timing?: string;
  },
): Promise<DrugItem> {
  const res = await apiClient.put(`/update/drug/${id}`, drug);
  return res.data?.drug ?? res.data;
}

/**
 * Delete a drug from the clinic inventory
 */
export async function deleteDrug(id: string): Promise<void> {
  await apiClient.delete(`/delete/drug/${id}`);
}

/**
 * Parse a single M-A-E-N dose token (supports fractions like "1/2" and "1 1/2").
 */
export function parseDoseToken(valStr: string): number {
  const s = (valStr || '').trim();
  if (!s) {
    return 0;
  }
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) {
    const den = parseInt(mixed[3], 10);
    return den > 0
      ? parseInt(mixed[1], 10) + parseInt(mixed[2], 10) / den
      : 0;
  }
  if (s.includes('/')) {
    const [numStr, denStr] = s.split('/');
    const num = parseFloat(numStr);
    const den = parseFloat(denStr);
    return !Number.isNaN(num) && !Number.isNaN(den) && den > 0 ? num / den : 0;
  }
  const n = parseFloat(s);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * Compute total quantity for a schedule phase from its M-A-E-N frequency and duration in days.
 */
export function calculateScheduleQuantity(
  frequency: string,
  duration: string,
): number {
  const dailyDose = (frequency || '')
    .split('-')
    .reduce((sum, part) => sum + parseDoseToken(part), 0);
  const days = parseInt((duration || '').trim(), 10);
  if (Number.isNaN(days) || days <= 0 || dailyDose <= 0) {
    return 0;
  }
  return Math.round(dailyDose * days * 100) / 100;
}

/**
 * Return local calendar date as `YYYY-MM-DD` (matching Web `getLocalToday`).
 */
export function getLocalTodayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Strip ISO timestamp suffix or fall back to local today (`YYYY-MM-DD`).
 */
export function extractJustDateStr(dateString?: string): string {
  if (!dateString || !dateString.trim()) {
    return getLocalTodayDateStr();
  }
  return dateString.split('T')[0];
}

/**
 * Format `YYYY-MM-DD` as `DD/MM/YYYY` for display (matching Web `formatForDisplay`).
 */
export function formatDateDDMMYYYY(dateString?: string): string {
  if (!dateString) {
    return '-';
  }
  const clean = dateString.split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) {
    return dateString;
  }
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Add calendar days to a `YYYY-MM-DD` string using local calendar math.
 */
export function addDaysToIsoDate(
  dateString: string,
  deltaDays: number,
): string {
  const clean = extractJustDateStr(dateString);
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return '';
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Recompute quantity and end_date across all dosing schedule phases (matching Web `recalculateSchedules`).
 */
export function recalculateTemplateSchedules(
  schedules: TemplateScheduleItem[],
): TemplateScheduleItem[] {
  return schedules.map(sch => {
    const qty = calculateScheduleQuantity(sch.frequency, sch.duration);
    const days = parseInt((sch.duration || '').trim(), 10);
    let endDate = '';
    if (!Number.isNaN(days) && days > 0 && sch.start_date) {
      endDate = addDaysToIsoDate(sch.start_date, days - 1);
    }
    return {
      ...sch,
      quantity: qty > 0 ? String(qty) : '0',
      end_date: endDate,
    };
  });
}

/**
 * Format a compact single-line summary for a template medication (strength + phase schedule).
 */
export function formatMedicationSummary(med: TemplateMedicationItem): string {
  const parts: string[] = [];
  if (med.strength) {
    parts.push(med.strength);
  }
  const phases = Array.isArray(med.schedules) ? med.schedules : [];
  if (phases.length > 0) {
    const first = phases[0];
    const dur = first.duration ? `${first.duration}d` : '';
    const extra = phases.length > 1 ? ` +${phases.length - 1} phase` : '';
    parts.push(
      [first.frequency || DEFAULT_FREQUENCY_PATTERN, dur]
        .filter(Boolean)
        .join(' · ') + extra,
    );
  } else if (med.frequency || med.duration) {
    parts.push([med.frequency, med.duration].filter(Boolean).join(' · '));
  }
  return parts.join(' • ');
}

/**
 * Map a PrescriptionTemplate's structured `medications` (or legacy `medicines`) to flat MedicineItem rows.
 */
export function templateToMedicineItems(
  tmpl: PrescriptionTemplate,
): MedicineItem[] {
  if (Array.isArray(tmpl.medications) && tmpl.medications.length > 0) {
    return tmpl.medications.map(m => {
      const firstPhase = m.schedules?.[0];
      const dur = firstPhase?.duration || m.duration || '7';
      const durLabel = /\d+$/.test(dur.trim()) ? `${dur.trim()} days` : dur;
      return {
        medicineName: m.drug_name,
        strength: m.strength || 'Standard',
        route: m.route || 'Oral',
        frequency: firstPhase?.frequency || m.frequency || '1-0-1',
        duration: durLabel,
        quantity: firstPhase?.quantity || m.quantity || '',
      };
    });
  }
  if (Array.isArray(tmpl.medicines) && tmpl.medicines.length > 0) {
    return tmpl.medicines.map(m => ({
      medicineName: m.medicineName,
      strength: m.strength || 'Standard',
      route: m.route || 'Oral',
      frequency: m.frequency || '1-0-1',
      duration: m.duration || '7 days',
      quantity: m.quantity || '',
    }));
  }
  return [];
}

/**
 * Fetch clinic prescription templates (`GET /prescription-templates`).
 */
export async function getPrescriptionTemplates(): Promise<
  PrescriptionTemplate[]
> {
  const res = await apiClient.get('/prescription-templates');
  const list = res.data?.templates || res.data?.data || res.data || [];
  if (!Array.isArray(list)) {
    return [];
  }
  return list.map((item: PrescriptionTemplate) => ({
    ...item,
    medications: Array.isArray(item.medications) ? item.medications : [],
  }));
}

/**
 * Create a new prescription template (`POST /prescription-templates`).
 */
export async function createPrescriptionTemplate(
  data: PrescriptionTemplatePayload,
): Promise<PrescriptionTemplate> {
  const res = await apiClient.post('/prescription-templates', data);
  return res.data?.template ?? res.data;
}

/**
 * Update an existing prescription template (`PUT /prescription-templates/:id`).
 */
export async function updatePrescriptionTemplate(
  id: string,
  data: PrescriptionTemplatePayload,
): Promise<PrescriptionTemplate> {
  const res = await apiClient.put(`/prescription-templates/${id}`, data);
  return res.data?.template ?? res.data;
}

/**
 * Delete a prescription template (`DELETE /prescription-templates/:id`).
 */
export async function deletePrescriptionTemplate(id: string): Promise<void> {
  await apiClient.delete(`/prescription-templates/${id}`);
}

/**
 * Prescribe medication for a patient
 */
export async function createPatientPrescription(
  patientId: string,
  payload: CreatePrescriptionPayload,
): Promise<any> {
  const res = await apiClient.post(`/${patientId}/prescriptions`, payload);
  return res.data;
}

/**
 * Get prescription history for a patient
 */
export async function getPatientPrescriptions(
  patientId: string,
): Promise<PrescriptionRecord[]> {
  try {
    const res = await apiClient.get(`/prescriptions/patient/${patientId}`);
    const list = res.data?.prescriptions || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn(`Error fetching prescriptions for patient ${patientId}:`, err);
    return [];
  }
}
