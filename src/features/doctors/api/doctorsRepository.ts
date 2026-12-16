import apiClient from '@/services/api/apiClient';

export interface DoctorTimeSlot {
  start: string;
  end: string;
}

export interface DoctorDaySchedule {
  enabled: boolean;
  slots: DoctorTimeSlot[];
}

export type DoctorWorkingHours = {
  monday: DoctorDaySchedule;
  tuesday: DoctorDaySchedule;
  wednesday: DoctorDaySchedule;
  thursday: DoctorDaySchedule;
  friday: DoctorDaySchedule;
  saturday: DoctorDaySchedule;
  sunday: DoctorDaySchedule;
};

export interface DoctorAssignedLocation {
  location_id: string;
  location_name: string;
  working_hours: DoctorWorkingHours;
  has_fixed_schedule: boolean;
  schedule_notes: string;
  assigned_at: string;
  is_active: boolean;
  _id?: string;
}

export interface DoctorActiveHours {
  type: '24h' | 'fixed';
  start: string;
  end: string;
  enabled: boolean;
}

export interface DoctorListItem {
  _id: string;
  doctor_first_name: string;
  doctor_last_name: string;
  doctor_phone: string;
  doctor_email: string;
  is_admin: boolean;
  organization_name: string;
  department_id?: string;
  department?: {_id?: string; department_name?: string} | string;
  department_name?: string;
  doctors_photo?: string;
}

export interface DoctorTodayAppointment {
  _id: string;
  patient_name: string;
  therepy_start_time: string;
  therepy_end_time?: string;
  therepy_type: string;
}

export interface DoctorWebProfile extends DoctorListItem {
  status: string;
  qualification: string;
  todayAppointments?: DoctorTodayAppointment[];
  todayAppointmentCount?: number;
  assigned_locations?: DoctorAssignedLocation[];
  active_hours?: DoctorActiveHours;
  totalPatientCount?: number;
  activePatientCount?: number;
}

export interface DoctorAssignedPatient {
  _id: string;
  full_name?: string;
  patient_first_name: string;
  patient_last_name: string;
  patient_email?: string;
  patient_phone?: string;
  patient_registration_date?: string;
  formattedRegistrationDate?: string;
  status?: string;
}

export interface DoctorPatientsPage {
  patients: DoctorAssignedPatient[];
  currentPage: number;
  totalPages: number;
  totalCount: number;
}

export interface RegisterDoctorPayload {
  doctor_first_name: string;
  doctor_last_name: string;
  doctor_email: string;
  doctor_phone: string;
  qualification: string;
  doctor_password: string;
  department_id: string;
  is_admin: boolean;
}

export interface UpdateDoctorPayload {
  doctor_first_name: string;
  doctor_last_name: string;
  qualification: string;
  organization_name: string;
  doctor_email: string;
  doctor_phone: string;
  department_id: string;
  is_admin: boolean;
  status: string;
  assigned_locations: DoctorAssignedLocation[];
  active_hours?: DoctorActiveHours;
}

/**
 * Fetch all organization doctors (`GET /getalldoctor`).
 */
export async function getAllDoctors(
  signal?: AbortSignal,
): Promise<DoctorListItem[]> {
  const res = await apiClient.get('/getalldoctor', {signal});
  const list = res.data?.doctors || [];
  return Array.isArray(list) ? list : [];
}

/**
 * Fetch doctor web detail view (`GET /web/doctor/:id`).
 */
export async function getDoctorWebProfile(
  doctorId: string,
  signal?: AbortSignal,
): Promise<DoctorWebProfile> {
  const res = await apiClient.get(`/web/doctor/${doctorId}`, {signal});
  return res.data;
}

/**
 * Fetch editable doctor record (`GET /doctor/:id`).
 */
export async function getDoctorForEdit(
  doctorId: string,
  signal?: AbortSignal,
): Promise<DoctorWebProfile> {
  const res = await apiClient.get(`/doctor/${doctorId}`, {signal});
  return res.data;
}

/**
 * Fetch paginated assigned patients for a specific doctor (`GET /patient/getAllMy`).
 */
export async function getDoctorAssignedPatients(
  doctorId: string,
  page: number = 1,
  limit: number = 12,
  signal?: AbortSignal,
): Promise<DoctorPatientsPage> {
  const res = await apiClient.get('/patient/getAllMy', {
    params: {doctorId, page, limit},
    signal,
  });
  return {
    patients: Array.isArray(res.data?.patients) ? res.data.patients : [],
    currentPage: Number(res.data?.currentPage || page),
    totalPages: Math.max(0, Number(res.data?.totalPages || 0)),
    totalCount: Math.max(0, Number(res.data?.totalCount || 0)),
  };
}

/**
 * Register a new doctor (`POST /doctor/create`).
 */
export async function registerDoctor(
  payload: RegisterDoctorPayload,
): Promise<any> {
  const res = await apiClient.post('/doctor/create', payload);
  return res.data;
}

/**
 * Update an existing doctor profile (`PUT /doctor/update/:id`).
 */
export async function updateDoctorProfile(
  doctorId: string,
  payload: UpdateDoctorPayload,
): Promise<any> {
  const res = await apiClient.put(`/doctor/update/${doctorId}`, payload);
  return res.data;
}

