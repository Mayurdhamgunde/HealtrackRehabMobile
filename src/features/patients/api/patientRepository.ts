import ReactNativeBlobUtil from 'react-native-blob-util';
import apiClient from '@/services/api/apiClient';

export const DOCUMENT_TYPES = [
  'Medical Report',
  'Test Results',
  'Prescription',
  'Insurance',
  'Identity',
  'Other',
] as const;

export type DocumentCategoryType = (typeof DOCUMENT_TYPES)[number];

export interface PatientDocument {
  _id: string;
  document_name: string;
  document_url: string;
  document_upload_date?: string;
  document_type?: DocumentCategoryType | string;
  uploaded_by?: string;
  file_size?: number;
  file_extension?: string;
}

export interface ConsentHistoryEntry {
  _id?: string;
  document_url: string;
  uploaded_at: string;
  uploaded_by_id?: string;
  uploaded_by_name?: string;
  notes?: string;
}

export interface UploadDocumentUrlResponse {
  uploadUrl: string;
  blobUrl: string;
  blobName: string;
}

export interface DirectDocumentUploadPayload {
  patientId: string;
  localFilePath: string;
  fileName: string;
  mimeType: string;
  fileSize?: number | null;
  documentName: string;
  documentType: string;
  onProgress?: (percent: number) => void;
}

export interface CareTeamMember {
  department_id?: string;
  department_name?: string;
  doctor_id?: string;
  doctor_name?: string;
  role?: 'Head Counselor' | 'Specialist' | string;
  doctor_photo?: string | null;
}

export interface RelapseRiskAssessment {
  risk_level: 'Low' | 'Moderate' | 'High' | 'Critical' | 'Insufficient Data';
  risk_score: number | null;
  confidence: 'Low' | 'Medium' | 'High' | null;
  contributing_factors: string[];
  protective_factors: string[];
  recommended_actions: string[];
  rationale: string;
  assessed_at?: string | null;
}

export interface Department {
  _id: string;
  department_name: string;
  department_code?: string;
  is_admin_department?: boolean;
  privileges?: {
    can_access_all_assessments?: boolean;
    [key: string]: boolean | undefined;
  };
}

export interface DepartmentMember {
  _id: string;
  doctor_first_name: string;
  doctor_last_name: string;
  doctor_email?: string;
  doctor_phone?: string;
  doctors_photo?: string;
  specialization?: string;
  roles?: string[];
}

export interface OrgLocation {
  _id: string;
  name: string;
  locationId?: string;
  addressLink?: string;
}

export interface PatientJourneyStage {
  _id?: string;
  stage: string;
  performed_by_id?: string;
  performed_by_name?: string;
  performed_at?: string;
  status?: string;
  notes?: string;
  performed_by_photo?: string | null;
}

