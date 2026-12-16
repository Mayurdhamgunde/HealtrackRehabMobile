import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAppSelector} from '@/app/store/hooks';
import BackTopTab from '@/components/common/BackTopTab';
import {SessionCardTitle} from '@/features/appointments/components/SessionFormControls';
import {
  Department,
  DepartmentMember,
  getDepartmentMembers,
  getDepartments,
} from '@/features/patients/api/patientRepository';
import {
  createLectureSession,
  getActivePatientsForGroups,
  type SessionActivePatient,
} from '../api/groupsRepository';
import LectureAbsenteesModal from '../components/LectureAbsenteesModal';
import {
  getGroupPatientInitials,
  getGroupPatientName,
} from '../utils/groupSessionHelpers';
import {
  buildCreateLecturePayload,
  CounselorMode,
  formatAbsentClientNamesSummary,
  LectureValidationErrors,
  validateCreateLectureForm,
} from '../utils/lectureSessionHelpers';

const MAX_VISIBLE_CHIPS = 8;

export default function CreateLectureSessionScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const user = useAppSelector(state => state.session.user);

  const [allPatients, setAllPatients] = useState<SessionActivePatient[]>([]);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [absentPatientIds, setAbsentPatientIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [absenteeModalVisible, setAbsenteeModalVisible] = useState(false);

  const [lectureNumber, setLectureNumber] = useState('');
  const [topicName, setTopicName] = useState('');
  const [description, setDescription] = useState('');
  const [counselorNotes, setCounselorNotes] = useState('');

  // Conducted By (Internal Counselor vs External Guest)
  const [counselorType, setCounselorType] = useState<CounselorMode>('internal');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<DepartmentMember[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [externalCounselorName, setExternalCounselorName] = useState('');

  const [deptModalVisible, setDeptModalVisible] = useState(false);
  const [doctorModalVisible, setDoctorModalVisible] = useState(false);

  const [errors, setErrors] = useState<LectureValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setPatientsLoading(true);

    Promise.allSettled([
      getActivePatientsForGroups(controller.signal),
      getDepartments(),
    ]).then(([patientsRes, deptRes]) => {
      if (controller.signal.aborted) {
        return;
      }
      if (patientsRes.status === 'fulfilled') {
        setAllPatients(patientsRes.value);
      } else {
        Alert.alert('Error', 'Failed to load active patients.');
      }

      if (deptRes.status === 'fulfilled') {
        const list = deptRes.value;
        setDepartments(list);
        if (list.length === 1) {
          setSelectedDeptId(list[0]._id);
        }
      }
      setPatientsLoading(false);
    });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    setSelectedDoctorId('');
    if (!selectedDeptId) {
      setDoctors([]);
      return;
    }

    let cancelled = false;
    setLoadingDoctors(true);
    getDepartmentMembers(selectedDeptId)
      .then(members => {
        if (cancelled) {
          return;
        }
        setDoctors(members);
        if (user?.id && members.some(doc => doc._id === user.id)) {
          setSelectedDoctorId(user.id);
        }
      })
      .catch(err => {
        console.warn('Failed to load doctors for department:', err);
        if (!cancelled) {
          setDoctors([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDoctors(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDeptId, user?.id]);

  const toggleAbsentPatient = useCallback((patientId: string) => {
    setAbsentPatientIds(prev => {
      const next = new Set(prev);
      if (next.has(patientId)) {
        next.delete(patientId);
      } else {
        next.add(patientId);
      }
      return next;
    });
  }, []);

  const handleToggleAllDisplayed = useCallback(
    (displayedPatients: SessionActivePatient[], shouldMarkAllAbsent: boolean) => {
      setAbsentPatientIds(prev => {
        const next = new Set(prev);
        displayedPatients.forEach(p => {
          if (!p._id) {
            return;
          }
          if (shouldMarkAllAbsent) {
            next.add(p._id);
          } else {
            next.delete(p._id);
          }
        });
        return next;
      });
    },
    [],
  );

  const allMasterAbsent =
    allPatients.length > 0 &&
    allPatients.every(p => p._id && absentPatientIds.has(p._id));

  const handleToggleAllMain = useCallback(() => {
    handleToggleAllDisplayed(allPatients, !allMasterAbsent);
  }, [allMasterAbsent, allPatients, handleToggleAllDisplayed]);

  const absentPatientsList = useMemo(
    () => allPatients.filter(p => p._id && absentPatientIds.has(p._id)),
    [absentPatientIds, allPatients],
  );
  const visibleAbsentChips = useMemo(
    () => absentPatientsList.slice(0, MAX_VISIBLE_CHIPS),
    [absentPatientsList],
  );
  const hiddenAbsentCount = Math.max(
    0,
    absentPatientsList.length - MAX_VISIBLE_CHIPS,
  );

  const absentNamesSummary = useMemo(
    () => formatAbsentClientNamesSummary(allPatients, absentPatientIds),
    [absentPatientIds, allPatients],
  );

  const selectedDept = useMemo(
    () => departments.find(d => d._id === selectedDeptId) || null,
    [departments, selectedDeptId],
  );
  const selectedDoctor = useMemo(
    () => doctors.find(d => d._id === selectedDoctorId) || null,
    [doctors, selectedDoctorId],
  );

  const presentCount = Math.max(0, allPatients.length - absentPatientIds.size);

  const handleCancel = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('GroupsHub');
    }
  }, [navigation]);

  const handleSubmit = useCallback(async () => {
    const validationErrors = validateCreateLectureForm({
      lectureNumber,
      topicName,
      counselorType,
      selectedDoctorId,
      externalCounselorName,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstMessage =
        validationErrors.lecture_number ||
        validationErrors.topic_name ||
        validationErrors.counselor ||
        'Please complete all required fields.';
      Alert.alert('Required Details Missing', firstMessage);
      return;
    }

    const selectedDoctorName = selectedDoctor
      ? `${selectedDoctor.doctor_first_name} ${selectedDoctor.doctor_last_name}`
      : '';

    const payload = buildCreateLecturePayload({
      lectureNumber,
      topicName,
      description,
      counselorNotes,
      allPatients,
      absentPatientIds,
      counselorType,
      selectedDoctorId,
      selectedDoctorName,
      externalCounselorName,
    });

    setSubmitting(true);
    try {
      await createLectureSession(payload);
      Alert.alert('Lecture Saved', 'Lecture session recorded successfully!', [
        {text: 'OK', onPress: () => handleCancel()},
      ]);
    } catch (err: any) {
      const msg =
        err?.response?.data?.msg ||
        err?.message ||
        'Failed to record lecture session.';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  }, [
    absentPatientIds,
    allPatients,
    counselorNotes,
    counselorType,
    description,
    externalCounselorName,
    handleCancel,
    lectureNumber,
    selectedDoctor,
    selectedDoctorId,
    topicName,
  ]);

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Record Lecture Session" />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Header Intro */}
          <View style={styles.heroCard}>
            <View style={styles.heroIconBox}>
              <Icon name="presentation" size={22} color="#007B8E" />
            </View>
            <View style={styles.heroTextWrap}>
              <Text style={styles.heroTitle}>Record Lecture Session</Text>
              <Text style={styles.heroSubtitle}>
                Log attendance and topic details for group lectures.
              </Text>
            </View>
          </View>

          {/* 1. Mark Absentees Card */}
          <View style={styles.card}>
            <SessionCardTitle
              title={`Mark Absentees (${absentPatientIds.size} selected)`}
              rightBadge={
                allPatients.length > 0 ? (
                  <TouchableOpacity
                    onPress={handleToggleAllMain}
                    activeOpacity={0.7}
                    hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                    <Text style={styles.toggleAllLink}>
                      {allMasterAbsent ? 'Deselect All' : 'Select All'}
                    </Text>
                  </TouchableOpacity>
                ) : undefined
              }
            />

            <TouchableOpacity
              style={styles.pickerTrigger}
              onPress={() => setAbsenteeModalVisible(true)}
              activeOpacity={0.75}>
              <Icon name="magnify" size={18} color="#64748B" />
              <Text style={styles.pickerTriggerText} numberOfLines={1}>
                {absentPatientIds.size > 0
                  ? `${absentPatientIds.size} marked absent — tap to manage`
                  : 'Search patients to mark absent...'}
              </Text>
              <View style={styles.browseBadge}>
                <Text style={styles.browseBadgeText}>Browse</Text>
                <Icon name="chevron-right" size={16} color="#007B8E" />
              </View>
            </TouchableOpacity>

            {patientsLoading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color="#007B8E" />
                <Text style={styles.loadingRowText}>Loading active patients...</Text>
              </View>
            ) : absentPatientsList.length > 0 ? (
              <View style={styles.chipsWrap}>
                {visibleAbsentChips.map(patient => (
                  <TouchableOpacity
                    key={patient._id}
                    style={styles.absentChip}
                    onPress={() => toggleAbsentPatient(patient._id)}
                    activeOpacity={0.75}>
                    <View style={styles.chipAvatar}>
                      <Text style={styles.chipAvatarText}>
                        {getGroupPatientInitials(patient)}
                      </Text>
                    </View>
                    <Text style={styles.chipName} numberOfLines={1}>
                      {getGroupPatientName(patient)}
                    </Text>
                    <Icon name="close-circle" size={16} color="#DC2626" />
                  </TouchableOpacity>
                ))}
                {hiddenAbsentCount > 0 ? (
                  <TouchableOpacity
                    style={styles.moreChip}
                    onPress={() => setAbsenteeModalVisible(true)}
                    activeOpacity={0.75}>
                    <Text style={styles.moreChipText}>
                      +{hiddenAbsentCount} more
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <Text style={styles.hintText}>
                All {allPatients.length} active patients are currently marked Present.
              </Text>
            )}
          </View>

          {/* 2. Lecture Info Card */}
          <View style={styles.card}>
            <SessionCardTitle title="Lecture Info" />

            <View style={styles.twoColRow}>
              <View style={styles.numCol}>
                <Text style={styles.fieldLabel}>
                  LECTURE NUMBER <Text style={styles.requiredMark}>*</Text>
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    errors.lecture_number ? styles.inputErrorBorder : undefined,
                  ]}
                  placeholder="e.g. 101"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  value={lectureNumber}
                  onChangeText={val => {
                    setLectureNumber(val.replace(/[^0-9]/g, ''));
                    if (errors.lecture_number) {
                      setErrors(prev => ({...prev, lecture_number: undefined}));
                    }
                  }}
                />
                {errors.lecture_number ? (
                  <Text style={styles.errorText}>{errors.lecture_number}</Text>
                ) : null}
              </View>

              <View style={styles.topicCol}>
                <Text style={styles.fieldLabel}>
                  TOPIC NAME <Text style={styles.requiredMark}>*</Text>
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    errors.topic_name ? styles.inputErrorBorder : undefined,
                  ]}
                  placeholder="Main topic discussed..."
                  placeholderTextColor="#94A3B8"
                  value={topicName}
                  onChangeText={val => {
                    setTopicName(val);
                    if (errors.topic_name && val.trim()) {
                      setErrors(prev => ({...prev, topic_name: undefined}));
                    }
                  }}
                />
                {errors.topic_name ? (
                  <Text style={styles.errorText}>{errors.topic_name}</Text>
                ) : null}
              </View>
            </View>

            {/* Conducted By */}
            <View style={styles.conductedHeaderRow}>
              <Text style={styles.fieldLabelInline}>
                CONDUCTED BY <Text style={styles.requiredMark}>*</Text>
              </Text>
              <View style={styles.segmentedTrack}>
                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    counselorType === 'internal'
                      ? styles.segmentBtnActive
                      : undefined,
                  ]}
                  onPress={() => {
                    setCounselorType('internal');
                    setErrors(prev => ({...prev, counselor: undefined}));
                  }}
                  activeOpacity={0.8}>
                  <Text
                    style={[
                      styles.segmentBtnText,
                      counselorType === 'internal'
                        ? styles.segmentBtnTextActive
                        : undefined,
                    ]}>
                    Counselor
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    counselorType === 'external'
                      ? styles.segmentBtnActive
                      : undefined,
                  ]}
                  onPress={() => {
                    setCounselorType('external');
                    setErrors(prev => ({...prev, counselor: undefined}));
                  }}
                  activeOpacity={0.8}>
                  <Text
                    style={[
                      styles.segmentBtnText,
                      counselorType === 'external'
                        ? styles.segmentBtnTextActive
                        : undefined,
                    ]}>
                    External / Guest
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {counselorType === 'internal' ? (
              <View style={styles.twoColStack}>
                <TouchableOpacity
                  style={styles.selectField}
                  onPress={() => setDeptModalVisible(true)}
                  activeOpacity={0.75}>
                  <Text
                    style={
                      selectedDept
                        ? styles.selectValueText
                        : styles.selectPlaceholderText
                    }
                    numberOfLines={1}>
                    {selectedDept
                      ? selectedDept.department_name
                      : 'Select Department...'}
                  </Text>
                  <Icon name="chevron-down" size={20} color="#64748B" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.selectField,
                    !selectedDeptId ? styles.selectFieldDisabled : undefined,
                    errors.counselor ? styles.inputErrorBorder : undefined,
                  ]}
                  disabled={!selectedDeptId || loadingDoctors}
                  onPress={() => setDoctorModalVisible(true)}
                  activeOpacity={0.75}>
                  <Text
                    style={
                      selectedDoctor
                        ? styles.selectValueText
                        : styles.selectPlaceholderText
                    }
                    numberOfLines={1}>
                    {loadingDoctors
                      ? 'Loading counselors...'
                      : selectedDoctor
                      ? `${selectedDoctor.doctor_first_name} ${selectedDoctor.doctor_last_name}`
                      : 'Select Counselor...'}
                  </Text>
                  <Icon name="chevron-down" size={20} color="#64748B" />
                </TouchableOpacity>
              </View>
            ) : (
              <TextInput
                style={[
                  styles.input,
                  errors.counselor ? styles.inputErrorBorder : undefined,
                ]}
                placeholder="Enter guest / external speaker name..."
                placeholderTextColor="#94A3B8"
                value={externalCounselorName}
                onChangeText={val => {
                  setExternalCounselorName(val);
                  if (errors.counselor && val.trim()) {
                    setErrors(prev => ({...prev, counselor: undefined}));
                  }
                }}
              />
            )}
            {errors.counselor ? (
              <Text style={styles.errorText}>{errors.counselor}</Text>
            ) : null}

            <Text style={[styles.fieldLabel, styles.fieldLabelSpaced]}>
              LECTURE DESCRIPTION
            </Text>
            <TextInput
              style={styles.textArea}
              placeholder="Provide a brief overview of the lecture..."
              placeholderTextColor="#94A3B8"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          {/* 3. Logbook Output Card */}
          <View style={styles.card}>
            <SessionCardTitle title="Logbook Output" />

            <Text style={styles.fieldLabel}>COUNSELOR NOTES</Text>
            <TextInput
              style={styles.input}
              placeholder="Internal counselor observations..."
              placeholderTextColor="#94A3B8"
              value={counselorNotes}
              onChangeText={setCounselorNotes}
            />

            <Text style={[styles.fieldLabel, styles.fieldLabelSpaced]}>
              ABSENT CLIENT NAMES (AUTO-POPULATED)
            </Text>
            <View style={styles.readOnlyBox}>
              <Text
                style={
                  absentNamesSummary
                    ? styles.readOnlyValueText
                    : styles.readOnlyPlaceholderText
                }>
                {absentNamesSummary ||
                  'Names will auto-populate here when selected...'}
              </Text>
            </View>
          </View>
        </ScrollView>

        {/* Safe-area sticky footer */}
        <View
          style={[
            styles.stickyFooter,
            {paddingBottom: Math.max(insets.bottom + 10, 14)},
          ]}>
          <View style={styles.footerSummaryRow}>
            <View style={styles.summaryPill}>
              <Text style={styles.summaryPillText}>
                {presentCount} / {allPatients.length}
              </Text>
            </View>
            <Text style={styles.summaryLabel}>Total Present</Text>
          </View>

          <View style={styles.footerBtnsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleCancel}
              disabled={submitting}
              activeOpacity={0.75}>
              <Text style={styles.cancelBtnText}>Go Back</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.saveBtn,
                submitting ? styles.saveBtnDisabled : undefined,
              ]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.85}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Icon name="check-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.saveBtnText}>Save Lecture</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      <LectureAbsenteesModal
        visible={absenteeModalVisible}
        onClose={() => setAbsenteeModalVisible(false)}
        patients={allPatients}
        absentIds={absentPatientIds}
        onToggleAbsent={toggleAbsentPatient}
        onToggleAllDisplayed={handleToggleAllDisplayed}
        loadingPatients={patientsLoading}
      />

      {/* Department Picker Modal */}
      <Modal
        visible={deptModalVisible}
        animationType="slide"
        transparent
        navigationBarTranslucent={false}
        onRequestClose={() => setDeptModalVisible(false)}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.flexOne}
            activeOpacity={1}
            onPress={() => setDeptModalVisible(false)}
          />
          <View
            style={[
              styles.sheetCard,
              {paddingBottom: Math.max(insets.bottom + 16, 20)},
            ]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Department</Text>
              <TouchableOpacity onPress={() => setDeptModalVisible(false)}>
                <Icon name="close" size={22} color="#475569" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.sheetList}>
              {departments.map(dept => {
                const isSelected = dept._id === selectedDeptId;
                return (
                  <TouchableOpacity
                    key={dept._id}
                    style={[
                      styles.sheetOption,
                      isSelected ? styles.sheetOptionSelected : undefined,
                    ]}
                    onPress={() => {
                      setSelectedDeptId(dept._id);
                      setErrors(prev => ({...prev, counselor: undefined}));
                      setDeptModalVisible(false);
                    }}>
                    <Text
                      style={[
                        styles.sheetOptionText,
                        isSelected
                          ? styles.sheetOptionTextSelected
                          : undefined,
                      ]}>
                      {dept.department_name}
                    </Text>
                    {isSelected ? (
                      <Icon name="check-circle" size={20} color="#007B8E" />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Counselor Picker Modal */}
      <Modal
        visible={doctorModalVisible}
        animationType="slide"
        transparent
        navigationBarTranslucent={false}
        onRequestClose={() => setDoctorModalVisible(false)}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.flexOne}
            activeOpacity={1}
            onPress={() => setDoctorModalVisible(false)}
          />
          <View
            style={[
              styles.sheetCard,
              {paddingBottom: Math.max(insets.bottom + 16, 20)},
            ]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Counselor</Text>
              <TouchableOpacity onPress={() => setDoctorModalVisible(false)}>
                <Icon name="close" size={22} color="#475569" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.sheetList}>
              {doctors.length === 0 ? (
                <Text style={styles.emptySheetText}>
                  No counselors found in this department.
                </Text>
              ) : (
                doctors.map(doc => {
                  const isSelected = doc._id === selectedDoctorId;
                  return (
                    <TouchableOpacity
                      key={doc._id}
                      style={[
                        styles.sheetOption,
                        isSelected ? styles.sheetOptionSelected : undefined,
                      ]}
                      onPress={() => {
                        setSelectedDoctorId(doc._id);
                        setErrors(prev => ({...prev, counselor: undefined}));
                        setDoctorModalVisible(false);
                      }}>
                      <Text
                        style={[
                          styles.sheetOptionText,
                          isSelected
                            ? styles.sheetOptionTextSelected
                            : undefined,
                        ]}>
                        {doc.doctor_first_name} {doc.doctor_last_name}
                      </Text>
                      {isSelected ? (
                        <Icon name="check-circle" size={20} color="#007B8E" />
                      ) : null}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  flexOne: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 24,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  heroTextWrap: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  toggleAllLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#007B8E',
  },
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  pickerTriggerText: {
    flex: 1,
    fontSize: 13.5,
    color: '#334155',
    marginHorizontal: 8,
  },
  browseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E6F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  browseBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  loadingRowText: {
    fontSize: 12.5,
    color: '#64748B',
    marginLeft: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  absentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 20,
    paddingVertical: 5,
    paddingLeft: 6,
    paddingRight: 8,
    maxWidth: '48%',
  },
  chipAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  chipAvatarText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  chipName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
    marginRight: 5,
    flexShrink: 1,
  },
  moreChip: {
    backgroundColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  moreChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  hintText: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 10,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  numCol: {
    width: 112,
  },
  topicCol: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  fieldLabelInline: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  fieldLabelSpaced: {
    marginTop: 12,
  },
  requiredMark: {
    color: '#DC2626',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  textArea: {
    minHeight: 78,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  inputErrorBorder: {
    borderColor: '#DC2626',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
    marginTop: 4,
  },
  conductedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 8,
    gap: 8,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 3,
    gap: 3,
  },
  segmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
  },
  segmentBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  segmentBtnTextActive: {
    color: '#007B8E',
    fontWeight: '700',
  },
  twoColStack: {
    gap: 8,
  },
  selectField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  selectFieldDisabled: {
    backgroundColor: '#F8FAFC',
    opacity: 0.7,
  },
  selectValueText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    marginRight: 8,
  },
  selectPlaceholderText: {
    flex: 1,
    fontSize: 14,
    color: '#94A3B8',
    marginRight: 8,
  },
  readOnlyBox: {
    minHeight: 70,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  readOnlyValueText: {
    fontSize: 13.5,
    color: '#1E293B',
    lineHeight: 19,
  },
  readOnlyPlaceholderText: {
    fontSize: 13.5,
    color: '#94A3B8',
  },
  stickyFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  footerSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  summaryPill: {
    backgroundColor: '#007B8E',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  summaryPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  summaryLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  footerBtnsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 12,
    gap: 6,
  },
  saveBtnDisabled: {
    opacity: 0.65,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '60%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  sheetList: {
    marginTop: 10,
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  sheetOptionSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#F0FDFA',
  },
  sheetOptionText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  sheetOptionTextSelected: {
    color: '#007B8E',
  },
  emptySheetText: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    paddingVertical: 24,
  },
});
