import type {Department} from '@/features/patients/api/patientRepository';
import type {
  DoctorActiveHours,
  DoctorListItem,
  DoctorWorkingHours,
} from '../api/doctorsRepository';

export interface DoctorCountryOption {
  name: string;
  code: string;
  callingCode: string;
}

export const DOCTOR_COUNTRY_OPTIONS: DoctorCountryOption[] = [
  {name: 'India', code: 'IN', callingCode: '91'},
  {name: 'United States', code: 'US', callingCode: '1'},
  {name: 'United Kingdom', code: 'GB', callingCode: '44'},
  {name: 'Australia', code: 'AU', callingCode: '61'},
];

export const DAYS_OF_WEEK: Array<keyof DoctorWorkingHours> = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export function createDefaultWorkingHours(): DoctorWorkingHours {
  return {
    monday: {enabled: false, slots: []},
    tuesday: {enabled: false, slots: []},
    wednesday: {enabled: false, slots: []},
    thursday: {enabled: false, slots: []},
    friday: {enabled: false, slots: []},
    saturday: {enabled: false, slots: []},
    sunday: {enabled: false, slots: []},
  };
}

/** Sort Admins first, then alphabetically by first name (mirrors Web `AllDoctors.tsx`). */
export function sortDoctorsAdminFirst(
  doctors: DoctorListItem[],
): DoctorListItem[] {
  return [...doctors].sort((a, b) => {
    if (Boolean(a.is_admin) === Boolean(b.is_admin)) {
      return (a.doctor_first_name || '').localeCompare(
        b.doctor_first_name || '',
      );
    }
    return a.is_admin ? -1 : 1;
  });
}

/** Resolve doctor's full display name cleanly. */
export function getDoctorFullName(
  doctor: Partial<DoctorListItem> | null | undefined,
): string {
  if (!doctor) return 'Doctor';
  const joined = [doctor.doctor_first_name, doctor.doctor_last_name]
    .filter(Boolean)
    .join(' ')
    .trim();
  return joined || 'Doctor';
}

/** Compute 1-2 uppercase initials for doctor avatar fallback. */
export function getDoctorInitials(
  first?: string,
  last?: string,
): string {
  const f = (first || '').trim().charAt(0).toUpperCase();
  const l = (last || '').trim().charAt(0).toUpperCase();
  return `${f}${l}` || 'DR';
}

/** Resolve department name matching Web `AllDoctors.tsx` & `EachDoctors.tsx`. */
export function resolveDoctorDepartmentName(
  doctor: Partial<DoctorListItem> | null | undefined,
  departments: Department[],
): string {
  if (!doctor) return 'Not Specified';
  if (doctor.department_name?.trim()) {
    return doctor.department_name.trim();
  }
  if (
    doctor.department &&
    typeof doctor.department === 'object' &&
    doctor.department.department_name
  ) {
    return doctor.department.department_name;
  }
  const idToSearch =
    doctor.department_id ||
    (typeof doctor.department === 'string' ? doctor.department : undefined);
  if (idToSearch) {
    const found = departments.find(d => d._id === idToSearch);
    if (found?.department_name) {
      return found.department_name;
    }
  }
  return 'Not Specified';
}

/** Format stored phone string for consistent display (`+CC NUMBER`). */
export function formatDoctorPhoneDisplay(phone?: string): string {
  if (!phone) return '-';
  const cleaned = phone.replace(/\D/g, '');
  if (!cleaned) return '-';
  if (phone.startsWith('+') && cleaned.length > 2) {
    return `+${cleaned.slice(0, 2)} ${cleaned.slice(2)}`;
  }
  return `+91 ${cleaned}`;
}

/** Split full phone (`+919876543210` or `+91 9876543210`) into countryCode + digits. */
export function parseDoctorPhoneParts(phone?: string): {
  countryCode: string;
  phoneDigits: string;
} {
  if (!phone) {
    return {countryCode: '+91', phoneDigits: ''};
  }
  const trimmed = phone.trim();
  if (trimmed.includes(' ')) {
    const parts = trimmed.split(/\s+/);
    const code = parts[0].startsWith('+') ? parts[0] : `+${parts[0]}`;
    const digits = parts.slice(1).join('').replace(/\D/g, '').slice(0, 10);
    return {countryCode: code, phoneDigits: digits};
  }
  const match = trimmed.match(/^(\+\d{1,4})(\d{10})$/);
  if (match) {
    return {countryCode: match[1], phoneDigits: match[2]};
  }
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+') && digitsOnly.length > 10) {
    const ccLen = digitsOnly.length - 10;
    return {
      countryCode: `+${digitsOnly.slice(0, ccLen)}`,
      phoneDigits: digitsOnly.slice(ccLen),
    };
  }
  return {
    countryCode: '+91',
    phoneDigits: digitsOnly.slice(-10),
  };
}

