import apiClient from '@/services/api/apiClient';

export type PrintLang = 'en' | 'mr';

export interface PlanNoteItem {
  _id?: string;
  note: string;
  doctor_name?: string;
  date?: string;
}

export interface PlanScheduleItem {
  frequency: string;
  duration: string;
  start_date: string;
  end_date: string;
  quantity: string;
}

export interface PlanMedicationItem {
  _id?: string | {$oid: string};
  drug_name: string;
  generic_name?: string;
  drug_type?: string;
  strength?: string;
  route?: string;
  instructions?: string;
  frequency?: string;
  duration?: string;
  start_date?: string;
  end_date?: string;
  schedules?: PlanScheduleItem[];
}

export interface PrescriptionFormPayload {
  weight?: string;
  bp?: string;
  notes?: string;
  prescriptionDate?: string;
  medications: PlanMedicationItem[];
}

export interface PrescriptionRecordItem {
  _id: string;
  prescription_number?: string;
  prescription_date?: string;
  date?: string;
  status?: string;
  diagnosis?: string;
  doctor_name?: string;
  notes?: string;
  vitals?: {
    weight?: string;
    bp?: string;
  };
  medications?: PlanMedicationItem[];
}

export interface TherapyPlanRecord {
  _id: string;
  plan_id?: string;
  therapy_name?: string;
  patient_diagnosis?: string;
  ICD_11_Codes?: string;
  MarksOfIdentification?: string;
  patient_symptoms?: string;
  patient_therapy_category?: string;
  therapy_category?: string;
  therapy_duration?: string;
  therapy_start?: string;
  therapy_end?: string;
  closure_date?: string;
  closure_reason?: string;
  discharge_date?: string;
  status?: string;
  location_id?: string;
  location_name?: string;
  location_address?: string;
  total_amount?: number | string;
  per_session_amount?: number | string;
  received_amount?: number | string;
  balance?: number | string;
  payment_type?: 'recurring' | 'one-time' | string;
  estimated_sessions?: number;
  reviewer?: string;
  care_team?: Array<{
    _id?: string;
    doctor_id?: string;
    name?: string;
    role?: string;
    department?: string;
  }>;
  notes?: PlanNoteItem[];
  vitals_history?: VitalsReading[];
  therapy_sessions?: any[];
}

export interface TherapyPlanDetailsResponse {
  therapy_plan: TherapyPlanRecord;
  patient_name?: string;
  patient_id?: string;
  patient_image?: string;
  created_by_name?: string;
  prescription?: PrescriptionRecordItem | null;
  closure_summary?: {
    therapy_plan_id?: string;
    therapy_name?: string;
    patient_diagnosis?: string;
    closure_information?: {
      closure_reason?: string;
      closure_details?: string;
      final_remarks?: string;
      treatment_outcome?: string;
      follow_up_recommendations?: string;
      closure_date?: string;
      next_visit_date?: string | null;
      closed_by_name?: string;
    };
    session_statistics?: {
      estimated_sessions?: number;
      completed_sessions?: number;
      total_sessions_conducted?: number;
      completion_rate?: string;
    };
    therapy_duration?: {
      planned_start?: string;
      planned_end?: string;
      actual_closure?: string;
    };
    post_care_prescription?: PrescriptionRecordItem | null;
    closure_reason?: string;
    closure_details?: string;
    closure_date?: string;
    next_visit_date?: string;
  } | null;
}

export interface ActivePlanItem {
  _id: string;
  patient_id?: string;
  patient_name: string;
  patient_image?: string | null;
  therapy_name: string;
  patient_diagnosis?: string;
  category?: string;
  patient_therapy_category?: string;
  therapy_start?: string;
  therapy_end?: string;
  closure_date?: string;
  closure_reason?: string;
  completed_sessions?: number;
  estimated_sessions?: number;
  total_sessions?: number;
  progress_percent?: number;
  days_remaining?: number;
  status?: string;
}

export type CompletedPlanItem = ActivePlanItem;

export type CompletedPlansTimeFilter =
  | 'all'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisYear'
  | 'custom';

export interface CompletedPlansPagination {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  limit: number;
}

export interface CompletedPlansResponse {
  completed_plans: CompletedPlanItem[];
  pagination: CompletedPlansPagination;
}

export interface VitalsReading {
  _id?: string;
  recorded_at?: string;
  recorded_by_name?: string;
  bp_systolic?: number | string;
  bp_diastolic?: number | string;
  pulse?: number | string;
  temperature?: number | string;
  spo2?: number | string;
  weight?: number | string;
  respiratory_rate?: number | string;
  blood_glucose?: number | string;
  pain_score?: number | string;
  notes?: string;
}

