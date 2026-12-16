import apiClient from '@/services/api/apiClient';
import type {RecoveryDomainScores} from '../utils/sessionConstants';

export interface ClinicalObservationsData {
  withdrawal_symptoms?: string[];
  appetite?: string | null;
  physical_appearance?: string | null;
}

export interface RehabIndicatorsData {
  craving_intensity?: string | null;
  behavioural_compliance?: string | null;
  emotional_stability?: string | null;
  sleep_quality?: string | null;
  session_impression?: string | null;
}

export interface AftercareTeamInfo {
  physician_id?: string;
  physician_name?: string;
  counsellor_id?: string;
  counsellor_name?: string;
}

export interface TherapySessionItem {
  _id: string;
  id?: string;
  contactId?: string;
  patient_id?: string;
  patient_name?: string;
  patient_phone?: string;
  patientUser?: string;
  session_number?: number;
  therepy_type?: string;
  therepy_link?: string;
  host_join_link?: string;
  therepy_date?: string;
  therepy_start_time?: string;
  therepy_end_time?: string;
  session_start_time?: string;
  session_end_time?: string;
  session_duration?: string | number;
  duration?: string | number;
  doctor_id?: string;
  doctor_name?: string;
  doctor_phone?: string;
  plan_id?: string;
  plan_name?: string;
  therapy_name?: string;
  therapy_reason?: string;
  therepy_remarks?: string;
  status?: string;
  is_consultation?: boolean;
  consultationId?: string;
  actual_start_time?: string;
  actual_end_time?: string;
  presession_remarks?: string;
  postsession_remarks?: string;
  remarks?: string;
  issue_dealt_with?: string;
  counselor_impression?: string;
  emotional_state?: string;
  sleep_quality?: string;
  clinical_impression?: string;
  location_id?: string;
  location_name?: string;
  location_address?: string;
  notes?: string;
  Typeofmeet?: string;
  typeOfMeet?: string;
  aftercare_team?: AftercareTeamInfo;
  clinical_observations?: ClinicalObservationsData | null;
  rehab_indicators?: RehabIndicatorsData | null;
  patient_complaints?: string;
  issues_addressed?: string;
  recovery_status?: string;
  relapse_status?: string | null;
  other_communication?: string;
  follow_up_count?: number | string | null;
  client_complaints?: string[];
  counselling_issues?: string[];
  recovery_domain_scores?: Partial<RecoveryDomainScores>;
  total_recovery_score?: number;
}

export interface SessionDetailsData {
  session: TherapySessionItem;
  patient?: {
    _id: string;
    patient_name?: string;
    patient_first_name?: string;
    patient_last_name?: string;
    patient_phone?: string;
    patient_email?: string;
    patient_age?: string | number;
    patient_gender?: string;
    patient_blood_group?: string;
    patient_address1?: string;
    UHID?: string;
  };
  therapyPlan?: {
    _id: string;
    therapy_name?: string;
    therapy_category?: string;
    therapy_sessions?: number;
    therapy_start?: string;
    therapy_end?: string;
  };
  prescription?: any;
}

export interface PaginatedSessionsResponse {
  sessions: TherapySessionItem[];
  pagination: {
    total_count: number;
    total_pages: number;
    current_page: number;
    limit: number;
    has_next: boolean;
    has_prev: boolean;
  };
}

export interface RecoveryTrendSeriesPoint {
  session_id: string;
  date: string;
  score: number;
}

export interface RecoveryTrendData {
  success: boolean;
  patient_details?: {
    patient_id: string;
    patient_name: string;
  };
  current_score: number | null;
  change: {
    previous_score: number;
    current_score: number;
    net_change: number;
    percentage_change: number;
    trend: string;
  } | null;
  series: RecoveryTrendSeriesPoint[];
}

export interface CreateSessionPayload {
  contactId: string;
  therepy_type: string;
  therepy_date: string;
  therepy_start_time: string;
  therepy_end_time: string;
  doctor_id: string;
  doctor_name: string;
  plan_id: string;
  doctor_email?: string;
  location_id?: string;
  location_name?: string;
  location_address?: string;
  notes?: string;
  autoStartRecording?: boolean;
  sendSmsNotification?: boolean;
}

export interface DoctorItem {
  _id: string;
  doctor_first_name: string;
  doctor_last_name: string;
  doctor_email?: string;
  doctor_phone?: string;
  organization_industry?: string;
}

/**
 * Fetch clinic-wide appointments grouped by date (`POST /get/appointments/dates`),
 * matching Web `All Sessions` (`Appointments.tsx`).
 */