export interface RegisterDoctorErrors {
  doctor_first_name?: string;
  doctor_last_name?: string;
  doctor_email?: string;
  doctor_phone?: string;
  qualification?: string;
  doctor_password?: string;
  department_id?: string;
}

/** Validate Doctor Registration form matching Web `DoctorRegister.tsx`. */
export function validateDoctorRegisterForm(input: {
  doctor_first_name: string;
  doctor_last_name: string;
  doctor_email: string;
  doctor_phone: string;
  qualification: string;
  doctor_password: string;
  department_id: string;
}): RegisterDoctorErrors {
  const errors: RegisterDoctorErrors = {};
  if (!input.doctor_first_name.trim()) {
    errors.doctor_first_name = 'First name is required.';
  }
  if (!input.doctor_last_name.trim()) {
    errors.doctor_last_name = 'Last name is required.';
  }
  const email = input.doctor_email.trim();
  if (!email) {
    errors.doctor_email = 'Email is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.doctor_email = 'Please enter a valid email address.';
  }
  const phone = input.doctor_phone.trim();
  if (!phone) {
    errors.doctor_phone = 'Phone number is required.';
  } else if (!/^\d{10}$/.test(phone)) {
    errors.doctor_phone = 'Please enter a valid 10-digit phone number.';
  }
  if (!input.qualification.trim()) {
    errors.qualification = 'Qualification is required.';
  }
  if (!input.doctor_password.trim()) {
    errors.doctor_password = 'Password is required.';
  } else if (input.doctor_password.length < 6) {
    errors.doctor_password = 'Password must be at least 6 characters.';
  }
  if (!input.department_id) {
    errors.department_id = 'Department selection is required.';
  }
  return errors;
}

/** Validate country-specific full phone matching Web `EditDoctor.tsx`. */
export function validateDoctorPhoneForCountry(
  countryCode: string,
  digits: string,
): string | null {
  const fullPhone = `${countryCode}${digits}`;
  if (fullPhone.startsWith('+1')) {
    return /^\+1[2-9]\d{9}$/.test(fullPhone)
      ? null
      : 'US numbers must start with 2-9 and be 10 digits total.';
  }
  if (fullPhone.startsWith('+44')) {
    return /^\+44[1-5]\d{9}$/.test(fullPhone)
      ? null
      : 'UK numbers must be 12 digits total.';
  }
  return /^\+\d{1,4}\d{6,}$/.test(fullPhone)
    ? null
    : 'Please enter a valid phone number.';
}

export interface EditDoctorValidationErrors {
  doctor_first_name?: string;
  doctor_last_name?: string;
  qualification?: string;
  doctor_email?: string;
  doctor_phone?: string;
  department_id?: string;
  active_hours?: string;
}

/** Validate Edit Doctor Profile form matching Web `EditDoctor.tsx`. */
export function validateEditDoctorForm(input: {
  doctor_first_name: string;
  doctor_last_name: string;
  qualification: string;
  doctor_email: string;
  countryCode: string;
  phoneDigits: string;
  department_id?: string;
  active_hours?: DoctorActiveHours;
}): EditDoctorValidationErrors {
  const errors: EditDoctorValidationErrors = {};

  if (!input.doctor_first_name.trim()) {
    errors.doctor_first_name = 'First name is required.';
  }
  if (!input.doctor_last_name.trim()) {
    errors.doctor_last_name = 'Last name is required.';
  }
  if (!input.qualification.trim()) {
    errors.qualification = 'Qualification is required.';
  }
  const email = input.doctor_email.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.doctor_email = 'Please enter a valid email address.';
  }
  const phoneErr = validateDoctorPhoneForCountry(
    input.countryCode,
    input.phoneDigits,
  );
  if (phoneErr) {
    errors.doctor_phone = phoneErr;
  }
  if (!input.department_id?.trim()) {
    errors.department_id = 'Please select a department.';
  }

  if (input.active_hours?.type === 'fixed') {
    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    const start = input.active_hours.start || '';
    const end = input.active_hours.end || '';
    if (!timeRegex.test(start) || !timeRegex.test(end)) {
      errors.active_hours = 'Times must be in HH:MM 24-hour format.';
    } else if (start >= end) {
      errors.active_hours = 'Start time must be earlier than end time.';
    }
  }

  return errors;
}