export interface MedicalReportParameter {
  label: string;
  value: string;
  unit?: string;
  reference_range?: string;
}

export interface MedicalReportItem {
  _id: string;
  report_type?: string;
  lab_name?: string;
  report_date?: string;
  report_number?: string;
  method?: string;
  interpretation?: string;
  notes?: string;
  status?: string;
  parameters?: MedicalReportParameter[];
}

export interface CreatePlanPayload {
  therapy_name: string;
  patient_diagnosis: string;
  ICD_11_Codes?: string;
  MarksOfIdentification?: string;
  patient_symptoms: string;
  therapy_duration: string;
  therapy_start: string;
  therapy_end: string;
  patient_therapy_category: string;
  total_amount: string;
  received_amount: string;
  balance: string;
  payment_type: 'recurring' | 'one-time';
  estimated_sessions: number;
  per_session_amount: number | string;
  location_id: string;
  location_name: string;
  location_address?: string;
  prescription?: PrescriptionFormPayload | null;
  care_team?: Array<{
    doctor_id: string;
    role: string;
    department?: string;
    name?: string;
  }>;
}

export interface ClosePlanPayload {
  closure_reason: string;
  closure_details?: string;
  treatment_outcome?: string;
  final_remarks?: string;
  follow_up_recommendations?: string;
  closure_date?: string;
  next_visit_date?: string;
  prescription?: {
    prescription_number?: string | null;
    vitals?: {weight?: string; bp?: string};
    medications?: PlanMedicationItem[];
    notes?: string;
    diagnosis?: string;
    prescriptionDate?: string;
  } | null;
}

export interface MasterDrugItem {
  _id?: string;
  drug_name: string;
  generic_name?: string;
  drug_type?: string;
  strength?: string;
  meal_timing?: string;
}

/**
 * Fetch active plans across the clinic (`GET /get/active/plans`), sorted
 * newest-first by `therapy_start` to match Web `ActivePlansList.tsx`.
 */
export async function getActivePlans(): Promise<ActivePlanItem[]> {
  const res = await apiClient.get('/get/active/plans');
  const plans =
    res.data?.active_plans || res.data?.activePlans || res.data?.plans || [];
  if (!Array.isArray(plans)) return [];
  return [...plans].sort(
    (a, b) =>
      new Date(b?.therapy_start || 0).getTime() -
      new Date(a?.therapy_start || 0).getTime(),
  );
}

/**
 * Fetch paginated completed therapy plans (`GET /get/completed/plans`)
 * matching Web `CompletedPlansList.tsx`.
 */
export async function getCompletedPlans(params: {
  page?: number;
  limit?: number;
  filter?: CompletedPlansTimeFilter;
  startDate?: string;
  endDate?: string;
  search?: string;
}): Promise<CompletedPlansResponse> {
  const query: Record<string, string | number> = {
    page: params.page ?? 1,
    limit: params.limit ?? 10,
  };
  if (params.filter && params.filter !== 'all') {
    query.filter = params.filter;
    if (params.filter === 'custom' && params.startDate && params.endDate) {
      query.startDate = params.startDate;
      query.endDate = params.endDate;
    }
  }
  if (params.search?.trim()) {
    query.search = params.search.trim();
  }

  const res = await apiClient.get('/get/completed/plans', {params: query});
  const list = Array.isArray(res.data?.completed_plans)
    ? res.data.completed_plans
    : [];
  const rawPag = res.data?.pagination || {};
  return {
    completed_plans: list,
    pagination: {
      currentPage: Number(rawPag.currentPage) || query.page as number,
      totalPages: Math.max(1, Number(rawPag.totalPages) || 1),
      totalCount: Number(rawPag.totalCount) || list.length,
      limit: Number(rawPag.limit) || (query.limit as number),
    },
  };
}

/**
 * Fetch all therapy plans for a specific patient.
 */
export async function getPatientPlans(
  patientId: string,
): Promise<TherapyPlanRecord[]> {
  try {
    const res = await apiClient.get(`/get/plans/${patientId}`);
    const list = res.data?.therapy_plans || res.data?.plans || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching patient plans:', err);
    return [];
  }
}

/**
 * Fetch full details for a single therapy plan (`GET /get/plan/:planId`).
 */
