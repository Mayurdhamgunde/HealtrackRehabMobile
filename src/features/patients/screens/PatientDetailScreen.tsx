/**
 * PatientDetailScreen
 *
 * Full patient profile screen matching the web dashboard (patientview.tsx).
 * Tabs: Overview | Assessments | Treatment Plans (IPD) | Sessions | Documents | Consent Forms | Complete Info
 * Header: avatar/photo, name, UHID, status badge, quick-stats row, Edit Profile, kebab menu.
 */
import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useFocusEffect, useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import AssignCareTeamModal from '@/features/patients/components/AssignCareTeamModal';
import RelapseRiskCard, {
  RISK_COLOR_MAP,
} from '@/features/patients/components/RelapseRiskCard';
import {
  getPatientAssessments,
  type CompletedAssessment,
} from '@/features/assessments/api/assessmentRepository';
import {
  deletePatient,
  getPatientById,
  isPatientArchived,
  unarchivePatient,
  type Patient,
} from '@/features/patients/api/patientRepository';
import ArchivePatientModal from '@/features/patients/components/ArchivePatientModal';
import {
  printAllAssessmentsPdf,
  printIndexPagePdf,
  printPlanSummaryPdf,
  printSingleAssessmentPdf,
  printSinglePlanPdf,
} from '@/features/plans/utils/printTemplates';
import IndexPageEditModal, {
  type IndexFooterSummary,
  type IndexPageRow,
} from '@/features/patients/components/IndexPageEditModal';
import type {PrintLang} from '@/features/plans/api/plansRepository';
import type {RootStackParamList} from '@/app/navigation/types';
import RelapseLinkControl from '../components/RelapseLinkControl';
import PatientCompleteInfoTab from '../components/PatientCompleteInfoTab';
import PatientConsentTab from '../components/PatientConsentTab';
import PatientDocumentsTab from '../components/PatientDocumentsTab';
import PatientRehabTab from '@/features/appointments/components/PatientRehabTab';
import PatientSessionsTab from '@/features/appointments/components/PatientSessionsTab';
import PatientJourneySection from '@/features/patients/components/PatientJourneySection';

// ─── Types ───────────────────────────────────────────────────────────────────

type PrintLangTarget =
  | {kind: 'plan'; plan: Record<string, any>}
  | {kind: 'assessments'}
  | {kind: 'singleAssessment'; assessmentId: string; title: string};

type ActiveDialog =
  | {type: 'menu'}
  | {type: 'planMenu'; plan: Record<string, any>}
  | {type: 'printLang'; target: PrintLangTarget}
  | {type: 'avatarPreview'; uri: string}
  | null;

type DetailTab =
  | 'overview'
  | 'assessments'
  | 'plans'
  | 'sessions'
  | 'rehab'
  | 'documents'
  | 'consent'
  | 'complete-info';

const BASE_TABS_BEFORE_REHAB: {key: DetailTab; label: string}[] = [
  {key: 'overview', label: 'Overview'},
  {key: 'assessments', label: 'Assessments'},
  {key: 'plans', label: 'Treatment Plans'},
  {key: 'sessions', label: 'Sessions'},
];

const BASE_TABS_AFTER_REHAB: {key: DetailTab; label: string}[] = [
  {key: 'documents', label: 'Documents'},
  {key: 'consent', label: 'Consent Forms'},
  {key: 'complete-info', label: 'Complete Info'},
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Format an ISO date string as "Nov 18, 2026". */
function formatDate(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'N/A';
  }
}

/** Return days since registration, or "Completed" if archived. */
function getDaysSince(dateStr?: string, status?: string): string {
  if (status?.toLowerCase() === 'archived') return 'Completed';
  if (!dateStr) return 'N/A';
  try {
    const reg = new Date(dateStr);
    if (isNaN(reg.getTime())) return 'N/A';
    const today = new Date();
    const diff = Math.floor(
      (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
        Date.UTC(reg.getFullYear(), reg.getMonth(), reg.getDate())) /
        86400000,
    );
    if (diff < 0) return 'N/A';
    if (diff === 0) return 'Today';
    return `${diff} day${diff !== 1 ? 's' : ''}`;
  } catch {
    return 'N/A';
  }
}

/** Derive single uppercase initial for the square avatar (matches web). */
function getAvatarInitial(p: Patient): string {
  const first = (p.patient_first_name ?? '').trim()[0];
  const last = (p.patient_last_name ?? '').trim()[0];
  return (first || last || 'P').toUpperCase();
}

/** Determine whether Relapse Risk Assessment card should be visible (matches web patientview.tsx). */
function shouldShowRelapseCard(
  plans?: Array<Record<string, unknown>>,
): boolean {
  if (!Array.isArray(plans) || plans.length === 0) return false;
  return plans.some(plan => {
    const status = String(plan.status ?? '').toLowerCase();
    if (status === 'completed') return true;
    if (!plan.therapy_start || !plan.therapy_end) return false;
    const start = new Date(String(plan.therapy_start)).getTime();
    const end = new Date(String(plan.therapy_end)).getTime();
    const now = Date.now();
    if (Number.isNaN(start) || Number.isNaN(end) || start >= end) return false;
    return (now - start) / (end - start) >= 0.25;
  });
}