export interface Patient {
  _id: string;
  patient_id?: string;
  patient_first_name: string;
  patient_middle_name?: string;
  patient_last_name: string;
  patient_email?: string;
  patient_phone: string;
  patient_age?: number | string;
  patient_gender?: string;
  patient_marital_status?: string;
  patient_blood_group?: string;
  patient_bloodGroup?: string;
  blood_group?: string;
  patient_address1?: string;
  patient_address2?: string;
  patient_image?: string;
  guardian_name?: string;
  guardian_relation?: string;
  guardian_phone?: string;
  guardian_name_2?: string;
  guardian_relation_2?: string;
  guardian_phone_2?: string;
  referral_source?: string;
  referral_details?: string;
  patient_registration_date?: string;
  location_name?: string;
  location_id?: string;
  is_active?: boolean;
  is_archived?: boolean;
  discharge_date?: string;
  discharge_reason?: string;
  archived_at?: string;
  archived_date?: string;
  archived_reason?: string;
  archived_by?: string;
  follow_Up_Date?: string;
  is_gov_scheme?: boolean;
  gov_scheme_id?: string;
  transportation_support?: boolean;
  UHID?: string;
  identity_card?: {
    type?: string;
    number?: string;
  };
  date_of_birth?: string;
  education?: string;
  occupation?: string;
  caste?: string;
  annual_income?: string;
  treatment_days?: number;
  prior_treatment?: string;
  gender?: string;
  marital_status?: string;
  witness_name?: string;
  witness_relationship?: string;
  witness_photo_url?: string;
  emergency_contact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zip?: string;
    country?: string;
  };
  status?: string;
  care_team?: CareTeamMember[];
  therapy_plan_id?: string;
  /** Therapy plans list (from web patientData). */
  therapy_plans?: Array<Record<string, unknown>>;
  /** Relapse risk assessment result (from web patientData). */
  relapse_risk_assessment?: RelapseRiskAssessment | null;
  /** Patient journey stages (from web patientData). */
  patient_journey?: PatientJourneyStage[];
  /** Uploaded patient documents (from web patientData). */
  documents?: PatientDocument[];
  /** Signed consent form history (from web patientData). */
  consent_history?: ConsentHistoryEntry[];
  /** Consent form records (from web patientData). */
  consent_forms?: Array<Record<string, unknown>>;
  /** ID of the linked prior admission record if marked as relapsed. */
  previous_patient_id?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface RelapseCandidate {
  _id: string;
  patient_first_name?: string;
  patient_last_name?: string;
  patient_phone?: string;
  guardian_phone?: string;
  guardian_phone_2?: string;
  patient_alternate_number?: string;
  identity_card?: {type?: string; number?: string};
  patient_registration_date?: string;
  status?: string;
  UHID?: string;
  patient_image?: string;
  matched_on?: string[];
}

export interface PatientListResponse {
  patients: Patient[];
  totalCount: number;
  totalPages?: number;
  currentPage?: number;
}

export interface RegisterPatientPayload {
  patient_first_name: string;
  patient_last_name: string;
  patient_email?: string;
  patient_phone: string;
  referral_source: string;
  referral_details?: string;
  location_name?: string;
  location_id?: string;
  patient_registration_date?: string;
  is_gov_scheme?: boolean;
  transportation_support?: boolean;
  patient_image?: {
    uri: string;
    type?: string;
    name?: string;
  } | null;
}

/**
 * Fetch organization facility locations
 */
export async function getOrgLocations(): Promise<OrgLocation[]> {
  try {
    const res = await apiClient.get('/get/orgLocations');
    if (res.data && Array.isArray(res.data.locations)) {
      return res.data.locations;
    }
    return [];
  } catch {
    return [];
  }
}

/**
 * Register a new patient
 */
