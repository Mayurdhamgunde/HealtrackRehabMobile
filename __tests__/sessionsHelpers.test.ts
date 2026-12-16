const mockGet = jest.fn();
const mockPost = jest.fn();

jest.mock('@/services/api/apiClient', () => ({
  __esModule: true,
  default: {
    get: (...args: any[]) => mockGet(...args),
    post: (...args: any[]) => mockPost(...args),
  },
}));

import {
  completeConsultation,
  getAppointmentsByDateRange,
  getConsultationDetails,
  getMySessions,
  sendSessionWhatsAppReminder,
  type TherapySessionItem,
} from '../src/features/appointments/api/sessionsRepository';
import {
  CLIENT_COMPLAINT_LABELS,
  COUNSELLING_ISSUE_LABELS,
  DETAILS_DOMAIN_LABELS,
  formatMappedChipLabel,
} from '../src/features/appointments/utils/sessionConstants';
import {
  addDaysToLocalDate,
  buildDayBucketsFromMap,
  canSendWhatsAppReminder,
  computeMySessionStats,
  filterDayGroupsByQuery,
  filterMyTodaySessions,
  formatSessionDayDateLabel,
  formatSessionDayHeading,
  formatWhatsAppReminderError,
  getAdjacentSessionsDateWindow,
  getInitialSessionsDateWindow,
  getPrimaryActionType,
  getSessionCardStatusStyle,
  getSessionNavigationTarget,
  getWhatsAppRecipientName,
  mergeDayGroups,
} from '../src/features/appointments/utils/sessionsHelpers';