/** Format a structured address object to a readable string (matches web). */
function formatAddress(addr?: Patient['address']): string {
  if (!addr) return 'N/A';
  const parts = [
    addr.street,
    addr.city,
    addr.state,
    addr.zip,
    addr.country,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'N/A';
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface QuickStatItemProps {
  icon: string;
  label: string;
  value: string;
  iconColor?: string;
  valueColor?: string;
  singleLine?: boolean;
  fullWidth?: boolean;
}
/** Single stat tile in the hero 2-column grid (circular icon left, label & value right). */
function QuickStatItem({
  icon,
  label,
  value,
  iconColor = '#007B8E',
  valueColor = '#0F172A',
  singleLine = true,
  fullWidth = false,
}: QuickStatItemProps) {
  return (
    <View style={[styles.statItem, fullWidth && styles.statItemFull]}>
      <View style={styles.statIconCircle}>
        <MaterialCommunityIcons name={icon} size={15} color={iconColor} />
      </View>
      <View style={styles.statTexts}>
        <Text style={styles.statLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text
          style={[styles.statValue, {color: valueColor}]}
          numberOfLines={singleLine ? 1 : fullWidth ? undefined : 2}
          adjustsFontSizeToFit={singleLine}
          minimumFontScale={0.85}>
          {value}
        </Text>
      </View>
    </View>
  );
}

interface SectionHeaderProps {
  title: string;
  action?: React.ReactNode;
}
/** Card section title row. */
function SectionHeader({title, action}: SectionHeaderProps) {
  return (
    <View style={styles.sectionHeaderRow}>
      <Text style={styles.cardSectionTitle}>{title}</Text>
      {action}
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function PatientDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'PatientDetail'>>();
  const {
    patientId,
    patientName: initialName,
    initialTab,
  } = route.params;

  const [patient, setPatient] = useState<Patient | null>(null);
  const [assessments, setAssessments] = useState<CompletedAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab || 'overview');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [actionLoading, setActionLoading] = useState(false);
  const [activeDialog, setActiveDialog] = useState<ActiveDialog>(null);
  const [careTeamModalOpen, setCareTeamModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [indexModalOpen, setIndexModalOpen] = useState(false);
  const [printingPlanPdf, setPrintingPlanPdf] = useState(false);
  const [focusTick, setFocusTick] = useState(0);

  const runAfterMenuClose = useCallback((fn: () => void) => {
    setActiveDialog(null);
    setTimeout(fn, Platform.OS === 'android' ? 80 : 0);
  }, []);

  // ── Data fetching ──

  const fetchDetails = useCallback(async () => {
    setLoading(true);
    try {
      const [data, assessmentsList] = await Promise.all([
        getPatientById(patientId),
        getPatientAssessments(patientId),
      ]);
      setPatient(data);
      setAssessments(assessmentsList);
    } catch (err) {
      console.error('Failed to load patient:', err);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  /** Silently re-fetch patient record and assessments without blanking the screen. */
  const refreshSilently = useCallback(async () => {
    try {
      const [data, assessmentsList] = await Promise.all([
        getPatientById(patientId),
        getPatientAssessments(patientId),
      ]);
      if (data) setPatient(data);
      setAssessments(assessmentsList);
    } catch (err) {
      console.error('Failed to refresh patient:', err);
    }
  }, [patientId]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  useFocusEffect(
    useCallback(() => {
      if (!loading) {
        refreshSilently();
        setFocusTick(t => t + 1);
      }
    }, [loading, refreshSilently]),
  );

  // ── Derived values ──

  const displayName = patient
    ? [
        patient.patient_first_name,
        patient.patient_middle_name,
        patient.patient_last_name,
      ]
        .filter(Boolean)
        .join(' ')
        .trim() || 'Unnamed Patient'
    : initialName || 'Patient';

  const isArchived = isPatientArchived(patient);

  // ── Action handlers ──

  /** Open the Discharge Patient modal (matches web Archive modal). */
  const handleDischarge = useCallback(() => {
    runAfterMenuClose(() => setArchiveModalOpen(true));
  }, [runAfterMenuClose]);

  /** Un-discharge (unarchive) a discharged patient (matches web patientview.tsx). */
  const handleUnDischarge = useCallback(() => {
    setActiveDialog(null);
    Alert.alert(
      'Un-Discharge Patient',
      `Are you sure you want to Un-Discharge ${displayName}?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Un-Discharge',
          onPress: async () => {
            setActionLoading(true);
            try {
              const ok = await unarchivePatient(patientId);
              if (ok) {
                Alert.alert('Success', 'Patient un-discharged successfully');
                fetchDetails();
              } else {
                Alert.alert('Error', 'Failed to unarchive patient');
              }
            } catch (err: any) {
              Alert.alert(
                'Error',
                err?.response?.data?.message ||
                  err?.message ||
                  'Failed to unarchive patient',
              );
            } finally {
              setActionLoading(false);
            }
          },
        },
      ],
    );
  }, [displayName, patientId, fetchDetails]);

  /** Permanently delete a patient. */
  const handleDeletePatient = useCallback(() => {
    Alert.alert(
      'Delete Patient',
      `Permanently delete ${displayName}? This cannot be undone and will remove all associated records.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setActiveDialog(null);
            setActionLoading(true);
            try {
              const ok = await deletePatient(patientId);
              if (ok) {
                Alert.alert('Deleted', 'Patient record has been permanently deleted.', [
                  {text: 'OK', onPress: () => navigation.goBack()},
                ]);
              } else {
                Alert.alert(
                  'Error',
                  'Failed to delete patient. Ensure there are no active treatment plans, sessions, or assessments.',
                );
              }
            } finally {
              setActionLoading(false);
            }
          },
        },
      ],
    );
  }, [displayName, patientId, navigation]);

  // ── Render guards ──

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName={displayName} />
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading clinical profile...</Text>
        </View>
      </View>
    );
  }

  if (!patient) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Patient Details" />
        <View style={styles.centerContainer}>
          <MaterialCommunityIcons name="alert-circle-outline" size={48} color="#EF4444" />
          <Text style={styles.errorTitle}>Patient Record Not Found</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchDetails}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const avatarInitial = getAvatarInitial(patient);
  const statusLabel = isArchived ? 'Discharged' : patient.status || 'Active';
  const uhid = patient.UHID || 'Pending';
  const treatmentDay = isArchived
    ? patient.follow_Up_Date
      ? formatDate(patient.follow_Up_Date)
      : 'Not Scheduled'
    : getDaysSince(patient.patient_registration_date);
  const treatmentLabel = isArchived ? 'Follow-up Date' : 'Treatment Day';

  const riskAssessment = patient.relapse_risk_assessment;
  const hasRiskStat =
    riskAssessment &&
    riskAssessment.risk_level &&
    riskAssessment.risk_level !== 'Insufficient Data' &&
    typeof riskAssessment.risk_score === 'number';
  const riskColor =
    hasRiskStat && riskAssessment.risk_level
      ? RISK_COLOR_MAP[riskAssessment.risk_level]?.fg || '#007B8E'
      : '#007B8E';

  const showRelapseCard = shouldShowRelapseCard(patient.therapy_plans);

  const emailValue = patient.patient_email?.trim() || 'Not Provided';
  const isLongEmail = Boolean(
    patient.patient_email && emailValue.length > 16,
  );

  const quickStats: QuickStatItemProps[] = [
    {
      icon: 'email-outline',
      label: 'Email Address',
      value: emailValue,
      singleLine: false,
      fullWidth: isLongEmail,
    },
    {
      icon: 'phone-outline',
      label: 'Phone Number',
      value: patient.patient_phone || 'Not Provided',
    },
    {
      icon: 'calendar-outline',
      label: 'Registration Date',
      value: formatDate(patient.patient_registration_date),
    },
    {
      icon: 'stethoscope',
      label: treatmentLabel,
      value: treatmentDay,
    },
    ...(hasRiskStat
      ? [
          {
            icon: 'shield-outline',
            label: 'Relapse Risk',
            value: `${riskAssessment.risk_score}/100 (${riskAssessment.risk_level})`,
            iconColor: riskColor,
            valueColor: riskColor,
          },
        ]
      : []),
  ];

  // ── Tab content renderers ──

  const renderOverviewTab = () => (
    <View>
      {/* Personal Information */}
      <View style={styles.card}>
        <SectionHeader title="Personal Information" />
        <View style={styles.overviewGrid}>
          <View style={styles.overviewItem}>
            <Text style={styles.overviewItemLabel}>FULL NAME</Text>
            <Text style={styles.overviewItemValue}>{displayName}</Text>
          </View>
          <View style={styles.overviewItem}>
            <Text style={styles.overviewItemLabel}>AGE</Text>
            <Text style={styles.overviewItemValue}>
              {patient.patient_age ? `${patient.patient_age} Years` : 'N/A'}
            </Text>
          </View>
          <View style={styles.overviewItem}>
            <Text style={styles.overviewItemLabel}>ADDRESS</Text>
            <Text style={styles.overviewItemValue}>
              {formatAddress(patient.address)}
            </Text>
          </View>
          <View style={styles.overviewItem}>
            <Text style={styles.overviewItemLabel}>REFERRAL SOURCE</Text>
            <Text style={styles.overviewItemValue}>
              {patient.referral_source || 'N/A'}
            </Text>
          </View>
        </View>
        {patient.referral_details ? (
          <View style={styles.refDetailRow}>
            <Text style={styles.overviewItemLabel}>REFERRAL DETAILS</Text>
            <Text style={[styles.overviewItemValue, styles.refDetailText]}>
              {patient.referral_details}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Care Team */}
      <View style={styles.card}>
        <SectionHeader
          title="Care Team"
          action={
            patient.care_team && patient.care_team.length > 0 ? (
              <TouchableOpacity
                onPress={() => setCareTeamModalOpen(true)}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <Text style={styles.editTeamBtn}>Edit Team</Text>
              </TouchableOpacity>
            ) : null
          }
        />
        {patient.care_team && patient.care_team.length > 0 ? (
          patient.care_team.map((member, idx) => (
            <View
              key={member.doctor_id || idx}
              style={[
                styles.careTeamRow,
                idx === patient.care_team!.length - 1 && styles.careTeamRowLast,
              ]}>
              {member.doctor_photo ? (
                <Image
                  source={{uri: member.doctor_photo}}
                  style={styles.careTeamAvatarImg}
                />
              ) : (
                <View style={styles.careTeamAvatar}>
                  <MaterialCommunityIcons
                    name="doctor"
                    size={18}
                    color="#007B8E"
                  />
                </View>
              )}
              <View style={styles.careTeamInfo}>
                <Text style={styles.careTeamName}>
                  {member.doctor_name || 'Staff'}
                </Text>
                <Text style={styles.careTeamRole}>
                  {[member.role || 'Specialist', member.department_name]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
              </View>
            </View>
          ))
        ) : (
          <View>
            <Text style={styles.noTeamText}>No team assigned.</Text>
            <TouchableOpacity
              style={styles.manageProfBtn}
              activeOpacity={0.75}
              onPress={() => setCareTeamModalOpen(true)}>
              <MaterialCommunityIcons name="plus" size={15} color="#007B8E" />
              <Text style={styles.manageProfText}>Manage Professionals</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Relapse Risk Assessment (matches web visibility & behavior) */}
      {showRelapseCard ? (
        <RelapseRiskCard
          patientId={patientId}
          initialAssessment={patient.relapse_risk_assessment}
          onAssessed={updated =>
            setPatient(prev =>
              prev ? {...prev, relapse_risk_assessment: updated} : prev,
            )
          }
        />
      ) : null}

      {/* Patient Journey */}
      <View style={styles.card}>
        <SectionHeader title="Patient Journey" />
        <PatientJourneySection
          stages={patient.patient_journey}
          formatDate={formatDate}
        />
      </View>
    </View>
  );

  const renderAssessmentsTab = () => (
    <View style={styles.card}>
      <View style={styles.listHeaderRight}>
        <TouchableOpacity
          style={styles.conductAssessmentBtn}
          activeOpacity={0.85}
          onPress={() =>
            navigation.navigate('TakeAssessment', {
              patientId,
              patientName: displayName,
            })
          }>
          <MaterialCommunityIcons name="plus" size={14} color="#FFFFFF" />
          <Text style={styles.conductAssessmentBtnText}>
            Conduct Assessment
          </Text>
        </TouchableOpacity>
      </View>

      {assessments.length === 0 ? (
        <View style={styles.webEmptyBox}>
          <Text style={styles.webEmptyBoxText}>
            No assessments found for this patient.
          </Text>
        </View>
      ) : (
        <View style={styles.stripList}>
          {assessments.map(item => {
            const doctorName = item.doctor_id
              ? `${item.doctor_id.doctor_first_name || ''} ${item.doctor_id.doctor_last_name || ''}`.trim()
              : 'N/A';
            const statusText = item.status || 'Unknown';
            const isCompleted = statusText.toLowerCase() === 'completed';

            return (
              <TouchableOpacity
                key={item._id}
                style={styles.stripCard}
                activeOpacity={0.75}
                onPress={() =>
                  navigation.navigate('AssessmentDetails', {
                    assessmentId: item._id,
                  })
                }>
                <View style={styles.stripTopRow}>
                  <View style={[styles.stripIcon, styles.stripIconPurple]}>
                    <MaterialCommunityIcons
                      name="file-document-outline"
                      size={20}
                      color="#7E22CE"
                    />
                  </View>
                  <View style={styles.stripTitleBlock}>
                    <Text style={styles.stripTitle}>
                      {item.assessment_name || 'Assessment'}
                    </Text>
                    <Text style={styles.stripDate}>
                      {formatDate(item.date_taken)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.assessmentPrintBtn}
                    hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                    onPress={e => {
                      e.stopPropagation();
                      setActiveDialog({
                        type: 'printLang',
                        target: {
                          kind: 'singleAssessment',
                          assessmentId: item._id,
                          title: item.assessment_name || 'Assessment',
                        },
                      });
                    }}>
                    <MaterialCommunityIcons
                      name="printer-outline"
                      size={18}
                      color="#007B8E"
                    />
                  </TouchableOpacity>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={20}
                    color="#94A3B8"
                  />
                </View>

                <View style={styles.stripMetaRow}>
                  <View style={styles.stripMetaItem}>
                    <Text style={styles.stripMetaLabel}>CONDUCTED BY</Text>
                    <Text style={styles.stripMetaValue}>
                      {doctorName || 'N/A'}
                    </Text>
                  </View>
                  <View style={styles.stripMetaItemRight}>
                    <Text style={styles.stripMetaLabel}>STATUS</Text>
                    <View
                      style={[
                        styles.stripStatusBadge,
                        isCompleted
                          ? styles.stripStatusCompleted
                          : styles.stripStatusDefault,
                      ]}>
                      <Text
                        style={[
                          styles.stripStatusText,
                          isCompleted
                            ? styles.stripStatusCompletedText
                            : styles.stripStatusDefaultText,
                        ]}>
                        {statusText}
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  const handlePrintWithLang = async (lang: PrintLang) => {
    const dialog = activeDialog;
    setActiveDialog(null);
    if (dialog?.type !== 'printLang') return;

    const {target} = dialog;
    if (target.kind === 'plan') {
      if (!target.plan?._id) return;
      setPrintingPlanPdf(true);
      try {
        await printSinglePlanPdf(patientId, String(target.plan._id), lang);
      } catch (err: any) {
        Alert.alert(
          'Print Failed',
          err?.message || 'Unable to generate treatment plan PDF.',
        );
      } finally {
        setPrintingPlanPdf(false);
      }
      return;
    }

    setActionLoading(true);
    try {
      if (target.kind === 'assessments') {
        await printAllAssessmentsPdf(patientId, lang);
      } else if (target.kind === 'singleAssessment') {
        await printSingleAssessmentPdf(target.assessmentId, lang);
      }
    } catch (err: any) {
      Alert.alert(
        'Print Failed',
        err?.message || 'Unable to generate assessment PDF.',
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handlePrintIndexSubmit = async (
    rows: IndexPageRow[],
    footerSummary: IndexFooterSummary,
  ) => {
    setIndexModalOpen(false);
    setActionLoading(true);
    try {
      await printIndexPagePdf(patientId, rows, footerSummary);
    } catch (err: any) {
      Alert.alert(
        'Print Failed',
        err?.message || 'Unable to generate index page PDF.',
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handlePrintPlanSummary = async (plan: Record<string, any>) => {
    setActiveDialog(null);
    if (!plan?._id) return;
    setPrintingPlanPdf(true);
    try {
      await printPlanSummaryPdf(String(plan._id));
    } catch (err: any) {
      Alert.alert(
        'Print Failed',
        err?.message || 'Unable to generate discharge summary PDF.',
      );
    } finally {
      setPrintingPlanPdf(false);
    }
  };

  const renderPlansTab = () => {
    const plansList = Array.isArray(patient.therapy_plans)
      ? (patient.therapy_plans as Array<Record<string, any>>)
      : [];

    const getPlanBadgeStyle = (plan: Record<string, any>) => {
      const status = String(plan.status || 'Active');
      const reason = String(plan.closure_reason || '');
      if (status === 'Completed' && reason) {
        if (reason === 'Incomplete' || reason === 'Dropout') {
          return {bg: '#FEF3C7', text: '#B45309', label: reason};
        }
        if (reason === 'Refer') {
          return {bg: '#EDE9FE', text: '#6D28D9', label: reason};
        }
        if (reason === 'OPD') {
          return {bg: '#CCFBF1', text: '#0F766E', label: reason};
        }
        return {bg: '#DCFCE7', text: '#15803D', label: reason};
      }
      if (status === 'Completed') {
        return {bg: '#DCFCE7', text: '#15803D', label: 'COMPLETED'};
      }
      return {bg: '#E6F4F6', text: '#007B8E', label: status.toUpperCase()};
    };

    return (
      <View style={styles.card}>
        <View style={styles.listHeaderRight}>
          <TouchableOpacity
            style={styles.conductAssessmentBtn}
            activeOpacity={0.8}
            onPress={() =>
              navigation.navigate('CreatePlan', {
                patientId,
                patientName: displayName,
              })
            }>
            <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
            <Text style={styles.conductAssessmentBtnText}>Add Plan</Text>
          </TouchableOpacity>
        </View>

        {printingPlanPdf && (
          <View style={styles.printingBanner}>
            <ActivityIndicator size="small" color="#007B8E" />
            <Text style={styles.printingBannerText}>Generating PDF...</Text>
          </View>
        )}

        {plansList.length === 0 ? (
          <View style={styles.webEmptyBox}>
            <Text style={styles.webEmptyBoxText}>No therapy plans active.</Text>
          </View>
        ) : (
          <View style={styles.stripList}>
            {plansList.map((plan, idx) => {
              const planIdStr = String(plan._id || idx);
              const badge = getPlanBadgeStyle(plan);
              const startText = formatDate(plan.therapy_start);
              const endRaw =
                plan.status === 'Completed' && plan.closure_date
                  ? plan.closure_date
                  : plan.therapy_end;
              const endText = formatDate(endRaw);

              return (
                <TouchableOpacity
                  key={planIdStr}
                  style={styles.planListCard}
                  activeOpacity={0.75}
                  onPress={() =>
                    navigation.navigate('PlanDetails', {
                      planId: String(plan._id),
                      planName: plan.therapy_name || 'Therapy Plan',
                      patientId,
                    })
                  }>
                  <View style={styles.planListLeft}>
                    <View style={styles.planListIcon}>
                      <MaterialCommunityIcons
                        name="clipboard-pulse-outline"
                        size={20}
                        color="#007B8E"
                      />
                    </View>
                    <View style={styles.stripTitleBlock}>
                      <Text style={styles.stripTitle} numberOfLines={1}>
                        {plan.therapy_name || 'Therapy Plan'}
                      </Text>
                      <Text style={styles.stripDate}>
                        {startText} — {endText}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.planListRight}>
                    <View style={[styles.planBadgePill, {backgroundColor: badge.bg}]}>
                      <Text style={[styles.planBadgeText, {color: badge.text}]}>
                        {badge.label}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.planMoreBtn}
                      hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                      onPress={() => setActiveDialog({type: 'planMenu', plan})}>
                      <MaterialCommunityIcons
                        name="dots-vertical"
                        size={18}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  const renderSessionsTab = () => (
    <PatientSessionsTab
      patientId={patientId}
      patientName={displayName}
      patientMeta={{
        UHID: patient.UHID,
        age: patient.patient_age,
        gender: patient.patient_gender || patient.gender,
        phone: patient.patient_phone,
        careTeam: patient.care_team,
      }}
      navigation={navigation}
      focusTick={focusTick}
    />
  );

  const renderRehabTab = () => (
    <PatientRehabTab
      patientId={patientId}
      patientName={displayName}
      navigation={navigation}
      focusTick={focusTick}
      onRefreshPatient={refreshSilently}
    />
  );

  const renderDocumentsTab = () => (
    <PatientDocumentsTab
      patientId={patientId}
      documents={patient.documents ?? []}
      onRefreshPatient={refreshSilently}
    />
  );

  const renderConsentTab = () => (
    <PatientConsentTab
      patientId={patientId}
      consentHistory={patient.consent_history ?? []}
      onRefreshPatient={refreshSilently}
    />
  );

  const renderCompleteInfoTab = () => (
    <PatientCompleteInfoTab patient={patient} />
  );

  const visibleTabs: {key: DetailTab; label: string}[] = [
    ...BASE_TABS_BEFORE_REHAB,
    ...(isArchived ? [{key: 'rehab' as DetailTab, label: 'Rehab'}] : []),
    ...BASE_TABS_AFTER_REHAB,
  ];
  const effectiveTab: DetailTab =
    activeTab === 'rehab' && !isArchived ? 'overview' : activeTab;

  const tabContent: Record<DetailTab, () => React.ReactElement> = {
    overview: renderOverviewTab,
    assessments: renderAssessmentsTab,
    plans: renderPlansTab,
    sessions: renderSessionsTab,
    rehab: renderRehabTab,
    documents: renderDocumentsTab,
    consent: renderConsentTab,
    'complete-info': renderCompleteInfoTab,
  };

  // ── Main render ──

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <BackTopTab screenName={displayName} />

      {actionLoading && (
        <View style={styles.actionOverlay}>
          <ActivityIndicator size="large" color="#FFFFFF" />
        </View>
      )}

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>

        {/* ── Hero Card ── */}
        <View style={styles.heroCard}>
          {/* Top row: rounded-square avatar + name/UHID + actions */}
          <View style={styles.heroTopRow}>
            {/* Rounded-square avatar with bottom-right status pill (tap photo to zoom) */}
            <View style={styles.avatarWrapper}>
              {patient.patient_image ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() =>
                    setActiveDialog({
                      type: 'avatarPreview',
                      uri: patient.patient_image!,
                    })
                  }>
                  <Image
                    source={{uri: patient.patient_image}}
                    style={styles.avatarImg}
                  />
                </TouchableOpacity>
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarText}>{avatarInitial}</Text>
                </View>
              )}
              <View
                style={[
                  styles.statusBadgeHero,
                  isArchived
                    ? styles.statusBadgeDischarged
                    : styles.statusBadgeActive,
                ]}>
                <Text style={styles.statusBadgeHeroText} numberOfLines={1}>
                  {statusLabel.toUpperCase()}
                </Text>
              </View>
            </View>

            {/* Name + UHID */}
            <View style={styles.heroDetails}>
              <Text style={styles.heroName} numberOfLines={2}>
                {displayName}
              </Text>
              <View style={styles.uhidRow}>
                <MaterialCommunityIcons
                  name="fingerprint"
                  size={13}
                  color="#64748B"
                />
                <Text style={styles.uhidText}>UHID: {uhid}</Text>
              </View>
            </View>

            {/* Edit + Kebab */}
            <View style={styles.heroActions}>
              <TouchableOpacity
                style={styles.editProfileBtn}
                activeOpacity={0.85}
                onPress={() =>
                  navigation.navigate('EditPatient', {
                    patientId,
                    patientName: displayName,
                  })
                }>
                <MaterialCommunityIcons name="plus" size={14} color="#FFFFFF" />
                <Text style={styles.editProfileText}>Edit</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.kebabBtn}
                activeOpacity={0.75}
                onPress={() => setActiveDialog({type: 'menu'})}>
                <MaterialCommunityIcons
                  name="dots-vertical"
                  size={18}
                  color="#007B8E"
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Relapse / Re-admission Link Control */}
          <View style={styles.heroRelapseRow}>
            <RelapseLinkControl
              patientId={patientId}
              patientName={displayName}
              previousPatientId={patient.previous_patient_id}
              onLinked={updated => {
                if (updated) {
                  setPatient(updated);
                }
                refreshSilently();
              }}
              onViewPrevious={prevId => {
                if (typeof navigation.push === 'function') {
                  navigation.push('PatientDetail', {patientId: prevId});
                } else {
                  navigation.navigate('PatientDetail', {patientId: prevId});
                }
              }}
            />
          </View>

          {/* Quick Stats 2-Column Grid */}
          <View style={styles.quickStatsGrid}>
            {quickStats.map(stat => (
              <QuickStatItem key={stat.label} {...stat} />
            ))}
          </View>
        </View>

        {/* ── Horizontal Tab Bar (scrollable) ── */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabScrollView}
          contentContainerStyle={styles.tabBarContent}>
          {visibleTabs.map(tab => (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.tabBtn,
                effectiveTab === tab.key && styles.tabBtnActive,
              ]}
              onPress={() => setActiveTab(tab.key)}>
              <Text
                style={[
                  styles.tabBtnText,
                  effectiveTab === tab.key && styles.tabBtnTextActive,
                ]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* ── Tab Content ── */}
        {tabContent[effectiveTab]()}
      </ScrollView>

      {/* ── Unified Overlay Dialog (Kebab Menu / Plan Menu / Print Lang / Avatar Preview) ── */}
      <Modal
        visible={activeDialog !== null}
        transparent
        animationType="none"
        navigationBarTranslucent={false}
        onRequestClose={() => setActiveDialog(null)}>
        {activeDialog?.type === 'menu' ? (
          <Pressable
            style={styles.menuOverlay}
            onPress={() => setActiveDialog(null)}>
            <View style={styles.menuContainer}>
              <KebabMenuItem
                icon="account-group-outline"
                label="Assign Care Team"
                onPress={() =>
                  runAfterMenuClose(() => setCareTeamModalOpen(true))
                }
              />
              <KebabMenuItem
                icon="clipboard-pulse-outline"
                label="Conduct Assessment"
                onPress={() => {
                  setActiveDialog(null);
                  navigation.navigate('TakeAssessment', {
                    patientId,
                    patientName: displayName,
                  });
                }}
              />
              <KebabMenuItem
                icon="cash-multiple"
                label="Record Payment"
                onPress={() => {
                  setActiveDialog(null);
                  navigation.navigate('PatientPayment', {
                    patientId,
                    patientName: displayName,
                    patientUhid: patient.UHID || undefined,
                  });
                }}
              />
              <KebabMenuItem
                icon="heart-pulse"
                label="Treatment Plan"
                onPress={() => {
                  setActiveDialog(null);
                  navigation.navigate('CreatePlan', {
                    patientId,
                    patientName: displayName,
                  });
                }}
              />
              <KebabMenuItem
                icon={
                  isArchived
                    ? 'account-reactivate-outline'
                    : 'archive-arrow-down-outline'
                }
                label={isArchived ? 'Un-Discharge' : 'Discharge'}
                onPress={isArchived ? handleUnDischarge : handleDischarge}
              />

              <View style={styles.menuDivider} />

              <KebabMenuItem
                icon="printer-outline"
                label="Print Assessments"
                onPress={() =>
                  setActiveDialog({
                    type: 'printLang',
                    target: {kind: 'assessments'},
                  })
                }
              />
              <KebabMenuItem
                icon="file-document-outline"
                label="Print Index Page"
                onPress={() =>
                  runAfterMenuClose(() => setIndexModalOpen(true))
                }
              />

              <View style={styles.menuDivider} />

              <KebabMenuItem
                icon="trash-can-outline"
                label="Delete Patient"
                destructive
                onPress={handleDeletePatient}
              />
            </View>
          </Pressable>
        ) : activeDialog?.type === 'planMenu' ? (
          <Pressable
            style={styles.planMenuOverlay}
            onPress={() => setActiveDialog(null)}>
            <Pressable style={styles.menuContainer} onPress={() => {}}>
              <KebabMenuItem
                icon="printer-outline"
                label="Print Plan"
                onPress={() =>
                  setActiveDialog({
                    type: 'printLang',
                    target: {kind: 'plan', plan: activeDialog.plan},
                  })
                }
              />
              {activeDialog.plan?.status === 'Completed' && (
                <>
                  <View style={styles.menuDivider} />
                  <KebabMenuItem
                    icon="file-document-outline"
                    label="Discharge Summery"
                    onPress={() => handlePrintPlanSummary(activeDialog.plan)}
                  />
                </>
              )}
            </Pressable>
          </Pressable>
        ) : activeDialog?.type === 'printLang' ? (
          <Pressable
            style={styles.planMenuOverlay}
            onPress={() => setActiveDialog(null)}>
            <Pressable style={styles.langModalCard} onPress={() => {}}>
              <Text style={styles.langModalTitle}>Select Print Language</Text>
              <Text style={styles.langModalSub}>
                Choose a language for{' '}
                {activeDialog.target.kind === 'plan'
                  ? activeDialog.target.plan?.therapy_name || 'Treatment Plan'
                  : activeDialog.target.kind === 'singleAssessment'
                  ? activeDialog.target.title
                  : 'All Assessments'}
              </Text>
              <View style={styles.langBtnRow}>
                <TouchableOpacity
                  style={styles.langBtnPrimary}
                  onPress={() => handlePrintWithLang('en')}>
                  <Text style={styles.langBtnPrimaryText}>English</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.langBtnSecondary}
                  onPress={() => handlePrintWithLang('mr')}>
                  <Text style={styles.langBtnSecondaryText}>
                    Marathi (मराठी)
                  </Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        ) : activeDialog?.type === 'avatarPreview' ? (
          <Pressable
            style={styles.avatarZoomOverlay}
            onPress={() => setActiveDialog(null)}>
            <TouchableOpacity
              style={styles.avatarZoomCloseBtn}
              onPress={() => setActiveDialog(null)}>
              <MaterialCommunityIcons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <Image
              source={{uri: activeDialog.uri}}
              style={styles.avatarZoomImage}
              resizeMode="contain"
            />
            <Text style={styles.avatarZoomCaption}>{displayName}</Text>
          </Pressable>
        ) : null}
      </Modal>

      {/* ── Assign Care Team Modal ── */}
      <AssignCareTeamModal
        visible={careTeamModalOpen}
        patientId={patientId}
        initialCareTeam={patient.care_team || []}
        onClose={() => setCareTeamModalOpen(false)}
        onSaved={updated => {
          if (updated) {
            setPatient(prev =>
              prev ? {...prev, care_team: updated.care_team} : updated,
            );
          }
          refreshSilently();
        }}
      />

      {/* ── Discharge Patient Modal ── */}
      <ArchivePatientModal
        visible={archiveModalOpen}
        patientId={patientId}
        patientName={displayName}
        onClose={() => setArchiveModalOpen(false)}
        onArchived={() => {
          Alert.alert('Discharged', 'Patient discharged successfully');
          fetchDetails();
        }}
      />

      {/* ── Index Page Edit Modal ── */}
      <IndexPageEditModal
        visible={indexModalOpen}
        onClose={() => setIndexModalOpen(false)}
        onSubmit={handlePrintIndexSubmit}
      />
    </SafeAreaView>
  );
}

// ─── Kebab Menu Item ──────────────────────────────────────────────────────────

interface KebabMenuItemProps {
  icon: string;
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

function KebabMenuItem({icon, label, onPress, destructive}: KebabMenuItemProps) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}>
      <MaterialCommunityIcons
        name={icon}
        size={18}
        color={destructive ? '#EF4444' : '#475569'}
      />
      <Text style={[styles.menuItemText, destructive && styles.menuItemDestructive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7F9',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 48,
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
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#EF4444',
    marginTop: 12,
  },
  retryButton: {
    marginTop: 12,
    backgroundColor: '#007B8E',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  actionOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },

  // ── Hero Card ──
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  heroRelapseRow: {
    marginBottom: 14,
  },
  avatarWrapper: {
    alignItems: 'center',
    marginRight: 16,
    marginBottom: 4,
    flexShrink: 0,
  },
  avatarImg: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
  },
  avatarPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: '#007B8E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
  },
  statusBadgeHero: {
    marginTop: -11,
    zIndex: 2,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.12,
    shadowRadius: 2,
  },
  statusBadgeActive: {
    backgroundColor: '#005F6E',
  },
  statusBadgeDischarged: {
    backgroundColor: '#005F6E',
  },
  statusBadgeHeroText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.35,
  },
  heroDetails: {
    flex: 1,
    minWidth: 0,
    paddingTop: 4,
  },
  heroName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  uhidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  uhidText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
    flexShrink: 0,
  },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007B8E',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 4,
  },
  editProfileText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  kebabBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(0, 123, 142, 0.25)',
  },

  // ── Quick Stats 2-Column Grid ──
  quickStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 14,
    rowGap: 14,
  },
  statItem: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  statItemFull: {
    width: '100%',
  },
  statIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  statTexts: {
    flex: 1,
    minWidth: 0,
  },
  statLabel: {
    fontSize: 9.5,
    color: '#64748B',
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  statValue: {
    fontSize: 12.5,
    color: '#0F172A',
    fontWeight: '700',
    marginTop: 1,
  },

  // ── Tab Bar ──
  tabScrollView: {
    marginBottom: 12,
  },
  tabBarContent: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 2,
  },
  tabBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#007B8E',
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    whiteSpace: 'nowrap',
  } as any,
  tabBtnTextActive: {
    color: '#FFFFFF',
  },

  // ── Cards ──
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
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },

  // ── Overview Grid ──
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  overviewItem: {
    width: '48%',
    paddingVertical: 8,
  },
  overviewItemLabel: {
    fontSize: 10,
    color: '#94A3B8',
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  overviewItemValue: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '500',
  },
  refDetailRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  refDetailText: {
    marginTop: 4,
  },

  // ── Care Team ──
  editTeamBtn: {
    fontSize: 13,
    fontWeight: '600',
    color: '#007B8E',
  },
  careTeamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 12,
  },
  careTeamRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  careTeamAvatarImg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
  },
  careTeamAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E0F2F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  careTeamInfo: {
    flex: 1,
  },
  careTeamName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  careTeamRole: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  noTeamText: {
    fontSize: 13,
    color: '#94A3B8',
    marginBottom: 12,
  },
  manageProfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  manageProfText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#007B8E',
  },

  // ── Plan / Assessment shared ──
  planActiveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E0F2F5',
    padding: 12,
    borderRadius: 10,
    gap: 12,
  },
  planActiveInfo: {
    flex: 1,
  },
  planActiveTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007B8E',
  },
  planActiveSubtitle: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  actionLinkBtn: {
    marginTop: 10,
    backgroundColor: '#007B8E',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  actionLinkBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },

  // ── Web-style Assessments Tab ──
  listHeaderRight: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 14,
  },
  conductAssessmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#007B8E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  conductAssessmentBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  webEmptyBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  webEmptyBoxText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  stripList: {
    gap: 10,
  },
  stripCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  stripTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stripIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stripIconPurple: {
    backgroundColor: '#F3E8FF',
  },
  stripTitleBlock: {
    flex: 1,
    minWidth: 0,
  },
  stripTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  stripDate: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  stripMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  stripMetaItem: {
    flex: 1,
  },
  stripMetaItemRight: {
    alignItems: 'flex-end',
  },
  stripMetaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  stripMetaValue: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  stripStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  stripStatusCompleted: {
    backgroundColor: 'rgba(0, 104, 95, 0.12)',
  },
  stripStatusDefault: {
    backgroundColor: '#E2E8F0',
  },
  stripStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  stripStatusCompletedText: {
    color: '#00685F',
  },
  stripStatusDefaultText: {
    color: '#475569',
  },

  // ── Kebab Menu Modal ──
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: Platform.OS === 'ios' ? 110 : 90,
    paddingRight: 16,
  },
  menuContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    minWidth: 220,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 10,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
    gap: 12,
  },
  menuItemText: {
    fontSize: 14,
    color: '#1E293B',
    fontWeight: '500',
  },
  menuItemDestructive: {
    color: '#EF4444',
  },
  menuDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  printingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E6F4F6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 10,
  },
  printingBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#007B8E',
  },
  planListCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  planListLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  planListIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#E6F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  planListRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  planBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  planBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  planMoreBtn: {
    padding: 4,
  },
  planMenuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  langModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    width: '100%',
    maxWidth: 340,
  },
  langModalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  langModalSub: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 14,
  },
  langBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  langBtnPrimary: {
    flex: 1,
    backgroundColor: '#007B8E',
    paddingVertical: 11,
    borderRadius: 9,
    alignItems: 'center',
  },
  langBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  langBtnSecondary: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 11,
    borderRadius: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  langBtnSecondaryText: {
    color: '#0F172A',
    fontSize: 13.5,
    fontWeight: '700',
  },
  avatarZoomOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  avatarZoomCloseBtn: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 30,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  avatarZoomImage: {
    width: '92%',
    height: '65%',
    borderRadius: 12,
  },
  avatarZoomCaption: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  assessmentPrintBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#E6F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
});
