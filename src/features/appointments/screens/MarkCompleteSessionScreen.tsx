import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import TimePickerModal from '@/components/common/TimePickerModal';
import {useAppSelector} from '@/app/store/hooks';
import {getPatientById} from '@/features/patients/api/patientRepository';
import {
  getPlanDetailsById,
  type TherapyPlanDetailsResponse,
  type PrescriptionFormPayload,
} from '@/features/plans/api/plansRepository';
import PrescriptionFormSection from '@/features/plans/components/PrescriptionFormSection';
import type {RootStackParamList} from '@/app/navigation/types';
import {
  markAppointmentCompleted,
  updateSessionStatusWithReason,
  type ClinicalObservationsData,
  type RehabIndicatorsData,
} from '../api/sessionsRepository';
import {
  ClinicalObservationsCard,
  RehabIndicatorsCard,
  SessionCardTitle,
  toggleWithdrawalSymptom,
} from '../components/SessionFormControls';
import {
  calculateDurationLabel,
  calculateDurationMinutes,
  formatLocalTime12h,
  formatShortDate,
  getLocalDateString,
  getLocalTimeString,
  parseTimeHHMM,
} from '../utils/sessionConstants';

const ACTION_OPTIONS: Array<{
  value: 'completed' | 'No Show' | 'Cancelled';
  label: string;
}> = [
  {value: 'completed', label: 'Completed'},
  {value: 'No Show', label: 'No Show'},
  {value: 'Cancelled', label: 'Cancelled'},
];

const MEET_TYPES = ['Phone Call', 'Home Visit'] as const;

