/**
 * assessmentRepository
 *
 * Clinical assessment, Rehab Intake, and Form Builder template APIs,
 * matching the Web frontend and HealTrackApp backend endpoints.
 */
import apiClient from '@/services/api/apiClient';

export interface RehabIntakeData {
  admission_type?: string;
  accompanying_person?: string;
  primary_substance?: string;
  secondary_substances?: string;
  age_first_use?: string;
  frequency_30_days?: string;
  route_of_admin?: string;
  last_use_date?: string;
  last_use_time?: string;
  severe_withdrawal?: string;
  physical_medical_conditions?: string;
  prescription_medications?: string;
  mental_health_diagnosis?: string[];
  mental_health_other?: string;
  previous_rehab?: string;
  previous_rehab_count?: string;
  history_self_harm?: string;
  cage_cut_down?: string;
  cage_annoyed?: string;
  cage_guilty?: string;
  cage_eye_opener?: string;
  cage_family_problems?: string;
  employment_status?: string;
  live_with_whom?: string;
  readiness_scale?: string;
  primary_goal?: string;
  submitted_at?: string;
}

export interface FormQuestionOption {
  id?: string;
  value: string;
  label?: string;
  subOptions?: Array<{id?: string; value: string}>;
}

export interface FormBlankLine {
  id: string;
  text?: string;
  defaultValues?: string[];
}

export interface FormTableColumn {
  id: string;
  value?: string;
  label?: string;
  colType?: string;
}

export interface FormTableRow {
  id: string;
  srNo?: string;
  label?: string;
  labelEditable?: boolean;
  isSubRow?: boolean;
  cellType?: string;
  unit?: string;
  defaultValues?: Record<string, any>;
  referenceValues?: Record<string, string>;
  cellDescriptions?: string[];
}

export interface FormQuestion {
  id: string;
  type:
    | 'section_header'
    | 'text'
    | 'dropdown'
    | 'radio'
    | 'checkbox'
    | 'nested_mcq'
    | 'inline_blanks'
    | 'table'
    | string;
  title?: string;
  description?: string;
  defaultValue?: any;
  options?: FormQuestionOption[];
  blankLines?: FormBlankLine[];
  blankType?: 'text' | 'dropdown';
  columns?: FormTableColumn[];
  rows?: FormTableRow[];
  hasRowLabels?: boolean;
  showTotalScore?: boolean;
}

export interface AssessmentTemplate {
  _id: string;
  assessmentName: string;
  description?: string;
  status?: string;
  questions?: FormQuestion[];
  department_id?: string;
  sequence?: number | null;
  createdAt?: string;
}

export interface DoctorSummary {
  _id?: string;
  doctor_first_name?: string;
  doctor_last_name?: string;
  department_id?: string;
}

export interface CompletedAssessment {
  _id: string;
  patient_id: string;
  template_id: string;
  assessment_name: string;
  doctor_id?: DoctorSummary | null;
  responses?: any[];
  score?: number;
  status?: string;
  general_notes?: string;
  date_taken?: string;
  createdAt?: string;
}

export interface AssessmentResponseItem {
  question_id: string;
  question_title?: string;
  question?: string;
  type?: string;
  question_type?: string;
  answer: any;
  answer_raw?: any;
  columns?: any[];
  blanks?: any[];
  has_row_labels?: boolean;
  show_total_score?: boolean;
  score?: number;
  notes?: string;
}

export interface AssessmentDetail {
  _id: string;
  assessment_name: string;
  date_taken: string;
  status: string;
  general_notes?: string;
  responses: AssessmentResponseItem[];
  doctor_id?: DoctorSummary | null;
  patient_id?: {
    _id: string;
    patient_first_name?: string;
    patient_last_name?: string;
    UHID?: string;
    patient_image?: string;
  } | null;
}

export interface FormattedAssessmentAnswer {
  question_id: string;
  question_title: string;
  question_type: string;
  answer: any;
}

/**
 * Fetch logged-in doctor's profile including department_id (matches web GET /doctor).
 */
export async function getLoggedInDoctor(): Promise<DoctorSummary | null> {
  try {
    const res = await apiClient.get('/doctor');
    return res.data || null;
  } catch {
    return null;
  }
}

