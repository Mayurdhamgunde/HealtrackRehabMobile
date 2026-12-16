import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  addMedicalReport,
  archiveMedicalReport,
  editMedicalReport,
  type MedicalReportItem,
  type MedicalReportParameter,
} from '@/features/plans/api/plansRepository';

interface PlanReportsModalProps {
  visible: boolean;
  planId: string;
  patientId: string;
  reports: MedicalReportItem[];
  initialMode?: 'list' | 'add';
  initialReport?: MedicalReportItem | null;
  onClose: () => void;
  onSaved: () => void;
}

function getTodayIso(): string {
  return new Date().toISOString().split('T')[0];
}

/**
 * Web-parity Medical Reports modal matching `planDetails.tsx`:
 * - List View: `All Medical Reports` + count badge (if >0), dashed empty state (`No medical reports found.`), `Close` / `+ Add Report` footer.
 * - Form View: `Report Type *` | `Date`, `Lab / Facility Name`, dynamic `Parameters` (`Label *`, `Value *`, `Unit`, `Reference Range`), `Interpretation / Findings`, `Cancel` / `Save Report`.
 */
export default function PlanReportsModal({
  visible,
  planId,
  patientId,
  reports,
  initialMode = 'list',
  initialReport = null,
  onClose,
  onSaved,
}: PlanReportsModalProps) {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<'list' | 'detail' | 'form'>('list');
  const [selectedReport, setSelectedReport] = useState<MedicalReportItem | null>(
    null,
  );
  const [editingId, setEditingId] = useState<string | null>(null);

  const [reportType, setReportType] = useState('');
  const [labName, setLabName] = useState('');
  const [reportDate, setReportDate] = useState(getTodayIso);
  const [interpretation, setInterpretation] = useState('');
  const [parameters, setParameters] = useState<MedicalReportParameter[]>([
    {label: 'Result', value: '', unit: '', reference_range: ''},
  ]);

  const [submitting, setSubmitting] = useState(false);

  const resetForm = (r?: MedicalReportItem | null) => {
    setEditingId(r?._id || null);
    setReportType(r?.report_type || '');
    setLabName(r?.lab_name || '');
    setReportDate(
      r?.report_date
        ? new Date(r.report_date).toISOString().slice(0, 10)
        : getTodayIso(),
    );
    setInterpretation(r?.interpretation || '');
    setParameters(
      r?.parameters && r.parameters.length > 0
        ? r.parameters.map(p => ({
            label: p.label || '',
            value: p.value || '',
            unit: p.unit || '',
            reference_range: p.reference_range || '',
          }))
        : [{label: 'Result', value: '', unit: '', reference_range: ''}],
    );
  };

  useEffect(() => {
    if (!visible) return;
    if (initialReport) {
      setSelectedReport(initialReport);
      setView('detail');
    } else if (initialMode === 'add') {
      resetForm(null);
      setView('form');
    } else {
      setSelectedReport(null);
      setView('list');
    }
  }, [visible, initialMode, initialReport]);

  const updateParam = (
    idx: number,
    field: keyof MedicalReportParameter,
    val: string,
  ) => {
    setParameters(prev => {
      const next = [...prev];
      next[idx] = {...next[idx], [field]: val};
      return next;
    });
  };

  const handleSaveReport = async () => {
    if (!reportType.trim()) {
      Alert.alert('Required Field', 'Report Type is required.');
      return;
    }

    const cleanedParams = parameters.map(p => ({
      label: p.label.trim() || 'Result',
      value: p.value.trim() || 'N/A',
      unit: p.unit?.trim() || '',
      reference_range: p.reference_range?.trim() || '',
    }));

    setSubmitting(true);
    try {
      const payload: Partial<MedicalReportItem> = {
        report_type: reportType.trim(),
        lab_name: labName.trim(),
        report_date: reportDate.trim() || getTodayIso(),
        parameters: cleanedParams,
        method: '',
        interpretation: interpretation.trim(),
        notes: '',
      };

      const res = editingId
        ? await editMedicalReport(editingId, payload)
        : await addMedicalReport(planId, patientId, payload);

      if (res.success) {
        onSaved();
        onClose();
      } else {
        Alert.alert('Error', res.message || 'Failed to save medical report.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchive = (report: MedicalReportItem) => {
    Alert.alert(
      'Archive Medical Report',
      'Archive this medical report? Archived reports remain in history but are hidden from the active summary.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            setSubmitting(true);
            try {
              const res = await archiveMedicalReport(report._id);
              if (res.success) {
                onSaved();
                onClose();
              } else {
                Alert.alert('Error', res.message || 'Failed to archive report.');
              }
            } finally {
              setSubmitting(false);
            }
          },
        },
      ],
    );
  };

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
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <MaterialCommunityIcons
                name="medical-bag"
                size={19}
                color="#007B8E"
              />
              <Text style={styles.title} numberOfLines={1}>
                {view === 'list'
                  ? 'All Medical Reports'
                  : view === 'detail'
                  ? selectedReport?.report_type || 'Report Details'
                  : editingId
                  ? 'Edit Medical Report'
                  : 'Add Medical Report'}
              </Text>
              {view === 'list' && reports.length > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>
                    {reports.length} report{reports.length !== 1 ? 's' : ''}
                  </Text>
                </View>
              )}
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {view === 'list' && (
            <>
              <ScrollView
                contentContainerStyle={styles.body}
                showsVerticalScrollIndicator={false}>
                {reports.length === 0 ? (
                  <View style={styles.emptyDashedBox}>
                    <MaterialCommunityIcons
                      name="medical-bag"
                      size={24}
                      color="#CBD5E1"
                    />
                    <Text style={styles.emptyText}>
                      No medical reports found.
                    </Text>
                  </View>
                ) : (
                  reports.map(r => {
                    const isArchived =
                      (r.status || '').toLowerCase() === 'archived';
                    return (
                      <TouchableOpacity
                        key={r._id}
                        style={[
                          styles.reportCard,
                          isArchived && styles.reportCardArchived,
                        ]}
                        onPress={() => {
                          setSelectedReport(r);
                          setView('detail');
                        }}>
                        <View style={styles.reportCardTop}>
                          <Text style={styles.reportTitle}>
                            {r.report_type || 'Medical Report'}
                          </Text>
                          <View style={styles.reportActions}>
                            <Text style={styles.reportDateSmall}>
                              {r.report_date
                                ? new Date(r.report_date).toLocaleDateString()
                                : ''}
                            </Text>
                            {r.status ? (
                              <View
                                style={[
                                  styles.statusPill,
                                  isArchived
                                    ? styles.statusPillArchived
                                    : styles.statusPillActive,
                                ]}>
                                <Text
                                  style={[
                                    styles.statusPillText,
                                    isArchived
                                      ? styles.statusTextArchived
                                      : styles.statusTextActive,
                                  ]}>
                                  {r.status}
                                </Text>
                              </View>
                            ) : null}
                            <TouchableOpacity
                              onPress={() => {
                                resetForm(r);
                                setView('form');
                              }}
                              style={styles.iconBtn}>
                              <MaterialCommunityIcons
                                name="square-edit-outline"
                                size={17}
                                color="#007B8E"
                              />
                            </TouchableOpacity>
                            {!isArchived && (
                              <TouchableOpacity
                                onPress={() => handleArchive(r)}
                                style={styles.iconBtn}>
                                <MaterialCommunityIcons
                                  name="archive-arrow-down-outline"
                                  size={17}
                                  color="#EF4444"
                                />
                              </TouchableOpacity>
                            )}
                          </View>
                        </View>

                        <Text style={styles.reportLab}>
                          Lab: {r.lab_name || 'Unknown'}
                        </Text>

                        {r.interpretation ? (
                          <View style={styles.interpPreviewBox}>
                            <Text style={styles.interpPreviewText}>
                              <Text style={styles.interpLabel}>
                                Interpretation:{' '}
                              </Text>
                              {r.interpretation}
                            </Text>
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>

              <View style={styles.footerRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                  <Text style={styles.cancelBtnText}>Close</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.primaryFooterBtn}
                  onPress={() => {
                    resetForm(null);
                    setView('form');
                  }}>
                  <Text style={styles.primaryFooterBtnText}>+ Add Report</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {view === 'detail' && selectedReport && (
            <>
              <ScrollView
                contentContainerStyle={styles.body}
                showsVerticalScrollIndicator={false}>
                <View style={styles.detailMetaCard}>
                  <Text style={styles.detailRow}>
                    Lab: {selectedReport.lab_name || 'Unknown'}
                  </Text>
                  <Text style={styles.detailRow}>
                    Date:{' '}
                    {selectedReport.report_date
                      ? new Date(
                          selectedReport.report_date,
                        ).toLocaleDateString()
                      : 'N/A'}
                  </Text>
                  {selectedReport.report_number ? (
                    <Text style={styles.detailRow}>
                      Report No: {selectedReport.report_number}
                    </Text>
                  ) : null}
                </View>

                {selectedReport.parameters &&
                  selectedReport.parameters.length > 0 && (
                    <View style={styles.paramTable}>
                      <Text style={styles.sectionLabel}>Test Parameters</Text>
                      {selectedReport.parameters.map((p, idx) => (
                        <View key={idx} style={styles.paramItem}>
                          <View style={styles.paramLeft}>
                            <Text style={styles.paramLabel}>{p.label}</Text>
                            {p.reference_range ? (
                              <Text style={styles.paramRef}>
                                Ref: {p.reference_range}
                              </Text>
                            ) : null}
                          </View>
                          <Text style={styles.paramVal}>
                            {p.value} {p.unit || ''}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                {selectedReport.interpretation ? (
                  <View style={styles.detailBox}>
                    <Text style={styles.sectionLabel}>
                      Interpretation / Findings
                    </Text>
                    <Text style={styles.detailBody}>
                      {selectedReport.interpretation}
                    </Text>
                  </View>
                ) : null}
              </ScrollView>

              <View style={styles.footerRow}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setView('list')}>
                  <Text style={styles.cancelBtnText}>Back</Text>
                </TouchableOpacity>
                {(selectedReport.status || '').toLowerCase() !==
                  'archived' && (
                  <TouchableOpacity
                    style={styles.archiveBtn}
                    onPress={() => handleArchive(selectedReport)}>
                    <Text style={styles.archiveBtnText}>Archive</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.primaryFooterBtn}
                  onPress={() => {
                    resetForm(selectedReport);
                    setView('form');
                  }}>
                  <Text style={styles.primaryFooterBtnText}>Edit Report</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {view === 'form' && (
            <>
              <ScrollView
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}>
                <View style={styles.row}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Report Type *</Text>
                    <TextInput
                      style={styles.input}
                      value={reportType}
                      onChangeText={setReportType}
                      placeholder="e.g. Blood Test, MRI"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Date</Text>
                    <TextInput
                      style={styles.input}
                      value={reportDate}
                      onChangeText={setReportDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                </View>

                <Text style={styles.label}>Lab / Facility Name</Text>
                <TextInput
                  style={styles.input}
                  value={labName}
                  onChangeText={setLabName}
                  placeholder="Apollo Diagnostics"
                  placeholderTextColor="#94A3B8"
                />

                <View style={styles.paramHeaderRow}>
                  <Text style={styles.label}>Test Parameters</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setParameters(prev => [
                        ...prev,
                        {label: '', value: '', unit: '', reference_range: ''},
                      ])
                    }>
                    <Text style={styles.addParamText}>+ Add Parameter</Text>
                  </TouchableOpacity>
                </View>

                {parameters.map((p, idx) => (
                  <View key={idx} style={styles.paramEditorCard}>
                    <View style={styles.paramEditorTop}>
                      <Text style={styles.paramEditorIdx}>#{idx + 1}</Text>
                      {parameters.length > 1 && (
                        <TouchableOpacity
                          onPress={() =>
                            setParameters(prev =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }>
                          <Text style={styles.removeParamText}>× Remove</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    <View style={styles.row}>
                      <View style={styles.colHalf}>
                        <Text style={styles.smallFieldLabel}>Label *</Text>
                        <TextInput
                          style={styles.input}
                          value={p.label}
                          onChangeText={v => updateParam(idx, 'label', v)}
                          placeholder="e.g. Haemoglobin"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                      <View style={styles.colHalf}>
                        <Text style={styles.smallFieldLabel}>Value *</Text>
                        <TextInput
                          style={styles.input}
                          value={p.value}
                          onChangeText={v => updateParam(idx, 'value', v)}
                          placeholder="12.2"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>
                    <View style={[styles.row, styles.mt6]}>
                      <View style={styles.colHalf}>
                        <Text style={styles.smallFieldLabel}>Unit</Text>
                        <TextInput
                          style={styles.input}
                          value={p.unit}
                          onChangeText={v => updateParam(idx, 'unit', v)}
                          placeholder="g/dl"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                      <View style={styles.colHalf}>
                        <Text style={styles.smallFieldLabel}>
                          Reference Range
                        </Text>
                        <TextInput
                          style={styles.input}
                          value={p.reference_range}
                          onChangeText={v =>
                            updateParam(idx, 'reference_range', v)
                          }
                          placeholder="11.5 - 17.5"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>
                  </View>
                ))}

                <Text style={styles.label}>Interpretation / Findings</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={interpretation}
                  onChangeText={setInterpretation}
                  placeholder="Key findings from the report..."
                  placeholderTextColor="#94A3B8"
                  multiline
                />
              </ScrollView>

              <View style={styles.footerRow}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  disabled={submitting}
                  onPress={onClose}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.primaryFooterBtn,
                    submitting && styles.btnDisabled,
                  ]}
                  onPress={handleSaveReport}
                  disabled={submitting}>
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryFooterBtnText}>
                      Save Report
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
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
    paddingHorizontal: 14,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    maxHeight: '92%',
    overflow: 'hidden',
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  titleRow: {flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1},
  title: {fontSize: 16, fontWeight: '700', color: '#0F172A', flexShrink: 1},
  countBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeText: {fontSize: 11, fontWeight: '600', color: '#64748B'},
  closeBtn: {padding: 4},
  body: {paddingHorizontal: 18, paddingTop: 16, paddingBottom: 16},
  emptyDashedBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 34,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 4,
  },
  emptyText: {fontSize: 13, color: '#94A3B8', textAlign: 'center'},
  reportCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 10,
    gap: 6,
  },
  reportCardArchived: {opacity: 0.65},
  reportCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  reportTitle: {fontSize: 13.5, fontWeight: '700', color: '#0F172A', flex: 1},
  reportActions: {flexDirection: 'row', alignItems: 'center', gap: 6},
  reportDateSmall: {fontSize: 11, color: '#64748B'},
  statusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  statusPillActive: {borderColor: '#A7F3D0', backgroundColor: '#ECFDF5'},
  statusPillArchived: {borderColor: '#FCA5A5', backgroundColor: '#FEF2F2'},
  statusPillText: {fontSize: 10, fontWeight: '700'},
  statusTextActive: {color: '#10B981'},
  statusTextArchived: {color: '#EF4444'},
  iconBtn: {padding: 3},
  reportLab: {fontSize: 12, fontStyle: 'italic', color: '#64748B'},
  interpPreviewBox: {
    backgroundColor: '#FFFFFF',
    borderLeftWidth: 2,
    borderLeftColor: '#007B8E',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 4,
  },
  interpPreviewText: {fontSize: 11.5, color: '#334155'},
  interpLabel: {fontWeight: '700', color: '#007B8E'},
  detailMetaCard: {
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
    marginBottom: 12,
  },
  detailRow: {fontSize: 13, color: '#334155', fontWeight: '500'},
  sectionLabel: {fontSize: 12, fontWeight: '700', color: '#007B8E', marginBottom: 6},
  paramTable: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 12,
  },
  paramItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  paramLeft: {flex: 1},
  paramLabel: {fontSize: 13, fontWeight: '700', color: '#0F172A'},
  paramRef: {fontSize: 11, color: '#64748B'},
  paramVal: {fontSize: 13, fontWeight: '700', color: '#007B8E'},
  detailBox: {marginBottom: 12},
  detailBody: {fontSize: 13, color: '#334155', lineHeight: 19},
  row: {flexDirection: 'row', gap: 10},
  colHalf: {flex: 1},
  mt6: {marginTop: 6},
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 10,
    marginBottom: 4,
  },
  smallFieldLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 3,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#0F172A',
    minHeight: 40,
  },
  textArea: {minHeight: 70, textAlignVertical: 'top'},
  paramHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  addParamText: {fontSize: 12, fontWeight: '700', color: '#007B8E'},
  paramEditorCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    marginTop: 6,
  },
  paramEditorTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  paramEditorIdx: {fontSize: 11.5, fontWeight: '700', color: '#007B8E'},
  removeParamText: {fontSize: 11.5, fontWeight: '600', color: '#EF4444'},
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  cancelBtnText: {fontSize: 13, fontWeight: '600', color: '#475569'},
  archiveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  archiveBtnText: {fontSize: 13, fontWeight: '600', color: '#DC2626'},
  primaryFooterBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 6,
    backgroundColor: '#007B8E',
  },
  primaryFooterBtnText: {fontSize: 13, fontWeight: '600', color: '#FFFFFF'},
  btnDisabled: {opacity: 0.65},
});