export async function getAppointmentsByDateRange(
  startDate: string,
  endDate: string,
): Promise<{
  totalAppointments: number;
  appointmentsByDate: Record<string, TherapySessionItem[]>;
}> {
  const res = await apiClient.post('/get/appointments/dates', {
    startDate,
    endDate,
  });
  const map = res.data?.appointments || {};
  return {
    totalAppointments: Number(res.data?.totalAppointments) || 0,
    appointmentsByDate:
      map && typeof map === 'object' ? map : {},
  };
}

/**
 * Send WhatsApp reminder for a scheduled session (`POST /send/whatsapp/reminder`),
 * matching Web `WhatsappReminder.tsx`.
 */
export async function sendSessionWhatsAppReminder(
  sessionId: string,
): Promise<{success: boolean; message?: string}> {
  if (!sessionId || !sessionId.trim()) {
    throw new Error('Session ID is required.');
  }
  const res = await apiClient.post(
    '/send/whatsapp/reminder',
    {sessionId: sessionId.trim()},
    {timeout: 30000},
  );
  if (res.data?.success === false) {
    throw new Error(res.data?.message || 'Failed to send WhatsApp reminder.');
  }
  return {
    success: true,
    message:
      res.data?.message || 'WhatsApp reminder sent successfully',
  };
}

/**
 * Complete an initial/scheduled consultation (`POST /:patientId/consultations`),
 * matching Web `CompleteConsultation.tsx`.
 */
export async function completeConsultation(
  patientId: string,
  payload: {
    patientSymptoms: string;
    causes: string;
    notes: string;
    results?: string;
    consultationDate: string;
    consultationTime: string;
    appointmentId?: string | null;
    prescription?: {
      vitals?: {weight?: string; bp?: string};
      medications: any[];
      notes?: string;
      diagnosis?: string;
    };
  },
): Promise<any> {
  const res = await apiClient.post(`/${patientId}/consultations`, payload);
  return res.data;
}

/**
 * Fetch completed consultation details (`GET /fetch/consultation/:consultationId`),
 * matching Web `ConsultationDetails.tsx`.
 */
export async function getConsultationDetails(
  consultationId: string,
): Promise<any> {
  const res = await apiClient.get(`/fetch/consultation/${consultationId}`);
  return res.data;
}

/**
 * Fetch doctor's calendar appointments (`GET /appointments/getevents`),
 * matching Web `My Sessions` (`MyAppointments.tsx`).
 */
export async function getMySessions(): Promise<TherapySessionItem[]> {
  const res = await apiClient.get('/appointments/getevents');
  const list = res.data?.appointments || res.data?.data || res.data || [];
  return Array.isArray(list) ? list : [];
}

/**
 * Fetch all clinic appointments for today
 */
export async function getAllClinicSessionsToday(): Promise<TherapySessionItem[]> {
  try {
    const res = await apiClient.get('/All/appointments');
    const list = res.data?.therepys || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching all clinic appointments:', err);
    return [];
  }
}

/**
 * Fetch appointments for a specific date across clinic
 */
export async function getAppointmentsByDate(dateStr: string): Promise<TherapySessionItem[]> {
  try {
    const res = await apiClient.post('/get/appointments', {date: dateStr});
    const list = res.data?.therepys || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn(`Error fetching appointments for date ${dateStr}:`, err);
    return [];
  }
}

/**
 * Fetch complete session details (Session + Patient + Therapy Plan + Prescription)
 * Handles both backend `{ session_info, patient_details, prescription }` and legacy `{ session, patient }`.
 */
export async function getSessionDetails(sessionId: string): Promise<SessionDetailsData | null> {
  try {
    const res = await apiClient.get(`/get/session/details/${sessionId}`);
    const data = res.data?.data || res.data;
    if (!data) return null;

    const rawRx = data.prescription;
    const prescription =
      rawRx && !rawRx.message ? rawRx : undefined;

    return {
      session: data.session_info || data.session || data,
      patient: data.patient_details || data.patient,
      therapyPlan: data.therapyPlan,
      prescription,
    };
  } catch (err) {
    console.warn(`Error fetching session details for ${sessionId}:`, err);
    return null;
  }
}

/**
 * Create a new therapy session / appointment
 */
export async function createTherapySession(payload: CreateSessionPayload): Promise<any> {
  const res = await apiClient.post('/therepy/create', payload);
  return res.data;
}

/**
 * Start a scheduled therapy session
 */
export async function startTherapySession(
  sessionId: string,
  preSessionRemarks?: string,
): Promise<any> {
  const res = await apiClient.post(`/therapy/start/${sessionId}`, {
    presession_remarks: preSessionRemarks || '',
  });
  return res.data;
}

/**
 * End an in-progress therapy session
 */