export async function registerPatient(payload: RegisterPatientPayload): Promise<{
  success: boolean;
  patient?: Patient;
  message?: string;
}> {
  try {
    let res;
    if (payload.patient_image && payload.patient_image.uri) {
      const formData = new FormData();
      formData.append('patient_first_name', payload.patient_first_name);
      formData.append('patient_last_name', payload.patient_last_name);
      if (payload.patient_email) {
        formData.append('patient_email', payload.patient_email);
      }
      formData.append('patient_phone', payload.patient_phone);
      formData.append('referral_source', payload.referral_source);
      if (payload.referral_details) {
        formData.append('referral_details', payload.referral_details);
      }
      if (payload.location_name) {
        formData.append('location_name', payload.location_name);
      }
      if (payload.location_id) {
        formData.append('location_id', payload.location_id);
      }
      if (payload.patient_registration_date) {
        formData.append('patient_registration_date', payload.patient_registration_date);
      }
      formData.append('is_gov_scheme', String(Boolean(payload.is_gov_scheme)));
      formData.append(
        'transportation_support',
        String(Boolean(payload.transportation_support)),
      );
      formData.append('patient_image', {
        uri: payload.patient_image.uri,
        type: payload.patient_image.type || 'image/jpeg',
        name: payload.patient_image.name || `patient_${Date.now()}.jpg`,
      } as any);

      res = await apiClient.post('/patient/registration', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
    } else {
      res = await apiClient.post('/patient/registration', {
        patient_first_name: payload.patient_first_name,
        patient_last_name: payload.patient_last_name,
        patient_email: payload.patient_email,
        patient_phone: payload.patient_phone,
        referral_source: payload.referral_source,
        referral_details: payload.referral_details,
        location_name: payload.location_name,
        location_id: payload.location_id,
        patient_registration_date: payload.patient_registration_date,
        is_gov_scheme: Boolean(payload.is_gov_scheme),
        transportation_support: Boolean(payload.transportation_support),
      });
    }

    return {
      success: true,
      patient: res.data?.patient,
      message: res.data?.msg || 'Patient registered successfully',
    };
  } catch (error: any) {
    let errorMessage = 'Registration failed. Please try again.';
    if (error.response?.data) {
      const errData = error.response.data;
      const errStr =
        (typeof errData === 'string'
          ? errData
          : errData.error || errData.msg || errData.message || '') + '';
      if (errStr.includes('patient_phone')) {
        errorMessage = 'Invalid phone number. Please ensure the number is valid for the selected country.';
      } else if (errStr.toLowerCase().includes('duplicate')) {
        errorMessage = 'A patient with this email or phone number already exists.';
      } else if (errData.error || errData.msg || errData.message) {
        errorMessage = errData.error || errData.msg || errData.message;
      }
    } else if (error.request) {
      errorMessage = 'No response received from server. Please check your network connection.';
    } else if (error.message) {
      errorMessage = error.message;
    }
    return {
      success: false,
      message: errorMessage,
    };
  }
}

/**
 * Fetch patients assigned to the logged-in doctor
 */
export async function getMyPatients(params?: {
  page?: number;
  pageNum?: number;
  limit?: number;
  limitNum?: number;
  status?: string;
  sortBy?: string;
  sortOrder?: string;
  filterByTime?: string;
}): Promise<PatientListResponse> {
  const page = params?.page ?? params?.pageNum ?? 1;
  const limit = params?.limit ?? params?.limitNum ?? 20;
  const res = await apiClient.get('/patient/getAllMy', {
    params: {
      page,
      limit,
      pageNum: page,
      limitNum: limit,
      status: params?.status || 'active',
      sortBy: params?.sortBy || 'patient_registration_date',
      sortOrder: params?.sortOrder || 'desc',
      filterByTime: params?.filterByTime || 'all',
      includeCount: 'true',
    },
  });

  if (Array.isArray(res.data)) {
    return { patients: res.data, totalCount: res.data.length, currentPage: page, totalPages: 1 };
  }

  return {
    patients: res.data?.patients || [],
    totalCount: res.data?.totalCount ?? res.data?.patients?.length ?? 0,
    totalPages: res.data?.totalPages,
    currentPage: res.data?.currentPage ?? page,
  };
}

/**
 * Fetch all clinic active patients
 */
export async function getAllPatients(params?: {
  page?: number;
  pageNum?: number;
  limit?: number;
  limitNum?: number;
  status?: string;
  sortBy?: string;
  sortOrder?: string;
  filterByTime?: string;
}): Promise<PatientListResponse> {
  const page = params?.page ?? params?.pageNum ?? 1;
  const limit = params?.limit ?? params?.limitNum ?? 20;
  const res = await apiClient.get('/patient/getAll', {
    params: {
      page,
      limit,
      pageNum: page,
      limitNum: limit,
      status: params?.status || 'active',
      sortBy: params?.sortBy || 'patient_registration_date',
      sortOrder: params?.sortOrder || 'desc',
      filterByTime: params?.filterByTime || 'all',
      includeCount: 'true',
    },
  });

  if (Array.isArray(res.data)) {
    return { patients: res.data, totalCount: res.data.length, currentPage: page, totalPages: 1 };
  }

  return {
    patients: res.data?.patients || [],
    totalCount: res.data?.totalCount ?? res.data?.patients?.length ?? 0,
    totalPages: res.data?.totalPages,
    currentPage: res.data?.currentPage ?? page,
  };
}

/**
 * Fetch archived/discharged patients
 */
export async function getArchivedPatients(): Promise<Patient[]> {
  const res = await apiClient.get('/patient/archived');
  if (res.data?.patients && Array.isArray(res.data.patients)) {
    return res.data.patients;
  }
  if (res.data?.archivedPatients && Array.isArray(res.data.archivedPatients)) {
    return res.data.archivedPatients;
  }
  if (Array.isArray(res.data)) {
    return res.data;
  }
  return [];
}

/**
 * Fetch active/filtered patient records for Excel export (matches Web /patients/export)
 */
export async function exportActivePatients(params?: {
  sortBy?: string;
  sortOrder?: string;
  filterByTime?: string;
  status?: string;
}): Promise<Patient[]> {
  const res = await apiClient.get('/patients/export', {
    params: {
      sortBy: params?.sortBy || 'patient_registration_date',
      sortOrder: params?.sortOrder || 'desc',
      filterByTime: params?.filterByTime || 'all',
      status: params?.status || 'active',
    },
  });
  if (res.data?.patients && Array.isArray(res.data.patients)) {
    return res.data.patients;
  }
  if (Array.isArray(res.data)) {
    return res.data;
  }
  return [];
}

/**
 * Search all patients (returns [] on 404 to match web search behavior).
 */
export async function searchPatients(query: string): Promise<Patient[]> {
  if (!query.trim()) return [];
  try {
    const res = await apiClient.get(
      `/search/patient?query=${encodeURIComponent(query.trim())}`,
    );
    if (Array.isArray(res.data)) return res.data;
    if (res.data?.patients && Array.isArray(res.data.patients)) {
      return res.data.patients;
    }
    return [];
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
}

/**
 * Search doctor's assigned patients (returns [] on 404 to match web search behavior).
 */
export async function searchDoctorPatients(query: string): Promise<Patient[]> {
  if (!query.trim()) return [];
  try {
    const res = await apiClient.get(
      `/search/doctor-patient?query=${encodeURIComponent(query.trim())}`,
    );
    if (Array.isArray(res.data)) return res.data;
    if (res.data?.patients && Array.isArray(res.data.patients)) {
      return res.data.patients;
    }
    return [];
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
}

/**
 * Shared predicate for archived/discharged patients.
 * Backend sets `status: "Archived"` (legacy payloads may set `is_archived`).
 */
export function isPatientArchived(
  patient?: Pick<Patient, 'is_archived' | 'status'> | null,
): boolean {
  return Boolean(
    patient?.is_archived || patient?.status?.toLowerCase() === 'archived',
  );
}

/**
 * Fetch detailed patient record — handles both `patient` and `patientData` response keys.
 */
export async function getPatientById(patientId: string): Promise<Patient | null> {
  const res = await apiClient.get(`/patient/${patientId}`);
  // Web API returns either res.data.patientData or res.data.patient
  if (res.data?.patientData) {
    return res.data.patientData;
  }
  if (res.data?.patient) {
    return res.data.patient;
  }
  return res.data || null;
}

/**
 * Unarchive / readmit a discharged patient
 */
export async function unarchivePatient(patientId: string): Promise<boolean> {
  const res = await apiClient.post(`/patient/unarchive/${patientId}`);
  return res.status === 200;
}

export interface ArchivePatientPayload {
  archived_reason?: string;
  follow_Up_Date?: string | null;
}

/**
 * Archive / discharge a patient (matches web POST /patient/archive/:id).
 */
export async function archivePatient(
  patientId: string,
  payload?: ArchivePatientPayload | string,
): Promise<boolean> {
  const body: Record<string, any> =
    typeof payload === 'string'
      ? {archived_reason: payload}
      : {
          ...(payload?.archived_reason?.trim()
            ? {archived_reason: payload.archived_reason.trim()}
            : {}),
          ...(payload?.follow_Up_Date
            ? {follow_Up_Date: payload.follow_Up_Date}
            : {}),
        };
  const res = await apiClient.post(`/patient/archive/${patientId}`, body);
  return res.status === 200;
}

/**
 * Update patient demographics, photo, witness, and scheme details
 * (matches web POST /patient/update/:patientId).
 */
export async function updatePatientProfile(
  patientId: string,
  formData: FormData,
): Promise<Patient | null> {
  const res = await apiClient.post(`/patient/update/${patientId}`, formData, {
    headers: {'Content-Type': 'multipart/form-data'},
  });
  return res.data?.updatedPatient || res.data?.patient || null;
}

/**
 * Fetch whether the organization has government de-addiction scheme enabled
 * (matches web useGovSchemeEnabled via GET /getOrg).
 */
export async function getGovSchemeEnabled(): Promise<boolean> {
  try {
    const res = await apiClient.get('/getOrg');
    return res.data?.organization?.is_gov_deaddiction_center === true;
  } catch {
    return false;
  }
}

/**
 * Permanently delete a patient and all associated records.
 */
export async function deletePatient(patientId: string): Promise<boolean> {
  const res = await apiClient.delete(`/delete/patient/${patientId}`);
  return res.status === 200;
}

/**
 * Fetch all clinic departments (matches web GET /departments).
 */
export async function getDepartments(): Promise<Department[]> {
  const res = await apiClient.get('/departments');
  return Array.isArray(res.data?.departments) ? res.data.departments : [];
}

/**
 * Fetch doctor members belonging to a department (matches web GET /department/:id).
 */
export async function getDepartmentMembers(
  departmentId: string,
): Promise<DepartmentMember[]> {
  const res = await apiClient.get(`/department/${departmentId}`);
  return Array.isArray(res.data?.members) ? res.data.members : [];
}

/**
 * Assign or update a patient's multidisciplinary care team (matches web PUT /assigning/patient/:id).
 */
export async function assignCareTeam(
  patientId: string,
  careTeam: CareTeamMember[],
): Promise<Patient | null> {
  const res = await apiClient.put(`/assigning/patient/${patientId}`, {
    care_team: careTeam,
  });
  return res.data?.patient ?? null;
}

/**
 * Run (or re-run) the AI-weighted relapse risk prediction (matches web GET /patient/relapse/risk/:patientId).
 */
export async function getPatientRelapseRisk(
  patientId: string,
): Promise<RelapseRiskAssessment> {
  const res = await apiClient.get(`/patient/relapse/risk/${patientId}`);
  return res.data.data;
}

/**
 * Search for matching previous admission records (matches web GET /get/previous).
 */
export async function searchPreviousPatients(params: {
  patient_id?: string;
  patient_phone?: string;
  identity_card_number?: string;
}): Promise<RelapseCandidate[]> {
  const res = await apiClient.get('/get/previous', {params});
  return Array.isArray(res.data?.patients) ? res.data.patients : [];
}

/**
 * Link an earlier patient record as a previous admission for a relapsed patient
 * (matches web PATCH /link/previous/:patientId).
 */
export async function linkRelapsedPatient(
  patientId: string,
  previousPatientId: string,
): Promise<{success?: boolean; message?: string; patient?: Patient}> {
  const res = await apiClient.patch(`/link/previous/${patientId}`, {
    previous_patient_id: previousPatientId,
  });
  return res.data ?? {};
}

function normalizeUploadExtension(fileName: string, mimeType: string): string {
  const extMatch = fileName.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (extMatch && /^[a-z0-9]{1,5}$/.test(extMatch) && extMatch !== fileName.toLowerCase()) {
    return extMatch;
  }
  const mime = mimeType.toLowerCase();
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('png')) return 'png';
  if (mime.includes('gif')) return 'gif';
  return 'jpg';
}

async function resolveReadableLocalPath(rawPath: string): Promise<string> {
  const stripped = rawPath.startsWith('file://')
    ? rawPath.replace(/^file:\/\//, '')
    : rawPath;
  if (await ReactNativeBlobUtil.fs.exists(stripped)) {
    return stripped;
  }
  const decoded = decodeURIComponent(stripped);
  if (decoded !== stripped && (await ReactNativeBlobUtil.fs.exists(decoded))) {
    return decoded;
  }
  throw new Error('Selected file could not be accessed on device storage.');
}

/**
 * Direct-to-Azure upload for patient documents (matches web DocumentUploaderclient.ts):
 * 1. Request one-time SAS upload URL from Express (`POST /upload-document/url/:patientId`).
 * 2. Stream local file bytes straight to Azure Blob Storage with upload progress.
 * 3. Confirm metadata with Express (`POST /upload-document/confirm/:patientId`).
 */
export async function uploadPatientDocumentDirect({
  patientId,
  localFilePath,
  fileName,
  mimeType,
  fileSize,
  documentName,
  documentType,
  onProgress,
}: DirectDocumentUploadPayload): Promise<PatientDocument> {
  const fileExtension = normalizeUploadExtension(fileName, mimeType);
  const fsPath = await resolveReadableLocalPath(localFilePath);

  let resolvedSize = typeof fileSize === 'number' && fileSize > 0 ? fileSize : 0;
  if (!resolvedSize) {
    const stat = await ReactNativeBlobUtil.fs.stat(fsPath);
    resolvedSize = Number(stat.size) || 0;
  }

  const maxBytes = 50 * 1024 * 1024;
  if (resolvedSize > maxBytes) {
    throw new Error('File exceeds the 50MB limit.');
  }

  const urlRes = await apiClient.post<UploadDocumentUrlResponse>(
    `/upload-document/url/${patientId}`,
    {fileExtension},
  );
  const {uploadUrl, blobUrl, blobName} = urlRes.data;

  onProgress?.(0);

  const putTask = ReactNativeBlobUtil.fetch(
    'PUT',
    uploadUrl,
    {
      'x-ms-blob-type': 'BlockBlob',
      'Content-Type': mimeType || 'application/octet-stream',
    },
    ReactNativeBlobUtil.wrap(fsPath),
  ).uploadProgress({interval: 100}, (written, total) => {
    const denom = total > 0 ? total : resolvedSize;
    if (denom > 0 && onProgress) {
      const pct = Math.min(99, Math.max(0, Math.round((written / denom) * 100)));
      onProgress(pct);
    }
  });

  const putResponse = await putTask;
  const status = putResponse.info().status;
  if (status < 200 || status >= 300) {
    throw new Error(`Azure upload failed with status ${status}`);
  }

  onProgress?.(100);

  const confirmRes = await apiClient.post<{document: PatientDocument}>(
    `/upload-document/confirm/${patientId}`,
    {
      blobName,
      blobUrl,
      document_name: documentName.trim(),
      document_type: documentType || 'Other',
      file_size: resolvedSize,
      file_extension: fileExtension,
    },
  );

  return confirmRes.data.document;
}

/**
 * Permanently delete a patient document from DB and Azure Blob Storage
 * (matches web DELETE /patients/:patientId/documents/:documentId).
 */
export async function deletePatientDocument(
  patientId: string,
  documentId: string,
): Promise<boolean> {
  const res = await apiClient.delete(
    `/patients/${patientId}/documents/${documentId}`,
  );
  return res.status === 200;
}

/**
 * Fetch patient/organization/consent payload for printable high-risk & informed consent form
 * (matches web GET /print/consent/:patientId).
 */
export async function getConsentPrintData(patientId: string): Promise<any> {
  const res = await apiClient.get(`/print/consent/${patientId}`);
  return res.data;
}

/**
 * Upload a signed physical consent document or image scan
 * (matches web PUT /consent/signed-document/:patientId with field "signed_document").
 */
export async function uploadSignedConsentDocument(
  patientId: string,
  file: {
    localFilePath: string;
    mimeType: string;
    fileName: string;
  },
  notes?: string,
): Promise<{
  success?: boolean;
  message?: string;
  consent_history?: ConsentHistoryEntry[];
}> {
  const uploadUri = file.localFilePath.startsWith('file://')
    ? file.localFilePath
    : `file://${file.localFilePath}`;

  const formData = new FormData();
  formData.append('signed_document', {
    uri: uploadUri,
    type: file.mimeType || 'application/octet-stream',
    name: file.fileName || `consent_${Date.now()}.pdf`,
  } as any);

  if (notes?.trim()) {
    formData.append('notes', notes.trim());
  }

  const res = await apiClient.put(
    `/consent/signed-document/${patientId}`,
    formData,
    {
      headers: {'Content-Type': 'multipart/form-data'},
    },
  );
  return res.data ?? {};
}
