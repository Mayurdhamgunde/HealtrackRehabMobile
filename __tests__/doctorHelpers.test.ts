import apiClient from '@/services/api/apiClient';
import {
  type DoctorListItem,
  getAllDoctors,
  getDoctorAssignedPatients,
  getDoctorForEdit,
  getDoctorWebProfile,
  registerDoctor,
  updateDoctorProfile,
} from '@/features/doctors/api/doctorsRepository';
import {
  formatDoctorPhoneDisplay,
  getDoctorFullName,
  getDoctorInitials,
  parseDoctorPhoneParts,
  resolveDoctorDepartmentName,
  sortDoctorsAdminFirst,
  validateDoctorRegisterForm,
  validateEditDoctorForm,
} from '@/features/doctors/utils/doctorHelpers';

jest.mock('@/services/api/apiClient', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
  },
}));

const mockedApi = apiClient as unknown as {
  get: jest.Mock;
  post: jest.Mock;
  put: jest.Mock;
};

describe('doctorHelpers & doctorsRepository All Doctors contract', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const sampleDoctors: DoctorListItem[] = [
    {
      _id: 'd2',
      doctor_first_name: 'Pooja',
      doctor_last_name: 'Kale',
      doctor_phone: '+919789787965',
      doctor_email: 'poojak@gmail.com',
      is_admin: false,
      organization_name: 'HealTrack Rehabilitation center',
      department_id: 'dept2',
    },
    {
      _id: 'd1',
      doctor_first_name: 'H',
      doctor_last_name: 'Mujawar',
      doctor_phone: '+919145168279',
      doctor_email: 'hadasda@gmail.com',
      is_admin: true,
      organization_name: 'HealTrack Rehabilitation center',
      department_id: 'dept1',
    },
  ];

  const departments = [
    {_id: 'dept1', department_name: 'Administrator'},
    {_id: 'dept2', department_name: 'Management'},
  ];

  it('sorts admins first then alphabetically, resolves department names, and formats phones', () => {
    const sorted = sortDoctorsAdminFirst(sampleDoctors);
    expect(sorted[0]._id).toBe('d1');
    expect(sorted[1]._id).toBe('d2');

    expect(getDoctorFullName(sorted[0])).toBe('H Mujawar');
    expect(getDoctorInitials('H', 'Mujawar')).toBe('HM');

    expect(resolveDoctorDepartmentName(sampleDoctors[0], departments)).toBe(
      'Management',
    );
    expect(resolveDoctorDepartmentName({_id: 'x'}, departments)).toBe(
      'Not Specified',
    );

    expect(formatDoctorPhoneDisplay('+919145168279')).toBe('+91 9145168279');
    expect(parseDoctorPhoneParts('+919145168279')).toEqual({
      countryCode: '+91',
      phoneDigits: '9145168279',
    });
    expect(parseDoctorPhoneParts('+1 4155551234')).toEqual({
      countryCode: '+1',
      phoneDigits: '4155551234',
    });
  });

  it('validates Doctor Registration form matching Web DoctorRegister rules', () => {
    expect(
      validateDoctorRegisterForm({
        doctor_first_name: '',
        doctor_last_name: '',
        doctor_email: 'bad',
        doctor_phone: '123',
        qualification: '',
        doctor_password: '123',
        department_id: '',
      }),
    ).toEqual({
      doctor_first_name: 'First name is required.',
      doctor_last_name: 'Last name is required.',
      doctor_email: 'Please enter a valid email address.',
      doctor_phone: 'Please enter a valid 10-digit phone number.',
      qualification: 'Qualification is required.',
      doctor_password: 'Password must be at least 6 characters.',
      department_id: 'Department selection is required.',
    });

    expect(
      validateDoctorRegisterForm({
        doctor_first_name: 'Nandini',
        doctor_last_name: 'R',
        doctor_email: 'nandini.r@gemburg.com',
        doctor_phone: '9876543210',
        qualification: 'MBBS',
        doctor_password: 'secret123',
        department_id: 'dept1',
      }),
    ).toEqual({});
  });

  it('validates Edit Doctor form including active_hours fixed window ordering', () => {
    expect(
      validateEditDoctorForm({
        doctor_first_name: 'H',
        doctor_last_name: 'Mujawar',
        qualification: 'Admin',
        doctor_email: 'hadasda@gmail.com',
        countryCode: '+1',
        phoneDigits: '1234567890',
        department_id: 'dept1',
        active_hours: {
          type: 'fixed',
          start: '18:00',
          end: '09:00',
          enabled: true,
        },
      }),
    ).toEqual({
      doctor_phone: 'US numbers must start with 2-9 and be 10 digits total.',
      active_hours: 'Start time must be earlier than end time.',
    });
  });

  it('calls All Doctors, Web Profile, Assigned Patients, Register, and Update APIs cleanly', async () => {
    mockedApi.get.mockResolvedValueOnce({data: {doctors: sampleDoctors}});
    const list = await getAllDoctors();
    expect(mockedApi.get).toHaveBeenCalledWith('/getalldoctor', {
      signal: undefined,
    });
    expect(list).toHaveLength(2);

    mockedApi.get.mockResolvedValueOnce({data: sampleDoctors[1]});
    await getDoctorWebProfile('d1');
    expect(mockedApi.get).toHaveBeenCalledWith('/web/doctor/d1', {
      signal: undefined,
    });

    mockedApi.get.mockResolvedValueOnce({data: sampleDoctors[1]});
    await getDoctorForEdit('d1');
    expect(mockedApi.get).toHaveBeenCalledWith('/doctor/d1', {
      signal: undefined,
    });

    mockedApi.get.mockResolvedValueOnce({
      data: {patients: [], currentPage: 1, totalPages: 0, totalCount: 0},
    });
    const patientsRes = await getDoctorAssignedPatients('d1', 1, 12);
    expect(mockedApi.get).toHaveBeenCalledWith('/patient/getAllMy', {
      params: {doctorId: 'd1', page: 1, limit: 12},
      signal: undefined,
    });
    expect(patientsRes.totalCount).toBe(0);

    mockedApi.post.mockResolvedValueOnce({data: {message: 'Created'}});
    await registerDoctor({
      doctor_first_name: 'Nandini',
      doctor_last_name: 'R',
      doctor_email: 'nandini@gemburg.com',
      doctor_phone: '+919876543210',
      qualification: 'MBBS',
      doctor_password: 'password123',
      department_id: 'dept1',
      is_admin: false,
    });
    expect(mockedApi.post).toHaveBeenCalledWith(
      '/doctor/create',
      expect.objectContaining({doctor_email: 'nandini@gemburg.com'}),
    );

    mockedApi.put.mockResolvedValueOnce({
      data: {msg: 'Doctor updated successfully'},
    });
    await updateDoctorProfile('d1', {
      doctor_first_name: 'H',
      doctor_last_name: 'Mujawar',
      qualification: 'MD',
      organization_name: 'HealTrack Rehabilitation center',
      doctor_email: 'hadasda@gmail.com',
      doctor_phone: '+919145168279',
      department_id: 'dept1',
      is_admin: true,
      status: 'active',
      assigned_locations: [],
    });
    expect(mockedApi.put).toHaveBeenCalledWith(
      '/doctor/update/d1',
      expect.objectContaining({status: 'active'}),
    );
  });
});

