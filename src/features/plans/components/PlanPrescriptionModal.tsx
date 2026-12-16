import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import PrescriptionFormSection from '@/features/plans/components/PrescriptionFormSection';
import {
  addPlanPrescription,
  endPlanPrescription,
  getPlanPrescriptions,
  updatePlanPrescription,
  type PrescriptionFormPayload,
  type PrescriptionRecordItem,
} from '@/features/plans/api/plansRepository';
import {printPrescriptionPdf} from '@/features/plans/utils/printTemplates';

interface PlanPrescriptionModalProps {
  visible: boolean;
  planId: string;
  patientId: string;
  postCarePrescriptionId?: string | null;
  initialMode?: 'list' | 'new';
  onClose: () => void;
  onChanged: () => void;
}

function formatRxDate(d?: string): string {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Full Web-parity Prescription Management modal matching `PrescriptionManager.tsx`
 * & `planDetails.tsx`: Current Active (or Create New Prescription dashed box),
 * History with expandable details & Edit/End/Print, and Back -> New / Edit Prescription.
 */
export default function PlanPrescriptionModal({
  visible,
  planId,
  patientId,
  postCarePrescriptionId = null,
  initialMode = 'list',
  onClose,
  onChanged,
}: PlanPrescriptionModalProps) {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<'list' | 'form'>('list');
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecordItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingRx, setEditingRx] = useState<PrescriptionRecordItem | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [printingId, setPrintingId] = useState<string | null>(null);

  const loadPrescriptions = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getPlanPrescriptions(planId);
      setPrescriptions(list);
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    if (!visible) return;
    setEditingRx(null);
    setExpandedHistoryId(null);
    setView(initialMode === 'new' ? 'form' : 'list');
    loadPrescriptions();
  }, [visible, initialMode, loadPrescriptions]);

  const activePrescription = postCarePrescriptionId
    ? prescriptions.find(p => p._id === postCarePrescriptionId)
    : prescriptions.find(p => p.status === 'Active');

  const historicalPrescriptions = prescriptions.filter(p => {
    if (activePrescription && p._id === activePrescription._id) return false;
    if (postCarePrescriptionId) return true;
    return p.status === 'Completed' || p.status === 'Ended';
  });

  const getSerialNumber = (id: string) => {
    const idx = prescriptions.findIndex(p => p._id === id);
    return idx === -1 ? 1 : prescriptions.length - idx;
  };

  const handleSaveRx = async (payload: PrescriptionFormPayload) => {
    if (!payload.medications || payload.medications.length === 0) {
      Alert.alert(
        'No Medications',
        'Please add at least one medication to the prescription.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = editingRx
        ? await updatePlanPrescription(editingRx._id, payload)
        : await addPlanPrescription(planId, patientId, payload);

      if (res.success) {
        await loadPrescriptions();
        onChanged();
        setEditingRx(null);
        setView('list');
      } else {
        Alert.alert('Error', res.message || 'Failed to save prescription.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEndRx = (rx: PrescriptionRecordItem) => {
    Alert.alert(
      'End Prescription',
      'Are you sure you want to end this active prescription? All medications will be capped to today.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'End Prescription',
          style: 'destructive',
          onPress: async () => {
            setSubmitting(true);
            try {
              const res = await endPlanPrescription(rx._id);
              if (res.success) {
                await loadPrescriptions();
                onChanged();
              } else {
                Alert.alert('Error', res.message || 'Failed to end prescription.');
              }
            } finally {
              setSubmitting(false);
            }
          },
        },
      ],
    );
  };

  const handlePrint = async (rxId: string) => {
    setPrintingId(rxId);
    try {
      await printPrescriptionPdf(rxId);
    } catch (err: any) {
      Alert.alert('Print Failed', err?.message || 'Unable to generate Rx PDF.');
    } finally {
      setPrintingId(null);
    }
  };

  const editingSerial = editingRx ? getSerialNumber(editingRx._id) : 1;
  const isHistoricalEdit = Boolean(
    editingRx &&
      editingRx.status !== 'Active' &&
      (!postCarePrescriptionId || editingRx._id !== postCarePrescriptionId),
  );

  return (
    <Modal
      visible={visible}
      transparent
      navigationBarTranslucent={false}
      animationType="fade"
      onRequestClose={onClose}>
      <View
        style={[
          styles.overlay,
          {
            paddingTop: Math.max(insets.top + 16, 36),
            paddingBottom: Math.max(insets.bottom + 24, 58),
          },
        ]}>
        <View style={styles.sheet}>
          {/* Web-style Modal Top Header */}
          <View style={styles.modalHeader}>
            <View style={styles.modalTitleGroup}>
              <MaterialCommunityIcons
                name="stethoscope"
                size={19}
                color="#007B8E"
              />
              <Text style={styles.modalTitle}>Prescription Management</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          {view === 'list' ? (
            <ScrollView
              contentContainerStyle={styles.bodyContent}
              showsVerticalScrollIndicator={false}>
              {/* Inner Prescriptions Header matching Web Image 2 */}
              <View style={styles.innerHeader}>
                <View style={styles.innerTitleRow}>
                  <View style={styles.iconWrapper}>
                    <MaterialCommunityIcons
                      name="medical-bag"
                      size={16}
                      color="#007B8E"
                    />
                  </View>
                  <Text style={styles.innerTitle}>Prescriptions</Text>
                </View>
                <TouchableOpacity
                  style={styles.newBtn}
                  onPress={() => {
                    setEditingRx(null);
                    setView('form');
                  }}>
                  <MaterialCommunityIcons name="plus" size={14} color="#FFFFFF" />
                  <Text style={styles.newBtnText}>New</Text>
                </TouchableOpacity>
              </View>

              {loading ? (
                <ActivityIndicator
                  size="large"
                  color="#007B8E"
                  style={styles.loader}
                />
              ) : (
                <>
                  {/* Current Active */}
                  <View style={styles.sectionBlock}>
                    <View style={styles.sectionTitleRow}>
                      <View style={styles.pulseDot} />
                      <Text style={styles.sectionTitle}>
                        {postCarePrescriptionId
                          ? 'Post-Care Prescription'
                          : 'Current Active'}
                      </Text>
                    </View>

                    {activePrescription ? (
                      <View style={styles.activeBox}>
                        <View style={styles.boxTop}>
                          <View style={styles.boxIdRow}>
                            <View style={styles.statusActivePill}>
                              <Text style={styles.statusActiveText}>
                                {postCarePrescriptionId ? 'Post-Care' : 'Active'}
                              </Text>
                            </View>
                            <Text style={styles.prescNumber}>
                              Prescription #
                              {getSerialNumber(activePrescription._id)}
                            </Text>
                          </View>
                          <Text style={styles.prescDate}>
                            {formatRxDate(
                              activePrescription.prescription_date ||
                                activePrescription.date,
                            )}
                          </Text>
                        </View>

                        {(activePrescription.medications || []).map(
                          (med, idx) => (
                            <View key={idx} style={styles.medRow}>
                              <View style={styles.medIconBox}>
                                <MaterialCommunityIcons
                                  name="pill"
                                  size={14}
                                  color="#007B8E"
                                />
                              </View>
                              <View style={styles.medInfoCol}>
                                <Text style={styles.medName}>
                                  {med.drug_name}{' '}
                                  {med.strength ? `(${med.strength})` : ''}
                                </Text>
                                {Array.isArray(med.schedules) &&
                                med.schedules.length > 0 ? (
                                  med.schedules.map((sch, sIdx) => (
                                    <Text key={sIdx} style={styles.medMeta}>
                                      Phase {sIdx + 1}: Take {sch.frequency} for{' '}
                                      {sch.duration} Days
                                    </Text>
                                  ))
                                ) : (
                                  <Text style={styles.medMeta}>
                                    Take {med.frequency || '—'} for{' '}
                                    {med.duration || '—'} Days
                                  </Text>
                                )}
                              </View>
                            </View>
                          ),
                        )}

                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={styles.actionBtnOutline}
                            onPress={() => handlePrint(activePrescription._id)}>
                            {printingId === activePrescription._id ? (
                              <ActivityIndicator size="small" color="#007B8E" />
                            ) : (
                              <>
                                <MaterialCommunityIcons
                                  name="printer-outline"
                                  size={14}
                                  color="#007B8E"
                                />
                                <Text style={styles.actionBtnOutlineText}>
                                  Print
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.actionBtnOutline}
                            onPress={() => {
                              setEditingRx(activePrescription);
                              setView('form');
                            }}>
                            <MaterialCommunityIcons
                              name="square-edit-outline"
                              size={14}
                              color="#007B8E"
                            />
                            <Text style={styles.actionBtnOutlineText}>Edit</Text>
                          </TouchableOpacity>
                          {!postCarePrescriptionId && (
                            <TouchableOpacity
                              style={styles.actionBtnDanger}
                              onPress={() => handleEndRx(activePrescription)}>
                              <MaterialCommunityIcons
                                name="close-circle-outline"
                                size={14}
                                color="#DC2626"
                              />
                              <Text style={styles.actionBtnDangerText}>End</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    ) : (
                      <View style={styles.emptyDashedBox}>
                        <MaterialCommunityIcons
                          name="clipboard-text-outline"
                          size={28}
                          color="#CBD5E1"
                        />
                        <Text style={styles.emptyTitle}>
                          No active prescription found.
                        </Text>
                        <TouchableOpacity
                          style={styles.createNewOutlineBtn}
                          onPress={() => {
                            setEditingRx(null);
                            setView('form');
                          }}>
                          <Text style={styles.createNewOutlineText}>
                            Create New Prescription
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>

                  <View style={styles.divider} />

                  {/* History */}
                  <View style={styles.sectionBlock}>
                    <View style={styles.sectionTitleRow}>
                      <MaterialCommunityIcons
                        name="history"
                        size={15}
                        color="#64748B"
                      />
                      <Text style={styles.sectionTitle}>History</Text>
                    </View>

                    {historicalPrescriptions.length === 0 ? (
                      <View style={styles.emptyHistoryBox}>
                        <Text style={styles.emptyHistoryText}>
                          No previous history available.
                        </Text>
                      </View>
                    ) : (
                      historicalPrescriptions.map(p => {
                        const expanded = expandedHistoryId === p._id;
                        return (
                          <View key={p._id} style={styles.historyBox}>
                            <TouchableOpacity
                              style={styles.historyTop}
                              onPress={() =>
                                setExpandedHistoryId(prev =>
                                  prev === p._id ? null : p._id,
                                )
                              }>
                              <View style={styles.boxIdRow}>
                                <View style={styles.statusEndedPill}>
                                  <Text style={styles.statusEndedText}>
                                    Completed
                                  </Text>
                                </View>
                                <Text style={styles.prescNumber}>
                                  Prescription #{getSerialNumber(p._id)}
                                </Text>
                              </View>
                              <View style={styles.historyRight}>
                                <Text style={styles.prescDate}>
                                  {formatRxDate(p.prescription_date || p.date)}
                                </Text>
                                <TouchableOpacity
                                  onPress={() => handlePrint(p._id)}>
                                  <MaterialCommunityIcons
                                    name="printer-outline"
                                    size={15}
                                    color="#007B8E"
                                  />
                                </TouchableOpacity>
                                <MaterialCommunityIcons
                                  name={
                                    expanded ? 'chevron-up' : 'chevron-down'
                                  }
                                  size={18}
                                  color="#64748B"
                                />
                              </View>
                            </TouchableOpacity>

                            <Text style={styles.historySummary}>
                              {(p.medications || []).length} Medications
                              prescribed
                            </Text>

                            {expanded && (
                              <View style={styles.expandedContent}>
                                {(p.medications || []).map((med, mIdx) => (
                                  <View key={mIdx} style={styles.histMedRow}>
                                    <Text style={styles.medName}>
                                      {med.drug_name} {med.strength || ''}
                                    </Text>
                                    {(med.schedules || []).map((sch, sIdx) => (
                                      <Text key={sIdx} style={styles.medMeta}>
                                        {sch.frequency} for {sch.duration} Days
                                        (Qty: {sch.quantity})
                                      </Text>
                                    ))}
                                  </View>
                                ))}
                                {p.notes ? (
                                  <Text style={styles.rxNotes}>
                                    Doctor's Notes: {p.notes}
                                  </Text>
                                ) : null}
                                <TouchableOpacity
                                  style={styles.actionBtnOutline}
                                  onPress={() => {
                                    setEditingRx(p);
                                    setView('form');
                                  }}>
                                  <MaterialCommunityIcons
                                    name="square-edit-outline"
                                    size={14}
                                    color="#007B8E"
                                  />
                                  <Text style={styles.actionBtnOutlineText}>
                                    Edit Prescription
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        );
                      })
                    )}
                  </View>
                </>
              )}
            </ScrollView>
          ) : (
            <ScrollView
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {/* Back + Title bar matching Image 3 */}
              <View style={styles.formTopBar}>
                <TouchableOpacity
                  style={styles.backBtnPill}
                  onPress={() => {
                    setEditingRx(null);
                    setView('list');
                  }}>
                  <MaterialCommunityIcons
                    name="arrow-left"
                    size={15}
                    color="#334155"
                  />
                  <Text style={styles.backBtnText}>Back</Text>
                </TouchableOpacity>
                <Text style={styles.formTopTitle}>
                  {editingRx
                    ? `Edit Prescription #${editingSerial}`
                    : 'New Prescription'}
                </Text>
                <View style={styles.backPlaceholder} />
              </View>

              {isHistoricalEdit && (
                <View style={styles.historicalWarning}>
                  <Text style={styles.historicalWarningText}>
                    Editing a completed prescription updates the record without
                    changing its status.
                  </Text>
                </View>
              )}

              <PrescriptionFormSection
                key={editingRx?._id || 'new'}
                planId={planId}
                patientId={patientId}
                useInlinePickers
                hideFooter={false}
                isSubmitting={submitting}
                submitLabel="Save prescription"
                initialData={
                  editingRx
                    ? {
                        weight: editingRx.vitals?.weight || '',
                        bp: editingRx.vitals?.bp || '',
                        notes: editingRx.notes || '',
                        prescriptionDate: (
                          editingRx.prescription_date ||
                          editingRx.date ||
                          new Date().toISOString()
                        ).split('T')[0],
                        medications: editingRx.medications || [],
                      }
                    : undefined
                }
                onSubmit={handleSaveRx}
              />
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    maxHeight: '92%',
    overflow: 'hidden',
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitleGroup: {flexDirection: 'row', alignItems: 'center', gap: 8},
  modalTitle: {fontSize: 16, fontWeight: '700', color: '#0F172A'},
  closeBtn: {padding: 4},
  bodyContent: {paddingHorizontal: 16, paddingTop: 16, paddingBottom: 30},
  innerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  innerTitleRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  iconWrapper: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#E0F2F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerTitle: {fontSize: 15, fontWeight: '700', color: '#0F172A'},
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#007B8E',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  newBtnText: {color: '#FFFFFF', fontSize: 12.5, fontWeight: '700'},
  loader: {marginVertical: 30},
  sectionBlock: {gap: 10, marginBottom: 12},
  sectionTitleRow: {flexDirection: 'row', alignItems: 'center', gap: 7},
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  sectionTitle: {fontSize: 13, fontWeight: '700', color: '#334155'},
  emptyDashedBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {fontSize: 12.5, color: '#64748B'},
  createNewOutlineBtn: {
    borderWidth: 1,
    borderColor: '#007B8E',
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  createNewOutlineText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#007B8E',
  },
  divider: {height: 1, backgroundColor: '#E2E8F0', marginVertical: 10},
  emptyHistoryBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyHistoryText: {
    fontSize: 12.5,
    color: '#94A3B8',
    fontStyle: 'italic',
  },
  activeBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  boxTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  boxIdRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  statusActivePill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusActiveText: {fontSize: 10.5, fontWeight: '700', color: '#15803D'},
  statusEndedPill: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusEndedText: {fontSize: 10.5, fontWeight: '700', color: '#475569'},
  prescNumber: {fontSize: 12.5, fontWeight: '700', color: '#0F172A'},
  prescDate: {fontSize: 11.5, color: '#64748B', fontWeight: '600'},
  medRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 8,
  },
  medIconBox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#E0F2F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  medInfoCol: {flex: 1, gap: 2},
  medName: {fontSize: 13, fontWeight: '700', color: '#0F172A'},
  medMeta: {fontSize: 11.5, color: '#475569'},
  actionRow: {flexDirection: 'row', gap: 8, marginTop: 4},
  actionBtnOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#007B8E',
    backgroundColor: '#FFFFFF',
  },
  actionBtnOutlineText: {fontSize: 12, fontWeight: '700', color: '#007B8E'},
  actionBtnDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  actionBtnDangerText: {fontSize: 12, fontWeight: '700', color: '#DC2626'},
  historyBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 10,
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyRight: {flexDirection: 'row', alignItems: 'center', gap: 8},
  historySummary: {fontSize: 12, color: '#64748B'},
  expandedContent: {marginTop: 8, gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#E2E8F0'},
  histMedRow: {gap: 2},
  rxNotes: {fontSize: 12, fontStyle: 'italic', color: '#475569'},
  formTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  backBtnText: {fontSize: 12.5, fontWeight: '600', color: '#334155'},
  formTopTitle: {fontSize: 15.5, fontWeight: '700', color: '#0F172A'},
  backPlaceholder: {width: 60},
  historicalWarning: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  historicalWarningText: {fontSize: 12, color: '#92400E'},
});
