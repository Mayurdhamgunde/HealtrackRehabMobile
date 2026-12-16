import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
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
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import type {RootStackParamList} from '@/app/navigation/types';
import {
  submitAftercareCounselorPhase,
  updateSessionStatusWithReason,
} from '../api/sessionsRepository';
import {RecoveryDomainScoresCard} from '../components/SessionFormControls';
import {
  EMPTY_RECOVERY_DOMAIN_SCORES,
  calculateDefaultAftercareDate,
  formatShortDate,
  getLocalDateString,
  type RecoveryDomainKey,
  type RecoveryDomainScores,
} from '../utils/sessionConstants';

const ACTION_OPTIONS: Array<{
  value: 'completed' | 'No Show' | 'Cancelled';
  label: string;
}> = [
  {value: 'completed', label: 'Completed'},
  {value: 'No Show', label: 'No Show'},
  {value: 'Cancelled', label: 'Cancelled'},
];

/**
 * Complete Counselor Phase for an Aftercare or Follow-up session
 * (mirrors web CounselorAftercarePhase.tsx).
 */
export default function AftercareCounselorScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'AftercareCounselor'>>();
  const insets = useSafeAreaInsets();
  const params = route.params;

  const appointment = useMemo(() => {
    if (params?.appointment) return params.appointment;
    if (params?.isNewFollowUp && params?.patientId) {
      return {
        _id: 'new',
        patient_id: params.patientId,
        patient_name: params.patientName || 'Follow-up Patient',
        therepy_date: getLocalDateString(),
        therepy_type: 'Follow-up',
      };
    }
    return null;
  }, [params]);

  const [loading, setLoading] = useState(false);
  const [actionType, setActionType] = useState<
    'completed' | 'No Show' | 'Cancelled'
  >('completed');
  const [reason, setReason] = useState('');

  const [scheduleNext, setScheduleNext] = useState(true);
  const [nextAppointmentDate, setNextAppointmentDate] = useState(
    calculateDefaultAftercareDate,
  );
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const [issuesAddressed, setIssuesAddressed] = useState('');
  const [recoveryStatus, setRecoveryStatus] = useState('');
  const [otherCommunication, setOtherCommunication] = useState('');
  const [recoveryScores, setRecoveryScores] = useState<RecoveryDomainScores>({
    ...EMPTY_RECOVERY_DOMAIN_SCORES,
  });

  useEffect(() => {
    if (!appointment) navigation.goBack();
  }, [appointment, navigation]);

  const totalScore = useMemo(
    () =>
      Object.values(recoveryScores).reduce(
        (sum, val) => sum + Number(val || 0),
        0,
      ),
    [recoveryScores],
  );

  const handleScoreChange = (field: RecoveryDomainKey, value: number) => {
    setRecoveryScores(prev => ({...prev, [field]: value}));
  };

  const handleSubmit = async () => {
    if (!appointment) return;

    if (actionType !== 'completed') {
      if (!reason.trim()) {
        Alert.alert('Required', 'Please provide a reason.');
        return;
      }
      if (appointment._id === 'new') {
        Alert.alert(
          'Not Allowed',
          'Cannot mark a new session as cancelled or no show.',
        );
        return;
      }
      setLoading(true);
      try {
        await updateSessionStatusWithReason(
          appointment._id,
          actionType,
          reason.trim(),
        );
        Alert.alert('Updated', `Session marked as ${actionType}.`);
        navigation.goBack();
      } catch (err: any) {
        Alert.alert('Error', err?.response?.data?.error || 'Operation failed');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (scheduleNext && !nextAppointmentDate) {
      Alert.alert(
        'Required',
        'Please select a date for the next follow-up.',
      );
      return;
    }

    setLoading(true);
    try {
      const payload: Record<string, any> = {
        issues_addressed: issuesAddressed.trim(),
        recovery_status: recoveryStatus.trim(),
        other_communication: otherCommunication.trim(),
        recovery_domain_scores: recoveryScores,
        total_recovery_score: totalScore,
      };

      if (appointment._id === 'new') {
        payload.patient_id = appointment.patient_id;
      }

      if (scheduleNext && nextAppointmentDate) {
        payload.next_appointment_date = nextAppointmentDate;
      } else {
        payload.remove_follow_up_date = true;
      }

      await submitAftercareCounselorPhase(appointment._id, payload);
      Alert.alert('Success', 'Counselor phase completed successfully.');
      navigation.goBack();
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Failed to complete counselor phase.',
      );
    } finally {
      setLoading(false);
    }
  };

  if (!appointment) return null;

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Counselor Phase (Aftercare)" />
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <MaterialCommunityIcons
                name="clipboard-list-outline"
                size={18}
                color="#007B8E"
              />
              <Text style={styles.cardTitle}>
                {appointment.patient_name || 'Patient'} —{' '}
                {formatShortDate(appointment.therepy_date)}
              </Text>
            </View>

            <Text style={styles.label}>Action Type *</Text>
            <View style={styles.actionRow}>
              {ACTION_OPTIONS.map(opt => {
                const active = actionType === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.actionPill,
                      active && styles.actionPillActive,
                    ]}
                    onPress={() => setActionType(opt.value)}>
                    <Text
                      style={[
                        styles.actionPillText,
                        active && styles.actionPillTextActive,
                      ]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {actionType === 'completed' ? (
              <>
                <Text style={[styles.label, styles.mt14]}>
                  Issues Addressed in Counselling
                </Text>
                <TextInput
                  style={styles.textarea}
                  multiline
                  textAlignVertical="top"
                  value={issuesAddressed}
                  onChangeText={setIssuesAddressed}
                  placeholder="Detail the issues covered..."
                  placeholderTextColor="#94A3B8"
                />

                <Text style={[styles.label, styles.mt14]}>
                  Recovery Status: Abstinence &amp; Progress
                </Text>
                <TextInput
                  style={styles.textarea}
                  multiline
                  textAlignVertical="top"
                  value={recoveryStatus}
                  onChangeText={setRecoveryStatus}
                  placeholder="Note abstinence status, relapse triggers, overall progress..."
                  placeholderTextColor="#94A3B8"
                />

                <Text style={[styles.label, styles.mt14]}>
                  Other Communication (Calls, Letters, etc.)
                </Text>
                <TextInput
                  style={[styles.textarea, styles.shortTextarea]}
                  multiline
                  textAlignVertical="top"
                  value={otherCommunication}
                  onChangeText={setOtherCommunication}
                  placeholder="Record any family calls, letters, or external contacts..."
                  placeholderTextColor="#94A3B8"
                />

                <View style={[styles.switchRow, styles.mt14]}>
                  <View style={styles.flex1}>
                    <Text style={styles.label}>Schedule Next Follow-up</Text>
                    <Text style={styles.helperText}>
                      Automatically sets follow-up date for patient
                    </Text>
                  </View>
                  <Switch
                    value={scheduleNext}
                    onValueChange={setScheduleNext}
                    trackColor={{false: '#CBD5E1', true: '#7DD3DC'}}
                    thumbColor={scheduleNext ? '#007B8E' : '#F8FAFC'}
                  />
                </View>

                {scheduleNext ? (
                  <View style={styles.mt10}>
                    <Text style={styles.label}>Next Follow-up Date</Text>
                    <TouchableOpacity
                      style={styles.dateBtn}
                      onPress={() => setDatePickerOpen(true)}>
                      <MaterialCommunityIcons
                        name="calendar"
                        size={16}
                        color="#007B8E"
                      />
                      <Text style={styles.dateBtnText}>
                        {formatShortDate(nextAppointmentDate)}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </>
            ) : (
              <View style={styles.mt14}>
                <Text style={styles.label}>Reason for {actionType} *</Text>
                <TextInput
                  style={styles.textarea}
                  multiline
                  textAlignVertical="top"
                  value={reason}
                  onChangeText={setReason}
                  placeholder={`Why was this ${actionType.toLowerCase()}?`}
                  placeholderTextColor="#94A3B8"
                />
              </View>
            )}
          </View>

          {actionType === 'completed' ? (
            <RecoveryDomainScoresCard
              scores={recoveryScores}
              totalScore={totalScore}
              onChangeScore={handleScoreChange}
            />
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

      <CalendarPickerModal
        visible={datePickerOpen}
        initialDate={nextAppointmentDate}
        title="Select Next Follow-up Date"
        theme="light"
        onClose={() => setDatePickerOpen(false)}
        onSelectDate={d => {
          setNextAppointmentDate(d);
          setDatePickerOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F4F7FA'},
  flex1: {flex: 1},
  scrollContent: {padding: 14, paddingBottom: 24},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cardTitle: {fontSize: 15.5, fontWeight: '700', color: '#0F172A'},
  label: {fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 6},
  helperText: {fontSize: 11.5, color: '#64748B'},
  mt10: {marginTop: 10},
  mt14: {marginTop: 14},
  actionRow: {flexDirection: 'row', gap: 8},
  actionPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  actionPillActive: {backgroundColor: '#007B8E', borderColor: '#007B8E'},
  actionPillText: {fontSize: 12.5, fontWeight: '600', color: '#475569'},
  actionPillTextActive: {color: '#FFFFFF'},
  textarea: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  shortTextarea: {minHeight: 70},
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
  },
  dateBtnText: {fontSize: 13.5, fontWeight: '600', color: '#0F172A'},
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {fontSize: 14, fontWeight: '600', color: '#334155'},
  submitBtn: {
    flex: 2,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {fontSize: 14, fontWeight: '700', color: '#FFFFFF'},
  disabledBtn: {opacity: 0.6},
});
