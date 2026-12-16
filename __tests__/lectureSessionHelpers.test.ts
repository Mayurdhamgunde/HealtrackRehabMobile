import apiClient from '@/services/api/apiClient';
import {
  createLectureSession,
  deleteLectureSession,
  getLectureSessionById,
  getLectureSessions,
  type SessionActivePatient,
  updateLectureSession,
} from '@/features/groups/api/groupsRepository';
import {
  buildAbsentPatientsPayload,
  buildCreateLecturePayload,
  buildEditLecturePayload,
  formatAbsentClientNamesSummary,
  formatLectureDisplayDate,
  getAbsentPatientId,
  getLectureAttendanceStats,
  validateCreateLectureForm,
  validateEditLectureForm,
} from '@/features/groups/utils/lectureSessionHelpers';

jest.mock('@/services/api/apiClient', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockedApi = apiClient as unknown as {
  get: jest.Mock;
  post: jest.Mock;
  put: jest.Mock;
  delete: jest.Mock;
};

describe('lectureSessionHelpers & groupsRepository Lecture Session contract', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const sampleRoster: SessionActivePatient[] = [
    {
      _id: 'p1',
      patient_first_name: 'Aditya',
      patient_last_name: 'Patil',
      patient_email: 'aditya@gmail.com',
    },
    {
      _id: 'p2',
      patient_first_name: 'Aadhya',
      patient_last_name: 'Pawar',
    },
    {
      _id: 'p3',
      patient_first_name: 'Advika',
      patient_last_name: 'Sagar',
    },
  ];

  it('computes attendance stats, absent IDs, and display dates accurately', () => {
    expect(getAbsentPatientId({patient_id: 'abc'})).toBe('abc');
    expect(getAbsentPatientId({contactId: 'xyz'})).toBe('xyz');

    const stats = getLectureAttendanceStats({
      total_patients: 67,
      attendance_count: 64,
      absent_patients: [
        {patient_id: 'p1', patient_name: 'A', reason: 'Not provided'},
        {patient_id: 'p2', patient_name: 'B', reason: 'Not provided'},
        {patient_id: 'p3', patient_name: 'C', reason: 'Not provided'},
      ],
      status: 'Completed',
    });
    expect(stats).toEqual({
      totalCount: 67,
      absentCount: 3,
      attendedCount: 64,
      ratePercent: 96,
      isCancelled: false,
    });

    const cancelledStats = getLectureAttendanceStats({
      total_patients: 0,
      status: 'Cancelled',
    });
    expect(cancelledStats.isCancelled).toBe(true);
    expect(cancelledStats.ratePercent).toBe(100);

    expect(formatLectureDisplayDate({lecture_date: '2026-12-15'})).toBe(
      'Dec 15, 2026',
    );
    expect(formatLectureDisplayDate({})).toBe('-');
  });

  it('validates Create Lecture Session form for both internal counselor and external guest', () => {
    expect(
      validateCreateLectureForm({
        lectureNumber: '',
        topicName: '',
        counselorType: 'internal',
        selectedDoctorId: '',
        externalCounselorName: '',
      }),
    ).toEqual({
      lecture_number: 'Lecture number is required.',
      topic_name: 'Topic name is required.',
      counselor: 'Please select a counselor.',
    });

    expect(
      validateCreateLectureForm({
        lectureNumber: '0',
        topicName: 'Living life',
        counselorType: 'external',
        selectedDoctorId: '',
        externalCounselorName: '   ',
      }),
    ).toEqual({
      lecture_number: 'Enter a valid positive lecture number.',
      counselor: 'External / guest name is required.',
    });

    expect(
      validateCreateLectureForm({
        lectureNumber: '121',
        topicName: 'Living life',
        counselorType: 'internal',
        selectedDoctorId: 'doc1',
        externalCounselorName: '',
      }),
    ).toEqual({});
  });

  it('validates Edit Lecture Session form and preserves non-active absent fallback IDs', () => {
    expect(validateEditLectureForm({topicName: '  '})).toEqual({
      topic_name: 'Topic name is required.',
    });
    expect(validateEditLectureForm({topicName: 'Updated Topic'})).toEqual({});

    const absentSet = new Set(['p1', 'legacy-id']);
    const absentPayload = buildAbsentPatientsPayload(sampleRoster, absentSet);
    expect(absentPayload).toEqual([
      {contactId: 'p1', reason: 'Not provided'},
      {contactId: 'legacy-id', reason: 'Not provided'},
    ]);

    const summary = formatAbsentClientNamesSummary(sampleRoster, absentSet, {
      'legacy-id': 'Former Patient',
    });
    expect(summary).toBe('Aditya Patil, Former Patient');
  });

  it('builds Create and Edit Lecture payloads matching Web & Backend schemas', () => {
    const absentSet = new Set(['p1']);
    const internalPayload = buildCreateLecturePayload({
      lectureNumber: '121',
      topicName: '  Living life  ',
      description: '  Session description  ',
      counselorNotes: '  Engaged group  ',
      allPatients: sampleRoster,
      absentPatientIds: absentSet,
      counselorType: 'internal',
      selectedDoctorId: 'doc1',
      selectedDoctorName: 'Suraj Mujawar',
      externalCounselorName: '',
    });

    expect(internalPayload).toEqual({
      lecture_number: 121,
      topic_name: 'Living life',
      total_patients: 3,
      absent_patients: [{contactId: 'p1', reason: 'Not provided'}],
      description: 'Session description',
      counselor_notes: 'Engaged group',
      is_external: false,
      counselor_id: 'doc1',
      counselor_name: 'Suraj Mujawar',
    });

    const externalPayload = buildCreateLecturePayload({
      lectureNumber: '122',
      topicName: 'Guest Talk',
      description: '',
      counselorNotes: '',
      allPatients: sampleRoster,
      absentPatientIds: new Set(),
      counselorType: 'external',
      selectedDoctorId: 'doc1',
      selectedDoctorName: 'Ignored Name',
      externalCounselorName: '  Dr. Guest  ',
    });
    expect(externalPayload.is_external).toBe(true);
    expect(externalPayload.counselor_id).toBeNull();
    expect(externalPayload.counselor_name).toBe('Dr. Guest');

    const editPayload = buildEditLecturePayload({
      topicName: '  Updated Topic ',
      description: ' New desc ',
      counselorNotes: ' New notes ',
      roster: sampleRoster,
      absentPatientIds: absentSet,
      totalPatientsCount: 3,
    });
    expect(editPayload).toEqual({
      topic_name: 'Updated Topic',
      total_patients: 3,
      absent_patients: [{contactId: 'p1', reason: 'Not provided'}],
      description: 'New desc',
      counselor_notes: 'New notes',
    });
  });

  it('calls lecture session repository endpoints cleanly', async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: {
        lectures: [{_id: 'l1', lecture_number: 121, topic_name: 'Living life', total_patients: 67}],
        total: 1,
        page: 1,
        pages: 1,
      },
    });
    const listRes = await getLectureSessions('Living', 1, 10);
    expect(mockedApi.get).toHaveBeenCalledWith('/lecture/sessions', {
      params: {q: 'Living', page: 1, limit: 10},
      signal: undefined,
    });
    expect(listRes.total).toBe(1);
    expect(listRes.lectures[0]._id).toBe('l1');

    mockedApi.get.mockResolvedValueOnce({
      data: {lecture: {_id: 'l1', lecture_number: 121, topic_name: 'Living life', total_patients: 67}},
    });
    const detail = await getLectureSessionById('l1');
    expect(mockedApi.get).toHaveBeenCalledWith('/lecture/session/l1');
    expect(detail?._id).toBe('l1');

    const createPayload = buildCreateLecturePayload({
      lectureNumber: '121',
      topicName: 'Living life',
      description: '',
      counselorNotes: '',
      allPatients: sampleRoster,
      absentPatientIds: new Set(),
      counselorType: 'internal',
      selectedDoctorId: 'doc1',
      selectedDoctorName: 'Suraj Mujawar',
      externalCounselorName: '',
    });
    mockedApi.post.mockResolvedValueOnce({data: {msg: 'Lecture session recorded successfully.'}});
    await createLectureSession(createPayload);
    expect(mockedApi.post).toHaveBeenCalledWith('/create/lecture/session', createPayload);

    const editPayload = buildEditLecturePayload({
      topicName: 'Updated',
      description: '',
      counselorNotes: '',
      roster: sampleRoster,
      absentPatientIds: new Set(),
      totalPatientsCount: 3,
    });
    mockedApi.put.mockResolvedValueOnce({data: {msg: 'Lecture session updated successfully.'}});
    await updateLectureSession('l1', editPayload);
    expect(mockedApi.put).toHaveBeenCalledWith('/lecture/session/l1', editPayload);

    mockedApi.delete.mockResolvedValueOnce({data: {msg: 'Lecture session permanently deleted.'}});
    await deleteLectureSession('l1');
    expect(mockedApi.delete).toHaveBeenCalledWith('/delete/lecture/session/l1');
  });
});

