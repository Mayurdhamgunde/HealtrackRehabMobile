import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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
import BackTopTab from '@/components/common/BackTopTab';
import {
  getRehabIntake,
  saveRehabIntake,
  type RehabIntakeData,
} from '@/features/assessments/api/assessmentRepository';
import type {RootStackParamList} from '@/app/navigation/types';

const ADMISSION_TYPES = ['Voluntary', 'Involuntary', 'Court Ordered'];
const ACCOMPANYING_PERSONS = ['Spouse', 'Parent', 'Sibling', 'Friend', 'Self', 'Other'];
const PRIMARY_SUBSTANCES = [
  'Alcohol',
  'Opioids',
  'Cannabis',
  'Sedatives / Benzos',
  'Stimulants',
  'Multiple',
  'Other',
];
const FREQUENCIES = ['Daily', '4-6 times/week', '1-3 times/week', 'Occasional'];
const ROUTES = ['Oral', 'Smoking / Inhalation', 'Injection (IV/IM)', 'Nasal / Snorting'];
const PSYCH_DIAGNOSES = [
  'Depression',
  'Anxiety Disorder',
  'Bipolar Disorder',
  'Psychosis',
  'PTSD',
  'None',
];
const EMPLOYMENT_STATUSES = [
  'Employed Full-Time',
  'Employed Part-Time',
  'Unemployed',
  'Student',
  'Retired',
];
const LIVING_ARRANGEMENTS = ['With Family', 'Living Alone', 'With Friends', 'Homeless / Unstable'];
const RECOVERY_GOALS = [
  'Total Abstinence',
  'Harm Reduction',
  'Family Reconnection',
  'Physical Health Recovery',
];

