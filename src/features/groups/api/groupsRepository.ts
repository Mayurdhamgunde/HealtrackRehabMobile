import apiClient from '@/services/api/apiClient';

export interface SessionActivePatient {
  _id: string;
  patient_first_name: string;
  patient_last_name?: string;
  patient_name?: string;
  patient_email?: string;
  patient_phone?: string;
  patient_id?: string;
  UHID?: string;
  patient_image?: string | null;
}

export interface GroupSessionPatientItem {
  contactId: string;
}

export interface CreateGroupSessionPayload {
  patients: GroupSessionPatientItem[];
  session_number: number;
  session_type: 'Group';
  issue_dealt_with: string;
  counselor_impression: string;
  location_id?: string;
  location_name?: string;
  location_address?: string;
}

export interface AbsentPatientRecord {
  patient_id?: string;
  contactId?: string;
  patient_name?: string;
  reason?: string;
}

export interface LectureSessionItem {
  _id: string;
  lecture_number: number;
  topic_name: string;
  description?: string;
  counselor_id?: string | null;
  counselor_name?: string;
  is_external?: boolean;
  counselor_notes?: string;
  total_patients: number;
  absent_patients?: AbsentPatientRecord[];
  attendance_count?: number;
  present_patient_ids?: string[];
  lecture_date?: string;
  lecture_start_time?: string;
  lecture_end_time?: string | null;
  status?: string;
  createdAt?: string;
  created_at?: string;
  date?: string;
}

export interface CreateLectureSessionPayload {
  lecture_number: number;
  topic_name: string;
  total_patients: number;
  absent_patients: Array<{
    contactId: string;
    reason: string;
  }>;
  description: string;
  counselor_notes: string;
  is_external: boolean;
  counselor_id: string | null;
  counselor_name: string;
}

export interface UpdateLectureSessionPayload {
  topic_name: string;
  total_patients: number;
  absent_patients: Array<{
    contactId: string;
    reason: string;
  }>;
  description: string;
  counselor_notes: string;
}

/**
 * Record a new Group Therapy Session
 */
export async function createGroupSession(
  payload: CreateGroupSessionPayload,
): Promise<any> {
  const res = await apiClient.post('/create/group/Session', payload);
  return res.data;
}

/**
 * Fetch paginated lecture sessions with optional search query
 */
export async function getLectureSessions(
  query: string = '',
  page: number = 1,
  limit: number = 10,
  signal?: AbortSignal,
): Promise<{
  lectures: LectureSessionItem[];
  total: number;
  page: number;
  pages: number;
}> {
  try {
    const res = await apiClient.get('/lecture/sessions', {
      params: {q: query, page, limit},
      signal,
    });
    return {
      lectures: Array.isArray(res.data?.lectures) ? res.data.lectures : [],
      total: Number(res.data?.total || 0),
      page: Number(res.data?.page || page),
      pages: Math.max(1, Number(res.data?.pages || 1)),
    };
  } catch (err: any) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }
    console.warn('Error fetching lecture sessions:', err);
    return {lectures: [], total: 0, page, pages: 1};
  }
}

/**
 * Fetch a single lecture session by ID
 */
export async function getLectureSessionById(
  id: string,
): Promise<LectureSessionItem | null> {
  try {
    const res = await apiClient.get(`/lecture/session/${id}`);
    return res.data?.lecture || res.data || null;
  } catch (err) {
    console.warn(`Error fetching lecture session ${id}:`, err);
    return null;
  }
}

/**
 * Record a new Lecture Session with attendance
 */
export async function createLectureSession(
  payload: CreateLectureSessionPayload,
): Promise<any> {
  const res = await apiClient.post('/create/lecture/session', payload);
  return res.data;
}

/**
 * Update an existing Lecture Session (matches Web EditLectureSession PUT /lecture/session/:id)
 */
export async function updateLectureSession(
  id: string,
  payload: UpdateLectureSessionPayload,
): Promise<any> {
  const res = await apiClient.put(`/lecture/session/${id}`, payload);
  return res.data;
}

/**
 * Delete a lecture session
 */
export async function deleteLectureSession(id: string): Promise<any> {
  const res = await apiClient.delete(`/delete/lecture/session/${id}`);
  return res.data;
}

/**
 * Fetch all active clinic patients for group/lecture attendance
 * (matches Web `sessionPatient.ts` -> `GET /session-patients/active`).
 */
export async function getActivePatientsForGroups(
  signal?: AbortSignal,
): Promise<SessionActivePatient[]> {
  try {
    const res = await apiClient.get('/session-patients/active', {signal});
    const list = res.data?.patients || res.data?.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err: any) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }
    console.warn('Error fetching active patients for groups:', err);
    return [];
  }
}

/**
 * Server-side search among active clinic patients
 * (matches Web `sessionPatient.ts` -> `GET /session-patients/search`).
 */
export async function searchActivePatientsForGroups(
  query: string,
  signal?: AbortSignal,
): Promise<SessionActivePatient[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return getActivePatientsForGroups(signal);
  }
  try {
    const res = await apiClient.get(
      `/session-patients/search?query=${encodeURIComponent(trimmed)}`,
      {signal},
    );
    const list = res.data?.patients || [];
    return Array.isArray(list) ? list : [];
  } catch (err: any) {
    if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
      throw err;
    }
    if (err?.response?.status === 404) {
      return [];
    }
    console.warn('Error searching active patients for groups:', err);
    return [];
  }
}