export async function endTherapySession(
  sessionId: string,
  postSessionRemarks?: string,
): Promise<any> {
  const res = await apiClient.post(`/therapy/end/${sessionId}`, {
    postsession_remarks: postSessionRemarks || '',
  });
  return res.data;
}

/**
 * Update session status (e.g. Completed, Cancelled, Absent)
 */
export async function updateSessionStatus(
  sessionId: string,
  status: string,
): Promise<any> {
  const res = await apiClient.patch(`/mark/status/${sessionId}`, {status});
  return res.data;
}

/**
 * Fetch therapy plans for a specific patient
 */
export async function getPatientPlans(patientId: string): Promise<any[]> {
  try {
    const res = await apiClient.get(`/get/plans/${patientId}`);
    const list = res.data?.plans || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn(`Error fetching plans for patient ${patientId}:`, err);
    return [];
  }
}

/**
 * Fetch all clinic doctors
 */
export async function getAllDoctors(): Promise<DoctorItem[]> {
  try {
    const res = await apiClient.get('/getalldoctor');
    const list = res.data?.doctors || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching doctors:', err);
    return [];
  }
}

/**
 * Fetch clinic facility locations
 */
export async function getClinicLocations(): Promise<any[]> {
  try {
    const res = await apiClient.get('/get/orgLocations');
    const list = res.data?.locations || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching org locations:', err);
    return [];
  }
}

/**
 * Fetch paginated non-follow-up sessions for a patient (matches web GET /all/sessions/:patientId).
 */
export async function getPatientSessionsPaginated(
  patientId: string,
  options: {page?: number; limit?: number; sessionType?: string} = {},
): Promise<PaginatedSessionsResponse> {
  const {page = 1, limit = 4, sessionType} = options;
  const typeParam =
    sessionType && sessionType !== 'All'
      ? `&sessionType=${encodeURIComponent(sessionType)}`
      : '';
  const res = await apiClient.get(
    `/all/sessions/${patientId}?page=${page}&limit=${limit}${typeParam}`,
  );
  const rawSessions: TherapySessionItem[] = Array.isArray(res.data?.sessions)
    ? res.data.sessions
    : [];
  const filtered = rawSessions.filter(s => s.therepy_type !== 'Follow-up');
  return {
    sessions: filtered,
    pagination: res.data?.pagination || {
      total_count: filtered.length,
      total_pages: 1,
      current_page: page,
      limit,
      has_next: false,
      has_prev: page > 1,
    },
  };
}

/**
 * Fetch paginated Rehab follow-up sessions for a discharged patient
 * (matches web GET /all/rehabsessions/:patientId).
 */
export async function getPatientRehabSessionsPaginated(
  patientId: string,
  options: {page?: number; limit?: number} = {},
): Promise<PaginatedSessionsResponse> {
  const {page = 1, limit = 5} = options;
  const res = await apiClient.get(
    `/all/rehabsessions/${patientId}?page=${page}&limit=${limit}&sessionType=Follow-up`,
  );
  const sessions: TherapySessionItem[] = Array.isArray(res.data?.sessions)
    ? res.data.sessions
    : [];
  return {
    sessions,
    pagination: res.data?.pagination || {
      total_count: sessions.length,
      total_pages: 1,
      current_page: page,
      limit,
      has_next: false,
      has_prev: page > 1,
    },
  };
}

/**
 * Compute next sequential session number from patient sessions (matches web CreateSession).
 */
export async function getPatientNextSessionNumber(
  patientId: string,
): Promise<number> {
  try {
    const res = await apiClient.get(`/all/sessions/${patientId}?page=1&limit=100`);
    const list: TherapySessionItem[] = Array.isArray(res.data?.sessions)
      ? res.data.sessions
      : [];
    const maxNum = list.reduce(
      (max, s) => Math.max(max, Number(s.session_number) || 0),
      0,
    );
    return maxNum + 1;
  } catch {
    return 1;
  }
}

/**
 * Check whether the patient has at least one Aftercare session (matches web kebab menu check).
 */
export async function hasPatientAftercareSessions(
  patientId: string,
): Promise<boolean> {
  try {
    const res = await apiClient.get(
      `/all/sessions/${patientId}?page=1&limit=1&sessionType=Aftercare`,
    );
    return Array.isArray(res.data?.sessions) && res.data.sessions.length > 0;
  } catch {
    return false;
  }
}

/**
 * Fetch recovery score trend series for a patient (matches web GET /patient/score/:patientId).
 */
export async function getPatientRecoveryTrend(
  patientId: string,
): Promise<RecoveryTrendData | null> {
  const res = await apiClient.get(`/patient/score/${patientId}`);
  return res.data ?? null;
}

/**
 * Record a completed manual/counselor session (matches web POST /create/session).
 */