export async function getPlanDetailsById(
  planId: string,
): Promise<TherapyPlanDetailsResponse | null> {
  try {
    const res = await apiClient.get(`/get/plan/${planId}`);
    if (!res.data) return null;
    if (res.data.therapy_plan) {
      return res.data as TherapyPlanDetailsResponse;
    }
    return {
      therapy_plan: (res.data.plan || res.data) as TherapyPlanRecord,
      patient_name: res.data.patient_name,
      patient_id: res.data.patient_id,
      patient_image: res.data.patient_image,
      created_by_name: res.data.created_by_name,
      prescription: res.data.prescription || null,
      closure_summary: res.data.closure_summary || null,
    };
  } catch (err) {
    console.warn('Error fetching plan details:', err);
    return null;
  }
}

/**
 * Backwards-compatible alias returning the therapy_plan record.
 */
export async function getPlanById(planId: string): Promise<TherapyPlanRecord | null> {
  const details = await getPlanDetailsById(planId);
  return details?.therapy_plan || null;
}

/**
 * Create a new therapy plan for a patient (`POST /therapy/plan/:patientId`).
 */
export async function createTherapyPlan(
  patientId: string,
  payload: CreatePlanPayload,
): Promise<{success: boolean; plan?: any; message?: string}> {
  try {
    const res = await apiClient.post(`/therapy/plan/${patientId}`, payload);
    return {
      success: true,
      plan: res.data?.plan || res.data?.therapy_plan || res.data,
    };
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to create therapy plan.',
    };
  }
}

/**
 * Update an existing therapy plan (`PUT /update/plan/:planId`).
 */
export async function updateTherapyPlan(
  planId: string,
  payload: Partial<CreatePlanPayload>,
): Promise<{success: boolean; plan?: any; message?: string}> {
  try {
    const res = await apiClient.put(`/update/plan/${planId}`, payload);
    return {
      success: true,
      plan: res.data?.plan || res.data?.therapy_plan || res.data,
    };
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to update therapy plan.',
    };
  }
}

/**
 * Delete a therapy plan (`POST /delete/therapyplan/:planId`).
 */
export async function deleteTherapyPlan(
  planId: string,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.post(`/delete/therapyplan/${planId}`);
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to delete therapy plan.',
    };
  }
}

/**
 * Reopen a completed therapy plan (`POST /plan/revert/:planId`).
 */
export async function revertTherapyPlan(
  planId: string,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.post(`/plan/revert/${planId}`);
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to reopen therapy plan.',
    };
  }
}

/**
 * Fetch vitals history for a therapy plan (`GET /plan/:planId/vitals`).
 */
export async function getPlanVitals(planId: string): Promise<VitalsReading[]> {
  try {
    const res = await apiClient.get(`/plan/${planId}/vitals`);
    const list =
      res.data?.vitals_history || res.data?.vitals || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching plan vitals:', err);
    return [];
  }
}

/**
 * Add a vitals reading to a therapy plan (`POST /plan/:planId/vitals`).
 */
export async function addPlanVitals(
  planId: string,
  vitals: Partial<VitalsReading>,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.post(`/plan/${planId}/vitals`, vitals);
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to log vitals.',
    };
  }
}

/**
 * Edit an existing vitals reading (`PUT /plan/:planId/vitals/:vitalId`).
 */
export async function editPlanVitals(
  planId: string,
  vitalId: string,
  vitals: Partial<VitalsReading>,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.put(`/plan/${planId}/vitals/${vitalId}`, vitals);
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to update vitals.',
    };
  }
}

/**
 * Add a clinical note to a therapy plan (`PUT /addNote/plan/:planId`).
 */
export async function addPlanNote(
  planId: string,
  note: string,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.put(`/addNote/plan/${planId}`, {note});
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to add clinical note.',
    };
  }
}

/**
 * Close/Complete a therapy plan (`POST /plan/close/:planId`).
 */
export async function closeTherapyPlan(
  planId: string,
  payload: ClosePlanPayload,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.post(`/plan/close/${planId}`, payload);
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to complete therapy plan.',
    };
  }
}

/**
 * Fetch medical reports for a plan (`GET /plan/:planId/medical-reports`).
 */
export async function getPlanMedicalReports(
  planId: string,
): Promise<MedicalReportItem[]> {
  try {
    const res = await apiClient.get(`/plan/${planId}/medical-reports`);
    const list = res.data?.reports || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching medical reports:', err);
    return [];
  }
}

/**
 * Create a new medical report (`POST /plan/:planId/patient/:patientId/medical-report`).
 */
export async function addMedicalReport(
  planId: string,
  patientId: string,
  payload: Partial<MedicalReportItem>,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.post(
      `/plan/${planId}/patient/${patientId}/medical-report`,
      payload,
    );
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to add medical report.',
    };
  }
}