function formatLongWeekdayDate(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  try {
    const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
    const parts = clean.split('-').map(Number);
    const dt =
      parts.length === 3 && parts.every(n => !Number.isNaN(n))
        ? new Date(parts[0], parts[1] - 1, parts[2])
        : new Date(dateStr);
    if (Number.isNaN(dt.getTime())) return dateStr;
    return dt.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

/**
 * Mark a scheduled appointment / session as Completed (with Type of Meet,
 * Clinical & Rehab indicators, and optional Prescription), No Show, or Cancelled
 * (mirrors web MarkCompleteAppointment.tsx).
 */
export default function MarkCompleteSessionScreen() {
  const navigation = useNavigation<any>();
  const route =
    useRoute<RouteProp<RootStackParamList, 'MarkCompleteSession'>>();
  const insets = useSafeAreaInsets();
  const {appointment} = route.params;
  const user = useAppSelector(state => state.session.user);
  const isPhysiotherapy =
    user?.organizationIndustry?.toLowerCase().trim() === 'physiotherapy';

  const [actionType, setActionType] = useState<
    'completed' | 'No Show' | 'Cancelled'
  >('completed');
  const [actionDropdownOpen, setActionDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const [planDetails, setPlanDetails] =
    useState<TherapyPlanDetailsResponse | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [resolvedPatientId, setResolvedPatientId] = useState<string | null>(
    appointment?.patient_id || appointment?.contactId || null,
  );
  const [patientPhone, setPatientPhone] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianPhone2, setGuardianPhone2] = useState('');
  const [contactLoading, setContactLoading] = useState(false);

  const [sessionStartTime, setSessionStartTime] = useState(
    parseTimeHHMM(appointment?.therepy_start_time) || getLocalTimeString(),
  );
  const [sessionEndTime, setSessionEndTime] = useState(
    parseTimeHHMM(appointment?.therepy_end_time) || getLocalTimeString(),
  );
  const [timeFieldTarget, setTimeFieldTarget] = useState<
    'start' | 'end' | null
  >(null);
  const [counselorImpression, setCounselorImpression] = useState('');
  const [typeOfMeet, setTypeOfMeet] = useState('');
  const [reason, setReason] = useState('');

  const [rehabIndicators, setRehabIndicators] = useState<RehabIndicatorsData>({
    craving_intensity: null,
    behavioural_compliance: null,
    emotional_stability: null,
    sleep_quality: null,
    session_impression: null,
  });

  const [clinicalObservations, setClinicalObservations] =
    useState<ClinicalObservationsData>({
      withdrawal_symptoms: ['none'],
      appetite: null,
      physical_appearance: null,
    });

  const [includePrescription, setIncludePrescription] = useState(false);
  const [prescriptionData, setPrescriptionData] =
    useState<PrescriptionFormPayload | null>(null);

  useEffect(() => {
    if (!appointment) {
      navigation.goBack();
      return;
    }
    if (appointment.plan_id) {
      setPlanLoading(true);
      getPlanDetailsById(appointment.plan_id)
        .then(data => {
          setPlanDetails(data);
          if (data?.patient_id && !resolvedPatientId) {
            setResolvedPatientId(data.patient_id);
          }
        })
        .catch(() => {})
        .finally(() => setPlanLoading(false));
    }
  }, [appointment, navigation, resolvedPatientId]);

  useEffect(() => {
    if (!resolvedPatientId) return;
    setContactLoading(true);
    getPatientById(resolvedPatientId)
      .then(p => {
        if (p) {
          setPatientPhone(p.patient_phone || '');
          setGuardianPhone(p.guardian_phone || '');
          setGuardianPhone2(p.guardian_phone_2 || '');
        }
      })
      .catch(() => {})
      .finally(() => setContactLoading(false));
  }, [resolvedPatientId]);

  const durationLabel = useMemo(
    () => calculateDurationLabel(sessionStartTime, sessionEndTime),
    [sessionStartTime, sessionEndTime],
  );

  const pastCompletedSessions = useMemo(() => {
    const list = planDetails?.therapy_plan?.therapy_sessions;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (s: any) => s.status === 'completed' && Boolean(s.counselor_impression),
    );
  }, [planDetails]);

  const completedSessionCount = useMemo(() => {
    const list = planDetails?.therapy_plan?.therapy_sessions;
    if (!Array.isArray(list)) return 0;
    return list.filter((s: any) => s.status === 'completed').length;
  }, [planDetails]);

  const handleSubmit = async () => {
    if (!appointment) return;

    if (actionType !== 'completed') {
      if (!reason.trim()) {
        Alert.alert('Required', 'Please provide a reason.');
        return;
      }
      setLoading(true);
      try {
        await updateSessionStatusWithReason(
          appointment._id,
          actionType,
          reason.trim(),
        );
        Alert.alert('Updated', `Appointment marked as ${actionType}.`);
        navigation.goBack();
      } catch (err: any) {
        Alert.alert(
          'Error',
          err?.response?.data?.error || 'Operation failed.',
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!typeOfMeet.trim()) {
      Alert.alert('Required', 'Please select a Type of Meet.');
      return;
    }

    if (calculateDurationMinutes(sessionStartTime, sessionEndTime) <= 0) {
      Alert.alert('Invalid Time', 'End time must be after start time.');
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      const appointmentDate =
        appointment.therepy_date?.split('T')[0] || getLocalDateString();
      const startDateTime = new Date(
        `${appointmentDate}T${sessionStartTime}:00`,
      );
      const endDateTime = new Date(`${appointmentDate}T${sessionEndTime}:00`);

      formData.append('session_start_time', startDateTime.toISOString());
      formData.append('session_end_time', endDateTime.toISOString());

      if (counselorImpression.trim()) {
        formData.append('counselor_impression', counselorImpression.trim());
      }
      formData.append('Typeofmeet', typeOfMeet);
      if (patientPhone.trim()) {
        formData.append('patient_phone', patientPhone.trim());
      }
      if (guardianPhone.trim()) {
        formData.append('guardian_phone', guardianPhone.trim());
      }
      if (guardianPhone2.trim()) {
        formData.append('guardian_phone_2', guardianPhone2.trim());
      }

      formData.append('rehab_indicators', JSON.stringify(rehabIndicators));
      formData.append(
        'clinical_observations',
        JSON.stringify(clinicalObservations),
      );

      if (
        includePrescription &&
        prescriptionData &&
        prescriptionData.medications?.length > 0
      ) {
        formData.append(
          'prescription',
          JSON.stringify({
            vitals: {
              weight: prescriptionData.weight || '',
              bp: prescriptionData.bp || '',
            },
            medications: prescriptionData.medications,
            notes: prescriptionData.notes || '',
            diagnosis: appointment.therepy_type || 'General Therapy',
          }),
        );
      }

      await markAppointmentCompleted(appointment._id, formData);
      Alert.alert('Success', 'Appointment marked as completed.');
      navigation.goBack();
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Failed to complete appointment.',
      );
    } finally {
      setLoading(false);
    }
  };

  if (!appointment) return null;

  const displayName =
    appointment.patient_name || planDetails?.patient_name || 'Patient';
  const diagnosis = planDetails?.therapy_plan?.patient_diagnosis;
  const tp = planDetails?.therapy_plan;

  return (
    <View style={styles.container}>
      <BackTopTab
        screenName={
          appointment?.therepy_type === 'Aftercare'
            ? 'Manage Aftercare'
            : 'Mark Session Complete'
        }
      />
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Top Context Banner (Matches Web contextBanner) */}
          <View style={styles.contextBanner}>
            <View style={styles.patientSnapshotRow}>
              <View style={styles.patientAvatar}>
                {planDetails?.patient_image ? (
                  <Image
                    source={{uri: planDetails.patient_image}}
                    style={styles.avatarImg}
                  />
                ) : (
                  <Text style={styles.avatarInitial}>
                    {displayName.charAt(0).toUpperCase() || 'P'}
                  </Text>
                )}
              </View>
              <View style={styles.patientInfo}>
                <Text style={styles.patientName}>{displayName}</Text>
                <Text style={styles.patientDate}>
                  {formatLongWeekdayDate(appointment.therepy_date)}
                </Text>
                {diagnosis ? (
                  <View style={styles.diagnosisPill}>
                    <Text style={styles.diagnosisPillText}>
                      {diagnosis.toUpperCase()}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>

            {appointment.plan_id ? (
              <View style={styles.planQuickStats}>
                {planLoading ? (
                  <Text style={styles.planLoadingText}>
                    Loading plan details...
                  </Text>
                ) : tp ? (
                  <View style={styles.statsRow}>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>THERAPY PLAN</Text>
                      <Text style={styles.statValue} numberOfLines={1}>
                        {tp.therapy_name || 'N/A'}
                      </Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>PROGRESS</Text>
                      <Text style={styles.statValue}>
                        {completedSessionCount} /{' '}
                        {tp.estimated_sessions ?? 'N/A'}
                      </Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statLabel}>STATUS</Text>
                      <Text style={styles.statValue}>
                        {tp.status || 'Active'}
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.planLoadingText}>
                    Plan details unavailable.
                  </Text>
                )}
              </View>
            ) : null}
          </View>

          {/* 1. Clinical Documentation OR Reason for Cancellation/No Show */}
          {actionType === 'completed' ? (
            <View style={styles.card}>
              <SessionCardTitle title="Clinical Documentation" />
              <Text style={styles.fieldLabel}>
                Counselor Impression / Final Results Remarks
              </Text>
              <TextInput
                style={styles.textarea}
                multiline
                textAlignVertical="top"
                value={counselorImpression}
                onChangeText={setCounselorImpression}
                placeholder="Enter counselor impression, final results, or patient progress..."
                placeholderTextColor="#9CA3AF"
              />
            </View>
          ) : (
            <View style={styles.card}>
              <SessionCardTitle title={`Reason for ${actionType}`} />
              <Text style={styles.fieldLabel}>
                Details <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.textarea}
                multiline
                textAlignVertical="top"
                value={reason}
                onChangeText={setReason}
                placeholder={`Why was this ${actionType.toLowerCase()}?`}
                placeholderTextColor="#9CA3AF"
              />
            </View>
          )}

          {/* 2. Appointment Info Card (Matches Web right column) */}
          <View style={styles.card}>
            <SessionCardTitle title="Appointment Info" />

            <Text style={styles.fieldLabel}>Patient Phone</Text>
            <TextInput
              style={[styles.input, styles.readOnlyInput]}
              editable={false}
              value={contactLoading ? 'Loading...' : patientPhone || 'Not Provided'}
            />

            <View style={[styles.row2, styles.mt12]}>
              <View style={styles.flex1}>
                <Text style={styles.fieldLabel}>Guardian Phone 1</Text>
                <TextInput
                  style={[styles.input, styles.readOnlyInput]}
                  editable={false}
                  value={
                    contactLoading ? 'Loading...' : guardianPhone || 'Not Provided'
                  }
                />
              </View>
              <View style={styles.flex1}>
                <Text style={styles.fieldLabel}>Guardian Phone 2</Text>
                <TextInput
                  style={[styles.input, styles.readOnlyInput]}
                  editable={false}
                  value={
                    contactLoading ? 'Loading...' : guardianPhone2 || 'Not Provided'
                  }
                />
              </View>
            </View>

            <Text style={[styles.fieldLabel, styles.mt12]}>
              Action Type <Text style={styles.required}>*</Text>
            </Text>
            <TouchableOpacity
              style={styles.selectBox}
              activeOpacity={0.75}
              onPress={() => setActionDropdownOpen(prev => !prev)}>
              <Text style={styles.selectBoxText}>
                {ACTION_OPTIONS.find(o => o.value === actionType)?.label ||
                  'Completed'}
              </Text>
              <MaterialCommunityIcons
                name={actionDropdownOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#4B5563"
              />
            </TouchableOpacity>
            {actionDropdownOpen ? (
              <View style={styles.dropdownMenu}>
                {ACTION_OPTIONS.map(opt => {
                  const active = actionType === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[
                        styles.dropdownItem,
                        active && styles.dropdownItemActive,
                      ]}
                      onPress={() => {
                        setActionType(opt.value);
                        setActionDropdownOpen(false);
                      }}>
                      <Text
                        style={[
                          styles.dropdownItemText,
                          active && styles.dropdownItemTextActive,
                        ]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {actionType === 'completed' ? (
              <>
                <Text style={[styles.fieldLabel, styles.mt12]}>
                  Type of Meet <Text style={styles.required}>*</Text>
                </Text>
                <View style={styles.radioRow}>
                  {MEET_TYPES.map(mt => {
                    const active = typeOfMeet === mt;
                    return (
                      <TouchableOpacity
                        key={mt}
                        style={styles.radioItem}
                        activeOpacity={0.75}
                        onPress={() => setTypeOfMeet(mt)}>
                        <View
                          style={[
                            styles.radioOuter,
                            active && styles.radioOuterActive,
                          ]}>
                          {active ? <View style={styles.radioInner} /> : null}
                        </View>
                        <Text
                          style={[
                            styles.radioLabel,
                            active && styles.radioLabelActive,
                          ]}>
                          {mt.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={[styles.row2, styles.mt14]}>
                  <View style={styles.flex1}>
                    <Text style={styles.fieldLabel}>Start Time</Text>
                    <TouchableOpacity
                      style={[styles.input, styles.timePickerBtn]}
                      onPress={() => setTimeFieldTarget('start')}>
                      <Text style={styles.timePickerText}>
                        {formatLocalTime12h(sessionStartTime)}
                      </Text>
                      <MaterialCommunityIcons
                        name="clock-outline"
                        size={16}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.fieldLabel}>End Time</Text>
                    <TouchableOpacity
                      style={[styles.input, styles.timePickerBtn]}
                      onPress={() => setTimeFieldTarget('end')}>
                      <Text style={styles.timePickerText}>
                        {formatLocalTime12h(sessionEndTime)}
                      </Text>
                      <MaterialCommunityIcons
                        name="clock-outline"
                        size={16}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={[styles.fieldLabel, styles.mt12]}>Duration</Text>
                <TextInput
                  style={[styles.input, styles.durationInput]}
                  editable={false}
                  value={durationLabel}
                />
              </>
            ) : null}
          </View>

          {/* 3. Rehab Indicators, Clinical Observations & Prescription (Non-Physiotherapy) */}
          {actionType === 'completed' && !isPhysiotherapy ? (
            <>
              <RehabIndicatorsCard
                value={rehabIndicators}
                onChange={(field, val) =>
                  setRehabIndicators(prev => ({...prev, [field]: val}))
                }
              />

              <ClinicalObservationsCard
                value={clinicalObservations}
                onToggleSymptom={sym =>
                  setClinicalObservations(prev => ({
                    ...prev,
                    withdrawal_symptoms: toggleWithdrawalSymptom(
                      prev.withdrawal_symptoms,
                      sym,
                    ),
                  }))
                }
                onChangeField={(field, val) =>
                  setClinicalObservations(prev => ({...prev, [field]: val}))
                }
              />

              <View style={styles.card}>
                <SessionCardTitle
                  title="Prescription"
                  rightBadge={
                    <Switch
                      value={includePrescription}
                      onValueChange={setIncludePrescription}
                      trackColor={{false: '#CBD5E1', true: '#7DD3DC'}}
                      thumbColor={includePrescription ? '#007B8E' : '#F8FAFC'}
                    />
                  }
                />
                {includePrescription ? (
                  <PrescriptionFormSection
                    patientId={resolvedPatientId || undefined}
                    planId={appointment.plan_id}
                    hideFooter
                    onDataChange={setPrescriptionData}
                  />
                ) : null}
              </View>
            </>
          ) : null}

          {/* 4. Past Counselor Impressions */}
          {actionType === 'completed' && pastCompletedSessions.length > 0 ? (
            <View style={styles.card}>
              <SessionCardTitle title="Past Counselor Impressions" />
              <View style={styles.pastList}>
                {pastCompletedSessions.map((ps: any, idx: number) => (
                  <View key={ps._id || idx} style={styles.pastBox}>
                    <View style={styles.pastHeader}>
                      <Text style={styles.pastSessionNum}>
                        Session {ps.session_number ?? idx + 1}
                      </Text>
                      <Text style={styles.pastDate}>
                        {formatShortDate(ps.therepy_date || ps.date)}
                      </Text>
                    </View>
                    <Text style={styles.pastBody}>
                      {ps.counselor_impression}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.footer,
            {paddingBottom: Math.max(insets.bottom + 10, 14)},
          ]}>
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => navigation.goBack()}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.submitBtn, loading && styles.disabledBtn]}
            disabled={loading}
            onPress={handleSubmit}>
            {loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Confirm {actionType}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <TimePickerModal
        visible={Boolean(timeFieldTarget)}
        initialTime={
          timeFieldTarget === 'start' ? sessionStartTime : sessionEndTime
        }
        title={
          timeFieldTarget === 'start'
            ? 'Select Start Time'
            : 'Select End Time'
        }
        onClose={() => setTimeFieldTarget(null)}
        onSelectTime={t => {
          if (timeFieldTarget === 'start') setSessionStartTime(t);
          else if (timeFieldTarget === 'end') setSessionEndTime(t);
          setTimeFieldTarget(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F4F7F9'},
  flex1: {flex: 1},
  scrollContent: {padding: 14, paddingBottom: 24},
  contextBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 14,
  },
  patientSnapshotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  patientAvatar: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {width: 46, height: 46},
  avatarInitial: {
    fontSize: 18,
    fontWeight: '800',
    color: '#007B8E',
  },
  patientInfo: {flex: 1, gap: 2},
  patientName: {fontSize: 15.5, fontWeight: '700', color: '#111827'},
  patientDate: {fontSize: 12, color: '#6B7280'},
  diagnosisPill: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: '#E6F4F6',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  diagnosisPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#007B8E',
    letterSpacing: 0.4,
  },
  planQuickStats: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  planLoadingText: {fontSize: 12, color: '#6B7280'},
  statsRow: {flexDirection: 'row', gap: 12},
  statBox: {flex: 1},
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  statValue: {fontSize: 13.5, fontWeight: '700', color: '#111827'},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  required: {color: '#EF4444'},
  mt12: {marginTop: 12},
  mt14: {marginTop: 14},
  row2: {flexDirection: 'row', gap: 10},
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: '#111827',
    backgroundColor: '#F3F4F6',
  },
  readOnlyInput: {
    backgroundColor: '#F3F4F6',
    color: '#4B5563',
  },
  durationInput: {
    backgroundColor: '#F3F4F6',
    color: '#4B5563',
    fontWeight: '600',
  },
  textarea: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    padding: 12,
    fontSize: 13.5,
    color: '#111827',
    backgroundColor: '#F3F4F6',
  },
  selectBox: {
    height: 42,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#F3F4F6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectBoxText: {fontSize: 13.5, color: '#111827', fontWeight: '500'},
  dropdownMenu: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  dropdownItemActive: {backgroundColor: '#E6F4F6'},
  dropdownItemText: {fontSize: 13, color: '#374151'},
  dropdownItemTextActive: {color: '#007B8E', fontWeight: '700'},
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    paddingVertical: 4,
  },
  radioItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#9CA3AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {borderColor: '#007B8E'},
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#007B8E',
  },
  radioLabel: {fontSize: 12.5, fontWeight: '600', color: '#4B5563'},
  radioLabelActive: {color: '#007B8E', fontWeight: '700'},
  timePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timePickerText: {
    fontSize: 13.5,
    color: '#111827',
    fontWeight: '500',
  },
  pastList: {gap: 10},
  pastBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
  },
  pastHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  pastSessionNum: {fontSize: 12, fontWeight: '700', color: '#007B8E'},
  pastDate: {fontSize: 11.5, color: '#64748B'},
  pastBody: {fontSize: 12.5, color: '#334155', lineHeight: 18},
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  cancelBtnText: {fontSize: 13.5, fontWeight: '600', color: '#374151'},
  submitBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {fontSize: 13.5, fontWeight: '700', color: '#FFFFFF'},
  disabledBtn: {opacity: 0.6},
});
