import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAppSelector} from '@/app/store/hooks';
import {
  deleteSessionById,
  getPatientRehabSessionsPaginated,
  type TherapySessionItem,
} from '../api/sessionsRepository';
import {
  formatShortDate,
  getSessionStatusColors,
  getSessionStatusDisplay,
  isSessionTerminated,
} from '../utils/sessionConstants';

const REHAB_SESSIONS_PER_PAGE = 5;

type RehabDialogState =
  | {type: 'startFollowUp'}
  | {type: 'role'; session: TherapySessionItem}
  | {type: 'delete'; session: TherapySessionItem; displayNumber: number}
  | null;

interface PatientRehabTabProps {
  patientId: string;
  patientName: string;
  navigation: any;
  focusTick?: number;
  onRefreshPatient?: () => Promise<void>;
}

/**
 * Web-parity Rehab & Follow-up tab shown for discharged/archived patients
 * (`GET /all/rehabsessions/:patientId`, Start Follow-up Session phase chooser,
 * follow-up card metadata, pagination, and delete with mandatory reason).
 */
export default function PatientRehabTab({
  patientId,
  patientName,
  navigation,
  focusTick = 0,
  onRefreshPatient,
}: PatientRehabTabProps) {
  const insets = useSafeAreaInsets();
  const currentUser = useAppSelector(state => state.session.user);
  const currentDoctorId = currentUser?.id ? String(currentUser.id) : '';

  const [sessions, setSessions] = useState<TherapySessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const [dialog, setDialog] = useState<RehabDialogState>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchRehabSessions = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    try {
      const res = await getPatientRehabSessionsPaginated(patientId, {
        page: currentPage,
        limit: REHAB_SESSIONS_PER_PAGE,
      });
      setSessions(res.sessions);
      setTotalPages(Math.max(1, res.pagination.total_pages || 1));
      setCurrentPage(res.pagination.current_page || 1);
      setTotalCount(res.pagination.total_count || 0);
    } catch (err) {
      console.warn('Error fetching rehab sessions:', err);
    } finally {
      setLoading(false);
    }
  }, [patientId, currentPage]);

  useEffect(() => {
    fetchRehabSessions();
  }, [fetchRehabSessions, refreshCounter, focusTick]);

  const handleStartFollowUp = (role: 'medical' | 'counselor') => {
    setDialog(null);
    if (role === 'medical') {
      navigation.navigate('AftercarePhysician', {
        appointmentId: 'new',
        patientId,
        patientName,
        isNewFollowUp: true,
      });
    } else {
      navigation.navigate('AftercareCounselor', {
        appointmentId: 'new',
        patientId,
        patientName,
        isNewFollowUp: true,
      });
    }
  };

  const handleSessionPress = (
    s: TherapySessionItem,
    displayFollowupNumber: number,
  ) => {
    if (
      isSessionTerminated(s.status) ||
      s.status === 'pending_counselor' ||
      s.status === 'pending_medical'
    ) {
      navigation.navigate('SessionDetails', {
        sessionId: s._id,
        sessionTitle: `Follow-up #${displayFollowupNumber}`,
      });
      return;
    }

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
      onRefreshPatient?.().catch(() => {});
    } catch (err: any) {
      if (
        err?.response?.status === 409 &&
        err?.response?.data?.code === 'REQUIRES_FORCE'
      ) {
        Alert.alert(
          'Clinical Records Attached',
          `${
            err.response.data.msg ||
            'This session contains clinical records or prescriptions.'
          }\n\nDo you want to proceed and permanently delete it?`,
          [
            {text: 'Cancel', style: 'cancel'},
            {
              text: 'Delete Permanently',
              style: 'destructive',
              onPress: () => executeDelete(session, reason, true),
            },
          ],
        );
      } else {
        Alert.alert(
          'Delete Failed',
          err?.response?.data?.msg ||
            err?.response?.data?.error ||
            'Failed to delete follow-up session.',
        );
      }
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

  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>Rehab & Follow-up</Text>
        <TouchableOpacity
          style={styles.addBtn}
          activeOpacity={0.85}
          onPress={() => setDialog({type: 'startFollowUp'})}>
          <MaterialCommunityIcons name="plus" size={15} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add Follow-up</Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color="#007B8E" />
          <Text style={styles.loadingText}>Loading follow-ups...</Text>
        </View>
      ) : sessions.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No follow-up sessions recorded.</Text>
        </View>
      ) : (
        <View style={styles.stripList}>
          {sessions.map((s, index) => {
            const calculatedNumber =
              totalCount > 0
                ? totalCount - ((currentPage - 1) * REHAB_SESSIONS_PER_PAGE + index)
                : index + 1;
            const displayFollowupNumber = s.session_number || calculatedNumber;
            const statusColors = getSessionStatusColors(s.status);
            const isDeleting = deletingId === s._id;

            const physicianDisplay =
              s.status === 'pending_medical'
                ? 'Pending'
                : s.aftercare_team?.physician_name || s.doctor_name || 'N/A';

            const counsellorDisplay =
              s.status === 'pending_counselor'
                ? 'Pending'
                : s.aftercare_team?.counsellor_name ||
                  (s.status === 'pending_medical' ? s.doctor_name : 'N/A') ||
                  'N/A';

            const scoreDisplay =
              typeof s.total_recovery_score === 'number'
                ? `${s.total_recovery_score}/30`
                : 'N/A';

            return (
              <TouchableOpacity
                key={s._id}
                style={styles.stripCard}
                activeOpacity={0.82}
                onPress={() => handleSessionPress(s, displayFollowupNumber)}>
                <View style={styles.stripTopRow}>
                  <View style={styles.stripIconOrange}>
                    <MaterialCommunityIcons
                      name="stethoscope"
                      size={18}
                      color="#EA580C"
                    />
                  </View>

                  <View style={styles.stripTitleCol}>
                    <Text style={styles.stripTitle}>
                      Follow-up #{displayFollowupNumber}
                    </Text>
                    <Text style={styles.stripDate}>
                      {formatShortDate(s.therepy_date)}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.softDeleteBtn}
                    disabled={isDeleting}
                    onPress={() => {
                      setDeleteReason('');
                      setDialog({
                        type: 'delete',
                        session: s,
                        displayNumber: displayFollowupNumber,
                      });
                    }}
                    hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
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

                <View style={styles.metaGrid}>
                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>PHYSICIAN</Text>
                    <Text style={styles.metaValue} numberOfLines={1}>
                      {physicianDisplay}
                    </Text>
                  </View>
                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>COUNSELLOR</Text>
                    <Text style={styles.metaValue} numberOfLines={1}>
                      {counsellorDisplay}
                    </Text>
                  </View>
                  <View style={styles.metaCell}>
                    <Text style={styles.metaLabel}>TOTAL SCORE</Text>
                    <Text style={styles.metaValue} numberOfLines={1}>
                      {scoreDisplay}
                    </Text>
                  </View>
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
              currentPage <= 1 && styles.pageBtnDisabled,
            ]}
            disabled={currentPage <= 1}
            onPress={() => setCurrentPage(prev => Math.max(prev - 1, 1))}>
            <Text style={styles.pageBtnText}>Previous</Text>
          </TouchableOpacity>

          <Text style={styles.pageInfoText}>
            Page {currentPage} of {totalPages}
          </Text>

          <TouchableOpacity
            style={[
              styles.pageBtn,
              currentPage >= totalPages && styles.pageBtnDisabled,
            ]}
            disabled={currentPage >= totalPages}
            onPress={() =>
              setCurrentPage(prev => Math.min(prev + 1, totalPages))
            }>
            <Text style={styles.pageBtnText}>Next</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Unified Dialog Modal */}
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
            {dialog?.type === 'startFollowUp' ? (
              <>
                <Text style={styles.dialogTitleCenter}>
                  Start Follow-up Session
                </Text>
                <Text style={styles.dialogSubCenter}>
                  Which phase are you completing right now?
                </Text>
                <TouchableOpacity
                  style={styles.phaseOptionBtn}
                  activeOpacity={0.8}
                  onPress={() => handleStartFollowUp('medical')}>
                  <MaterialCommunityIcons
                    name="stethoscope"
                    size={18}
                    color="#007B8E"
                  />
                  <Text style={styles.phaseOptionText}>Medical Phase</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.phaseOptionBtn}
                  activeOpacity={0.8}
                  onPress={() => handleStartFollowUp('counselor')}>
                  <MaterialCommunityIcons
                    name="clipboard-list-outline"
                    size={18}
                    color="#007B8E"
                  />
                  <Text style={styles.phaseOptionText}>Counselor Phase</Text>
                </TouchableOpacity>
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
                  Your profile does not strictly match the assigned Physician or
                  Counselor for this session. Which phase would you like to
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
                  Delete Follow-up #{dialog.displayNumber}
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
    marginBottom: 14,
    gap: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#007B8E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
  },
  addBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  loadingWrap: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
  },
  emptyBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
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
  },
  stripTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stripIconOrange: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stripTitleCol: {
    flex: 1,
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
  softDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  metaCell: {
    minWidth: '28%',
    flexGrow: 1,
  },
  metaCellStatus: {
    minWidth: '28%',
    alignItems: 'flex-start',
  },
  metaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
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
    opacity: 0.45,
  },
  pageBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  pageInfoText: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
  },
  centerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 370,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 10,
    elevation: 8,
  },
  dialogTitleCenter: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  dialogSubCenter: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 4,
  },
  phaseOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  phaseOptionText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F766E',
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
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 2,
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

