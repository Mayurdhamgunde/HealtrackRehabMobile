import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import PlanVitalsModal from '@/features/plans/components/PlanVitalsModal';
import PlanReportsModal from '@/features/plans/components/PlanReportsModal';
import PlanPrescriptionModal from '@/features/plans/components/PlanPrescriptionModal';
import MedicationAdherenceSummary from '@/features/medications/components/MedicationAdherenceSummary';
import MedicationIntakeTrackerModal from '@/features/medications/components/MedicationIntakeTrackerModal';
import {idOf} from '@/features/medications/utils/medicationHelpers';
import {
  addPlanNote,
  archiveMedicalReport,
  deleteTherapyPlan,
  getPlanDetailsById,
  getPlanMedicalReports,
  getPlanVitals,
  revertTherapyPlan,
  type MedicalReportItem,
  type PlanNoteItem,
  type TherapyPlanDetailsResponse,
  type VitalsReading,
} from '@/features/plans/api/plansRepository';
import {
  printPlanSummaryPdf,
  printPrescriptionPdf,
} from '@/features/plans/utils/printTemplates';
import type {RootStackParamList} from '@/app/navigation/types';

function formatGbDate(d?: string | null): string {
  if (!d) return 'N/A';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-GB');
}

function formatShortDate(d?: string | null): string {
  if (!d) return 'N/A';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function calculateTherapyProgressByDays(
  start?: string,
  end?: string,
  status?: string,
  closureDate?: string,
): number {
  try {
    if (!start || !end) return 0;
    const startMs = new Date(start).getTime();
    const endMs = new Date(end).getTime();
    const total = endMs - startMs;
    if (total <= 0) return 100;

    let targetMs = new Date().setHours(0, 0, 0, 0);
    if (status?.toLowerCase() === 'completed') {
      if (closureDate) {
        const closedMs = new Date(closureDate).getTime();
        if (closedMs < endMs) {
          targetMs = closedMs;
        } else {
          return 100;
        }
      } else {
        return 100;
      }
    }

    const elapsed = targetMs - startMs;
    return Math.min(Math.max(Math.round((elapsed / total) * 100), 0), 100);
  } catch {
    return 0;
  }
}

/**
 * PlanDetailsScreen — Web-parity `planDetails.tsx` screen:
 * Hero timeline + Edit/Complete/Delete or Reopen/Print, Medical Info,
 * Closure Summary, Active Rx Manager, Vitals History, Medical Reports, Clinical Notes.
 */
export default function PlanDetailsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'PlanDetails'>>();
  const {planId, planName, patientId: paramPatientId} = route.params;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [details, setDetails] = useState<TherapyPlanDetailsResponse | null>(null);
  const [vitalsList, setVitalsList] = useState<VitalsReading[]>([]);
  const [reports, setReports] = useState<MedicalReportItem[]>([]);

  const [vitalsModal, setVitalsModal] = useState<{
    open: boolean;
    mode: 'list' | 'add';
    editReading?: VitalsReading | null;
  }>({open: false, mode: 'list'});

  const [reportsModal, setReportsModal] = useState<{
    open: boolean;
    mode: 'list' | 'add';
    report?: MedicalReportItem | null;
  }>({open: false, mode: 'list'});

  const [rxModal, setRxModal] = useState<{open: boolean; mode: 'list' | 'new'}>({
    open: false,
    mode: 'list',
  });

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [intakeModalOpen, setIntakeModalOpen] = useState(false);
  const [adherenceRefreshKey, setAdherenceRefreshKey] = useState(0);

  const [actionLoading, setActionLoading] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      const [planRes, vitalsRes, reportsRes] = await Promise.all([
        getPlanDetailsById(planId),
        getPlanVitals(planId),
        getPlanMedicalReports(planId),
      ]);
      setDetails(planRes);
      setVitalsList(vitalsRes);
      setReports(reportsRes);
      setAdherenceRefreshKey(k => k + 1);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [planId]);

  useFocusEffect(
    useCallback(() => {
      fetchAll();
    }, [fetchAll]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchAll();
  };

  const handleDeletePlan = () => {
    Alert.alert(
      'Delete Therapy Plan',
      'Are you sure you want to permanently delete this therapy plan? This action cannot be undone.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete Plan',
          style: 'destructive',
          onPress: async () => {
            setActionLoading(true);
            try {
              const res = await deleteTherapyPlan(planId);
              if (res.success) {
                Alert.alert('Deleted', 'Therapy plan deleted.', [
                  {text: 'OK', onPress: () => navigation.goBack()},
                ]);
              } else {
                Alert.alert('Error', res.message || 'Failed to delete plan.');
              }
            } finally {
              setActionLoading(false);
            }
          },
        },
      ],
    );
  };

  const handleReopenPlan = () => {
    Alert.alert(
      'Reopen Plan',
      'Are you sure you want to reopen this therapy plan? This will remove all closure details.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Reopen Plan',
          onPress: async () => {
            setActionLoading(true);
            try {
              const res = await revertTherapyPlan(planId);
              if (res.success) {
                await fetchAll();
              } else {
                Alert.alert('Error', res.message || 'Failed to reopen plan.');
              }
            } finally {
              setActionLoading(false);
            }
          },
        },
      ],
    );
  };

  const handleArchiveReportInline = (report: MedicalReportItem) => {
    Alert.alert(
      'Archive Medical Report',
      `Archive "${report.report_type || 'Medical Report'}"?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            const res = await archiveMedicalReport(report._id);
            if (res.success) {
              fetchAll();
            } else {
              Alert.alert('Error', res.message || 'Failed to archive report.');
            }
          },
        },
      ],
    );
  };

  const handlePrintPlanSummary = async () => {
    setPrintingPdf(true);
    try {
      await printPlanSummaryPdf(planId);
    } catch (err: any) {
      Alert.alert('Print Failed', err?.message || 'Unable to generate PDF.');
    } finally {
      setPrintingPdf(false);
    }
  };

  const handlePrintActiveRx = async () => {
    if (!details?.prescription?._id) return;
    setPrintingPdf(true);
    try {
      await printPrescriptionPdf(details.prescription._id);
    } catch (err: any) {
      Alert.alert('Print Failed', err?.message || 'Unable to generate Rx PDF.');
    } finally {
      setPrintingPdf(false);
    }
  };

  const handleSaveNote = async () => {
    const trimmed = noteText.trim();
    if (!trimmed) {
      Alert.alert('Required', 'Please enter clinical note content.');
      return;
    }
    setSavingNote(true);
    try {
      const res = await addPlanNote(planId, trimmed);
      if (res.success) {
        setNoteText('');
        setNoteModalOpen(false);
        await fetchAll();
      } else {
        Alert.alert('Error', res.message || 'Failed to add note.');
      }
    } finally {
      setSavingNote(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName={planName || 'Plan Details'} />
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color="#007B8E" />
        </View>
      </View>
    );
  }

  const tp = details?.therapy_plan;
  if (!details || !tp) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Plan Details" />
        <View style={styles.loaderWrap}>
          <Text style={styles.emptyDashedText}>Therapy plan not found.</Text>
        </View>
      </View>
    );
  }

  const patientId = details.patient_id || paramPatientId || '';
  const patientName = details.patient_name || 'Patient';
  const isCompleted = String(tp.status || '').toLowerCase() === 'completed';
  const closureInfo = details.closure_summary?.closure_information;
  const closureReason =
    closureInfo?.closure_reason || details.closure_summary?.closure_reason;
  const closureDate = tp.closure_date || closureInfo?.closure_date;

  const progressPct = calculateTherapyProgressByDays(
    tp.therapy_start,
    tp.therapy_end,
    tp.status,
    closureDate,
  );

  const activePrescription =
    details.prescription ||
    details.closure_summary?.post_care_prescription ||
    null;
  const activeReports = reports.filter(
    r => (r.status || '').toLowerCase() !== 'archived',
  );
  const notesList: PlanNoteItem[] = Array.isArray(tp.notes)
    ? [...tp.notes].reverse()
    : [];

  const symptomsDisplay = Array.isArray(tp.patient_symptoms)
    ? (tp.patient_symptoms as string[]).join(', ')
    : tp.patient_symptoms || 'N/A';

  return (
    <View style={styles.container}>
      <BackTopTab screenName={tp.therapy_name || planName || 'Plan Details'} />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: Math.max(insets.bottom + 48, 84)},
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#007B8E']}
          />
        }
        showsVerticalScrollIndicator={false}>
        {/* Hero Panel */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            {details.patient_image ? (
              <Image
                source={{uri: details.patient_image}}
                style={styles.avatarImg}
              />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarInitial}>
                  {patientName.charAt(0).toUpperCase() || 'P'}
                </Text>
              </View>
            )}

            <View style={styles.heroInfo}>
              <TouchableOpacity
                disabled={!patientId}
                onPress={() =>
                  patientId &&
                  navigation.navigate('PatientDetail', {
                    patientId,
                    patientName,
                  })
                }>
                <Text style={styles.heroPatientName}>{patientName}</Text>
              </TouchableOpacity>
              <Text style={styles.heroPlanSubtitle}>
                {tp.therapy_name || 'Therapy Plan'}
              </Text>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryBadgeText}>
                  {(
                    tp.patient_therapy_category ||
                    tp.therapy_category ||
                    'In Clinic'
                  ).toUpperCase()}
                </Text>
              </View>
            </View>
          </View>

          {/* Timeline Progress */}
          <View style={styles.timelineBlock}>
            <View style={styles.timelineHeader}>
              <Text style={styles.timelineLabel}>
                TREATMENT PROGRESS (TIMELINE)
              </Text>
              <Text style={styles.timelinePct}>{progressPct}%</Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[styles.progressFill, {width: `${progressPct}%`}]}
              />
            </View>
            <View style={styles.timelineDatesRow}>
              <Text style={styles.timelineDateText}>
                Start: {formatGbDate(tp.therapy_start)}
              </Text>
              <Text style={styles.timelineDateText}>
                Duration: {tp.therapy_duration || ''}
              </Text>
              <Text style={styles.timelineDateText}>
                End: {formatGbDate(tp.therapy_end)}
              </Text>
            </View>
          </View>

          {/* Action Buttons matching Web heroRight */}
          <View style={styles.heroActionRow}>
            {isCompleted ? (
              <>
                <TouchableOpacity
                  style={styles.reopenBtn}
                  disabled={actionLoading}
                  onPress={handleReopenPlan}>
                  <Text style={styles.reopenBtnText}>Reopen Plan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.editOutlineBtn}
                  disabled={printingPdf}
                  onPress={handlePrintPlanSummary}>
                  {printingPdf ? (
                    <ActivityIndicator size="small" color="#1E293B" />
                  ) : (
                    <>
                      <MaterialCommunityIcons
                        name="printer-outline"
                        size={15}
                        color="#1E293B"
                      />
                      <Text style={styles.editOutlineBtnText}>Print</Text>
                    </>
                  )}
                </TouchableOpacity>
                <View style={styles.completedBtnDisabled}>
                  <MaterialCommunityIcons
                    name="check-circle-outline"
                    size={15}
                    color="#64748B"
                  />
                  <Text style={styles.completedBtnText}>Completed</Text>
                </View>
              </>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.editOutlineBtn}
                  onPress={() =>
                    navigation.navigate('EditPlan', {
                      planId,
                      patientId,
                      patientName,
                    })
                  }>
                  <MaterialCommunityIcons
                    name="square-edit-outline"
                    size={15}
                    color="#1E293B"
                  />
                  <Text style={styles.editOutlineBtnText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.completeGreenBtn}
                  onPress={() =>
                    navigation.navigate('ClosePlan', {
                      planId,
                      planName: tp.therapy_name,
                      patientName,
                    })
                  }>
                  <MaterialCommunityIcons
                    name="check-circle"
                    size={15}
                    color="#FFFFFF"
                  />
                  <Text style={styles.completeGreenBtnText}>Complete</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteDangerBtn}
                  disabled={actionLoading}
                  onPress={handleDeletePlan}>
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={15}
                    color="#EF4444"
                  />
                  <Text style={styles.deleteDangerBtnText}>Delete</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>

        {/* Closure Summary Card (if completed) matching Web closureSummary.tsx */}
        {isCompleted && details.closure_summary && (
          <View style={styles.closureContainer}>
            {(() => {
              const reasonStr = closureReason || 'Completed';
              const lower = reasonStr.toLowerCase();
              const bannerBg =
                lower === 'incomplete'
                  ? '#F59E0B'
                  : lower === 'dropout'
                  ? '#EF4444'
                  : lower === 'refer'
                  ? '#3B82F6'
                  : lower === 'opd'
                  ? '#8B5CF6'
                  : '#1D8391';
              const bannerTitle =
                lower === 'incomplete'
                  ? 'Therapy Plan Incomplete'
                  : lower === 'dropout'
                  ? 'Patient Dropped Out'
                  : lower === 'refer'
                  ? 'Patient Referred'
                  : lower === 'opd'
                  ? 'Transferred to OPD'
                  : 'Therapy Plan Completed';
              const bannerIcon =
                lower === 'incomplete'
                  ? 'alert-circle'
                  : lower === 'dropout'
                  ? 'close-circle'
                  : lower === 'refer'
                  ? 'share-outline'
                  : lower === 'opd'
                  ? 'hospital-building'
                  : 'check-circle';
              const stats = details.closure_summary.session_statistics;
              const dur = details.closure_summary.therapy_duration;
              const nextDate =
                closureInfo?.next_visit_date ||
                details.closure_summary.next_visit_date;
              const postCareRx = details.closure_summary.post_care_prescription;

              return (
                <>
                  <View
                    style={[styles.closureBanner, {backgroundColor: bannerBg}]}>
                    <View style={styles.closureBannerLeft}>
                      <MaterialCommunityIcons
                        name={bannerIcon}
                        size={22}
                        color="#FFFFFF"
                      />
                      <View style={styles.closureBannerInfo}>
                        <Text style={styles.closureBannerTitle}>
                          {bannerTitle}
                        </Text>
                        <Text style={styles.closureBannerSub}>
                          Closure Summary
                        </Text>
                      </View>
                    </View>
                    <View style={styles.closureStatusPill}>
                      <Text style={styles.closureStatusPillText}>
                        STATUS: {reasonStr.toUpperCase()}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.card}>
                    <View style={styles.cardHeader}>
                      <View style={styles.headerTitleGroup}>
                        <MaterialCommunityIcons
                          name="shield-check-outline"
                          size={18}
                          color="#007B8E"
                        />
                        <Text style={styles.cardTitle}>Closure status</Text>
                      </View>
                    </View>
                    <View style={styles.infoGridRow}>
                      <InfoBlock
                        label="CLOSED BY"
                        value={closureInfo?.closed_by_name || 'Unknown'}
                        valueColor="#0D6E7A"
                      />
                      <InfoBlock
                        label="REASON"
                        value={reasonStr}
                        valueColor={bannerBg}
                      />
                    </View>
                    <InfoBlock
                      label="CLOSURE DATE"
                      value={formatShortDate(
                        closureInfo?.closure_date ||
                          details.closure_summary.closure_date,
                      )}
                      full
                    />
                    {closureInfo?.closure_details ||
                    details.closure_summary.closure_details ? (
                      <InfoBlock
                        label="DETAILED SUMMARY"
                        value={
                          closureInfo?.closure_details ||
                          details.closure_summary.closure_details ||
                          ''
                        }
                        full
                      />
                    ) : null}
                    {closureInfo?.treatment_outcome ? (
                      <InfoBlock
                        label="TREATMENT OUTCOME"
                        value={closureInfo.treatment_outcome}
                        full
                      />
                    ) : null}
                    {closureInfo?.final_remarks ? (
                      <InfoBlock
                        label="FINAL REMARKS"
                        value={closureInfo.final_remarks}
                        full
                      />
                    ) : null}
                    {closureInfo?.follow_up_recommendations ? (
                      <InfoBlock
                        label="FOLLOW UP RECOMMENDATIONS"
                        value={closureInfo.follow_up_recommendations}
                        full
                      />
                    ) : null}
                  </View>

                  {stats ? (
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <View style={styles.headerTitleGroup}>
                          <MaterialCommunityIcons
                            name="chart-line"
                            size={18}
                            color="#007B8E"
                          />
                          <Text style={styles.cardTitle}>Session Stats</Text>
                        </View>
                      </View>
                      <View style={styles.statsGrid4}>
                        <View style={styles.statMiniBox}>
                          <Text style={styles.statMiniVal}>
                            {stats.estimated_sessions ?? 0}
                          </Text>
                          <Text style={styles.statMiniLbl}>ESTIMATED</Text>
                        </View>
                        <View style={styles.statMiniBox}>
                          <Text style={styles.statMiniVal}>
                            {stats.completed_sessions ?? 0}
                          </Text>
                          <Text style={styles.statMiniLbl}>COMPLETED</Text>
                        </View>
                        <View style={styles.statMiniBox}>
                          <Text style={styles.statMiniVal}>
                            {stats.total_sessions_conducted ?? 0}
                          </Text>
                          <Text style={styles.statMiniLbl}>CONDUCTED</Text>
                        </View>
                        <View style={styles.statMiniBox}>
                          <Text style={styles.statMiniValTeal}>
                            {stats.completion_rate || '0%'}
                          </Text>
                          <Text style={styles.statMiniLbl}>RATE</Text>
                        </View>
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.card}>
                    <View style={styles.cardHeader}>
                      <View style={styles.headerTitleGroup}>
                        <MaterialCommunityIcons
                          name="calendar-range"
                          size={18}
                          color="#1E293B"
                        />
                        <Text style={styles.cardTitle}>Therapy Duration</Text>
                      </View>
                    </View>
                    <View style={styles.durationTimeline}>
                      <View style={styles.durationNodeRow}>
                        <View style={styles.durationTrackCol}>
                          <View style={styles.durationDot} />
                          <View style={styles.durationLine} />
                        </View>
                        <View style={styles.durationContentCol}>
                          <Text style={styles.infoLabel}>PLANNED START</Text>
                          <Text style={styles.infoValue}>
                            {formatShortDate(
                              dur?.planned_start || tp.therapy_start,
                            )}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.durationNodeRow}>
                        <View style={styles.durationTrackCol}>
                          <View style={styles.durationDot} />
                          <View style={styles.durationLine} />
                        </View>
                        <View style={styles.durationContentCol}>
                          <Text style={styles.infoLabel}>PLANNED END</Text>
                          <Text style={styles.infoValue}>
                            {formatShortDate(
                              dur?.planned_end || tp.therapy_end,
                            )}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.durationNodeRow}>
                        <View style={styles.durationTrackCol}>
                          <View style={styles.durationDotActive} />
                        </View>
                        <View style={styles.durationContentColLast}>
                          <Text style={styles.infoLabel}>ACTUAL CLOSURE</Text>
                          <Text style={[styles.infoValue, styles.tealBoldVal]}>
                            {formatShortDate(
                              dur?.actual_closure || closureDate,
                            )}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  <View style={styles.card}>
                    <View style={styles.cardHeader}>
                      <View style={styles.headerTitleGroup}>
                        <MaterialCommunityIcons
                          name="shield-outline"
                          size={18}
                          color="#1E293B"
                        />
                        <Text style={styles.cardTitle}>Next Step</Text>
                      </View>
                    </View>
                    <View style={styles.infoGridRow}>
                      <InfoBlock
                        label="FOLLOW UP DATE"
                        value={formatShortDate(nextDate)}
                        valueColor="#0D6E7A"
                      />
                      <View style={styles.infoItem}>
                        <Text style={styles.infoLabel}>POST-CARE RX</Text>
                        <View style={styles.postCareRxBadge}>
                          <Text style={styles.postCareRxText}>
                            {postCareRx
                              ? postCareRx.prescription_number || 'Issued'
                              : 'None'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </>
              );
            })()}
          </View>
        )}

        {/* Medical Information */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.headerTitleGroup}>
              <MaterialCommunityIcons
                name="stethoscope"
                size={18}
                color="#007B8E"
              />
              <Text style={styles.cardTitle}>Medical Information</Text>
            </View>
          </View>

          <View style={styles.infoGridRow}>
            <InfoBlock label="DIAGNOSIS" value={tp.patient_diagnosis || 'N/A'} />
            <InfoBlock label="ICD-11 CODE" value={tp.ICD_11_Codes || 'N/A'} />
          </View>

          <InfoBlock label="SYMPTOMS" value={symptomsDisplay} full />
          <InfoBlock
            label="MARKS OF IDENTIFICATION"
            value={tp.MarksOfIdentification || 'N/A'}
            full
          />

          <View style={styles.infoGridRow}>
            <InfoBlock
              label="CREATED BY"
              value={details.created_by_name || 'Unknown'}
            />
            <InfoBlock
              label="REVIEWER"
              value={tp.reviewer || 'Clinic Lead'}
            />
          </View>
        </View>

        {/* Active Rx Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.headerTitleGroup}>
              <MaterialCommunityIcons
                name="briefcase-outline"
                size={18}
                color="#1E293B"
              />
              <Text style={styles.cardTitle}>Active Rx</Text>
            </View>
            <View style={styles.cardActions}>
              {activePrescription?._id ? (
                <TouchableOpacity
                  style={styles.smallOutlineBtn}
                  onPress={handlePrintActiveRx}>
                  <MaterialCommunityIcons
                    name="printer-outline"
                    size={14}
                    color="#374151"
                  />
                </TouchableOpacity>
              ) : null}
              {activePrescription?._id &&
              (activePrescription.medications?.length ?? 0) > 0 ? (
                <TouchableOpacity
                  style={[styles.smallOutlineBtn, styles.intakeBtn]}
                  onPress={() => setIntakeModalOpen(true)}>
                  <MaterialCommunityIcons
                    name="pill"
                    size={12}
                    color="#64748B"
                  />
                  <Text style={styles.smallOutlineBtnText}>INTAKE</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.smallOutlineBtn}
                onPress={() => setRxModal({open: true, mode: 'list'})}>
                <Text style={styles.smallOutlineBtnText}>VIEW</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallTealOutlineBtn}
                onPress={() => setRxModal({open: true, mode: 'new'})}>
                <Text style={styles.smallTealOutlineBtnText}>+ NEW</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!activePrescription ||
          !activePrescription.medications ||
          activePrescription.medications.length === 0 ? (
            <View style={styles.emptyDashedBox}>
              <Text style={styles.emptyDashedText}>No active prescriptions.</Text>
            </View>
          ) : (
            <View style={styles.rxTable}>
              <View style={styles.rxTableHead}>
                <Text style={[styles.rxTh, styles.colMed]}>Medicine</Text>
                <Text style={[styles.rxTh, styles.colFreq]}>Freq</Text>
                <Text style={[styles.rxTh, styles.colDays]}>Days</Text>
                <Text style={[styles.rxTh, styles.colInstr]}>Instr.</Text>
              </View>
              {activePrescription.medications.map((m, idx) => (
                <View key={idx} style={styles.rxTableRow}>
                  <View style={styles.colMed}>
                    <Text style={styles.rxMedName}>{m.drug_name}</Text>
                    {m.strength ? (
                      <Text style={styles.rxMedStrength}>{m.strength}</Text>
                    ) : null}
                  </View>
                  <View style={styles.colFreq}>
                    {Array.isArray(m.schedules) && m.schedules.length > 0 ? (
                      m.schedules.map((s, sIdx) => (
                        <Text key={sIdx} style={styles.rxCellText}>
                          {s.frequency}
                        </Text>
                      ))
                    ) : (
                      <Text style={styles.rxCellText}>{m.frequency || '—'}</Text>
                    )}
                  </View>
                  <View style={styles.colDays}>
                    {Array.isArray(m.schedules) && m.schedules.length > 0 ? (
                      m.schedules.map((s, sIdx) => (
                        <Text key={sIdx} style={styles.rxCellText}>
                          {s.duration} Days
                        </Text>
                      ))
                    ) : (
                      <Text style={styles.rxCellText}>
                        {m.duration ? `${m.duration} Days` : '—'}
                      </Text>
                    )}
                  </View>
                  <View style={styles.colInstr}>
                    <Text style={styles.rxCellText}>
                      {m.instructions || '-'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
          {activePrescription?._id &&
          (activePrescription.medications?.length ?? 0) > 0 ? (
            <MedicationAdherenceSummary
              prescriptionId={idOf(activePrescription._id)}
              refreshKey={adherenceRefreshKey}
            />
          ) : null}
        </View>

        {/* Vitals History Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.headerTitleGroup}>
              <MaterialCommunityIcons
                name="heart-pulse"
                size={18}
                color="#1E293B"
              />
              <Text style={styles.cardTitle}>Vitals History</Text>
            </View>
            <View style={styles.cardActions}>
              <TouchableOpacity
                style={styles.smallOutlineBtn}
                onPress={() => setVitalsModal({open: true, mode: 'list'})}>
                <Text style={styles.smallOutlineBtnText}>VIEW</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallOutlineBtn}
                onPress={() =>
                  setVitalsModal({open: true, mode: 'add', editReading: null})
                }>
                <Text style={styles.smallOutlineBtnText}>+ ADD</Text>
              </TouchableOpacity>
            </View>
          </View>

          {vitalsList.length === 0 ? (
            <View style={styles.emptyDashedBox}>
              <MaterialCommunityIcons
                name="heart-pulse"
                size={22}
                color="#CBD5E1"
              />
              <Text style={styles.emptyDashedText}>No vitals recorded yet.</Text>
            </View>
          ) : (
            <View style={styles.innerList}>
              {vitalsList.slice(0, 3).map((v, idx) => (
                <View key={v._id || String(idx)} style={styles.itemBox}>
                  <View style={styles.itemHeaderRow}>
                    <Text style={styles.itemTitle}>
                      {v.recorded_at
                        ? `${new Date(v.recorded_at).toLocaleDateString()} at ${new Date(
                            v.recorded_at,
                          ).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : 'Recorded Vitals'}
                    </Text>
                    <View style={styles.itemMetaRight}>
                      <Text style={styles.itemSubTag}>
                        {v.recorded_by_name || 'Staff'}
                      </Text>
                      {v._id ? (
                        <TouchableOpacity
                          onPress={() =>
                            setVitalsModal({
                              open: true,
                              mode: 'add',
                              editReading: v,
                            })
                          }>
                          <MaterialCommunityIcons
                            name="pencil-outline"
                            size={15}
                            color="#007B8E"
                          />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                  <View style={styles.tagsRow}>
                    {v.bp_systolic && v.bp_diastolic ? (
                      <Text style={styles.medTag}>
                        BP: {v.bp_systolic}/{v.bp_diastolic}
                      </Text>
                    ) : null}
                    {v.pulse ? (
                      <Text style={styles.medTag}>HR: {v.pulse} bpm</Text>
                    ) : null}
                    {v.temperature ? (
                      <Text style={styles.medTag}>Temp: {v.temperature}</Text>
                    ) : null}
                    {v.spo2 ? (
                      <Text style={styles.medTag}>SpO2: {v.spo2}%</Text>
                    ) : null}
                    {v.weight ? (
                      <Text style={styles.medTag}>Wt: {v.weight}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Medical Reports Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.headerTitleGroup}>
              <MaterialCommunityIcons
                name="briefcase-plus-outline"
                size={18}
                color="#1E293B"
              />
              <Text style={styles.cardTitle}>Medical Reports</Text>
            </View>
            <View style={styles.cardActions}>
              <TouchableOpacity
                style={styles.smallOutlineBtn}
                onPress={() => setReportsModal({open: true, mode: 'list'})}>
                <Text style={styles.smallOutlineBtnText}>VIEW</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.smallOutlineBtn}
                onPress={() =>
                  setReportsModal({open: true, mode: 'add', report: null})
                }>
                <Text style={styles.smallOutlineBtnText}>+ ADD</Text>
              </TouchableOpacity>
            </View>
          </View>

          {activeReports.length === 0 ? (
            <View style={styles.emptyDashedBox}>
              <MaterialCommunityIcons
                name="medical-bag"
                size={22}
                color="#CBD5E1"
              />
              <Text style={styles.emptyDashedText}>
                No active medical reports.
              </Text>
            </View>
          ) : (
            <View style={styles.innerList}>
              {activeReports.map(rep => (
                <TouchableOpacity
                  key={rep._id}
                  style={styles.itemBox}
                  onPress={() =>
                    setReportsModal({open: true, mode: 'list', report: rep})
                  }>
                  <View style={styles.itemHeaderRow}>
                    <Text style={styles.itemTitle}>
                      {rep.report_type || 'Medical Report'}
                    </Text>
                    <View style={styles.itemMetaRight}>
                      <Text style={styles.itemSubTag}>
                        {rep.report_date
                          ? new Date(rep.report_date).toLocaleDateString()
                          : ''}
                      </Text>
                      <TouchableOpacity
                        onPress={() =>
                          setReportsModal({
                            open: true,
                            mode: 'list',
                            report: rep,
                          })
                        }>
                        <MaterialCommunityIcons
                          name="pencil-outline"
                          size={15}
                          color="#007B8E"
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleArchiveReportInline(rep)}>
                        <MaterialCommunityIcons
                          name="archive-arrow-down-outline"
                          size={15}
                          color="#EF4444"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <Text style={styles.itemSubItalic}>
                    Lab: {rep.lab_name || 'Unknown'}
                  </Text>
                  <View style={styles.tagsRow}>
                    {rep.report_number ? (
                      <Text style={styles.medTag}>{rep.report_number}</Text>
                    ) : null}
                    {rep.status ? (
                      <Text style={[styles.medTag, styles.statusGreenTag]}>
                        {rep.status}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Clinical Notes Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.headerTitleGroup}>
              <MaterialCommunityIcons
                name="note-text-outline"
                size={18}
                color="#1E293B"
              />
              <Text style={styles.cardTitle}>Clinical Notes</Text>
            </View>
            <TouchableOpacity
              style={styles.smallOutlineBtn}
              onPress={() => {
                setNoteText('');
                setNoteModalOpen(true);
              }}>
              <Text style={styles.smallOutlineBtnText}>+ ADD NOTE</Text>
            </TouchableOpacity>
          </View>

          {notesList.length === 0 ? (
            <View style={styles.emptyDashedBox}>
              <Text style={styles.emptyDashedText}>
                No clinical notes recorded.
              </Text>
            </View>
          ) : (
            <View style={styles.innerList}>
              {notesList.map((n, idx) => (
                <View key={n._id || String(idx)} style={styles.noteCard}>
                  <View style={styles.noteTop}>
                    {n.doctor_name ? (
                      <Text style={styles.noteAuthor}>{n.doctor_name}</Text>
                    ) : (
                      <View />
                    )}
                    <Text style={styles.noteDate}>
                      {n.date ? new Date(n.date).toLocaleDateString() : ''}
                    </Text>
                  </View>
                  <Text style={styles.noteBody}>{n.note}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modals (non-nested) */}
      <PlanVitalsModal
        visible={vitalsModal.open}
        planId={planId}
        vitalsList={vitalsList}
        initialMode={vitalsModal.mode}
        initialEditReading={vitalsModal.editReading}
        onClose={() => setVitalsModal({open: false, mode: 'list'})}
        onSaved={fetchAll}
      />

      <PlanReportsModal
        visible={reportsModal.open}
        planId={planId}
        patientId={patientId}
        reports={reports}
        initialMode={reportsModal.mode}
        initialReport={reportsModal.report}
        onClose={() => setReportsModal({open: false, mode: 'list'})}
        onSaved={fetchAll}
      />

      <PlanPrescriptionModal
        visible={rxModal.open}
        planId={planId}
        patientId={patientId}
        postCarePrescriptionId={
          details.closure_summary?.post_care_prescription?._id || null
        }
        initialMode={rxModal.mode}
        onClose={() => setRxModal({open: false, mode: 'list'})}
        onChanged={fetchAll}
      />

      <MedicationIntakeTrackerModal
        visible={intakeModalOpen}
        prescription={activePrescription}
        readOnly
        onClose={() => {
          setIntakeModalOpen(false);
          setAdherenceRefreshKey(k => k + 1);
        }}
      />

      {/* Add Note Modal matching Web */}
      <Modal
        visible={noteModalOpen}
        transparent
        navigationBarTranslucent={false}
        animationType="fade"
        onRequestClose={() => setNoteModalOpen(false)}>
        <Pressable
          style={styles.noteOverlay}
          onPress={() => setNoteModalOpen(false)}>
          <Pressable style={styles.noteModalCard} onPress={() => {}}>
            <View style={styles.noteModalHeader}>
              <View style={styles.noteModalTitleRow}>
                <MaterialCommunityIcons
                  name="medical-bag"
                  size={18}
                  color="#007B8E"
                />
                <Text style={styles.noteModalTitle}>Add Note</Text>
              </View>
              <TouchableOpacity
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                onPress={() => setNoteModalOpen(false)}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={styles.noteInputBox}>
              <TextInput
                style={styles.noteInput}
                value={noteText}
                onChangeText={t => setNoteText(t.slice(0, 500))}
                placeholder="Enter your note here..."
                placeholderTextColor="#94A3B8"
                multiline
                maxLength={500}
              />
              <Text style={styles.charCount}>{noteText.length}/500</Text>
            </View>

            <View style={styles.noteBtnRow}>
              <TouchableOpacity
                style={styles.noteCancelBtn}
                disabled={savingNote}
                onPress={() => setNoteModalOpen(false)}>
                <Text style={styles.noteCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.noteSaveBtn}
                disabled={savingNote}
                onPress={handleSaveNote}>
                {savingNote ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.noteSaveText}>Save Note</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function InfoBlock({
  label,
  value,
  full,
  valueColor,
}: {
  label: string;
  value: string;
  full?: boolean;
  valueColor?: string;
}) {
  return (
    <View style={[styles.infoItem, full && styles.infoItemFull]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text
        style={[
          styles.infoValue,
          valueColor ? styles.infoValueAccent : null,
          valueColor ? {color: valueColor} : null,
        ]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F8FAFC'},
  flex: {flex: 1},
  loaderWrap: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  scrollContent: {padding: 16, paddingBottom: 40, gap: 14},
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  heroTopRow: {flexDirection: 'row', alignItems: 'center', gap: 14},
  avatarImg: {
    width: 56,
    height: 56,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: '#E0F2F5',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {fontSize: 22, fontWeight: '700', color: '#007B8E'},
  heroInfo: {flex: 1, gap: 3},
  heroPatientName: {fontSize: 18, fontWeight: '700', color: '#1E293B'},
  heroPlanSubtitle: {fontSize: 13.5, fontWeight: '500', color: '#64748B'},
  categoryBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E0F2F5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    marginTop: 3,
  },
  categoryBadgeText: {fontSize: 10.5, fontWeight: '700', color: '#007B8E'},
  timelineBlock: {gap: 6},
  timelineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  timelineLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  timelinePct: {fontSize: 13.5, fontWeight: '700', color: '#007B8E'},
  progressTrack: {
    height: 6,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  progressFill: {height: '100%', backgroundColor: '#007B8E', borderRadius: 10},
  timelineDatesRow: {flexDirection: 'row', justifyContent: 'space-between'},
  timelineDateText: {fontSize: 11.5, color: '#64748B', fontWeight: '500'},
  heroActionRow: {flexDirection: 'row', gap: 8, paddingTop: 4},
  editOutlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  editOutlineBtnText: {fontSize: 13, fontWeight: '600', color: '#1E293B'},
  completeGreenBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 6,
    backgroundColor: '#10B981',
  },
  completeGreenBtnText: {fontSize: 13, fontWeight: '600', color: '#FFFFFF'},
  deleteDangerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFFFF',
  },
  deleteDangerBtnText: {fontSize: 13, fontWeight: '600', color: '#EF4444'},
  reopenBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FFFFFF',
  },
  reopenBtnText: {fontSize: 13, fontWeight: '600', color: '#EF4444'},
  completedBtnDisabled: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    opacity: 0.7,
  },
  completedBtnText: {fontSize: 13, fontWeight: '600', color: '#64748B'},
  closureContainer: {
    gap: 12,
  },
  closureBanner: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#1D8391',
    borderRadius: 10,
    padding: 14,
  },
  closureBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
  },
  closureBannerInfo: {flex: 1},
  closureBannerTitle: {fontSize: 15.5, fontWeight: '700', color: '#FFFFFF'},
  closureBannerSub: {fontSize: 12, color: '#E0F2F5', marginTop: 1},
  closureStatusPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  closureStatusPillText: {fontSize: 10.5, fontWeight: '800', color: '#FFFFFF'},
  durationTimeline: {gap: 0},
  durationNodeRow: {flexDirection: 'row', gap: 10},
  durationTrackCol: {width: 14, alignItems: 'center'},
  durationDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#CBD5E1',
    marginTop: 4,
  },
  durationDotActive: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#0D6E7A',
    marginTop: 4,
  },
  durationLine: {
    width: 2,
    flex: 1,
    minHeight: 16,
    backgroundColor: '#E2E8F0',
    marginVertical: 2,
  },
  durationContentCol: {flex: 1, paddingBottom: 12, gap: 2},
  durationContentColLast: {flex: 1, gap: 2},
  tealBoldVal: {color: '#0D6E7A', fontWeight: '700'},
  postCareRxBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E6F4F6',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 2,
  },
  postCareRxText: {fontSize: 12, fontWeight: '700', color: '#0D6E7A'},
  statsGrid4: {
    flexDirection: 'row',
    gap: 8,
  },
  statMiniBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 2,
  },
  statMiniVal: {fontSize: 15, fontWeight: '700', color: '#1E293B'},
  statMiniValTeal: {fontSize: 15, fontWeight: '700', color: '#007B8E'},
  statMiniLbl: {fontSize: 9.5, fontWeight: '700', color: '#64748B'},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 10,
  },
  headerTitleGroup: {flexDirection: 'row', alignItems: 'center', gap: 8},
  cardTitle: {fontSize: 15.5, fontWeight: '700', color: '#1E293B'},
  cardActions: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6},
  smallOutlineBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  intakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  smallOutlineBtnText: {fontSize: 10.5, fontWeight: '600', color: '#64748B'},
  smallTealOutlineBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#007B8E',
    backgroundColor: '#FFFFFF',
  },
  smallTealOutlineBtnText: {fontSize: 10.5, fontWeight: '600', color: '#007B8E'},
  infoGridRow: {flexDirection: 'row', gap: 12},
  infoItem: {flex: 1, gap: 3},
  infoItemFull: {width: '100%', flex: 0},
  infoLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  infoValue: {fontSize: 13.5, fontWeight: '500', color: '#1E293B'},
  infoValueAccent: {fontWeight: '600'},
  emptyDashedBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 22,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyDashedText: {fontSize: 12.5, color: '#94A3B8', textAlign: 'center'},
  rxTable: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    overflow: 'hidden',
  },
  rxTableHead: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  rxTh: {fontSize: 10.5, fontWeight: '700', color: '#64748B'},
  rxTableRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    alignItems: 'flex-start',
  },
  colMed: {flex: 1.4, paddingRight: 4},
  colFreq: {flex: 1, paddingRight: 4},
  colDays: {flex: 0.9, paddingRight: 4},
  colInstr: {flex: 1.1},
  rxMedName: {fontSize: 12.5, fontWeight: '700', color: '#1E293B'},
  rxMedStrength: {fontSize: 11, color: '#64748B'},
  rxCellText: {fontSize: 11.5, color: '#334155'},
  innerList: {gap: 8},
  itemBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    padding: 12,
    gap: 6,
  },
  itemHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  itemTitle: {fontSize: 13, fontWeight: '700', color: '#1E293B', flex: 1},
  itemMetaRight: {flexDirection: 'row', alignItems: 'center', gap: 8},
  itemSubTag: {fontSize: 11, color: '#64748B'},
  itemSubItalic: {fontSize: 11.5, fontStyle: 'italic', color: '#94A3B8'},
  tagsRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  medTag: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    fontSize: 10.5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    color: '#64748B',
    fontWeight: '600',
  },
  statusGreenTag: {color: '#10B981'},
  noteCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 6,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 3,
    borderLeftColor: '#0D6E7A',
  },
  noteTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  noteAuthor: {fontSize: 12, fontWeight: '700', color: '#007B8E'},
  noteDate: {fontSize: 11, color: '#64748B'},
  noteBody: {fontSize: 13, color: '#334155', lineHeight: 18},
  noteOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  noteModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 18,
    gap: 14,
  },
  noteModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteModalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteModalTitle: {fontSize: 16, fontWeight: '700', color: '#1E293B'},
  noteInputBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    minHeight: 112,
    justifyContent: 'space-between',
  },
  noteInput: {
    fontSize: 13.5,
    color: '#1E293B',
    textAlignVertical: 'top',
    minHeight: 78,
    padding: 0,
  },
  charCount: {fontSize: 11, color: '#94A3B8', textAlign: 'right'},
  noteBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
  },
  noteCancelBtn: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  noteCancelText: {fontSize: 13, fontWeight: '600', color: '#475569'},
  noteSaveBtn: {
    backgroundColor: '#007B8E',
    borderRadius: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    alignItems: 'center',
  },
  noteSaveText: {fontSize: 13, fontWeight: '600', color: '#FFFFFF'},
});
