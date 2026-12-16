import React, {useState} from 'react';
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
import TimePickerModal from '@/components/common/TimePickerModal';
import {useAppSelector} from '@/app/store/hooks';
import type {RootStackParamList} from '@/app/navigation/types';
import type {PrescriptionFormPayload} from '@/features/plans/api/plansRepository';
import PrescriptionFormSection from '@/features/plans/components/PrescriptionFormSection';
import {completeConsultation} from '../api/sessionsRepository';
import {
  formatDateDDMMYYYY,
  formatLocalTime12h,
  getLocalDateString,
  getLocalTimeString,
} from '../utils/sessionConstants';

const PHYSIO_RESULTS = [
  {value: 'therapy_needed', label: 'Therapy Needed'},
  {value: 'therapy_not_needed', label: 'Therapy Not Needed'},
] as const;

/**
 * Complete Consultation screen (mirrors Web `CompleteConsultation.tsx` -> `POST /:patientId/consultations`).
 */
export default function CompleteConsultationScreen() {
  const navigation = useNavigation<any>();
  const route =
    useRoute<RouteProp<RootStackParamList, 'CompleteConsultation'>>();
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;

  const {patientId, appointmentId, patientName} = route.params;
  const user = useAppSelector(state => state.session.user);
  const isPhysiotherapy =
    user?.organizationIndustry?.toLowerCase().trim() === 'physiotherapy';

  const [consultationDate, setConsultationDate] = useState(getLocalDateString);
  const [consultationTime, setConsultationTime] = useState(getLocalTimeString);
  const [patientSymptoms, setPatientSymptoms] = useState('');
  const [causes, setCauses] = useState('');
  const [notes, setNotes] = useState('');
  const [results, setResults] = useState('');

  const [includePrescription, setIncludePrescription] = useState(false);
  const [prescriptionData, setPrescriptionData] =
    useState<PrescriptionFormPayload | null>(null);

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!patientId) {
      Alert.alert('Missing Patient', 'Patient ID is required to save consultation.');
      return;
    }
    if (!patientSymptoms.trim()) {
      Alert.alert('Required Field', 'Please enter Patient Symptoms.');
      return;
    }
    if (!causes.trim()) {
      Alert.alert('Required Field', 'Please enter Causes / Diagnosis.');
      return;
    }
    if (!notes.trim()) {
      Alert.alert('Required Field', 'Please enter Medical Notes.');
      return;
    }
    if (isPhysiotherapy && !results) {
      Alert.alert('Required Field', 'Please select a Result.');
      return;
    }

    if (includePrescription) {
      const validMeds = (prescriptionData?.medications || []).filter(
        m => m && m.drug_name && m.drug_name.trim() !== '',
      );
      if (validMeds.length === 0) {
        Alert.alert(
          'Prescription Required',
          'Please add at least one medication to the prescription or toggle Prescription off.',
        );
        return;
      }
    }

    const resultsValue =
      results === 'therapy_needed'
        ? 'Therapy needed'
        : results === 'therapy_not_needed'
        ? 'Therapy not needed'
        : '';

    const payload: any = {
      patientSymptoms: patientSymptoms.trim(),
      causes: causes.trim(),
      notes: notes.trim(),
      results: resultsValue,
      consultationDate,
      consultationTime,
      appointmentId: appointmentId || null,
    };

    if (includePrescription && prescriptionData) {
      payload.prescription = {
        vitals: {
          weight: prescriptionData.weight || '',
          bp: prescriptionData.bp || '',
        },
        medications: prescriptionData.medications,
        notes: prescriptionData.notes || '',
        diagnosis: resultsValue,
      };
    }

    setSubmitting(true);
    try {
      await completeConsultation(patientId, payload);
      Alert.alert('Success', 'Consultation completed successfully.');
      navigation.goBack();
    } catch (err: any) {
      Alert.alert(
        'Submission Error',
        err?.response?.data?.msg ||
          err?.response?.data?.error ||
          'Failed to complete consultation.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.screen}>
      <BackTopTab screenName="Complete Consultation" />
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={[
            styles.scrollContent,
            {paddingBottom: bottomInset + 24},
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.headerCard}>
            <View style={styles.iconBox}>
              <MaterialCommunityIcons
                name="stethoscope"
                size={22}
                color="#0D6E7A"
              />
            </View>
            <View style={styles.headerTextCol}>
              <Text style={styles.headerTitle}>Consultation Details</Text>
              <Text style={styles.headerSubtitle}>
                {patientName
                  ? `${patientName} — Complete check-up and diagnosis`
                  : 'Complete the patient check-up and diagnosis'}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.rowTwo}>
              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>
                  DATE <Text style={styles.req}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.pickerBox}
                  onPress={() => setCalendarOpen(true)}>
                  <Text style={styles.pickerBoxText}>
                    {formatDateDDMMYYYY(consultationDate)}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-blank-outline"
                    size={16}
                    color="#475569"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>
                  TIME <Text style={styles.req}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.pickerBox}
                  onPress={() => setTimeOpen(true)}>
                  <Text style={styles.pickerBoxText}>
                    {formatLocalTime12h(consultationTime)}
                  </Text>
                  <MaterialCommunityIcons
                    name="clock-outline"
                    size={16}
                    color="#475569"
                  />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                PATIENT SYMPTOMS <Text style={styles.req}>*</Text>
              </Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={patientSymptoms}
                onChangeText={setPatientSymptoms}
                placeholder="Describe the patient's symptoms in detail..."
                placeholderTextColor="#94A3B8"
                multiline
                textAlignVertical="top"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                CAUSES / DIAGNOSIS <Text style={styles.req}>*</Text>
              </Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={causes}
                onChangeText={setCauses}
                placeholder="Describe likely causes or diagnosis..."
                placeholderTextColor="#94A3B8"
                multiline
                textAlignVertical="top"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                MEDICAL NOTES <Text style={styles.req}>*</Text>
              </Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={notes}
                onChangeText={setNotes}
                placeholder="Add additional notes, observations, or recommendations..."
                placeholderTextColor="#94A3B8"
                multiline
                textAlignVertical="top"
              />
            </View>
          </View>

          {isPhysiotherapy ? (
            <View style={styles.card}>
              <Text style={styles.fieldLabel}>
                RESULTS <Text style={styles.req}>*</Text>
              </Text>
              <View style={styles.chipRow}>
                {PHYSIO_RESULTS.map(opt => {
                  const active = results === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setResults(opt.value)}>
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : (
            <View style={styles.card}>
              <View style={styles.switchRow}>
                <View style={styles.switchLabelGroup}>
                  <MaterialCommunityIcons
                    name="file-document-edit-outline"
                    size={18}
                    color="#0D6E7A"
                  />
                  <Text style={styles.sectionTitle}>Prescription</Text>
                </View>
                <Switch
                  value={includePrescription}
                  onValueChange={setIncludePrescription}
                  trackColor={{false: '#CBD5E1', true: '#99F6E4'}}
                  thumbColor={includePrescription ? '#0D6E7A' : '#F8FAFC'}
                />
              </View>

              {includePrescription ? (
                <View style={styles.rxWrap}>
                  <PrescriptionFormSection
                    onDataChange={setPrescriptionData}
                    hideFooter
                  />
                </View>
              ) : null}
            </View>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.btnDisabled]}
            disabled={submitting}
            onPress={handleSubmit}>
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Complete Consultation</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      <CalendarPickerModal
        visible={calendarOpen}
        theme="light"
        title="Consultation Date"
        initialDate={consultationDate}
        maxDate={getLocalDateString()}
        onSelectDate={d => {
          setConsultationDate(d);
          setCalendarOpen(false);
        }}
        onClose={() => setCalendarOpen(false)}
      />

      <TimePickerModal
        visible={timeOpen}
        title="Consultation Time"
        initialTime={consultationTime}
        onSelectTime={t => {
          setConsultationTime(t);
          setTimeOpen(false);
        }}
        onClose={() => setTimeOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#F1F5F9'},
  flex1: {flex: 1},
  scrollContent: {padding: 12, gap: 12},
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {flex: 1, gap: 2},
  headerTitle: {fontSize: 17, fontWeight: '800', color: '#0F172A'},
  headerSubtitle: {fontSize: 12.5, color: '#64748B'},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  rowTwo: {flexDirection: 'row', gap: 10},
  halfCol: {flex: 1, gap: 6},
  fieldGroup: {gap: 6},
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.4,
  },
  req: {color: '#EF4444'},
  pickerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
  },
  pickerBoxText: {fontSize: 13.5, fontWeight: '600', color: '#0F172A'},
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  textArea: {minHeight: 82},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  chipActive: {
    borderColor: '#0D6E7A',
    backgroundColor: '#0D6E7A',
  },
  chipText: {fontSize: 13, fontWeight: '600', color: '#334155'},
  chipTextActive: {color: '#FFFFFF'},
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchLabelGroup: {flexDirection: 'row', alignItems: 'center', gap: 8},
  sectionTitle: {fontSize: 15, fontWeight: '700', color: '#0F172A'},
  rxWrap: {marginTop: 6},
  submitBtn: {
    backgroundColor: '#0D6E7A',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {fontSize: 15, fontWeight: '700', color: '#FFFFFF'},
  btnDisabled: {opacity: 0.6},
});

