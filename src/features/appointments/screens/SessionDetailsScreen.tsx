import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import {
  printFollowupSummaryPdf,
  printPrescriptionPdf,
} from '@/features/plans/utils/printTemplates';
import {
  endTherapySession,
  getSessionDetails,
  startTherapySession,
  updateSessionStatus,
  type SessionDetailsData,
} from '@/features/appointments/api/sessionsRepository';
import type {RootStackParamList} from '@/app/navigation/types';
import {
  CLIENT_COMPLAINT_LABELS,
  COUNSELLING_ISSUE_LABELS,
  DETAILS_DOMAIN_LABELS,
  EMOTIONAL_OPTIONS,
  IMPRESSION_OPTIONS,
  SLEEP_OPTIONS,
  formatEnumLabel,
  formatLocalTime12h,
  formatMappedChipLabel,
  formatShortDate,
  getSessionStatusColors,
  getSessionStatusDisplay,
  type EmojiOption,
  type RecoveryDomainKey,
} from '../utils/sessionConstants';

function renderEmojiSummary(val: string | null | undefined, options: EmojiOption[]) {
  if (!val) return <Text style={styles.emptyValue}>Not recorded</Text>;
  const found = options.find(o => o.value === val);
  if (!found) {
    return (
      <View style={styles.readOnlyPill}>
        <Text style={styles.readOnlyPillText}>{formatEnumLabel(val)}</Text>
      </View>
    );
  }
  return (
    <View style={styles.emojiDisplayPill}>
      <Text style={styles.emojiSymbol}>{found.emoji}</Text>
      <Text style={styles.emojiLabel}>{found.label}</Text>
    </View>
  );
}

function renderPillSummary(val: string | null | undefined) {
  if (!val || val === 'none') {
    return <Text style={styles.emptyValue}>Not recorded / None</Text>;
  }
  return (
    <View style={styles.readOnlyPill}>
      <Text style={styles.readOnlyPillText}>{formatEnumLabel(val)}</Text>
    </View>
  );
}

function renderScoreSummary(val: number | null | undefined) {
  if (val === undefined || val === null) {
    return <Text style={styles.emptyValue}>Not scored</Text>;
  }
  return (
    <View style={styles.readOnlyPill}>
      <Text style={styles.scorePillText}>{val} / 5</Text>
    </View>
  );
}

function renderRelapseStatus(val: string | null | undefined) {
  if (!val) {
    return <Text style={styles.emptyValue}>Not recorded.</Text>;
  }
  const isSober = val.toLowerCase() === 'sober';
  return (
    <View
      style={[
        styles.relapseBadge,
        isSober ? styles.soberBadge : styles.relapseAlertBadge,
      ]}>
      <Text
        style={[
          styles.relapseBadgeText,
          isSober ? styles.soberBadgeText : styles.relapseAlertBadgeText,
        ]}>
        {isSober ? 'SOBER' : 'RELAPSE'}
      </Text>
    </View>
  );
}

