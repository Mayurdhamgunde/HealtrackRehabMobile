import React, {useCallback, useEffect, useMemo, useState} from 'react';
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
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import TimePickerModal from '@/components/common/TimePickerModal';
import {useAppSelector} from '@/app/store/hooks';
import {
  getDepartmentMembers,
  getDepartments,
  type Department,
  type DepartmentMember,
} from '@/features/patients/api/patientRepository';
import PrescriptionFormSection from '@/features/plans/components/PrescriptionFormSection';
import type {PrescriptionFormPayload} from '@/features/plans/api/plansRepository';
import type {RootStackParamList} from '@/app/navigation/types';
import {
  editAftercareSession,
  editManualSession,
  getSessionDetails,
  type AftercareTeamInfo,
  type ClinicalObservationsData,
  type RehabIndicatorsData,
} from '../api/sessionsRepository';
import {
  ClinicalObservationsCard,
  RecoveryDomainScoresCard,
  RehabIndicatorsCard,
  SessionCardTitle,
  toggleWithdrawalSymptom,
} from '../components/SessionFormControls';
import {
  EMPTY_RECOVERY_DOMAIN_SCORES,
  calculateDurationMinutes,
  formatLocalTime12h,
  formatShortDate,
  getLocalDateString,
  parseTimeHHMM,
  type RecoveryDomainKey,
  type RecoveryDomainScores,
} from '../utils/sessionConstants';

type CareTeamPickerKind =
  | 'physDept'
  | 'physDoc'
  | 'counsDept'
  | 'counsDoc'
  | null;

/**
 * Edit Session / Reschedule Aftercare / Edit Follow-up screen
 * (mirrors web editSession.tsx across all 3 modes).
 */
