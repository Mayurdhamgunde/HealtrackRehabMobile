import apiClient from '@/services/api/apiClient';
import {
  createGroupSession,
  getActivePatientsForGroups,
  searchActivePatientsForGroups,
  SessionActivePatient,
} from '@/features/groups/api/groupsRepository';
import {
  buildCreateGroupSessionPayload,
  filterGroupPatientsLocally,
  getGroupPatientInitials,
  getGroupPatientName,
  getGroupPatientSubtitle,
  GroupLocationOption,
  validateGroupSessionForm,
} from '@/features/groups/utils/groupSessionHelpers';

jest.mock('@/services/api/apiClient', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

const mockedApi = apiClient as unknown as {
  get: jest.Mock;
  post: jest.Mock;
};

describe('groupSessionHelpers & groupsRepository Group Session contract', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const samplePatients: SessionActivePatient[] = [
    {
      _id: 'p1',
      patient_first_name: 'Aditya',
      patient_last_name: 'Patil',
      patient_email: 'aditya@gmail.com',
      patient_phone: '+919999999999',
      UHID: '5001/0001',
    },
    {
      _id: 'p2',
      patient_first_name: 'Aadhya',
      patient_last_name: 'Pawar',
      UHID: '5001/0002',
    },
    {
      _id: 'p3',
      patient_first_name: '',
      patient_name: 'Vikram Kale',
    },
  ];

  const sampleLocation: GroupLocationOption = {
    _id: 'loc1',
    name: 'HealTrack Pune Center',
    addressLink: 'https://maps.example/pune',
  };

  it('formats patient display name, initials, and subtitle correctly', () => {
    expect(getGroupPatientName(samplePatients[0])).toBe('Aditya Patil');
    expect(getGroupPatientName(samplePatients[2])).toBe('Vikram Kale');
    expect(getGroupPatientName({})).toBe('Patient');

    expect(getGroupPatientInitials(samplePatients[0])).toBe('AP');
    expect(getGroupPatientInitials({patient_first_name: 'Anika'})).toBe('A');

    expect(getGroupPatientSubtitle(samplePatients[0])).toBe('aditya@gmail.com');
    expect(getGroupPatientSubtitle(samplePatients[1])).toBe('UHID 5001/0002');
    expect(getGroupPatientSubtitle(samplePatients[2])).toBe('');
  });

  it('filters patients locally across name, email, phone, and UHID', () => {
    expect(filterGroupPatientsLocally(samplePatients, '')).toHaveLength(3);
    expect(filterGroupPatientsLocally(samplePatients, 'aditya@')).toEqual([
      samplePatients[0],
    ]);
    expect(filterGroupPatientsLocally(samplePatients, '5001/0002')).toEqual([
      samplePatients[1],
    ]);
    expect(filterGroupPatientsLocally(samplePatients, 'vikram')).toEqual([
      samplePatients[2],
    ]);
  });

  it('validates all required Conduct Group Session fields matching web rules', () => {
    const emptyErrors = validateGroupSessionForm({
      selectedCount: 0,
      location: null,
      issueDealtWith: '   ',
      counselorImpression: '',
    });

    expect(emptyErrors).toEqual({
      patients: 'Please select at least one patient.',
      location: 'Please select a facility location.',
      issue_dealt_with: 'Topic / documentation is required.',
      counselor_impression: 'Counselor impression is required.',
    });

    const validErrors = validateGroupSessionForm({
      selectedCount: 2,
      location: sampleLocation,
      issueDealtWith: 'Coping mechanisms',
      counselorImpression: 'Engaged and supportive group',
    });

    expect(validErrors).toEqual({});
  });

  it('builds POST /create/group/Session payload with session_number=1 and session_type=Group', () => {
    const payload = buildCreateGroupSessionPayload({
      selectedIds: ['p1', 'p2'],
      issueDealtWith: '  Relapse prevention strategies  ',
      counselorImpression: '  Positive peer engagement  ',
      location: sampleLocation,
    });

    expect(payload).toEqual({
      patients: [{contactId: 'p1'}, {contactId: 'p2'}],
      session_number: 1,
      session_type: 'Group',
      issue_dealt_with: 'Relapse prevention strategies',
      counselor_impression: 'Positive peer engagement',
      location_id: 'loc1',
      location_name: 'HealTrack Pune Center',
      location_address: 'https://maps.example/pune',
    });
  });

  it('fetches and searches active patients and posts group session via groupsRepository', async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: {success: true, patients: samplePatients},
    });
    const active = await getActivePatientsForGroups();
    expect(mockedApi.get).toHaveBeenCalledWith('/session-patients/active', {
      signal: undefined,
    });
    expect(active).toHaveLength(3);

    mockedApi.get.mockResolvedValueOnce({
      data: {success: true, patients: [samplePatients[0]]},
    });
    const searched = await searchActivePatientsForGroups('Aditya');
    expect(mockedApi.get).toHaveBeenCalledWith(
      '/session-patients/search?query=Aditya',
      {signal: undefined},
    );
    expect(searched).toEqual([samplePatients[0]]);

    mockedApi.get.mockRejectedValueOnce({response: {status: 404}});
    const notFound = await searchActivePatientsForGroups('nobody');
    expect(notFound).toEqual([]);

    mockedApi.post.mockResolvedValueOnce({
      data: {msg: 'All 2 group sessions created successfully'},
    });
    const payload = buildCreateGroupSessionPayload({
      selectedIds: ['p1', 'p2'],
      issueDealtWith: 'Topic',
      counselorImpression: 'Impression',
      location: sampleLocation,
    });
    const created = await createGroupSession(payload);
    expect(mockedApi.post).toHaveBeenCalledWith(
      '/create/group/Session',
      payload,
    );
    expect(created.msg).toBe('All 2 group sessions created successfully');
  });
});

