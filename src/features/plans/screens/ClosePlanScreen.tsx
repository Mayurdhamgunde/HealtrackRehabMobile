import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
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
import PrescriptionFormSection from '@/features/plans/components/PrescriptionFormSection';
import {
  closeTherapyPlan,
  getPlanDetailsById,
  type PrescriptionFormPayload,
} from '@/features/plans/api/plansRepository';
import type {RootStackParamList} from '@/app/navigation/types';

const CLOSURE_REASONS = [
  'Completed',
  'Incomplete',
  'Dropout',
  'Refer',
  'OPD',
] as const;

function getLocalTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  if (!y || !m || !d) return getLocalTodayIso();
  const base = new Date(y, m - 1, d);
  base.setDate(base.getDate() + days);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(base.getDate()).padStart(2, '0')}`;
}

function formatDDMMYYYY(iso?: string): string {
  if (!iso) return 'DD-MM-YYYY';
  const clean = iso.includes('T') ? iso.split('T')[0] : iso;
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

/**
 * Complete Therapy Plan screen matching Web `closePlan.tsx`:
 * - `Post-Care Prescription` card (Date, Weight, BP, Master Drug Search, Strength, M-A-E-N Phases, Notes)
 * - `Closure Information` card (`Closure Reason *`, `Closure Date *`, `Next Follow-up Date` auto +28d, `History of illness / Details`)
 * - Footer: `Cancel` + `Complete Plan` (`POST /plan/close/:planId`).
 */
export default function ClosePlanScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'ClosePlan'>>();
  const {planId, patientName: initialPatientName} = route.params;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [patientId, setPatientId] = useState('');
  const [patientName, setPatientName] = useState(initialPatientName || '');
  const [patientDiagnosis, setPatientDiagnosis] = useState('');
  const [therapyStart, setTherapyStart] = useState('');

  const [closureReason, setClosureReason] = useState<string>('');
  const [closureDate, setClosureDate] = useState<string>(getLocalTodayIso);
  const [nextVisitDate, setNextVisitDate] = useState<string>(() =>
    addDaysIso(getLocalTodayIso(), 28),
  );
  const [nextVisitTouched, setNextVisitTouched] = useState(false);
  const [closureDetails, setClosureDetails] = useState('');
  const [prescriptionData, setPrescriptionData] =
    useState<PrescriptionFormPayload | null>(null);

  const [reasonModalOpen, setReasonModalOpen] = useState(false);
  const [calendarTarget, setCalendarTarget] = useState<
    'closure_date' | 'next_visit_date' | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    getPlanDetailsById(planId)
      .then(details => {
        if (!mounted || !details) return;
        if (details.patient_id) setPatientId(details.patient_id);
        if (details.patient_name) setPatientName(details.patient_name);
        if (details.therapy_plan?.therapy_start) {
          setTherapyStart(details.therapy_plan.therapy_start);
        }
        if (details.therapy_plan?.patient_diagnosis) {
          setPatientDiagnosis(details.therapy_plan.patient_diagnosis);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [planId]);

  const handleClosureDateChange = (date: string) => {
    setClosureDate(date);
    if (!nextVisitTouched) {
      setNextVisitDate(addDaysIso(date, 28));
    }
    setCalendarTarget(null);
  };

  const handleClosePlan = async () => {
    if (!closureReason) {
      Alert.alert('Required Field', 'Please select a closure reason.');
      return;
    }

    if (closureDate && therapyStart) {
      const startIso = therapyStart.includes('T')
        ? therapyStart.split('T')[0]
        : therapyStart;
      if (closureDate < startIso) {
        Alert.alert(
          'Invalid Closure Date',
          'Closure date cannot be before therapy start date.',
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const hasMeds = Boolean(
        prescriptionData && prescriptionData.medications?.length > 0,
      );

      const res = await closeTherapyPlan(planId, {
        closure_reason: closureReason,
        closure_details: closureDetails.trim(),
        final_remarks: '',
        treatment_outcome: '',
        follow_up_recommendations: '',
        closure_date: closureDate,
        next_visit_date: nextVisitDate || undefined,
        prescription: hasMeds
          ? {
              vitals: {
                weight: prescriptionData!.weight || '',
                bp: prescriptionData!.bp || '',
              },
              notes: prescriptionData!.notes || '',
              medications: prescriptionData!.medications,
              prescriptionDate: prescriptionData!.prescriptionDate,
              diagnosis: patientDiagnosis || 'Post-Plan Care Prescription',
            }
          : null,
      });

      if (res.success) {
        Alert.alert('Success', 'Therapy plan completed successfully.', [
          {text: 'OK', onPress: () => navigation.goBack()},
        ]);
      } else {
        Alert.alert(
          'Failed',
          res.message || 'Failed to complete therapy plan.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Complete Therapy Plan" />
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color="#007B8E" />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Complete Therapy Plan" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            {paddingBottom: Math.max(insets.bottom + 48, 84)},
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {patientName ? (
            <View style={styles.patientBadgeRow}>
              <View style={styles.patientBadge}>
                <MaterialCommunityIcons
                  name="account-circle-outline"
                  size={16}
                  color="#007B8E"
                />
                <Text style={styles.patientBadgeText}>{patientName}</Text>
              </View>
            </View>
          ) : null}

          {/* Card 1: Post-Care Prescription (matches Web left/top card) */}
          <View style={styles.card}>
            <View style={styles.accentCardHeader}>
              <View style={styles.accentBar} />
              <Text style={styles.cardTitle}>Post-Care Prescription</Text>
            </View>
            <PrescriptionFormSection
              planId={planId}
              patientId={patientId}
              hideFooter
              onDataChange={data => setPrescriptionData(data)}
            />
          </View>

          {/* Card 2: Closure Information (matches Web right/second card) */}
          <View style={styles.card}>
            <View style={styles.accentCardHeader}>
              <View style={styles.accentBar} />
              <Text style={styles.cardTitle}>Closure Information</Text>
            </View>

            <View style={styles.row}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>CLOSURE REASON *</Text>
                <TouchableOpacity
                  style={styles.selector}
                  onPress={() => setReasonModalOpen(true)}>
                  <Text
                    style={
                      closureReason ? styles.selectorText : styles.placeholderText
                    }
                    numberOfLines={1}>
                    {closureReason || 'Select a reason'}
                  </Text>
                  <MaterialCommunityIcons
                    name="chevron-down"
                    size={16}
                    color="#64748B"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.colHalf}>
                <Text style={styles.label}>CLOSURE DATE *</Text>
                <TouchableOpacity
                  style={styles.selector}
                  onPress={() => setCalendarTarget('closure_date')}>
                  <Text style={styles.selectorText}>
                    {formatDDMMYYYY(closureDate)}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-blank-outline"
                    size={16}
                    color="#475569"
                  />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.label}>NEXT FOLLOW-UP DATE</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setCalendarTarget('next_visit_date')}>
              <Text style={styles.selectorText}>
                {formatDDMMYYYY(nextVisitDate)}
              </Text>
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={16}
                color="#475569"
              />
            </TouchableOpacity>

            <Text style={styles.label}>HISTORY OF ILLNESS / DETAILS</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={closureDetails}
              onChangeText={setClosureDetails}
              placeholder="Additional details about closure"
              placeholderTextColor="#94A3B8"
              multiline
            />
          </View>

          {/* Footer Buttons matching Web */}
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => navigation.goBack()}
              disabled={submitting}>
              <MaterialCommunityIcons name="close" size={15} color="#DC2626" />
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitBtn, submitting && styles.btnDisabled]}
              onPress={handleClosePlan}
              disabled={submitting}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.submitBtnText}>Complete Plan</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Reason Picker */}
      <Modal
        visible={reasonModalOpen}
        transparent
        navigationBarTranslucent={false}
        animationType="fade"
        onRequestClose={() => setReasonModalOpen(false)}>
        <Pressable
          style={styles.overlay}
          onPress={() => setReasonModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Closure Reason</Text>
            {CLOSURE_REASONS.map(r => (
              <TouchableOpacity
                key={r}
                style={styles.modalOption}
                onPress={() => {
                  setClosureReason(r);
                  setReasonModalOpen(false);
                }}>
                <Text
                  style={[
                    styles.modalOptionText,
                    closureReason === r && styles.modalOptionActive,
                  ]}>
                  {r}
                </Text>
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <CalendarPickerModal
        visible={calendarTarget !== null}
        theme="light"
        title={
          calendarTarget === 'closure_date'
            ? 'Closure Date'
            : 'Next Follow-up Date'
        }
        initialDate={
          calendarTarget === 'closure_date' ? closureDate : nextVisitDate
        }
        onSelectDate={date => {
          if (calendarTarget === 'closure_date') {
            handleClosureDateChange(date);
          } else if (calendarTarget === 'next_visit_date') {
            setNextVisitTouched(true);
            setNextVisitDate(date);
            setCalendarTarget(null);
          }
        }}
        onClose={() => setCalendarTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F8FAFC'},
  flex: {flex: 1},
  loaderWrap: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  scrollContent: {padding: 16, gap: 14},
  patientBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  patientBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E0F2F5',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  patientBadgeText: {fontSize: 13, fontWeight: '700', color: '#007B8E'},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  accentCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  accentBar: {
    width: 3,
    height: 16,
    borderRadius: 2,
    backgroundColor: '#007B8E',
  },
  cardTitle: {fontSize: 15.5, fontWeight: '700', color: '#0F172A'},
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 10,
    marginBottom: 5,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 10,
    minHeight: 42,
  },
  selectorText: {fontSize: 13.5, fontWeight: '600', color: '#0F172A'},
  placeholderText: {fontSize: 13.5, color: '#94A3B8'},
  row: {flexDirection: 'row', gap: 10},
  colHalf: {flex: 1},
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
  },
  textArea: {minHeight: 86, textAlignVertical: 'top'},
  footerRow: {flexDirection: 'row', gap: 10, marginTop: 4},
  cancelBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FFFFFF',
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {fontSize: 13.5, fontWeight: '700', color: '#DC2626'},
  submitBtn: {
    flex: 1.4,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#007B8E',
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {opacity: 0.65},
  submitBtnText: {fontSize: 13.5, fontWeight: '700', color: '#FFFFFF'},
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16},
  modalTitle: {fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 8},
  modalOption: {paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9'},
  modalOptionText: {fontSize: 14, color: '#0F172A', fontWeight: '600'},
  modalOptionActive: {color: '#007B8E', fontWeight: '800'},
});