/**
 * Fetch existing Rehab Clinical Intake data.
 */
export async function getRehabIntake(
  patientId: string,
): Promise<RehabIntakeData | null> {
  try {
    const res = await apiClient.get(`/patient/${patientId}/rehab_intake`);
    return res.data?.rehab_assessment || null;
  } catch {
    return null;
  }
}

/**
 * Save or submit Rehab Clinical Intake data.
 */
export async function saveRehabIntake(
  patientId: string,
  data: RehabIntakeData,
): Promise<{success: boolean; message?: string}> {
  try {
    await apiClient.post(`/patient/${patientId}/rehab_intake`, data);
    return {success: true, message: 'Rehab intake saved successfully'};
  } catch (err: any) {
    const msg =
      err?.response?.data?.error ||
      err?.response?.data?.message ||
      err?.message ||
      'Failed to save rehab intake';
    return {success: false, message: msg};
  }
}

/**
 * Fetch all available assessment templates from Form Builder (GET /form-builder/templates).
 */
export async function getFormTemplates(): Promise<AssessmentTemplate[]> {
  try {
    const res = await apiClient.get('/form-builder/templates');
    if (Array.isArray(res.data)) return res.data;
    if (res.data?.templates && Array.isArray(res.data.templates)) {
      return res.data.templates;
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Fetch a specific assessment template with its questions (GET /form-builder/templates/:templateId).
 */
export async function getFormTemplateById(
  templateId: string,
): Promise<AssessmentTemplate | null> {
  try {
    const res = await apiClient.get(`/form-builder/templates/${templateId}`);
    return res.data?.template || res.data || null;
  } catch {
    return null;
  }
}

/**
 * Fetch all completed assessments for a patient (GET /assessments?patientId=...).
 */
export async function getPatientAssessments(
  patientId: string,
): Promise<CompletedAssessment[]> {
  try {
    const res = await apiClient.get(`/assessments?patientId=${patientId}`);
    if (Array.isArray(res.data)) return res.data;
    if (res.data?.assessments && Array.isArray(res.data.assessments)) {
      return res.data.assessments;
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Fetch full details & formatted responses for a single assessment (GET /assessment/:assessmentId).
 */
export async function getAssessmentById(
  assessmentId: string,
): Promise<AssessmentDetail | null> {
  const res = await apiClient.get(`/assessment/${assessmentId}`);
  return res.data?.assessment || null;
}

/**
 * Submit a newly completed clinical assessment (POST /create/assessment).
 */
export async function submitAssessment(payload: {
  patient_id: string;
  template_id: string;
  assessment_name: string;
  responses: FormattedAssessmentAnswer[];
  status?: string;
  general_notes?: string;
  date_taken?: string;
}): Promise<{
  success: boolean;
  assessment?: CompletedAssessment;
  message?: string;
}> {
  try {
    const res = await apiClient.post('/create/assessment', payload);
    return {
      success: true,
      assessment: res.data?.assessment,
      message: res.data?.message || res.data?.msg || 'Assessment saved successfully!',
    };
  } catch (err: any) {
    const msg =
      err?.response?.data?.msg ||
      err?.response?.data?.error ||
      err?.response?.data?.message ||
      err?.message ||
      'Failed to save assessment.';
    return {success: false, message: msg};
  }
}

/**
 * Fetch printable data for a single assessment (`GET /print/assessment/:assessmentId`).
 */
export async function getSingleAssessmentPrintData(
  assessmentId: string,
): Promise<any> {
  const res = await apiClient.get(`/print/assessment/${assessmentId}`);
  return res.data;
}

/**
 * Translate single-assessment print payload (`POST /print/translate`).
 * Fails soft to original payload if translation errors.
 */
export async function translatePrintData(
  data: any,
  targetLang: string,
): Promise<any> {
  if (!targetLang || targetLang === 'en') return data;
  try {
    const res = await apiClient.post('/print/translate', {data, targetLang});
    return res.data;
  } catch (err) {
    console.warn('Print translation failed, using English fallback:', err);
    return data;
  }
}