export default function EditSessionScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'EditSession'>>();
  const insets = useSafeAreaInsets();
  const {sessionId} = route.params;
  const user = useAppSelector(state => state.session.user);
  const isPhysiotherapy =
    user?.organizationIndustry?.toLowerCase().trim() === 'physiotherapy';

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [sessionNumber, setSessionNumber] = useState('1');
  const [sessionType, setSessionType] = useState('Individual');
  const [originalStatus, setOriginalStatus] = useState('');
  const [aftercareTeam, setAftercareTeam] = useState<AftercareTeamInfo | null>(
    null,
  );
  const [patientId, setPatientId] = useState<string | undefined>(undefined);

  const [issueDealtWith, setIssueDealtWith] = useState('');
  const [counselorImpression, setCounselorImpression] = useState('');
  const [therepyDate, setTherepyDate] = useState(getLocalDateString);
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  // Follow-up review fields
  const [patientComplaints, setPatientComplaints] = useState('');
  const [issuesAddressed, setIssuesAddressed] = useState('');
  const [recoveryStatus, setRecoveryStatus] = useState('');
  const [otherCommunication, setOtherCommunication] = useState('');
  const [domainScores, setDomainScores] = useState<RecoveryDomainScores>({
    ...EMPTY_RECOVERY_DOMAIN_SCORES,
  });

  // Observations & indicators
  const [clinicalObservations, setClinicalObservations] =
    useState<ClinicalObservationsData>({
      withdrawal_symptoms: ['none'],
      appetite: null,
      physical_appearance: null,
    });
  const [rehabIndicators, setRehabIndicators] = useState<RehabIndicatorsData>({
    craving_intensity: null,
    behavioural_compliance: null,
    emotional_stability: null,
    sleep_quality: null,
    session_impression: null,
  });

  // Timing / meet / action for Aftercare & Follow-up
  const [actionType, setActionType] = useState('completed');
  const [typeOfMeet, setTypeOfMeet] = useState('');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:30');
  const [timeFieldTarget, setTimeFieldTarget] = useState<
    'start' | 'end' | null
  >(null);

  // Prescription (optional on Aftercare/Follow-up edit)
  const [includePrescription, setIncludePrescription] = useState(false);
  const [initialPrescription, setInitialPrescription] = useState<any>(null);
  const [prescriptionData, setPrescriptionData] =
    useState<PrescriptionFormPayload | null>(null);

  // Scheduled aftercare team reassignment
  const [departments, setDepartments] = useState<Department[]>([]);
  const [physDeptId, setPhysDeptId] = useState('');
  const [physDocs, setPhysDocs] = useState<DepartmentMember[]>([]);
  const [selectedPhysician, setSelectedPhysician] = useState('');
  const [counsDeptId, setCounsDeptId] = useState('');
  const [counsDocs, setCounsDocs] = useState<DepartmentMember[]>([]);
  const [selectedCounsellor, setSelectedCounsellor] = useState('');
  const [openPicker, setOpenPicker] = useState<CareTeamPickerKind>(null);

  const isScheduledAftercare =
    sessionType === 'Aftercare' && originalStatus.toLowerCase() === 'scheduled';
  const isFollowUp = sessionType === 'Follow-up';
  const isAftercareOrFollowUp =
    sessionType === 'Aftercare' || sessionType === 'Follow-up';
  const showAdvancedClinical =
    !isScheduledAftercare &&
    !isFollowUp &&
    (sessionType === 'Individual' || sessionType === 'Aftercare');

  const fetchDetails = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getSessionDetails(sessionId);
      if (!data?.session) {
        Alert.alert('Error', 'Failed to load session details.');
        navigation.goBack();
        return;
      }
      const s = data.session;
      setPatientId(s.patient_id || data.patient?._id);
      setSessionNumber(String(s.session_number ?? 1));
      setSessionType(s.therepy_type || 'Individual');
      setOriginalStatus(s.status || '');
      setAftercareTeam(s.aftercare_team || null);
      setIssueDealtWith(s.issue_dealt_with || '');
      setCounselorImpression(s.counselor_impression || '');
      setTherepyDate(
        s.therepy_date ? s.therepy_date.split('T')[0] : getLocalDateString(),
      );
      setPatientComplaints(s.patient_complaints || '');
      setIssuesAddressed(s.issues_addressed || '');
      setRecoveryStatus(s.recovery_status || '');
      setOtherCommunication(s.other_communication || '');

      setDomainScores({
        alcohol_drug_free: s.recovery_domain_scores?.alcohol_drug_free ?? 0,
        physical_well_being: s.recovery_domain_scores?.physical_well_being ?? 0,
        family_relationships: s.recovery_domain_scores?.family_relationships ?? 0,
        crime_free_status: s.recovery_domain_scores?.crime_free_status ?? 0,
        gainfully_employed: s.recovery_domain_scores?.gainfully_employed ?? 0,
        financial_stability: s.recovery_domain_scores?.financial_stability ?? 0,
      });

      setClinicalObservations({
        withdrawal_symptoms:
          s.clinical_observations?.withdrawal_symptoms?.length
            ? s.clinical_observations.withdrawal_symptoms
            : ['none'],
        appetite: s.clinical_observations?.appetite || null,
        physical_appearance:
          s.clinical_observations?.physical_appearance || null,
      });

      setRehabIndicators({
        craving_intensity: s.rehab_indicators?.craving_intensity || null,
        behavioural_compliance:
          s.rehab_indicators?.behavioural_compliance || null,
        emotional_stability: s.rehab_indicators?.emotional_stability || null,
        sleep_quality: s.rehab_indicators?.sleep_quality || null,
        session_impression: s.rehab_indicators?.session_impression || null,
      });

      const normAction = ['completed', 'No Show', 'Cancelled'].find(
        opt => opt.toLowerCase() === (s.status || '').toLowerCase(),
      );
      setActionType(normAction || 'completed');
      setTypeOfMeet(s.Typeofmeet || s.typeOfMeet || '');
      setStartTime(
        parseTimeHHMM(s.session_start_time || s.therepy_start_time) || '10:00',
      );
      setEndTime(
        parseTimeHHMM(s.session_end_time || s.therepy_end_time) || '10:30',
      );

      if (data.prescription?.medications?.length > 0) {
        setIncludePrescription(true);
        setInitialPrescription(data.prescription);
      }
    } catch {
      Alert.alert('Error', 'Failed to load session details.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }, [navigation, sessionId]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  useEffect(() => {
    if (!isScheduledAftercare) return;
    getDepartments()
      .then(setDepartments)
      .catch(err => console.warn('Failed to load departments:', err));
  }, [isScheduledAftercare]);

  useEffect(() => {
    if (!isScheduledAftercare || departments.length === 0 || !aftercareTeam) {
      return;
    }
    const targetPhysId = aftercareTeam.physician_id;
    const targetCounsId = aftercareTeam.counsellor_id;

    Promise.all(
      departments.map(d => getDepartmentMembers(d._id).catch(() => [])),
    ).then(memberLists => {
      memberLists.forEach((members, idx) => {
        const deptId = departments[idx]._id;
        if (
          targetPhysId &&
          members.some(m => String(m._id) === String(targetPhysId))
        ) {
          setPhysDeptId(deptId);
          setPhysDocs(members);
          setSelectedPhysician(String(targetPhysId));
        }
        if (
          targetCounsId &&
          members.some(m => String(m._id) === String(targetCounsId))
        ) {
          setCounsDeptId(deptId);
          setCounsDocs(members);
          setSelectedCounsellor(String(targetCounsId));
        }
      });
    });
  }, [isScheduledAftercare, departments, aftercareTeam]);

  const handlePhysDeptSelect = async (deptId: string) => {
    setPhysDeptId(deptId);
    setSelectedPhysician('');
    if (!deptId) {
      setPhysDocs([]);
      return;
    }
    const members = await getDepartmentMembers(deptId).catch(() => []);
    setPhysDocs(members);
  };

  const handleCounsDeptSelect = async (deptId: string) => {
    setCounsDeptId(deptId);
    setSelectedCounsellor('');
    if (!deptId) {
      setCounsDocs([]);
      return;
    }
    const members = await getDepartmentMembers(deptId).catch(() => []);
    setCounsDocs(members);
  };

  const totalDomainScore = useMemo(
    () =>
      Object.values(domainScores).reduce((sum, v) => sum + Number(v || 0), 0),
    [domainScores],
  );

  const handleDomainScoreChange = (field: RecoveryDomainKey, value: number) => {
    setDomainScores(prev => ({...prev, [field]: value}));
  };

  const handleUpdate = async () => {
    if (isScheduledAftercare) {
      if (!selectedPhysician || !selectedCounsellor) {
        Alert.alert('Required', 'Both Physician and Counsellor are required.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isAftercareOrFollowUp) {
        const startDateTime = new Date(`${therepyDate}T${startTime}:00`);
        const endDateTime = new Date(`${therepyDate}T${endTime}:00`);
        const durationMinutes = calculateDurationMinutes(startTime, endTime);

        let rxPayload: Record<string, any> | null = null;
        if (
          includePrescription &&
          prescriptionData &&
          prescriptionData.medications?.length > 0
        ) {
          rxPayload = {
            vitals: {
              weight: prescriptionData.weight || '',
              bp: prescriptionData.bp || '',
            },
            medications: prescriptionData.medications,
            notes: prescriptionData.notes || '',
            diagnosis: sessionType || 'General Therapy',
          };
        }

        const payload: Record<string, any> = {
          session_start_time: startDateTime.toISOString(),
          session_end_time: endDateTime.toISOString(),
          manual_duration: durationMinutes,
          therepy_date: therepyDate,
          counselor_impression: counselorImpression,
          status: actionType,
          prescription: rxPayload ? JSON.stringify(rxPayload) : undefined,
        };

        if (sessionType === 'Aftercare') {
          payload.Typeofmeet = typeOfMeet;
          payload.rehab_indicators = rehabIndicators;
          payload.clinical_observations = clinicalObservations;
          if (isScheduledAftercare) {
            const pDoc = physDocs.find(d => d._id === selectedPhysician);
            const cDoc = counsDocs.find(d => d._id === selectedCounsellor);
            if (pDoc) {
              payload.physician_id = pDoc._id;
              payload.physician_name = `${pDoc.doctor_first_name} ${pDoc.doctor_last_name}`;
            }
            if (cDoc) {
              payload.counsellor_id = cDoc._id;
              payload.counsellor_name = `${cDoc.doctor_first_name} ${cDoc.doctor_last_name}`;
            }
          }
        }

        if (sessionType === 'Follow-up') {
          payload.patient_complaints = patientComplaints;
          payload.issues_addressed = issuesAddressed;
          payload.recovery_status = recoveryStatus;
          payload.other_communication = otherCommunication;
          payload.recovery_domain_scores = domainScores;
          payload.total_recovery_score = totalDomainScore;
        }

        await editAftercareSession(sessionId, payload);
      } else {
        const standardPayload: Record<string, any> = {
          session_number: parseInt(sessionNumber, 10) || 1,
          issue_dealt_with: issueDealtWith,
          counselor_impression: counselorImpression,
          therepy_date: therepyDate,
          clinical_observations: showAdvancedClinical
            ? clinicalObservations
            : null,
          rehab_indicators: showAdvancedClinical ? rehabIndicators : null,
          prescription: null,
        };
        if (sessionType === 'Individual' || sessionType === 'Family') {
          standardPayload.session_type = sessionType;
        }
        await editManualSession(sessionId, standardPayload);
      }

      Alert.alert('Success', 'Session updated successfully.');
      navigation.goBack();
    } catch (err: any) {
      Alert.alert(
        'Update Failed',
        err?.response?.data?.msg ||
          err?.response?.data?.error ||
          'Failed to update session.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderInlinePicker = (
    label: string,
    keyName: Exclude<CareTeamPickerKind, null>,
    display: string,
    items: {id: string; name: string}[],
    selectedId: string,
    onSelect: (id: string) => void,
  ) => {
    const isOpen = openPicker === keyName;
    return (
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{label}</Text>
        <TouchableOpacity
          style={styles.selectBox}
          onPress={() => setOpenPicker(isOpen ? null : keyName)}>
          <Text style={styles.selectBoxText} numberOfLines={1}>
            {display}
          </Text>
          <MaterialCommunityIcons
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={18}
            color="#64748B"
          />
        </TouchableOpacity>
        {isOpen ? (
          <View style={styles.dropdownMenu}>
            {items.map(it => (
              <TouchableOpacity
                key={it.id}
                style={[
                  styles.dropdownItem,
                  it.id === selectedId && styles.dropdownItemActive,
                ]}
                onPress={() => {
                  onSelect(it.id);
                  setOpenPicker(null);
                }}>
                <Text
                  style={[
                    styles.dropdownItemText,
                    it.id === selectedId && styles.dropdownItemTextActive,
                  ]}>
                  {it.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Edit Session" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#007B8E" />
        </View>
      </View>
    );
  }

  const headerTitle = isScheduledAftercare
    ? 'Reschedule Aftercare Session'
    : isFollowUp
      ? 'Edit Follow-up Session'
      : 'Edit Session Notes';

  return (
    <View style={styles.container}>
      <BackTopTab screenName={headerTitle} />
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {isScheduledAftercare ? (
            <View style={styles.card}>
              <SessionCardTitle title="Session Scheduling" />
              <Text style={styles.upperLabel}>
                SESSION DATE <Text style={styles.requiredStar}>*</Text>
              </Text>
              <TouchableOpacity
                style={styles.dateBtn}
                onPress={() => setDatePickerOpen(true)}>
                <Text style={styles.dateBtnText}>
                  {formatShortDate(therepyDate)}
                </Text>
                <MaterialCommunityIcons
                  name="calendar-outline"
                  size={16}
                  color="#64748B"
                />
              </TouchableOpacity>

              <View style={[styles.row2, styles.mt12]}>
                <View style={styles.flex1}>
                  <Text style={styles.label}>Start Time</Text>
                  <TouchableOpacity
                    style={[styles.input, styles.timePickerBtn]}
                    onPress={() => setTimeFieldTarget('start')}>
                    <Text style={styles.timePickerText}>
                      {formatLocalTime12h(startTime)}
                    </Text>
                    <MaterialCommunityIcons
                      name="clock-outline"
                      size={16}
                      color="#64748B"
                    />
                  </TouchableOpacity>
                </View>
                <View style={styles.flex1}>
                  <Text style={styles.label}>End Time</Text>
                  <TouchableOpacity
                    style={[styles.input, styles.timePickerBtn]}
                    onPress={() => setTimeFieldTarget('end')}>
                    <Text style={styles.timePickerText}>
                      {formatLocalTime12h(endTime)}
                    </Text>
                    <MaterialCommunityIcons
                      name="clock-outline"
                      size={16}
                      color="#64748B"
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.divider} />
              <SessionCardTitle title="Care Team Assignment" />

              {renderInlinePicker(
                'Physician Dept *',
                'physDept',
                departments.find(d => d._id === physDeptId)?.department_name ||
                  '-- Select --',
                departments.map(d => ({id: d._id, name: d.department_name})),
                physDeptId,
                handlePhysDeptSelect,
              )}

              {renderInlinePicker(
                'Assign Physician *',
                'physDoc',
                (() => {
                  const found = physDocs.find(d => d._id === selectedPhysician);
                  return found
                    ? `${found.doctor_first_name} ${found.doctor_last_name}`
                    : '-- Select --';
                })(),
                physDocs.map(d => ({
                  id: d._id,
                  name: `${d.doctor_first_name} ${d.doctor_last_name}`,
                })),
                selectedPhysician,
                setSelectedPhysician,
              )}

              {renderInlinePicker(
                'Counsellor Dept *',
                'counsDept',
                departments.find(d => d._id === counsDeptId)?.department_name ||
                  '-- Select --',
                departments.map(d => ({id: d._id, name: d.department_name})),
                counsDeptId,
                handleCounsDeptSelect,
              )}

              {renderInlinePicker(
                'Assign Counsellor *',
                'counsDoc',
                (() => {
                  const found = counsDocs.find(
                    d => d._id === selectedCounsellor,
                  );
                  return found
                    ? `${found.doctor_first_name} ${found.doctor_last_name}`
                    : '-- Select --';
                })(),
                counsDocs.map(d => ({
                  id: d._id,
                  name: `${d.doctor_first_name} ${d.doctor_last_name}`,
                })),
                selectedCounsellor,
                setSelectedCounsellor,
              )}
            </View>
          ) : (
            <>
              {isFollowUp ? (
                <>
                  <View style={styles.card}>
                    <SessionCardTitle title="Medical Review" />
                    <Text style={styles.upperLabel}>
                      PATIENT COMPLAINTS / FINDINGS
                    </Text>
                    <TextInput
                      style={styles.textarea}
                      multiline
                      textAlignVertical="top"
                      value={patientComplaints}
                      onChangeText={setPatientComplaints}
                      placeholder="Note physical symptoms, patient concerns..."
                      placeholderTextColor="#94A3B8"
                    />
                  </View>

                  <View style={styles.card}>
                    <SessionCardTitle title="Counselor Review" />
                    <Text style={styles.upperLabel}>
                      ISSUES ADDRESSED IN COUNSELLING
                    </Text>
                    <TextInput
                      style={styles.textarea}
                      multiline
                      textAlignVertical="top"
                      value={issuesAddressed}
                      onChangeText={setIssuesAddressed}
                    />
                    <Text style={[styles.upperLabel, styles.mt12]}>
                      RECOVERY STATUS: ABSTINENCE AND PROGRESS
                    </Text>
                    <TextInput
                      style={styles.textarea}
                      multiline
                      textAlignVertical="top"
                      value={recoveryStatus}
                      onChangeText={setRecoveryStatus}
                    />
                    <Text style={[styles.upperLabel, styles.mt12]}>
                      OTHER COMMUNICATION: CALLS, LETTERS, ETC.
                    </Text>
                    <TextInput
                      style={styles.textarea}
                      multiline
                      textAlignVertical="top"
                      value={otherCommunication}
                      onChangeText={setOtherCommunication}
                    />
                  </View>

                  <View style={styles.card}>
                    <SessionCardTitle title="Final Remarks / Impression" />
                    <Text style={styles.upperLabel}>COUNSELOR IMPRESSION</Text>
                    <TextInput
                      style={styles.textarea}
                      multiline
                      textAlignVertical="top"
                      value={counselorImpression}
                      onChangeText={setCounselorImpression}
                      placeholder="Final remarks or impression..."
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                </>
              ) : (
                <View style={styles.card}>
                  <SessionCardTitle title="Clinical Notes" />
                  <Text style={styles.upperLabel}>ISSUE DEALT WITH</Text>
                  <TextInput
                    style={[styles.textarea, styles.readOnlyTextarea]}
                    multiline
                    editable={false}
                    textAlignVertical="top"
                    value={issueDealtWith || 'No issues recorded.'}
                  />
                  <Text style={[styles.upperLabel, styles.mt12]}>
                    COUNSELOR IMPRESSION{' '}
                    <Text style={styles.requiredStar}>*</Text>
                  </Text>
                  <TextInput
                    style={styles.textarea}
                    multiline
                    textAlignVertical="top"
                    value={counselorImpression}
                    onChangeText={setCounselorImpression}
                    placeholder="Document your clinical impressions, patient progress, and next steps..."
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              )}

              {isAftercareOrFollowUp && !isPhysiotherapy ? (
                <View style={styles.card}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    style={[
                      styles.rxHeaderRow,
                      includePrescription && styles.rxHeaderRowExpanded,
                    ]}
                    onPress={() => setIncludePrescription(prev => !prev)}>
                    <View style={styles.rxTitleAccentGroup}>
                      <View style={styles.rxTealBar} />
                      <Text style={styles.rxTitleText}>
                        Medical Prescription
                      </Text>
                    </View>
                    <View style={styles.rxCheckGroup}>
                      <Text style={styles.rxToggleLabel}>
                        {includePrescription ? 'INCLUDED' : 'ADD RX'}
                      </Text>
                      <MaterialCommunityIcons
                        name={
                          includePrescription
                            ? 'checkbox-marked'
                            : 'checkbox-blank-outline'
                        }
                        size={20}
                        color={includePrescription ? '#007B8E' : '#6B7280'}
                      />
                    </View>
                  </TouchableOpacity>
                  {includePrescription ? (
                    <View style={styles.mt12}>
                      <PrescriptionFormSection
                        initialData={initialPrescription || undefined}
                        patientId={patientId}
                        hideFooter
                        onDataChange={setPrescriptionData}
                      />
                    </View>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.card}>
                <SessionCardTitle title="Session Info" />
                <View style={styles.row2}>
                  <View style={styles.flex1}>
                    <Text style={styles.upperLabel}>SESSION #</Text>
                    <TextInput
                      style={[
                        styles.input,
                        styles.readOnlyInput,
                        styles.readOnlyBoldText,
                      ]}
                      editable={false}
                      value={sessionNumber}
                    />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.upperLabel}>
                      SESSION TYPE <Text style={styles.requiredStar}>*</Text>
                    </Text>
                    <TextInput
                      style={[styles.input, styles.readOnlyInput]}
                      editable={false}
                      value={sessionType}
                    />
                  </View>
                </View>

                <Text style={[styles.upperLabel, styles.mt12]}>
                  DATE <Text style={styles.requiredStar}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.dateBtn}
                  onPress={() => setDatePickerOpen(true)}>
                  <Text style={styles.dateBtnText}>
                    {formatShortDate(therepyDate)}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-outline"
                    size={16}
                    color="#64748B"
                  />
                </TouchableOpacity>
              </View>

              {isFollowUp ? (
                <RecoveryDomainScoresCard
                  scores={domainScores}
                  totalScore={totalDomainScore}
                  onChangeScore={handleDomainScoreChange}
                />
              ) : null}

              {showAdvancedClinical && !isPhysiotherapy ? (
                <>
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
                  <RehabIndicatorsCard
                    value={rehabIndicators}
                    onChange={(field, val) =>
                      setRehabIndicators(prev => ({...prev, [field]: val}))
                    }
                  />
                </>
              ) : null}
            </>
          )}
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
            style={[styles.submitBtn, submitting && styles.disabledBtn]}
            disabled={submitting}
            onPress={handleUpdate}>
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Update Session</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <CalendarPickerModal
        visible={datePickerOpen}
        initialDate={therepyDate}
        title="Select Session Date"
        theme="light"
        onClose={() => setDatePickerOpen(false)}
        onSelectDate={d => {
          setTherepyDate(d);
          setDatePickerOpen(false);
        }}
      />

      <TimePickerModal
        visible={Boolean(timeFieldTarget)}
        initialTime={timeFieldTarget === 'start' ? startTime : endTime}
        title={
          timeFieldTarget === 'start'
            ? 'Select Start Time'
            : 'Select End Time'
        }
        onClose={() => setTimeFieldTarget(null)}
        onSelectTime={t => {
          if (timeFieldTarget === 'start') setStartTime(t);
          else if (timeFieldTarget === 'end') setEndTime(t);
          setTimeFieldTarget(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F4F7FA'},
  flex1: {flex: 1},
  timePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timePickerText: {
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '600',
  },
  center: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  scrollContent: {padding: 14, paddingBottom: 24},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  fieldGroup: {marginBottom: 12, gap: 6},
  label: {fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 6},
  upperLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 7,
  },
  requiredStar: {color: '#EF4444'},
  mt12: {marginTop: 12},
  row2: {flexDirection: 'row', gap: 10},
  divider: {height: 1, backgroundColor: '#E2E8F0', marginVertical: 14},
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  readOnlyInput: {backgroundColor: '#E5E7EB', color: '#6B7280'},
  readOnlyBoldText: {color: '#111827', fontWeight: '700'},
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
  readOnlyTextarea: {
    backgroundColor: '#E5E7EB',
    color: '#6B7280',
    fontWeight: '600',
  },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
  },
  dateBtnText: {fontSize: 13.5, fontWeight: '600', color: '#0F172A'},
  rxHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rxHeaderRowExpanded: {
    marginBottom: 4,
  },
  rxTitleAccentGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rxTealBar: {
    width: 4,
    height: 16,
    borderRadius: 4,
    backgroundColor: '#007B8E',
  },
  rxTitleText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#111827',
  },
  rxCheckGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rxToggleLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
    letterSpacing: 0.4,
  },
  selectBox: {
    height: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
  },
  selectBoxText: {fontSize: 13.5, color: '#0F172A', flex: 1},
  dropdownMenu: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  dropdownItemActive: {backgroundColor: '#E6F4F6'},
  dropdownItemText: {fontSize: 13, color: '#334155'},
  dropdownItemTextActive: {color: '#007B8E', fontWeight: '700'},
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
