import React, {useCallback, useEffect, useRef, useState} from 'react';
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
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAppSelector} from '@/app/store/hooks';
import type {CareTeamMember} from '@/features/patients/api/patientRepository';
import type {PrintLang} from '@/features/plans/api/plansRepository';
import {
  printAftercareReportPdf,
  printAllSessionsPdf,
} from '@/features/plans/utils/printTemplates';
import {
  deleteSessionById,
  getPatientSessionsPaginated,
  hasPatientAftercareSessions,
  type TherapySessionItem,
} from '../api/sessionsRepository';
import AftercareSessionBookingModal from './AftercareSessionBookingModal';
import RehabProgressChart from './RehabProgressChart';
import {
  formatShortDate,
  getSessionStatusColors,
  getSessionStatusDisplay,
  isSessionTerminated,
} from '../utils/sessionConstants';

type SessionDialogState =
  | {type: 'menu'}
  | {type: 'printLang'}
  | {type: 'role'; session: TherapySessionItem}
  | {type: 'delete'; session: TherapySessionItem}
  | null;

const SESSION_FILTERS = [
  'All',
  'Individual',
  'Family',
  'Group',
  'Aftercare',
] as const;

const SESSIONS_PER_PAGE = 4;

interface PatientSessionsTabProps {
  patientId: string;
  patientName: string;
  patientMeta: {
    UHID?: string;
    age?: string | number;
    gender?: string;
    phone?: string;
    careTeam?: CareTeamMember[];
  };
  navigation: any;
  focusTick?: number;
}

/**
 * Full Sessions tab for PatientDetailScreen (mirrors web patientview.tsx Sessions tab):
 * filter pills, + Add Session, kebab menu (Print All Sessions, + Add Aftercare,
 * After Care Report), 4-per-page paginated session list, Edit/Delete with 409 force flow,
 * role selection for Aftercare/Follow-up, and RehabProgressChart Recovery Trend.
 */
