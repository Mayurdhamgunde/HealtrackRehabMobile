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
import {useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import type {RootStackParamList} from '@/app/navigation/types';
import BackTopTab from '@/components/common/BackTopTab';
import {SessionCardTitle} from '@/features/appointments/components/SessionFormControls';
import {
  getActivePatientsForGroups,
  getLectureSessionById,
  type SessionActivePatient,
  updateLectureSession,
} from '../api/groupsRepository';
import LectureAbsenteesModal from '../components/LectureAbsenteesModal';
import {
  getGroupPatientInitials,
  getGroupPatientName,
} from '../utils/groupSessionHelpers';
import {
  buildEditLecturePayload,
  formatAbsentClientNamesSummary,
  getAbsentPatientId,
  validateEditLectureForm,
} from '../utils/lectureSessionHelpers';

const MAX_VISIBLE_CHIPS = 8;

export default function EditLectureSessionScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'EditLectureSession'>>();
  const {lectureId} = route.params;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [lectureNumber, setLectureNumber] = useState<string | number>('');
  const [topicName, setTopicName] = useState('');
  const [description, setDescription] = useState('');
  const [counselorNotes, setCounselorNotes] = useState('');
  const [topicError, setTopicError] = useState<string | undefined>(undefined);

  const [patients, setPatients] = useState<SessionActivePatient[]>([]);
  const [absentPatientIds, setAbsentPatientIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [fallbackNamesById, setFallbackNamesById] = useState<
    Record<string, string>
  >({});
  const [absenteeModalVisible, setAbsenteeModalVisible] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    Promise.all([
      getActivePatientsForGroups(controller.signal),
      getLectureSessionById(lectureId),
    ])
      .then(([activeList, session]) => {
        if (controller.signal.aborted) {
          return;
        }
        if (!session) {
          Alert.alert('Error', 'Lecture session not found.', [
            {text: 'OK', onPress: () => navigation.goBack()},
          ]);
          return;
        }

        setLectureNumber(session.lecture_number);
        setTopicName(session.topic_name || '');
        setDescription(session.description || '');
        setCounselorNotes(session.counselor_notes || '');

        const existingAbsent = session.absent_patients || [];
        const nextAbsentIds = new Set<string>();
        const fallbackMap: Record<string, string> = {};
        const rosterIds = new Set(activeList.map(p => p._id));
        const mergedRoster = [...activeList];

        existingAbsent.forEach(item => {
          const id = getAbsentPatientId(item);
          if (!id) {
            return;
          }
          nextAbsentIds.add(id);
          if (item.patient_name) {
            fallbackMap[id] = item.patient_name;
          }
          if (!rosterIds.has(id)) {
            rosterIds.add(id);
            mergedRoster.push({
              _id: id,
              patient_first_name: item.patient_name || 'Patient',
              patient_last_name: '',
              patient_name: item.patient_name,
            });
          }
        });

        setPatients(mergedRoster);
        setAbsentPatientIds(nextAbsentIds);
        setFallbackNamesById(fallbackMap);
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          console.warn('Error loading lecture edit data:', err);
          Alert.alert('Error', 'Failed to load session details.', [
            {text: 'OK', onPress: () => navigation.goBack()},
          ]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [lectureId, navigation]);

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

  const absentPatientsList = useMemo(
    () => patients.filter(p => p._id && absentPatientIds.has(p._id)),
    [absentPatientIds, patients],
  );
  const visibleChips = useMemo(
    () => absentPatientsList.slice(0, MAX_VISIBLE_CHIPS),
    [absentPatientsList],
  );
  const hiddenCount = Math.max(0, absentPatientsList.length - MAX_VISIBLE_CHIPS);

  const absentNamesSummary = useMemo(
    () =>
      formatAbsentClientNamesSummary(
        patients,
        absentPatientIds,
        fallbackNamesById,
      ),
    [absentPatientIds, fallbackNamesById, patients],
  );

  const presentCount = Math.max(0, patients.length - absentPatientIds.size);

  const handleCancel = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('GroupsHub');
    }
  }, [navigation]);

  const handleSubmit = useCallback(async () => {
    const validationErrors = validateEditLectureForm({topicName});
    if (validationErrors.topic_name) {
      setTopicError(validationErrors.topic_name);
      Alert.alert('Required Field', validationErrors.topic_name);
      return;
    }

    const payload = buildEditLecturePayload({
      topicName,
      description,
      counselorNotes,
      roster: patients,
      absentPatientIds,
      totalPatientsCount: patients.length,
    });

    setSubmitting(true);
    try {
      await updateLectureSession(lectureId, payload);
      Alert.alert('Updated', 'Lecture session updated successfully!', [
        {text: 'OK', onPress: () => handleCancel()},
      ]);
    } catch (err: any) {
      const msg =
        err?.response?.data?.msg || 'Failed to update lecture session.';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  }, [
    absentPatientIds,
    counselorNotes,
    description,
    handleCancel,
    lectureId,
    patients,
    topicName,
  ]);

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Edit Lecture Session" />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading session details...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Edit Lecture Session" />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroIconBox}>
              <Icon name="pencil-box-outline" size={22} color="#007B8E" />
            </View>
            <View style={styles.heroTextWrap}>
              <Text style={styles.heroTitle}>
                Edit Lecture Session #{lectureNumber}
              </Text>
              <Text style={styles.heroSubtitle}>
                Update topic notes or adjust recorded absentees.
              </Text>
            </View>
          </View>

          {/* 1. Mark Absentees */}
          <View style={styles.card}>
            <SessionCardTitle
              title={`Mark Absentees (${absentPatientIds.size} selected)`}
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
                <Text style={styles.browseBadgeText}>Manage</Text>
                <Icon name="chevron-right" size={16} color="#007B8E" />
              </View>
            </TouchableOpacity>

            {absentPatientsList.length > 0 ? (
              <View style={styles.chipsWrap}>
                {visibleChips.map(patient => (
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
                {hiddenCount > 0 ? (
                  <TouchableOpacity
                    style={styles.moreChip}
                    onPress={() => setAbsenteeModalVisible(true)}>
                    <Text style={styles.moreChipText}>+{hiddenCount} more</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <Text style={styles.hintText}>
                All {patients.length} patients are marked Present.
              </Text>
            )}
          </View>

          {/* 2. Lecture Info */}
          <View style={styles.card}>
            <SessionCardTitle title="Lecture Info" />

            <Text style={styles.fieldLabel}>
              TOPIC NAME <Text style={styles.requiredMark}>*</Text>
            </Text>
            <TextInput
              style={[
                styles.input,
                topicError ? styles.inputErrorBorder : undefined,
              ]}
              placeholder="Topic name..."
              placeholderTextColor="#94A3B8"
              value={topicName}
              onChangeText={val => {
                setTopicName(val);
                if (topicError && val.trim()) {
                  setTopicError(undefined);
                }
              }}
            />
            {topicError ? (
              <Text style={styles.errorText}>{topicError}</Text>
            ) : null}

            <Text style={[styles.fieldLabel, styles.fieldLabelSpaced]}>
              DESCRIPTION
            </Text>
            <TextInput
              style={styles.textArea}
              placeholder="Provide a brief overview..."
              placeholderTextColor="#94A3B8"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          {/* 3. Logbook Output */}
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
              ABSENT CLIENT NAMES
            </Text>
            <View style={styles.readOnlyBox}>
              <Text
                style={
                  absentNamesSummary
                    ? styles.readOnlyValueText
                    : styles.readOnlyPlaceholderText
                }>
                {absentNamesSummary || 'No absentees recorded.'}
              </Text>
            </View>
          </View>
        </ScrollView>

        <View
          style={[
            styles.stickyFooter,
            {paddingBottom: Math.max(insets.bottom + 10, 14)},
          ]}>
          <View style={styles.footerSummaryRow}>
            <View style={styles.summaryPill}>
              <Text style={styles.summaryPillText}>
                {presentCount} / {patients.length}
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
              <Text style={styles.cancelBtnText}>Cancel</Text>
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
                  <Icon name="content-save-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.saveBtnText}>Update Session</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      <LectureAbsenteesModal
        visible={absenteeModalVisible}
        onClose={() => setAbsenteeModalVisible(false)}
        patients={patients}
        absentIds={absentPatientIds}
        onToggleAbsent={toggleAbsentPatient}
        onToggleAllDisplayed={handleToggleAllDisplayed}
        enableServerSearch={false}
      />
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
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 10,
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
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 6,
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
});