export default function RehabIntakeScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'RehabIntake'>>();
  const {patientId, patientName} = route.params;

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState<RehabIntakeData>({
    admission_type: 'Voluntary',
    accompanying_person: 'Parent',
    primary_substance: 'Alcohol',
    secondary_substances: '',
    age_first_use: '',
    frequency_30_days: 'Daily',
    route_of_admin: 'Oral',
    last_use_date: new Date().toISOString().split('T')[0],
    last_use_time: '12:00',
    severe_withdrawal: 'No',
    physical_medical_conditions: '',
    prescription_medications: '',
    mental_health_diagnosis: [],
    mental_health_other: '',
    previous_rehab: 'No',
    previous_rehab_count: '',
    history_self_harm: 'No',
    cage_cut_down: 'No',
    cage_annoyed: 'No',
    cage_guilty: 'No',
    cage_eye_opener: 'No',
    cage_family_problems: 'No',
    employment_status: 'Unemployed',
    live_with_whom: 'With Family',
    readiness_scale: '8',
    primary_goal: 'Total Abstinence',
  });

  const loadExistingIntake = useCallback(async () => {
    try {
      const existing = await getRehabIntake(patientId);
      if (existing && Object.keys(existing).length > 0) {
        setFormData(prev => ({...prev, ...existing}));
      }
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    loadExistingIntake();
  }, [loadExistingIntake]);

  const updateField = (field: keyof RehabIntakeData, value: any) => {
    setFormData(prev => ({...prev, [field]: value}));
  };

  const toggleDiagnosis = (diag: string) => {
    const list = formData.mental_health_diagnosis || [];
    if (list.includes(diag)) {
      updateField(
        'mental_health_diagnosis',
        list.filter(d => d !== diag),
      );
    } else {
      updateField('mental_health_diagnosis', [...list, diag]);
    }
  };

  const handleSaveProgress = async (silent = false) => {
    setSaving(true);
    try {
      const res = await saveRehabIntake(patientId, formData);
      if (res.success) {
        if (!silent) {
          Alert.alert('Saved', 'Rehab clinical intake progress has been saved.');
        }
        return true;
      } else {
        Alert.alert('Error', res.message || 'Failed to save intake.');
        return false;
      }
    } finally {
      setSaving(false);
    }
  };

  const handleFinalSubmit = async () => {
    setSaving(true);
    try {
      const res = await saveRehabIntake(patientId, {
        ...formData,
        submitted_at: new Date().toISOString(),
      });
      if (res.success) {
        Alert.alert('Intake Completed', 'Rehab clinical intake assessment completed and saved.', [
          {
            text: 'Return to Patient',
            onPress: () => navigation.goBack(),
          },
        ]);
      } else {
        Alert.alert('Submission Error', res.message || 'Could not complete intake.');
      }
    } finally {
      setSaving(false);
    }
  };

  const nextStep = async () => {
    await handleSaveProgress(true);
    if (step < 5) {
      setStep(prev => prev + 1);
    }
  };

  const prevStep = () => {
    if (step > 1) {
      setStep(prev => prev - 1);
    }
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName={`Intake: ${patientName || 'Patient'}`} />

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading existing clinical intake...</Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* Step Progress Indicator */}
            <View style={styles.stepperCard}>
              <View style={styles.stepperHeader}>
                <Text style={styles.stepCounterText}>Step {step} of 5</Text>
                <Text style={styles.stepTitleText}>
                  {step === 1 && 'Admission & Accompanying'}
                  {step === 2 && 'Substance Use History'}
                  {step === 3 && 'Medical & Psychiatric'}
                  {step === 4 && 'CAGE Clinical Screening'}
                  {step === 5 && 'Goals & Recovery Readiness'}
                </Text>
              </View>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, {width: `${(step / 5) * 100}%`}]} />
              </View>
            </View>

            {/* Step 1: Admission & Accompanying */}
            {step === 1 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Admission Details</Text>

                <Text style={styles.label}>Admission Type</Text>
                <View style={styles.chipRow}>
                  {ADMISSION_TYPES.map(type => (
                    <TouchableOpacity
                      key={type}
                      style={[styles.chip, formData.admission_type === type && styles.chipActive]}
                      onPress={() => updateField('admission_type', type)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.admission_type === type && styles.chipTextActive,
                        ]}>
                        {type}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Accompanying Person</Text>
                <View style={styles.chipRow}>
                  {ACCOMPANYING_PERSONS.map(person => (
                    <TouchableOpacity
                      key={person}
                      style={[
                        styles.chip,
                        formData.accompanying_person === person && styles.chipActive,
                      ]}
                      onPress={() => updateField('accompanying_person', person)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.accompanying_person === person && styles.chipTextActive,
                        ]}>
                        {person}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Step 2: Substance Use History */}
            {step === 2 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Substance Use History</Text>

                <Text style={styles.label}>Primary Substance</Text>
                <View style={styles.chipRow}>
                  {PRIMARY_SUBSTANCES.map(sub => (
                    <TouchableOpacity
                      key={sub}
                      style={[styles.chip, formData.primary_substance === sub && styles.chipActive]}
                      onPress={() => updateField('primary_substance', sub)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.primary_substance === sub && styles.chipTextActive,
                        ]}>
                        {sub}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Secondary Substance(s)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Nicotine, Cannabis"
                  placeholderTextColor="#8E8E93"
                  value={formData.secondary_substances}
                  onChangeText={val => updateField('secondary_substances', val)}
                />

                <View style={styles.row}>
                  <View style={styles.halfField}>
                    <Text style={styles.label}>Age of First Use</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. 18"
                      placeholderTextColor="#8E8E93"
                      keyboardType="numeric"
                      value={formData.age_first_use}
                      onChangeText={val => updateField('age_first_use', val)}
                    />
                  </View>
                  <View style={styles.halfField}>
                    <Text style={styles.label}>Last Use Date</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#8E8E93"
                      value={formData.last_use_date}
                      onChangeText={val => updateField('last_use_date', val)}
                    />
                  </View>
                </View>

                <Text style={styles.label}>Frequency in Past 30 Days</Text>
                <View style={styles.chipRow}>
                  {FREQUENCIES.map(freq => (
                    <TouchableOpacity
                      key={freq}
                      style={[styles.chip, formData.frequency_30_days === freq && styles.chipActive]}
                      onPress={() => updateField('frequency_30_days', freq)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.frequency_30_days === freq && styles.chipTextActive,
                        ]}>
                        {freq}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Route of Administration</Text>
                <View style={styles.chipRow}>
                  {ROUTES.map(routeVal => (
                    <TouchableOpacity
                      key={routeVal}
                      style={[styles.chip, formData.route_of_admin === routeVal && styles.chipActive]}
                      onPress={() => updateField('route_of_admin', routeVal)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.route_of_admin === routeVal && styles.chipTextActive,
                        ]}>
                        {routeVal}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Severe Withdrawal History (Seizures / DTs)?</Text>
                <View style={styles.chipRow}>
                  {['No', 'Yes'].map(opt => (
                    <TouchableOpacity
                      key={opt}
                      style={[
                        styles.chip,
                        formData.severe_withdrawal === opt && styles.chipActive,
                      ]}
                      onPress={() => updateField('severe_withdrawal', opt)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.severe_withdrawal === opt && styles.chipTextActive,
                        ]}>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Step 3: Medical & Psychiatric History */}
            {step === 3 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Medical & Psychiatric History</Text>

                <Text style={styles.label}>Physical / Medical Conditions</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="e.g. Hypertension, Hepatitis, Diabetes"
                  placeholderTextColor="#8E8E93"
                  multiline
                  value={formData.physical_medical_conditions}
                  onChangeText={val => updateField('physical_medical_conditions', val)}
                />

                <Text style={styles.label}>Prescription Medications Currently Taking</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Medication names and doses"
                  placeholderTextColor="#8E8E93"
                  value={formData.prescription_medications}
                  onChangeText={val => updateField('prescription_medications', val)}
                />

                <Text style={styles.label}>Co-occurring Mental Health Diagnoses</Text>
                <View style={styles.chipRow}>
                  {PSYCH_DIAGNOSES.map(diag => {
                    const selected = formData.mental_health_diagnosis?.includes(diag);
                    return (
                      <TouchableOpacity
                        key={diag}
                        style={[styles.chip, selected && styles.chipActive]}
                        onPress={() => toggleDiagnosis(diag)}>
                        <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                          {diag}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.label}>Previous Rehabilitation Admissions?</Text>
                <View style={styles.chipRow}>
                  {['No', 'Yes'].map(opt => (
                    <TouchableOpacity
                      key={opt}
                      style={[styles.chip, formData.previous_rehab === opt && styles.chipActive]}
                      onPress={() => updateField('previous_rehab', opt)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.previous_rehab === opt && styles.chipTextActive,
                        ]}>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {formData.previous_rehab === 'Yes' && (
                  <View style={styles.subField}>
                    <Text style={styles.label}>Number of Previous Rehabs</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. 1 or 2"
                      placeholderTextColor="#8E8E93"
                      keyboardType="numeric"
                      value={formData.previous_rehab_count}
                      onChangeText={val => updateField('previous_rehab_count', val)}
                    />
                  </View>
                )}

                <Text style={styles.label}>History of Self-Harm or Suicidal Ideation?</Text>
                <View style={styles.chipRow}>
                  {['No', 'Yes'].map(opt => (
                    <TouchableOpacity
                      key={opt}
                      style={[
                        styles.chip,
                        formData.history_self_harm === opt && styles.chipActive,
                      ]}
                      onPress={() => updateField('history_self_harm', opt)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.history_self_harm === opt && styles.chipTextActive,
                        ]}>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Step 4: CAGE Clinical Screening */}
            {step === 4 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>CAGE Addiction Screening Questionnaire</Text>
                <Text style={styles.helperText}>
                  Standard clinical 4-item screening questionnaire for chemical dependency.
                </Text>

                <View style={styles.cageItem}>
                  <Text style={styles.cageQuestion}>
                    1. Have you ever felt you should <Text style={styles.bold}>Cut down</Text> on
                    your drinking or drug use?
                  </Text>
                  <View style={styles.cageToggleRow}>
                    {['No', 'Yes'].map(opt => (
                      <TouchableOpacity
                        key={opt}
                        style={[styles.chip, formData.cage_cut_down === opt && styles.chipActive]}
                        onPress={() => updateField('cage_cut_down', opt)}>
                        <Text
                          style={[
                            styles.chipText,
                            formData.cage_cut_down === opt && styles.chipTextActive,
                          ]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.cageItem}>
                  <Text style={styles.cageQuestion}>
                    2. Have people <Text style={styles.bold}>Annoyed</Text> you by criticizing your
                    use?
                  </Text>
                  <View style={styles.cageToggleRow}>
                    {['No', 'Yes'].map(opt => (
                      <TouchableOpacity
                        key={opt}
                        style={[styles.chip, formData.cage_annoyed === opt && styles.chipActive]}
                        onPress={() => updateField('cage_annoyed', opt)}>
                        <Text
                          style={[
                            styles.chipText,
                            formData.cage_annoyed === opt && styles.chipTextActive,
                          ]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.cageItem}>
                  <Text style={styles.cageQuestion}>
                    3. Have you ever felt bad or <Text style={styles.bold}>Guilty</Text> about your
                    use?
                  </Text>
                  <View style={styles.cageToggleRow}>
                    {['No', 'Yes'].map(opt => (
                      <TouchableOpacity
                        key={opt}
                        style={[styles.chip, formData.cage_guilty === opt && styles.chipActive]}
                        onPress={() => updateField('cage_guilty', opt)}>
                        <Text
                          style={[
                            styles.chipText,
                            formData.cage_guilty === opt && styles.chipTextActive,
                          ]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.cageItem}>
                  <Text style={styles.cageQuestion}>
                    4. Have you ever used first thing in the morning (
                    <Text style={styles.bold}>Eye-opener</Text>)?
                  </Text>
                  <View style={styles.cageToggleRow}>
                    {['No', 'Yes'].map(opt => (
                      <TouchableOpacity
                        key={opt}
                        style={[styles.chip, formData.cage_eye_opener === opt && styles.chipActive]}
                        onPress={() => updateField('cage_eye_opener', opt)}>
                        <Text
                          style={[
                            styles.chipText,
                            formData.cage_eye_opener === opt && styles.chipTextActive,
                          ]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>
            )}

            {/* Step 5: Social, Goals & Recovery Readiness */}
            {step === 5 && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Social & Recovery Goals</Text>

                <Text style={styles.label}>Living Arrangement</Text>
                <View style={styles.chipRow}>
                  {LIVING_ARRANGEMENTS.map(living => (
                    <TouchableOpacity
                      key={living}
                      style={[styles.chip, formData.live_with_whom === living && styles.chipActive]}
                      onPress={() => updateField('live_with_whom', living)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.live_with_whom === living && styles.chipTextActive,
                        ]}>
                        {living}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Employment Status</Text>
                <View style={styles.chipRow}>
                  {EMPLOYMENT_STATUSES.map(emp => (
                    <TouchableOpacity
                      key={emp}
                      style={[
                        styles.chip,
                        formData.employment_status === emp && styles.chipActive,
                      ]}
                      onPress={() => updateField('employment_status', emp)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.employment_status === emp && styles.chipTextActive,
                        ]}>
                        {emp}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Readiness for Recovery (Scale: 1 to 10)</Text>
                <View style={styles.scaleRow}>
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'].map(val => (
                    <TouchableOpacity
                      key={val}
                      style={[
                        styles.scaleBtn,
                        formData.readiness_scale === val && styles.scaleBtnActive,
                      ]}
                      onPress={() => updateField('readiness_scale', val)}>
                      <Text
                        style={[
                          styles.scaleBtnText,
                          formData.readiness_scale === val && styles.scaleBtnTextActive,
                        ]}>
                        {val}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.label}>Primary Recovery Goal</Text>
                <View style={styles.chipRow}>
                  {RECOVERY_GOALS.map(goal => (
                    <TouchableOpacity
                      key={goal}
                      style={[styles.chip, formData.primary_goal === goal && styles.chipActive]}
                      onPress={() => updateField('primary_goal', goal)}>
                      <Text
                        style={[
                          styles.chipText,
                          formData.primary_goal === goal && styles.chipTextActive,
                        ]}>
                        {goal}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Stepper Navigation Buttons */}
            <View style={styles.footerRow}>
              {step > 1 ? (
                <TouchableOpacity style={styles.backBtn} onPress={prevStep} activeOpacity={0.7}>
                  <MaterialCommunityIcons name="chevron-left" size={20} color="#007B8E" />
                  <Text style={styles.backBtnText}>Previous</Text>
                </TouchableOpacity>
              ) : (
                <View />
              )}

              <TouchableOpacity
                style={styles.saveDraftBtn}
                onPress={() => handleSaveProgress(false)}
                disabled={saving}>
                <MaterialCommunityIcons name="content-save-outline" size={18} color="#475569" />
                <Text style={styles.saveDraftText}>Save Draft</Text>
              </TouchableOpacity>

              {step < 5 ? (
                <TouchableOpacity style={styles.nextBtn} onPress={nextStep} activeOpacity={0.8}>
                  <Text style={styles.nextBtnText}>Next</Text>
                  <MaterialCommunityIcons name="chevron-right" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.nextBtn, styles.finalSubmitBtn]}
                  onPress={handleFinalSubmit}
                  disabled={saving}
                  activeOpacity={0.8}>
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="check-all" size={20} color="#FFFFFF" />
                      <Text style={styles.nextBtnText}>Complete Intake</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7F9',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 10,
  },
  stepperCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  stepperHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  stepCounterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
    textTransform: 'uppercase',
  },
  stepTitleText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  progressBarBg: {
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: 6,
    backgroundColor: '#007B8E',
    borderRadius: 3,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginTop: 12,
    marginBottom: 6,
  },
  helperText: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 14,
    lineHeight: 16,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  textArea: {
    minHeight: 65,
    textAlignVertical: 'top',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  halfField: {
    flex: 1,
  },
  subField: {
    marginTop: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  chipActive: {
    borderColor: '#007B8E',
    backgroundColor: '#007B8E',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  cageItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cageQuestion: {
    fontSize: 13,
    color: '#1E293B',
    lineHeight: 18,
    marginBottom: 8,
  },
  bold: {
    fontWeight: '700',
    color: '#007B8E',
  },
  cageToggleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  scaleBtn: {
    width: 28,
    height: 32,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  scaleBtnActive: {
    borderColor: '#007B8E',
    backgroundColor: '#007B8E',
  },
  scaleBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  scaleBtnTextActive: {
    color: '#FFFFFF',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    gap: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#E0F2F5',
    gap: 4,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#007B8E',
  },
  saveDraftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    gap: 4,
  },
  saveDraftText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007B8E',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    gap: 4,
  },
  finalSubmitBtn: {
    backgroundColor: '#16A34A',
  },
  nextBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