describe('Sessions (All Sessions & My Sessions) helpers & repository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('computes initial and adjacent local date windows across month/year boundaries cleanly', () => {
    expect(addDaysToLocalDate('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDaysToLocalDate('2026-01-02', -3)).toBe('2025-12-30');

    expect(getInitialSessionsDateWindow('2026-12-11')).toEqual({
      startDate: '2026-12-09',
      endDate: '2026-12-16',
    });

    expect(getAdjacentSessionsDateWindow('2026-12-09', 'past', 7)).toEqual({
      startDate: '2026-12-02',
      endDate: '2026-12-08',
    });

    expect(getAdjacentSessionsDateWindow('2026-12-16', 'future', 7)).toEqual({
      startDate: '2026-12-17',
      endDate: '2026-12-23',
    });
  });

  it('builds deduplicated chronological day buckets and merges past/future pages without duplicates', () => {
    const initial = buildDayBucketsFromMap('2026-12-10', '2026-12-11', {
      '2026-12-11': [
        {
          _id: 's2',
          therepy_start_time: '14:00',
          patient_name: 'Late Patient',
        },
        {
          _id: 's1',
          therepy_start_time: '09:30',
          patient_name: 'Morning Patient',
        },
        {
          _id: 's1',
          therepy_start_time: '09:30',
          patient_name: 'Duplicate',
        },
      ],
    });

    expect(initial).toHaveLength(2);
    expect(initial[0].appointments).toHaveLength(0);
    expect(initial[1].appointments.map(a => a._id)).toEqual(['s1', 's2']);

    const pastPage = buildDayBucketsFromMap('2026-12-09', '2026-12-10', {
      '2026-12-09': [{_id: 's0', therepy_start_time: '10:00'}],
      '2026-12-10': [{_id: 's10', therepy_start_time: '11:00'}],
    });

    const merged = mergeDayGroups(initial, pastPage, 'past');
    expect(merged.map(g => g.dateStr)).toEqual([
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ]);
    expect(merged[1].appointments.map(a => a._id)).toEqual(['s10']);
  });

  it('formats headings and filters day groups by patient, doctor, or therapy', () => {
    expect(formatSessionDayHeading('2026-12-11', '2026-12-11')).toBe('Today');
    expect(formatSessionDayHeading('2026-12-12', '2026-12-11')).toBe('Tomorrow');
    expect(formatSessionDayHeading('2026-12-10', '2026-12-11')).toBe(
      'Yesterday',
    );
    expect(formatSessionDayDateLabel('2026-12-11')).toMatch(/Dec\s+11,\s+2026/);

    const groups = buildDayBucketsFromMap('2026-12-10', '2026-12-11', {
      '2026-12-10': [
        {_id: 'a1', patient_name: 'Rahul Sharma', doctor_name: 'John Doe'},
      ],
      '2026-12-11': [
        {
          _id: 'a2',
          patient_name: 'Neha Dhale',
          therepy_type: 'Video Consultation',
        },
      ],
    });

    const filtered = filterDayGroupsByQuery(groups, 'video');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].appointments[0]._id).toBe('a2');
  });

  it('evaluates Finish?/Resume/Start and WhatsApp reminder rules matching Web Appointments.tsx', () => {
    const today = '2026-12-11';

    expect(getPrimaryActionType('Scheduled', '2026-12-10', today)).toBe(
      'finish',
    );
    expect(canSendWhatsAppReminder('Scheduled', '2026-12-10', today)).toBe(
      false,
    );

    expect(getPrimaryActionType('Scheduled', today, today)).toBe('start');
    expect(getPrimaryActionType('in_progress', today, today)).toBe('resume');
    expect(canSendWhatsAppReminder('in_progress', today, today)).toBe(true);

    expect(getPrimaryActionType('Scheduled', '2026-12-12', today)).toBeNull();
    expect(canSendWhatsAppReminder('Scheduled', '2026-12-12', today)).toBe(
      true,
    );

    expect(getPrimaryActionType('completed', today, today)).toBeNull();
    expect(getPrimaryActionType('No Show', '2026-12-10', today)).toBeNull();
    expect(canSendWhatsAppReminder('cancelled', today, today)).toBe(false);

    expect(getSessionCardStatusStyle('no show').label).toBe('No Show');
    expect(getSessionCardStatusStyle('in_progress').label).toBe('In Progress');
    expect(getSessionCardStatusStyle(undefined).label).toBe('Scheduled');
  });

  it('routes consultation, regular action, plan card, and My Sessions join triggers identically to Web', () => {
    const consultScheduled: TherapySessionItem = {
      _id: 'appt-c1',
      patient_id: 'pat-1',
      patient_name: 'Suman Lakore',
      is_consultation: true,
      status: 'Scheduled',
    };
    expect(getSessionNavigationTarget(consultScheduled, 'card')).toEqual({
      route: 'CompleteConsultation',
      params: {
        patientId: 'pat-1',
        appointmentId: 'appt-c1',
        patientName: 'Suman Lakore',
      },
    });

    const consultDone: TherapySessionItem = {
      _id: 'appt-c2',
      consultationId: 'con-99',
      is_consultation: true,
      status: 'completed',
    };
    expect(getSessionNavigationTarget(consultDone, 'card')).toEqual({
      route: 'ConsultationDetails',
      params: {consultationId: 'con-99'},
    });

    const activePlanAppt: TherapySessionItem = {
      _id: 'appt-r1',
      plan_id: 'plan-77',
      patient_id: 'pat-2',
      therepy_type: 'Individual',
      status: 'Scheduled',
    };
    expect(getSessionNavigationTarget(activePlanAppt, 'card').route).toBe(
      'PlanDetails',
    );
    expect(getSessionNavigationTarget(activePlanAppt, 'action').route).toBe(
      'MarkCompleteSession',
    );
    expect(getSessionNavigationTarget(activePlanAppt, 'join').route).toBe(
      'SessionDetails',
    );

    const terminatedAppt: TherapySessionItem = {
      ...activePlanAppt,
      status: 'completed',
    };
    expect(getSessionNavigationTarget(terminatedAppt, 'card').route).toBe(
      'SessionDetails',
    );
  });

  it('filters My Sessions safely around UTC midnight and computes KPI stats', () => {
    const list: TherapySessionItem[] = [
      {
        _id: 'm2',
        therepy_date: '2026-12-11',
        therepy_start_time: '15:00',
        status: 'in_progress',
      },
      {
        _id: 'm1',
        therepy_date: '2026-12-10',
        therepy_start_time: '09:00',
        status: 'Scheduled',
      },
      {
        _id: 'm3',
        therepy_date: '2026-12-01',
        therepy_start_time: '11:00',
        status: 'Scheduled',
      },
      {
        _id: 'm4',
        therepy_date: '2026-12-11',
        therepy_start_time: '10:00',
        status: 'completed',
      },
      {
        _id: 'm5',
        therepy_date: '',
        therepy_start_time: '08:00',
        status: 'Scheduled',
      },
    ];

    const todayOnly = filterMyTodaySessions(list, '2026-12-11', '2026-12-10');
    expect(todayOnly.map(x => x._id)).toEqual(['m1', 'm4', 'm2']);

    expect(computeMySessionStats(todayOnly)).toEqual({
      total: 3,
      completed: 1,
      upcoming: 2,
    });
  });

  it('calls All Sessions, My Sessions, WhatsApp reminder, and Consultation API endpoints cleanly', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        totalAppointments: 1,
        appointments: {'2026-12-11': [{_id: 's1'}]},
      },
    });
    const rangeRes = await getAppointmentsByDateRange('2026-12-09', '2026-12-16');
    expect(mockPost).toHaveBeenCalledWith('/get/appointments/dates', {
      startDate: '2026-12-09',
      endDate: '2026-12-16',
    });
    expect(rangeRes.totalAppointments).toBe(1);
    expect(rangeRes.appointmentsByDate['2026-12-11']).toHaveLength(1);

    mockGet.mockResolvedValueOnce({
      data: {appointments: [{_id: 'm1'}]},
    });
    const myRes = await getMySessions();
    expect(mockGet).toHaveBeenCalledWith('/appointments/getevents');
    expect(myRes).toHaveLength(1);

    mockPost.mockResolvedValueOnce({data: {success: true, message: 'Sent'}});
    await sendSessionWhatsAppReminder('s1');
    expect(mockPost).toHaveBeenCalledWith(
      '/send/whatsapp/reminder',
      {sessionId: 's1'},
      {timeout: 30000},
    );

    mockPost.mockResolvedValueOnce({data: {success: false, message: 'No phone'}});
    await expect(sendSessionWhatsAppReminder('s1')).rejects.toThrow('No phone');

    mockPost.mockResolvedValueOnce({data: {msg: 'Saved'}});
    await completeConsultation('pat-1', {
      patientSymptoms: 'Fatigue',
      causes: 'Stress',
      notes: 'Rest advised',
      consultationDate: '2026-12-11',
      consultationTime: '10:30',
    });
    expect(mockPost).toHaveBeenCalledWith('/pat-1/consultations', {
      patientSymptoms: 'Fatigue',
      causes: 'Stress',
      notes: 'Rest advised',
      consultationDate: '2026-12-11',
      consultationTime: '10:30',
    });

    mockGet.mockResolvedValueOnce({data: {consultation: {_id: 'con-1'}}});
    const consultRes = await getConsultationDetails('con-1');
    expect(mockGet).toHaveBeenCalledWith('/fetch/consultation/con-1');
    expect(consultRes.consultation._id).toBe('con-1');
  });

  it('maps follow-up Admin Phase chips and SessionDetails domain labels accurately', () => {
    expect(formatMappedChipLabel('tremorous', CLIENT_COMPLAINT_LABELS)).toBe(
      'Tremorous',
    );
    expect(
      formatMappedChipLabel('drug_free_life', COUNSELLING_ISSUE_LABELS),
    ).toBe('Drug free life');
    expect(
      formatMappedChipLabel('healthy_family_relation', COUNSELLING_ISSUE_LABELS),
    ).toBe('Healthy relation with family member');
    expect(formatMappedChipLabel('custom_issue_key', CLIENT_COMPLAINT_LABELS)).toBe(
      'custom issue key',
    );
    expect(DETAILS_DOMAIN_LABELS.family_relationships).toBe(
      'Family relationships',
    );
  });

  it('resolves WhatsApp recipient fallback and formats reminder API errors cleanly', () => {
    expect(
      getWhatsAppRecipientName({_id: 's1', patient_name: 'Rehan Rehan'}),
    ).toBe('Rehan Rehan');
    expect(getWhatsAppRecipientName({_id: 's2', doctor_name: 'John Doe'})).toBe(
      'John Doe',
    );
    expect(getWhatsAppRecipientName(null)).toBe('Patient');

    expect(
      formatWhatsAppReminderError({
        response: {status: 500, data: {message: 'Failed', details: 'No phone'}},
      }),
    ).toBe('Server Error: No phone');
    expect(
      formatWhatsAppReminderError({
        response: {status: 400, data: {message: 'Missing sessionId'}},
      }),
    ).toBe('Bad Request: Missing sessionId');
    expect(formatWhatsAppReminderError({code: 'ECONNABORTED'})).toBe(
      'Request Timeout: Server took too long to respond',
    );
    expect(formatWhatsAppReminderError({request: {}})).toBe(
      'Network Error: Unable to reach server. Please check your connection.',
    );
  });
});