export async function createManualSession(payload: {
  contactId: string;
  session_number: number;
  session_type: 'Individual' | 'Family';
  issue_dealt_with: string;
  counselor_impression: string;
  location_id?: string;
  location_name?: string;
  location_address?: string;
  session_date: string;
  session_time: string;
  clinical_observations: ClinicalObservationsData | null;
  rehab_indicators: RehabIndicatorsData | null;
}): Promise<any> {
  const res = await apiClient.post('/create/session', payload);
  return res.data;
}

/**
 * Edit standard session notes (matches web PUT /edit/session/:id).
 */
export async function editManualSession(
  sessionId: string,
  payload: Record<string, any>,
): Promise<any> {
  const res = await apiClient.put(`/edit/session/${sessionId}`, payload);
  return res.data;
}

/**
 * Edit an Aftercare or Follow-up session (matches web PATCH /edit/aftercare/:id).
 */
export async function editAftercareSession(
  sessionId: string,
  payload: Record<string, any>,
): Promise<any> {
  const res = await apiClient.patch(`/edit/aftercare/${sessionId}`, payload);
  return res.data;
}

/**
 * Delete a session with mandatory reason and optional force flag on HTTP 409 REQUIRES_FORCE
 * (matches web DELETE /session/delete/:id).
 */
export async function deleteSessionById(
  sessionId: string,
  reason: string,
  force: boolean = false,
): Promise<any> {
  const res = await apiClient.delete(`/session/delete/${sessionId}`, {
    data: {reason, force},
  });
  return res.data;
}

/**
 * Schedule recurring/cohort aftercare sessions (matches web POST /create/aftercareSessions/:patientId).
 */
export async function createAftercareSessions(
  patientId: string,
  payload: {
    physician_id: string;
    physician_name: string;
    counsellor_id: string;
    counsellor_name: string;
    reference_date: string;
    aftercare_config: {
      session_start_time: string;
      session_end_time: string;
    };
  },
): Promise<any> {
  const res = await apiClient.post(
    `/create/aftercareSessions/${patientId}`,
    payload,
  );
  return res.data;
}

/**
 * Update session status to No Show or Cancelled with reason (matches web PATCH /mark/status/:id).
 */
export async function updateSessionStatusWithReason(
  sessionId: string,
  status: 'No Show' | 'Cancelled' | string,
  reason: string,
): Promise<any> {
  const res = await apiClient.patch(`/mark/status/${sessionId}`, {
    status,
    reason,
  });
  return res.data;
}

/**
 * Complete a scheduled regular session with multipart form-data (matches web POST /mark/completed/:id).
 */
export async function markAppointmentCompleted(
  appointmentId: string,
  formData: FormData,
): Promise<any> {
  const res = await apiClient.post(
    `/mark/completed/${appointmentId}`,
    formData,
    {
      headers: {'Content-Type': 'multipart/form-data'},
    },
  );
  return res.data;
}

/**
 * Complete Physician medical phase of Aftercare/Follow-up (matches web POST /aftercare/medicalpart/:id).
 */
export async function submitAftercareMedicalPhase(
  appointmentId: string,
  payload: Record<string, any>,
): Promise<any> {
  const res = await apiClient.post(
    `/aftercare/medicalpart/${appointmentId}`,
    payload,
  );
  return res.data;
}

/**
 * Complete Counselor phase of Aftercare/Follow-up (matches web POST /aftercare/councellarpart/:id).
 */
export async function submitAftercareCounselorPhase(
  appointmentId: string,
  payload: Record<string, any>,
): Promise<any> {
  const res = await apiClient.post(
    `/aftercare/councellarpart/${appointmentId}`,
    payload,
  );
  return res.data;
}

/**
 * Fetch aftercare follow-up report data for printing (matches web GET /session/report/:patientId).
 */
export async function getAftercareReportData(patientId: string): Promise<any> {
  const res = await apiClient.get(`/session/report/${patientId}`);
  return res.data;
}

/**
 * Fetch follow-up summary data for printing (matches web GET /followup/prescription/:sessionId).
 */
export async function getFollowupPrintData(sessionId: string): Promise<any> {
  const res = await apiClient.get(`/followup/prescription/${sessionId}`);
  return res.data;
}

/**
 * Fetch AI clinical autocomplete & rewrite suggestions (matches web POST /auto/complete).
 */
export async function getAutoCompleteSuggestions(
  text: string,
  context?: string,
): Promise<{suggestions: string[]; rewrite: string}> {
  const res = await apiClient.post('/auto/complete', {text, context});
  return {
    suggestions: Array.isArray(res.data?.suggestions)
      ? res.data.suggestions
      : [],
    rewrite: typeof res.data?.rewrite === 'string' ? res.data.rewrite : '',
  };
}