/**
 * Update a medical report (`PUT /edit/medical-report/:reportId`).
 */
export async function editMedicalReport(
  reportId: string,
  payload: Partial<MedicalReportItem>,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.put(`/edit/medical-report/${reportId}`, payload);
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to update medical report.',
    };
  }
}

/**
 * Archive a medical report (`PATCH /archive/medical-report/:reportId`).
 */
export async function archiveMedicalReport(
  reportId: string,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.patch(`/archive/medical-report/${reportId}`);
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to archive medical report.',
    };
  }
}

/**
 * Fetch all prescriptions for a therapy plan (`GET /prescriptions/plan/:planId`).
 */
export async function getPlanPrescriptions(
  planId: string,
): Promise<PrescriptionRecordItem[]> {
  try {
    const res = await apiClient.get(`/prescriptions/plan/${planId}`);
    const list = res.data?.prescriptions || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching plan prescriptions:', err);
    return [];
  }
}

/**
 * Fetch previous prescriptions for history loading.
 */
export async function getPreviousPrescriptions(
  patientId?: string,
  planId?: string,
): Promise<PrescriptionRecordItem[]> {
  try {
    if (planId) {
      const res = await apiClient.get(`/prescriptions/plan/${planId}`);
      const list = res.data?.prescriptions || [];
      return Array.isArray(list) ? list : [];
    }
    if (patientId) {
      const res = await apiClient.get(`/prescriptions/patient/${patientId}`);
      const list = res.data?.prescriptions || [];
      return Array.isArray(list) ? list : [];
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Fetch saved clinic prescription templates (`GET /prescription-templates`).
 */
export async function getPlanPrescriptionTemplates(): Promise<any[]> {
  try {
    const res = await apiClient.get('/prescription-templates');
    return Array.isArray(res.data?.templates) ? res.data.templates : [];
  } catch {
    return [];
  }
}

/**
 * Search drugs from clinic master inventory (`GET /search/drug?search=&limit=`).
 */
export async function searchMasterDrugs(
  search: string,
  limit: number = 10,
): Promise<MasterDrugItem[]> {
  if (!search || search.trim().length < 2) return [];
  try {
    const res = await apiClient.get('/search/drug', {
      params: {search: search.trim(), limit},
    });
    const list = res.data?.drugs || [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Add a prescription to a plan (`POST /prescription/plan/:planId/patient/:patientId`).
 */
export async function addPlanPrescription(
  planId: string,
  patientId: string,
  payload: PrescriptionFormPayload,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.post(
      `/prescription/plan/${planId}/patient/${patientId}`,
      {
        vitals: {weight: payload.weight || '', bp: payload.bp || ''},
        notes: payload.notes || '',
        medications: payload.medications,
        prescriptionDate: payload.prescriptionDate,
      },
    );
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to create prescription.',
    };
  }
}

/**
 * Update an existing prescription (`PUT /prescription/:prescriptionId`).
 */
export async function updatePlanPrescription(
  prescriptionId: string,
  payload: PrescriptionFormPayload,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.put(`/prescription/${prescriptionId}`, {
      vitals: {weight: payload.weight || '', bp: payload.bp || ''},
      notes: payload.notes || '',
      medications: payload.medications,
      prescriptionDate: payload.prescriptionDate,
    });
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to update prescription.',
    };
  }
}

/**
 * End an active or post-care prescription (`PUT /prescription/:prescriptionId/end`).
 */
export async function endPlanPrescription(
  prescriptionId: string,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.put(`/prescription/${prescriptionId}/end`);
    return {success: true};
  } catch (err: any) {
    return {
      success: false,
      message:
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to end prescription.',
    };
  }
}

/**
 * Fetch patient/plan print payload (`GET /print/patient/:patientId?lang=en|mr`).
 */
export async function getPatientPrintData(
  patientId: string,
  lang: PrintLang = 'en',
): Promise<any> {
  const res = await apiClient.get(`/print/patient/${patientId}?lang=${lang}`);
  return res.data;
}

/**
 * Fetch discharge/summary print payload (`GET /plan/summery/print/:planId`).
 */
export async function getPlanSummaryPrintData(planId: string): Promise<any> {
  const res = await apiClient.get(`/plan/summery/print/${planId}`);
  return res.data;
}

/**
 * Fetch prescription print payload (`GET /get/prescription/print/:prescriptionId`).
 */
export async function getPrescriptionPrintData(
  prescriptionId: string,
): Promise<any> {
  const res = await apiClient.get(`/get/prescription/print/${prescriptionId}`);
  return res.data;
}