function renderChipList(
  values: string[] | null | undefined,
  labels: Record<string, string>,
) {
  if (!values || values.length === 0) {
    return <Text style={styles.emptyValue}>Not recorded.</Text>;
  }
  return (
    <View style={styles.pillRow}>
      {values.map(item => (
        <View key={item} style={styles.adminChip}>
          <Text style={styles.adminChipText}>
            {formatMappedChipLabel(item, labels)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Complete clinical view of a session (mirrors web SessionsDetails.tsx)
 * plus live timer / start-end controls for active scheduled sessions.
 */
export default function SessionDetailsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'SessionDetails'>>();
  const insets = useSafeAreaInsets();
  const {sessionId} = route.params;

  const [data, setData] = useState<SessionDetailsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [printingRx, setPrintingRx] = useState(false);
  const [printingSummary, setPrintingSummary] = useState(false);

  // Live timer state for Scheduled / in_progress appointments
  const [currentStatus, setCurrentStatus] = useState<string>('Scheduled');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);

  const [startModalVisible, setStartModalVisible] = useState(false);
  const [preRemarks, setPreRemarks] = useState('');
  const [starting, setStarting] = useState(false);

  const [endModalVisible, setEndModalVisible] = useState(false);
  const [postRemarks, setPostRemarks] = useState('');
  const [ending, setEnding] = useState(false);

  const fetchSession = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getSessionDetails(sessionId);
      if (res) {
        setData(res);
        const st = res.session?.status || 'Scheduled';
        setCurrentStatus(st);
        setIsTimerRunning(st === 'in_progress');
      }
    } catch (err) {
      console.warn('Error fetching session details:', err);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useFocusEffect(
    useCallback(() => {
      fetchSession();
    }, [fetchSession]),
  );

  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      setElapsedSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`;
  };

  const handleStartSession = async () => {
    try {
      setStarting(true);
      await startTherapySession(sessionId, preRemarks);
      setCurrentStatus('in_progress');
      setIsTimerRunning(true);
      setStartModalVisible(false);
      Alert.alert('Session Started', 'Live clinical session timer is active.');
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Failed to start session.',
      );
    } finally {
      setStarting(false);
    }
  };

  const handleEndSession = async () => {
    try {
      setEnding(true);
      await endTherapySession(sessionId, postRemarks);
      await updateSessionStatus(sessionId, 'Completed');
      setCurrentStatus('Completed');
      setIsTimerRunning(false);
      setEndModalVisible(false);
      Alert.alert('Session Concluded', 'Session has been marked as Completed.');
      fetchSession();
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Failed to conclude session.',
      );
    } finally {
      setEnding(false);
    }
  };

  const handleStatusChange = (newStatus: string) => {
    Alert.alert('Update Status', `Change session status to "${newStatus}"?`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Confirm',
        onPress: async () => {
          try {
            await updateSessionStatus(sessionId, newStatus);
            setCurrentStatus(newStatus);
            Alert.alert('Updated', `Status updated to ${newStatus}.`);
            fetchSession();
          } catch {
            Alert.alert('Error', 'Failed to update session status.');
          }
        },
      },
    ]);
  };

  const handlePrintRx = async (prescriptionId: string) => {
    setPrintingRx(true);
    try {
      await printPrescriptionPdf(prescriptionId);
    } catch {
      Alert.alert('Print Error', 'Failed to print prescription.');
    } finally {
      setPrintingRx(false);
    }
  };

  const handlePrintFollowupSummary = async () => {
    setPrintingSummary(true);
    try {
      await printFollowupSummaryPdf(sessionId);
    } catch {
      Alert.alert('Print Error', 'Failed to print follow-up summary.');
    } finally {
      setPrintingSummary(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Session Details" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading session details...</Text>
        </View>
      </View>
    );
  }

  if (!data?.session) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Session Details" />
        <View style={styles.center}>
          <MaterialCommunityIcons
            name="alert-circle-outline"
            size={44}
            color="#EF4444"
          />
          <Text style={styles.errorText}>Session not found.</Text>
        </View>
      </View>
    );
  }

  const s = data.session;
  const p = data.patient;
  const rx = data.prescription;

  const isIndividual = (s.therepy_type || 'Individual') === 'Individual';
  const isAftercareOrFollowup =
    s.therepy_type === 'Aftercare' || s.therepy_type === 'Follow-up';
  const isFollowup = s.therepy_type === 'Follow-up';
  const statusColors = getSessionStatusColors(currentStatus);

  const patientDisplayName =
    p?.patient_name ||
    [p?.patient_first_name, p?.patient_last_name].filter(Boolean).join(' ') ||
    s.patient_name ||
    'Patient';

  const startDisplay = formatLocalTime12h(
    s.session_start_time || s.therepy_start_time,
  );
  const obs = s.clinical_observations || {};
  const rehab = s.rehab_indicators || {};
  const scores = s.recovery_domain_scores || {};
  const showLiveControls =
    currentStatus === 'Scheduled' || currentStatus === 'in_progress';
  const canEditSession = isFollowup
    ? (currentStatus || '').toLowerCase() === 'completed'
    : currentStatus !== 'pending_counselor' &&
      currentStatus !== 'pending_medical';
  const hasSecondaryHeaderActions =
    isFollowup ||
    s.status === 'pending_counselor' ||
    s.status === 'pending_medical';

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Session Details" />
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: Math.max(insets.bottom + 24, 32)},
        ]}
        showsVerticalScrollIndicator={false}>
        {/* Header Summary Card */}
        <View style={[styles.card, styles.headerSummaryCard]}>
          <View style={styles.headerCompactRow}>
            <View style={styles.headerCompactLeft}>
              <Text style={styles.pageTitle}>Session Details</Text>
              <View style={styles.headerBadgesRow}>
                <View style={styles.typeChip}>
                  <Text style={styles.typeChipText}>
                    {(s.therepy_type || 'Individual').toUpperCase()} SESSION
                  </Text>
                </View>
                {s.session_number ? (
                  <View style={styles.numChip}>
                    <Text style={styles.numChipText}>
                      Session #{s.session_number}
                    </Text>
                  </View>
                ) : null}
                {!isAftercareOrFollowup ? (
                  <View
                    style={[
                      styles.statusBadge,
                      {backgroundColor: statusColors.bg},
                    ]}>
                    <Text
                      style={[
                        styles.statusBadgeText,
                        {color: statusColors.fg},
                      ]}>
                      {getSessionStatusDisplay(currentStatus)}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.inlineDateTimeRow}>
                <View style={styles.dateTimeItem}>
                  <MaterialCommunityIcons
                    name="calendar"
                    size={14}
                    color="#007B8E"
                  />
                  <Text style={styles.dateTimeText}>
                    {formatShortDate(s.therepy_date)}
                  </Text>
                </View>
                <Text style={styles.metaDot}>•</Text>
                <View style={styles.dateTimeItem}>
                  <MaterialCommunityIcons
                    name="clock-outline"
                    size={14}
                    color="#007B8E"
                  />
                  <Text style={styles.dateTimeText}>{startDisplay}</Text>
                </View>
              </View>
            </View>

            {!hasSecondaryHeaderActions && canEditSession ? (
              <TouchableOpacity
                style={styles.outlineActionBtn}
                onPress={() =>
                  navigation.navigate('EditSession', {sessionId})
                }>
                <MaterialCommunityIcons
                  name="square-edit-outline"
                  size={15}
                  color="#007B8E"
                />
                <Text style={styles.outlineActionBtnText}>Edit</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {hasSecondaryHeaderActions ? (
            <View style={styles.headerFullActionsRow}>
              {isFollowup ? (
                <TouchableOpacity
                  style={[styles.skyActionBtn, styles.flex1ActionBtn]}
                  disabled={printingSummary}
                  onPress={handlePrintFollowupSummary}>
                  <MaterialCommunityIcons
                    name="printer-outline"
                    size={15}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryActionBtnText}>
                    {printingSummary ? 'Preparing...' : 'Print Summary'}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {s.status === 'pending_counselor' ? (
                <TouchableOpacity
                  style={[styles.primaryActionBtn, styles.flex1ActionBtn]}
                  onPress={() =>
                    navigation.navigate('AftercareCounselor', {
                      appointmentId: sessionId,
                      appointment: s,
                    })
                  }>
                  <MaterialCommunityIcons
                    name="clipboard-list-outline"
                    size={15}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryActionBtnText}>
                    Complete Counselor Phase
                  </Text>
                </TouchableOpacity>
              ) : null}

              {s.status === 'pending_medical' ? (
                <TouchableOpacity
                  style={[styles.primaryActionBtn, styles.flex1ActionBtn]}
                  onPress={() =>
                    navigation.navigate('AftercarePhysician', {
                      appointmentId: sessionId,
                      appointment: s,
                    })
                  }>
                  <MaterialCommunityIcons
                    name="stethoscope"
                    size={15}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryActionBtnText}>
                    Complete Medical Phase
                  </Text>
                </TouchableOpacity>
              ) : null}

              {canEditSession ? (
                <TouchableOpacity
                  style={[styles.outlineActionBtn, styles.flex1ActionBtn]}
                  onPress={() =>
                    navigation.navigate('EditSession', {sessionId})
                  }>
                  <MaterialCommunityIcons
                    name="square-edit-outline"
                    size={15}
                    color="#007B8E"
                  />
                  <Text style={styles.outlineActionBtnText}>Edit</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Live Session Controls (when Scheduled or in_progress) */}
        {showLiveControls ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Live Session Controls</Text>
            {currentStatus === 'in_progress' ? (
              <View style={styles.timerBanner}>
                <MaterialCommunityIcons
                  name="record-rec"
                  size={20}
                  color="#DC2626"
                />
                <Text style={styles.timerLabel}>Elapsed:</Text>
                <Text style={styles.timerValue}>
                  {formatTimer(elapsedSeconds)}
                </Text>
              </View>
            ) : null}

            {currentStatus === 'Scheduled' ? (
              <TouchableOpacity
                style={styles.startBtn}
                onPress={() => setStartModalVisible(true)}>
                <MaterialCommunityIcons
                  name="play-circle-outline"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.startBtnText}>Start Live Session</Text>
              </TouchableOpacity>
            ) : null}

            {currentStatus === 'in_progress' ? (
              <TouchableOpacity
                style={styles.endBtn}
                onPress={() => setEndModalVisible(true)}>
                <MaterialCommunityIcons
                  name="stop-circle-outline"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.startBtnText}>Conclude Session</Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.quickStatusRow}>
              <TouchableOpacity
                style={styles.quickBtn}
                onPress={() => handleStatusChange('No Show')}>
                <Text style={styles.quickBtnText}>No Show</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.quickBtn, styles.quickBtnRed]}
                onPress={() => handleStatusChange('Cancelled')}>
                <Text style={[styles.quickBtnText, styles.quickBtnRedText]}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Follow-up / Aftercare Status Details Card */}
        {isAftercareOrFollowup ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <MaterialCommunityIcons
                name="calendar-check-outline"
                size={18}
                color="#007B8E"
              />
              <Text style={styles.cardTitle}>
                {s.therepy_type || 'Follow-up'} Details
              </Text>
            </View>
            <View style={styles.inlineStatusRow}>
              <Text style={styles.infoLabelNoMargin}>STATUS</Text>
              <View
                style={[
                  styles.statusBadge,
                  {backgroundColor: statusColors.bg},
                ]}>
                <Text
                  style={[styles.statusBadgeText, {color: statusColors.fg}]}>
                  {getSessionStatusDisplay(currentStatus)}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* Session Info */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <MaterialCommunityIcons
              name="account-details-outline"
              size={18}
              color="#007B8E"
            />
            <Text style={styles.cardTitle}>Session Info</Text>
          </View>
          <View style={styles.infoGrid}>
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>PATIENT NAME</Text>
              <View style={[styles.infoValueBox, styles.rowCenterGap]}>
                <MaterialCommunityIcons
                  name="account"
                  size={14}
                  color="#007B8E"
                />
                <Text style={styles.infoValue}>{patientDisplayName}</Text>
              </View>
            </View>
            {isAftercareOrFollowup ? (
              <>
                <View style={styles.infoBlock}>
                  <Text style={styles.infoLabel}>PHYSICIAN</Text>
                  <View style={styles.infoValueBox}>
                    <Text style={styles.infoValue}>
                      {s.aftercare_team?.physician_name ||
                        s.doctor_name ||
                        'Unassigned'}
                    </Text>
                  </View>
                </View>
                <View style={styles.infoBlock}>
                  <Text style={styles.infoLabel}>COUNSELOR</Text>
                  <View style={styles.infoValueBox}>
                    <Text style={styles.infoValue}>
                      {s.aftercare_team?.counsellor_name || 'Unassigned'}
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>ATTENDING DOCTOR / COUNSELOR</Text>
                <View style={styles.infoValueBox}>
                  <Text style={styles.infoValue}>
                    {s.doctor_name || 'Unassigned'}
                  </Text>
                </View>
              </View>
            )}
            {s.location_name ? (
              <View style={styles.infoBlockFull}>
                <Text style={styles.infoLabel}>FACILITY LOCATION</Text>
                <View style={[styles.infoValueBox, styles.rowCenterGap]}>
                  <MaterialCommunityIcons
                    name="map-marker"
                    size={14}
                    color="#007B8E"
                  />
                  <Text style={styles.infoValue}>{s.location_name}</Text>
                </View>
              </View>
            ) : null}
          </View>

          {rx?.vitals ? (
            <View style={styles.vitalsRow}>
              <View style={styles.vitalItem}>
                <View style={styles.vitalLabelRow}>
                  <MaterialCommunityIcons
                    name="scale-bathroom"
                    size={12}
                    color="#007B8E"
                  />
                  <Text style={styles.infoLabelNoMargin}>WEIGHT</Text>
                </View>
                <View style={styles.vitalBox}>
                  <Text style={styles.vitalValue}>
                    {rx.vitals.weight || '--'} kg
                  </Text>
                </View>
              </View>
              <View style={styles.vitalItem}>
                <View style={styles.vitalLabelRow}>
                  <MaterialCommunityIcons
                    name="heart-pulse"
                    size={12}
                    color="#007B8E"
                  />
                  <Text style={styles.infoLabelNoMargin}>BP</Text>
                </View>
                <View style={styles.vitalBox}>
                  <Text style={styles.vitalValue}>{rx.vitals.bp || '--'}</Text>
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {/* Clinical Notes (Standard Sessions) */}
        {!isAftercareOrFollowup ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <MaterialCommunityIcons
                name="clipboard-text-outline"
                size={18}
                color="#007B8E"
              />
              <Text style={styles.cardTitle}>Clinical Notes</Text>
            </View>
            <Text style={styles.infoLabel}>ISSUE DEALT WITH</Text>
            <View style={styles.detailBox}>
              <Text style={styles.detailBoxText}>
                {s.issue_dealt_with || 'No issues recorded.'}
              </Text>
            </View>
            <Text style={[styles.infoLabel, styles.mt12]}>
              COUNSELOR IMPRESSION
            </Text>
            <View style={styles.detailBox}>
              <Text style={styles.detailBoxText}>
                {s.counselor_impression || 'No impressions recorded.'}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Rehabilitation Indicators (Individual Regular Sessions) */}
        {isIndividual && !isAftercareOrFollowup ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <MaterialCommunityIcons
                name="chart-line"
                size={18}
                color="#007B8E"
              />
              <Text style={styles.cardTitle}>Rehabilitation Indicators</Text>
            </View>
            <View style={styles.infoGrid}>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>CRAVING INTENSITY</Text>
                {renderPillSummary(rehab.craving_intensity)}
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>BEHAVIOURAL COMPLIANCE</Text>
                {renderPillSummary(rehab.behavioural_compliance)}
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>EMOTIONAL STABILITY</Text>
                {renderEmojiSummary(rehab.emotional_stability, EMOTIONAL_OPTIONS)}
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>SLEEP QUALITY</Text>
                {renderEmojiSummary(rehab.sleep_quality, SLEEP_OPTIONS)}
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>SESSION IMPRESSION</Text>
                {renderEmojiSummary(rehab.session_impression, IMPRESSION_OPTIONS)}
              </View>
            </View>
          </View>
        ) : null}

        {/* Clinical Observations (Individual Regular Sessions) */}
        {isIndividual && !isAftercareOrFollowup ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <MaterialCommunityIcons
                name="eye-outline"
                size={18}
                color="#007B8E"
              />
              <Text style={styles.cardTitle}>Clinical Observations</Text>
            </View>
            <Text style={styles.infoLabel}>WITHDRAWAL SYMPTOMS OBSERVED</Text>
            <View style={styles.pillRow}>
              {obs.withdrawal_symptoms &&
              obs.withdrawal_symptoms.length > 0 &&
              !obs.withdrawal_symptoms.includes('none') ? (
                obs.withdrawal_symptoms.map((sym: string) => (
                  <View key={sym} style={styles.symptomChip}>
                    <Text style={styles.symptomChipText}>
                      {formatEnumLabel(sym)}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyValue}>None observed</Text>
              )}
            </View>

            <View style={[styles.infoGrid, styles.mt12]}>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>APPETITE</Text>
                {renderPillSummary(obs.appetite)}
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>PHYSICAL APPEARANCE</Text>
                {renderPillSummary(obs.physical_appearance)}
              </View>
            </View>
          </View>
        ) : null}

        {/* Aftercare / Follow-up Medical & Counselor Review + Domain Scores */}
        {isAftercareOrFollowup ? (
          <>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <MaterialCommunityIcons
                  name="stethoscope"
                  size={18}
                  color="#007B8E"
                />
                <Text style={styles.cardTitle}>Medical Review</Text>
              </View>
              <Text style={styles.infoLabel}>
                PATIENT COMPLAINTS / FINDINGS
              </Text>
              <View style={styles.detailBox}>
                <Text style={styles.detailBoxText}>
                  {s.patient_complaints || 'No complaints recorded.'}
                </Text>
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <MaterialCommunityIcons
                  name="clipboard-list-outline"
                  size={18}
                  color="#007B8E"
                />
                <Text style={styles.cardTitle}>Counselor Review</Text>
              </View>
              <Text style={styles.infoLabel}>
                ISSUES ADDRESSED IN COUNSELLING
              </Text>
              <View style={styles.detailBox}>
                {s.issues_addressed ? (
                  <Text style={styles.detailBoxText}>
                    {s.issues_addressed}
                  </Text>
                ) : (
                  <Text style={styles.emptyValue}>Not recorded.</Text>
                )}
              </View>

              <Text style={[styles.infoLabel, styles.mt12]}>
                RECOVERY STATUS: ABSTINENCE AND PROGRESS
              </Text>
              <View style={styles.detailBox}>
                {s.recovery_status ? (
                  <Text style={styles.detailBoxText}>{s.recovery_status}</Text>
                ) : (
                  <Text style={styles.emptyValue}>Not recorded.</Text>
                )}
              </View>

              <Text style={[styles.infoLabel, styles.mt12]}>
                RELAPSE / SOBER
              </Text>
              {renderRelapseStatus(s.relapse_status)}

              <Text style={[styles.infoLabel, styles.mt12]}>
                OTHER COMMUNICATION: CALLS, LETTERS, ETC.
              </Text>
              <View style={styles.detailBox}>
                {s.other_communication ? (
                  <Text style={styles.detailBoxText}>
                    {s.other_communication}
                  </Text>
                ) : (
                  <Text style={styles.emptyValue}>Not recorded.</Text>
                )}
              </View>

              <Text style={[styles.infoLabel, styles.mt12]}>
                COUNSELOR IMPRESSION / FINAL REMARKS
              </Text>
              <View style={styles.detailBox}>
                {s.counselor_impression ? (
                  <Text style={styles.detailBoxText}>
                    {s.counselor_impression}
                  </Text>
                ) : (
                  <Text style={styles.emptyValue}>Not recorded.</Text>
                )}
              </View>
            </View>

            {isFollowup ? (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <MaterialCommunityIcons
                    name="shield-account-outline"
                    size={18}
                    color="#007B8E"
                  />
                  <Text style={styles.cardTitle}>Admin Phase</Text>
                </View>

                <Text style={styles.infoLabel}>FOLLOW-UP COUNT</Text>
                {s.follow_up_count !== undefined &&
                s.follow_up_count !== null ? (
                  <View style={styles.readOnlyPill}>
                    <Text style={styles.scorePillText}>
                      {s.follow_up_count}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.emptyValue}>Not recorded.</Text>
                )}

                <Text style={[styles.infoLabel, styles.mt12]}>
                  COMPLAINTS OF CLIENT
                </Text>
                {renderChipList(s.client_complaints, CLIENT_COMPLAINT_LABELS)}

                <Text style={[styles.infoLabel, styles.mt12]}>
                  ISSUE DEALT IN COUNSELLING
                </Text>
                {renderChipList(s.counselling_issues, COUNSELLING_ISSUE_LABELS)}
              </View>
            ) : null}

            <View style={styles.card}>
              <View style={styles.domainHeader}>
                <View style={styles.domainTitleGroup}>
                  <MaterialCommunityIcons
                    name="chart-line"
                    size={18}
                    color="#007B8E"
                  />
                  <Text style={[styles.cardTitle, styles.flexShrinkText]}>
                    Recovery Domain Scores
                  </Text>
                </View>
                <View style={styles.totalScorePill}>
                  <Text style={styles.totalScoreText}>
                    TOTAL SCORE: {s.total_recovery_score || 0} / 30
                  </Text>
                </View>
              </View>
              <View style={styles.infoGrid}>
                {(Object.keys(DETAILS_DOMAIN_LABELS) as RecoveryDomainKey[]).map(
                  key => (
                    <View key={key} style={styles.infoBlock}>
                      <Text style={styles.infoLabel}>
                        {DETAILS_DOMAIN_LABELS[key].toUpperCase()}
                      </Text>
                      {renderScoreSummary(scores[key])}
                    </View>
                  ),
                )}
              </View>
            </View>
          </>
        ) : null}

        {/* Prescriptions */}
        {rx?.medications?.length > 0 ? (
          <View style={styles.card}>
            <View style={styles.domainHeader}>
              <View style={styles.domainTitleGroup}>
                <MaterialCommunityIcons
                  name="pill"
                  size={18}
                  color="#007B8E"
                />
                <Text style={styles.cardTitle}>
                  Prescription ({rx.medications.length})
                </Text>
              </View>
              {rx._id ? (
                <TouchableOpacity
                  style={styles.printRxBtn}
                  disabled={printingRx}
                  onPress={() => handlePrintRx(rx._id)}>
                  <MaterialCommunityIcons
                    name="printer-outline"
                    size={14}
                    color="#007B8E"
                  />
                  <Text style={styles.printRxText}>
                    {printingRx ? 'Printing...' : 'Print Rx'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.medList}>
              {rx.medications.map((med: any, idx: number) => {
                const freq =
                  med.frequency || med.schedules?.[0]?.frequency || 'N/A';
                const dur =
                  med.duration || med.schedules?.[0]?.duration || '0';
                const qty =
                  med.quantity || med.schedules?.[0]?.quantity || '0';
                return (
                  <View key={idx} style={styles.medRow}>
                    <View style={styles.medIdxBadge}>
                      <Text style={styles.medIdxText}>{idx + 1}</Text>
                    </View>
                    <View style={styles.flex1}>
                      <Text style={styles.medName}>
                        {med.drug_name}{' '}
                        {med.strength ? `(${med.strength})` : ''}
                      </Text>
                      <View style={styles.medMetaRow}>
                        <View style={styles.symptomChip}>
                          <Text style={styles.symptomChipText}>{freq}</Text>
                        </View>
                        <View style={styles.symptomChip}>
                          <Text style={styles.symptomChipText}>{dur} Days</Text>
                        </View>
                        <View style={styles.symptomChip}>
                          <Text style={styles.symptomChipText}>{qty} Qty</Text>
                        </View>
                      </View>
                      {med.instructions ? (
                        <View style={styles.medInstructionBox}>
                          <Text style={styles.medInstructionLabel}>Note:</Text>
                          <Text style={styles.medInstructionText}>
                            {med.instructions}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>

            {rx.notes ? (
              <View style={styles.rxNotesBox}>
                <Text style={styles.infoLabel}>RX NOTES</Text>
                <Text style={styles.rxNotesText}>{rx.notes}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* Start Live Session Modal */}
      <Modal
        visible={startModalVisible}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setStartModalVisible(false)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setStartModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Start Clinical Session</Text>
            <Text style={styles.modalSub}>Pre-session remarks (optional)</Text>
            <TextInput
              style={styles.modalInput}
              multiline
              textAlignVertical="top"
              placeholder="Patient presentation or initial notes..."
              placeholderTextColor="#94A3B8"
              value={preRemarks}
              onChangeText={setPreRemarks}
            />
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setStartModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                disabled={starting}
                onPress={handleStartSession}>
                {starting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmText}>Begin Timer</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Conclude Live Session Modal */}
      <Modal
        visible={endModalVisible}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setEndModalVisible(false)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setEndModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Conclude Session</Text>
            <Text style={styles.modalSub}>Post-session clinical remarks</Text>
            <TextInput
              style={styles.modalInput}
              multiline
              textAlignVertical="top"
              placeholder="Summary of session and next steps..."
              placeholderTextColor="#94A3B8"
              value={postRemarks}
              onChangeText={setPostRemarks}
            />
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setEndModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                disabled={ending}
                onPress={handleEndSession}>
                {ending ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmText}>Save & Complete</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F4F7FA'},
  flex1: {flex: 1},
  center: {flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10},
  loadingText: {fontSize: 13.5, color: '#64748B'},
  errorText: {fontSize: 14, color: '#DC2626', fontWeight: '600'},
  scrollContent: {padding: 14},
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
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cardTitle: {fontSize: 15.5, fontWeight: '700', color: '#0F172A'},
  flexShrinkText: {flexShrink: 1},
  headerSummaryCard: {
    paddingVertical: 14,
  },
  headerCompactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pageTitle: {fontSize: 18, fontWeight: '700', color: '#0F172A'},
  headerCompactLeft: {
    flex: 1,
    gap: 8,
  },
  headerBadgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  typeChip: {
    backgroundColor: '#E0F2F5',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  typeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#007B8E',
    letterSpacing: 0.4,
  },
  numChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  numChipText: {fontSize: 11.5, fontWeight: '700', color: '#334155'},
  statusBadge: {
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: {fontSize: 11, fontWeight: '800'},
  inlineStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  inlineDateTimeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  dateTimeItem: {flexDirection: 'row', alignItems: 'center', gap: 5},
  dateTimeText: {fontSize: 12.5, fontWeight: '600', color: '#334155'},
  metaDot: {fontSize: 12, color: '#94A3B8', fontWeight: '700'},
  headerFullActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  flex1ActionBtn: {
    flex: 1,
    justifyContent: 'center',
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#007B8E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  skyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0284C7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  primaryActionBtnText: {fontSize: 12.5, fontWeight: '700', color: '#FFFFFF'},
  outlineActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#007B8E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    flexShrink: 0,
  },
  outlineActionBtnText: {fontSize: 12.5, fontWeight: '700', color: '#007B8E'},
  timerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  timerLabel: {fontSize: 13, fontWeight: '600', color: '#991B1B'},
  timerValue: {fontSize: 16, fontWeight: '800', color: '#DC2626'},
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 10,
  },
  endBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 10,
  },
  startBtnText: {fontSize: 13.5, fontWeight: '700', color: '#FFFFFF'},
  quickStatusRow: {flexDirection: 'row', gap: 10, marginTop: 10},
  quickBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  quickBtnRed: {borderColor: '#FCA5A5', backgroundColor: '#FEF2F2'},
  quickBtnText: {fontSize: 12.5, fontWeight: '600', color: '#475569'},
  quickBtnRedText: {color: '#DC2626'},
  infoGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 12},
  infoBlock: {width: '47%', minWidth: 130, gap: 4},
  infoBlockFull: {width: '100%', gap: 4},
  infoLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  infoLabelNoMargin: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  infoValueBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  rowCenterGap: {flexDirection: 'row', alignItems: 'center', gap: 6},
  infoValue: {fontSize: 13.5, fontWeight: '600', color: '#0F172A', flexShrink: 1},
  vitalsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  vitalItem: {flex: 1, gap: 5},
  vitalLabelRow: {flexDirection: 'row', alignItems: 'center', gap: 5},
  vitalBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  vitalValue: {fontSize: 14, fontWeight: '700', color: '#0F172A'},
  mt12: {marginTop: 12},
  detailBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
  },
  detailBoxText: {fontSize: 13.5, color: '#1E293B', lineHeight: 20},
  emptyValue: {fontSize: 12.5, color: '#94A3B8', fontStyle: 'italic'},
  readOnlyPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#E0F2F5',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  readOnlyPillText: {fontSize: 12, fontWeight: '700', color: '#007B8E'},
  scorePillText: {fontSize: 12.5, fontWeight: '800', color: '#007B8E'},
  relapseBadge: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  soberBadge: {backgroundColor: '#E8F5E9'},
  relapseAlertBadge: {backgroundColor: '#FEE2E2'},
  relapseBadgeText: {fontSize: 11, fontWeight: '800', letterSpacing: 0.4},
  soberBadgeText: {color: '#2E7D32'},
  relapseAlertBadgeText: {color: '#EF4444'},
  adminChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  adminChipText: {fontSize: 12, fontWeight: '600', color: '#475569'},
  emojiDisplayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  emojiSymbol: {fontSize: 14},
  emojiLabel: {fontSize: 12, fontWeight: '600', color: '#0F172A'},
  pillRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  symptomChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  symptomChipText: {fontSize: 11.5, fontWeight: '600', color: '#334155'},
  domainHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  domainTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 150,
  },
  totalScorePill: {
    backgroundColor: '#E0F2FE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0,
  },
  totalScoreText: {fontSize: 11, fontWeight: '800', color: '#0284C7'},
  printRxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#007B8E',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  printRxText: {fontSize: 11.5, fontWeight: '700', color: '#007B8E'},
  medList: {gap: 10},
  medRow: {
    flexDirection: 'row',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#F8FAFC',
  },
  medIdxBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medIdxText: {fontSize: 11.5, fontWeight: '700', color: '#FFFFFF'},
  medName: {fontSize: 13.5, fontWeight: '700', color: '#0F172A'},
  medMetaRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5},
  medInstructionBox: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#FEF7EC',
    borderLeftWidth: 2.5,
    borderLeftColor: '#F59E0B',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  medInstructionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F766E',
  },
  medInstructionText: {
    flex: 1,
    fontSize: 12,
    color: '#0F172A',
  },
  rxNotesBox: {
    marginTop: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    padding: 10,
  },
  rxNotesText: {fontSize: 12.5, color: '#92400E'},
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 10,
  },
  modalTitle: {fontSize: 16, fontWeight: '700', color: '#0F172A'},
  modalSub: {fontSize: 12.5, color: '#64748B'},
  modalInput: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 10,
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  modalBtnRow: {flexDirection: 'row', gap: 10, marginTop: 4},
  modalCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  modalCancelText: {fontSize: 13.5, fontWeight: '600', color: '#475569'},
  modalConfirmBtn: {
    flex: 1,
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {fontSize: 13.5, fontWeight: '700', color: '#FFFFFF'},
});