export default function PatientSessionsTab({
  patientId,
  patientName,
  patientMeta,
  navigation,
  focusTick = 0,
}: PatientSessionsTabProps) {
  const insets = useSafeAreaInsets();
  const currentUser = useAppSelector(state => state.session.user);
  const currentDoctorId = currentUser?.id ? String(currentUser.id) : '';

  const [sessionFilter, setSessionFilter] = useState<string>('All');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [sessions, setSessions] = useState<TherapySessionItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshCounter, setRefreshCounter] = useState<number>(0);

  const [hasAftercare, setHasAftercare] = useState<boolean>(false);
  const [aftercareModalOpen, setAftercareModalOpen] = useState<boolean>(false);
  const [dialog, setDialog] = useState<SessionDialogState>(null);
  const [printingLabel, setPrintingLabel] = useState<string | null>(null);
  const printing = Boolean(printingLabel);
  const aftercareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [deleteReason, setDeleteReason] = useState<string>('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (aftercareTimerRef.current) {
        clearTimeout(aftercareTimerRef.current);
      }
    };
  }, []);

  const fetchSessions = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    try {
      const res = await getPatientSessionsPaginated(patientId, {
        page: currentPage,
        limit: SESSIONS_PER_PAGE,
        sessionType: sessionFilter,
      });
      setSessions(res.sessions);
      if (res.pagination) {
        setTotalPages(Math.max(1, res.pagination.total_pages || 1));
      }
    } catch (err) {
      console.warn('Error fetching patient sessions:', err);
    } finally {
      setLoading(false);
    }
  }, [patientId, currentPage, sessionFilter]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions, refreshCounter, focusTick]);

  useEffect(() => {
    if (!patientId) return;
    hasPatientAftercareSessions(patientId)
      .then(setHasAftercare)
      .catch(() => {});
  }, [patientId, refreshCounter, focusTick]);

  const handleFilterPress = (filter: string) => {
    setSessionFilter(filter);
    setCurrentPage(1);
  };

  const handleSessionPress = (s: TherapySessionItem) => {
    if (
      isSessionTerminated(s.status) ||
      s.status === 'pending_counselor' ||
      s.status === 'pending_medical'
    ) {
      navigation.navigate('SessionDetails', {
        sessionId: s._id,
        sessionTitle: `Session #${s.session_number ?? ''}`.trim(),
      });
      return;
    }

    if (s.therepy_type === 'Aftercare' || s.therepy_type === 'Follow-up') {
      const physicianId = String(
        s.aftercare_team?.physician_id || s.doctor_id || '',
      );
      const counsellorId = String(s.aftercare_team?.counsellor_id || '');

      if (currentDoctorId && currentDoctorId === physicianId) {
        navigation.navigate('AftercarePhysician', {
          appointmentId: s._id,
          appointment: s,
        });
      } else if (currentDoctorId && currentDoctorId === counsellorId) {
        navigation.navigate('AftercareCounselor', {
          appointmentId: s._id,
          appointment: s,
        });
      } else {
        setDialog({type: 'role', session: s});
      }
      return;
    }

    navigation.navigate('MarkCompleteSession', {
      appointmentId: s._id,
      appointment: s,
    });
  };

  const executeDelete = async (
    session: TherapySessionItem,
    reason: string,
    force: boolean,
  ) => {
    setDeletingId(session._id);
    try {
      await deleteSessionById(session._id, reason, force);
      setDialog(null);
      setDeleteReason('');
      Alert.alert('Deleted', 'Session deleted successfully.');
      setRefreshCounter(prev => prev + 1);
    } catch (err: any) {
      if (
        err?.response?.status === 409 &&
        err?.response?.data?.code === 'REQUIRES_FORCE'
      ) {
        Alert.alert(
          'Clinical Records Attached',
          `${
            err.response.data.msg || 'This session contains clinical records.'
          }\n\nDo you want to proceed and permanently delete it?`,
          [
            {text: 'Cancel', style: 'cancel'},
            {
              text: 'Delete Permanently',
              style: 'destructive',
              onPress: () => {
                executeDelete(session, reason, true);
              },
            },
          ],
        );
        return;
      }
      Alert.alert(
        'Error',
        err?.response?.data?.msg ||
          err?.response?.data?.error ||
          'Failed to delete session.',
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmDelete = () => {
    if (dialog?.type !== 'delete') return;
    const trimmed = deleteReason.trim();
    if (trimmed.length < 3) {
      Alert.alert(
        'Reason Required',
        'A deletion reason of at least 3 characters is required.',
      );
      return;
    }
    executeDelete(dialog.session, trimmed, false);
  };

  const handlePrintAllSessions = async (lang: PrintLang) => {
    setDialog(null);
    setPrintingLabel('Preparing Sessions PDF...');
    try {
      await printAllSessionsPdf(patientId, lang, currentUser?.name);
    } catch (err: any) {
      Alert.alert(
        'Print Error',
        err?.response?.data?.message ||
          err?.message ||
          'Failed to load sessions for printing.',
      );
    } finally {
      setPrintingLabel(null);
    }
  };

  const handlePrintAftercareReport = async () => {
    setDialog(null);
    setPrintingLabel('Preparing Aftercare Report PDF...');
    try {
      await printAftercareReportPdf(patientId, {
        name: patientName,
        UHID: patientMeta.UHID,
        age: patientMeta.age,
        gender: patientMeta.gender,
        phone: patientMeta.phone,
      });
    } catch (err: any) {
      Alert.alert(
        'Print Error',
        err?.response?.data?.message ||
          err?.message ||
          'Failed to load aftercare report for printing.',
      );
    } finally {
      setPrintingLabel(null);
    }
  };

  return (
    <View>
      <View style={styles.card}>
        {/* Top Action Bar */}
        <View style={styles.headerRow}>
          <Text style={styles.cardTitle}>Sessions</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.addBtn}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate('CreateSession', {
                  patientId,
                  patientName,
                })
              }>
              <MaterialCommunityIcons name="plus" size={14} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add Session</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.kebabBtn}
              activeOpacity={0.75}
              disabled={printing}
              onPress={() => setDialog({type: 'menu'})}>
              {printing ? (
                <ActivityIndicator size="small" color="#007B8E" />
              ) : (
                <MaterialCommunityIcons
                  name="dots-vertical"
                  size={18}
                  color="#475569"
                />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {printingLabel ? (
          <View style={styles.printingBanner}>
            <ActivityIndicator size="small" color="#007B8E" />
            <Text style={styles.printingBannerText}>{printingLabel}</Text>
          </View>
        ) : null}

        {/* Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}>
          {SESSION_FILTERS.map(filter => {
            const active = sessionFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                style={[
                  styles.filterPill,
                  active && styles.filterPillActive,
                ]}
                activeOpacity={0.8}
                onPress={() => handleFilterPress(filter)}>
                <Text
                  style={[
                    styles.filterPillText,
                    active && styles.filterPillTextActive,
                  ]}>
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Sessions List */}
        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color="#007B8E" />
            <Text style={styles.loadingText}>Loading sessions...</Text>
          </View>
        ) : sessions.length === 0 ? (
          <View style={styles.emptyBox}>
            <MaterialCommunityIcons
              name="calendar-clock"
              size={30}
              color="#CBD5E1"
            />
            <Text style={styles.emptyText}>
              No{' '}
              {sessionFilter !== 'All'
                ? `${sessionFilter.toLowerCase()} `
                : ''}
              sessions recorded.
            </Text>
          </View>
        ) : (
          <View style={styles.stripList}>
            {sessions.map(s => {
              const statusColors = getSessionStatusColors(s.status);
              const isAftercareOrFollowup =
                s.therepy_type === 'Aftercare' ||
                s.therepy_type === 'Follow-up';
              const canEdit =
                s.status !== 'pending_counselor' &&
                s.status !== 'pending_medical' &&
                s.status?.toLowerCase() !== 'completed';
              const isDeleting = deletingId === s._id;
              const issueSnippet = s.issue_dealt_with
                ? ` — ${s.issue_dealt_with.slice(0, 50)}${
                    s.issue_dealt_with.length > 50 ? '…' : ''
                  }`
                : '';

              return (
                <TouchableOpacity
                  key={s._id}
                  style={styles.stripCard}
                  activeOpacity={0.82}
                  onPress={() => handleSessionPress(s)}>
                  {/* Top row: Icon + Session #/Date + Edit/Delete buttons */}
                  <View style={styles.stripTopRow}>
                    <View style={styles.stripIconBox}>
                      <MaterialCommunityIcons
                        name="stethoscope"
                        size={18}
                        color="#D97706"
                      />
                    </View>
                    <View style={styles.stripTitleCol}>
                      <Text style={styles.stripTitle} numberOfLines={2}>
                        Session {s.session_number ?? ''}
                        {issueSnippet}
                      </Text>
                      <Text style={styles.stripDate}>
                        {formatShortDate(s.therepy_date)}
                      </Text>
                    </View>
                    <View style={styles.stripActions}>
                      {canEdit ? (
                        <TouchableOpacity
                          style={styles.softEditBtn}
                          onPress={() =>
                            navigation.navigate('EditSession', {
                              sessionId: s._id,
                            })
                          }
                          hitSlop={{top: 6, bottom: 6, left: 6, right: 4}}>
                          <MaterialCommunityIcons
                            name="square-edit-outline"
                            size={16}
                            color="#475569"
                          />
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        style={styles.softDeleteBtn}
                        disabled={isDeleting}
                        onPress={() => {
                          setDeleteReason('');
                          setDialog({type: 'delete', session: s});
                        }}
                        hitSlop={{top: 6, bottom: 6, left: 4, right: 6}}>
                        {isDeleting ? (
                          <ActivityIndicator size="small" color="#DC2626" />
                        ) : (
                          <MaterialCommunityIcons
                            name="trash-can-outline"
                            size={16}
                            color="#DC2626"
                          />
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Bottom Meta Columns (Doctor/Team + Type + Status) */}
                  <View style={styles.metaGrid}>
                    {isAftercareOrFollowup ? (
                      <>
                        <View style={styles.metaCell}>
                          <Text style={styles.metaLabel}>PHYSICIAN</Text>
                          <Text style={styles.metaValue} numberOfLines={1}>
                            {s.aftercare_team?.physician_name ||
                              s.doctor_name ||
                              'N/A'}
                          </Text>
                        </View>
                        <View style={styles.metaCell}>
                          <Text style={styles.metaLabel}>COUNSELLOR</Text>
                          <Text style={styles.metaValue} numberOfLines={1}>
                            {s.aftercare_team?.counsellor_name || 'N/A'}
                          </Text>
                        </View>
                      </>
                    ) : (
                      <View style={styles.metaCell}>
                        <Text style={styles.metaLabel}>DOCTOR</Text>
                        <Text style={styles.metaValue} numberOfLines={2}>
                          {s.doctor_name || 'N/A'}
                        </Text>
                      </View>
                    )}

                    <View style={styles.metaCell}>
                      <Text style={styles.metaLabel}>TYPE</Text>
                      <Text style={styles.metaValue} numberOfLines={1}>
                        {s.therepy_type || 'N/A'}
                      </Text>
                    </View>

                    <View style={styles.metaCellStatus}>
                      <Text style={styles.metaLabel}>STATUS</Text>
                      <View
                        style={[
                          styles.statusBadge,
                          {backgroundColor: statusColors.bg},
                        ]}>
                        <Text
                          style={[
                            styles.statusBadgeText,
                            {color: statusColors.fg},
                          ]}
                          numberOfLines={1}>
                          {getSessionStatusDisplay(s.status)}
                        </Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Pagination */}
        {totalPages > 1 ? (
          <View style={styles.paginationRow}>
            <TouchableOpacity
              style={[
                styles.pageBtn,
                currentPage === 1 && styles.pageBtnDisabled,
              ]}
              disabled={currentPage === 1}
              onPress={() => setCurrentPage(p => Math.max(p - 1, 1))}>
              <Text
                style={[
                  styles.pageBtnText,
                  currentPage === 1 && styles.pageBtnTextDisabled,
                ]}>
                Previous
              </Text>
            </TouchableOpacity>
            <Text style={styles.pageIndicator}>
              Page {currentPage} of {totalPages}
            </Text>
            <TouchableOpacity
              style={[
                styles.pageBtn,
                currentPage >= totalPages && styles.pageBtnDisabled,
              ]}
              disabled={currentPage >= totalPages}
              onPress={() =>
                setCurrentPage(p => Math.min(p + 1, totalPages))
              }>
              <Text
                style={[
                  styles.pageBtnText,
                  currentPage >= totalPages && styles.pageBtnTextDisabled,
                ]}>
                Next
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {/* Recovery Trend Widget */}
      <RehabProgressChart
        patientId={patientId}
        refreshTrigger={refreshCounter + focusTick}
      />

      {/* Aftercare Booking Modal */}
      <AftercareSessionBookingModal
        visible={aftercareModalOpen}
        onClose={() => setAftercareModalOpen(false)}
        patientId={patientId}
        careTeam={patientMeta.careTeam}
        onSuccess={() => {
          setHasAftercare(true);
          setRefreshCounter(prev => prev + 1);
        }}
      />

      {/* Unified Dialog Modal (avoids Android simultaneous Modal races) */}
      <Modal
        visible={Boolean(dialog)}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => {
          if (!deletingId) {
            setDialog(null);
          }
        }}>
        {dialog?.type === 'menu' ? (
          <Pressable style={styles.overlay} onPress={() => setDialog(null)}>
            <View
              style={[styles.menuSheet, {paddingBottom: insets.bottom + 14}]}>
              <Text style={styles.sheetTitle}>Session Options</Text>
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => setDialog({type: 'printLang'})}>
                <MaterialCommunityIcons
                  name="printer-outline"
                  size={20}
                  color="#007B8E"
                />
                <Text style={styles.menuRowText}>Print All Sessions</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => {
                  setDialog(null);
                  if (aftercareTimerRef.current) {
                    clearTimeout(aftercareTimerRef.current);
                  }
                  aftercareTimerRef.current = setTimeout(() => {
                    setAftercareModalOpen(true);
                  }, 180);
                }}>
                <MaterialCommunityIcons name="plus" size={20} color="#007B8E" />
                <Text style={styles.menuRowText}>Add Aftercare</Text>
              </TouchableOpacity>
              {hasAftercare ? (
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={handlePrintAftercareReport}>
                  <MaterialCommunityIcons
                    name="file-chart-outline"
                    size={20}
                    color="#007B8E"
                  />
                  <Text style={styles.menuRowText}>After Care Report</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </Pressable>
        ) : (
          <Pressable
            style={[
              styles.centerOverlay,
              {
                paddingTop: Math.max(insets.top + 12, 24),
                paddingBottom: Math.max(insets.bottom + 12, 24),
              },
            ]}
            onPress={() => {
              if (!deletingId) {
                setDialog(null);
              }
            }}>
            <Pressable style={styles.dialogCard} onPress={() => {}}>
              {dialog?.type === 'printLang' ? (
                <>
                  <Text style={styles.dialogTitle}>Select Print Language</Text>
                  <Text style={styles.dialogSub}>
                    Choose a language for printing all sessions:
                  </Text>
                  <View style={styles.langBtnRow}>
                    <TouchableOpacity
                      style={styles.langBtn}
                      onPress={() => handlePrintAllSessions('en')}>
                      <Text style={styles.langBtnText}>English</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.langBtn}
                      onPress={() => handlePrintAllSessions('mr')}>
                      <Text style={styles.langBtnText}>Marathi</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    style={styles.dialogCancelBtn}
                    onPress={() => setDialog(null)}>
                    <Text style={styles.dialogCancelText}>Cancel</Text>
                  </TouchableOpacity>
                </>
              ) : null}

              {dialog?.type === 'role' ? (
                <>
                  <Text style={styles.dialogTitle}>
                    Select Role for Completion
                  </Text>
                  <Text style={styles.dialogSub}>
                    Your profile does not strictly match the assigned Physician
                    or Counselor for this session. Which phase would you like to
                    complete?
                  </Text>
                  <TouchableOpacity
                    style={styles.rolePhysicianBtn}
                    onPress={() => {
                      const target = dialog.session;
                      setDialog(null);
                      navigation.navigate('AftercarePhysician', {
                        appointmentId: target._id,
                        appointment: target,
                      });
                    }}>
                    <MaterialCommunityIcons
                      name="stethoscope"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.rolePrimaryBtnText}>
                      Continue as Physician
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.roleCounselorBtn}
                    onPress={() => {
                      const target = dialog.session;
                      setDialog(null);
                      navigation.navigate('AftercareCounselor', {
                        appointmentId: target._id,
                        appointment: target,
                      });
                    }}>
                    <MaterialCommunityIcons
                      name="clipboard-list-outline"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.rolePrimaryBtnText}>
                      Continue as Counselor
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.dialogCancelBtn}
                    onPress={() => setDialog(null)}>
                    <Text style={styles.dialogCancelText}>Cancel</Text>
                  </TouchableOpacity>
                </>
              ) : null}

              {dialog?.type === 'delete' ? (
                <>
                  <Text style={styles.dialogTitle}>
                    Delete Session #{dialog.session.session_number ?? ''}
                  </Text>
                  <Text style={styles.dialogSub}>
                    Enter a reason for deleting this session (at least 3
                    characters):
                  </Text>
                  <TextInput
                    style={styles.reasonInput}
                    placeholder="Reason for deletion..."
                    placeholderTextColor="#94A3B8"
                    value={deleteReason}
                    onChangeText={setDeleteReason}
                    autoFocus
                  />
                  <View style={styles.dialogBtnRow}>
                    <TouchableOpacity
                      style={styles.dialogCancelBtnInline}
                      disabled={Boolean(deletingId)}
                      onPress={() => setDialog(null)}>
                      <Text style={styles.dialogCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.dialogDeleteBtn}
                      disabled={Boolean(deletingId)}
                      onPress={handleConfirmDelete}>
                      {deletingId ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.dialogDeleteText}>Delete</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              ) : null}
            </Pressable>
          </Pressable>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  printingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  printingBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F766E',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#007B8E',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  kebabBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  filterRow: {
    gap: 6,
    paddingBottom: 12,
    paddingRight: 8,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  filterPillActive: {
    backgroundColor: '#E6F4F6',
    borderColor: '#007B8E',
  },
  filterPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#007B8E',
    fontWeight: '700',
  },
  loadingWrap: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12.5,
    color: '#64748B',
  },
  emptyBox: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
  },
  stripList: {
    gap: 10,
  },
  stripCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  stripTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stripIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stripTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  stripTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  stripDate: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  stripActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  softEditBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  softDeleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
    alignItems: 'flex-start',
  },
  metaCell: {
    flex: 1,
    minWidth: 85,
  },
  metaCellStatus: {
    minWidth: 90,
    alignItems: 'flex-start',
  },
  metaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  pageBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  pageBtnDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  pageBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
  },
  pageBtnTextDisabled: {
    color: '#94A3B8',
  },
  pageIndicator: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },

  // Modals
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  menuSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingTop: 16,
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  menuRowText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  centerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  dialogCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 10,
  },
  dialogTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  dialogSub: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
  },
  langBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  langBtn: {
    flex: 1,
    backgroundColor: '#007B8E',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  langBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  rolePhysicianBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#007B8E',
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 4,
  },
  roleCounselorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F766E',
    paddingVertical: 12,
    borderRadius: 10,
  },
  rolePrimaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dialogCancelBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  dialogCancelBtnInline: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  dialogCancelText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#475569',
  },
  reasonInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  dialogBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  dialogDeleteBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogDeleteText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

