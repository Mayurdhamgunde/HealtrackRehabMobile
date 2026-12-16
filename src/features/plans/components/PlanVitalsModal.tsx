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
  addPlanVitals,
  editPlanVitals,
  type VitalsReading,
} from '@/features/plans/api/plansRepository';

interface PlanVitalsModalProps {
  visible: boolean;
  planId: string;
  vitalsList: VitalsReading[];
  initialMode?: 'list' | 'add';
  initialEditReading?: VitalsReading | null;
  onClose: () => void;
  onSaved: () => void;
}

interface VitalsFormState {
  bp_systolic: string;
  bp_diastolic: string;
  pulse: string;
  temperature: string;
  spo2: string;
  weight: string;
  respiratory_rate: string;
  blood_glucose: string;
  pain_score: string;
  notes: string;
}

const EMPTY_VITALS: VitalsFormState = {
  bp_systolic: '',
  bp_diastolic: '',
  pulse: '',
  temperature: '',
  spo2: '',
  weight: '',
  respiratory_rate: '',
  blood_glucose: '',
  pain_score: '',
  notes: '',
};

function toFormState(r?: VitalsReading | null): VitalsFormState {
  if (!r) return {...EMPTY_VITALS};
  return {
    bp_systolic: r.bp_systolic != null ? String(r.bp_systolic) : '',
    bp_diastolic: r.bp_diastolic != null ? String(r.bp_diastolic) : '',
    pulse: r.pulse != null ? String(r.pulse) : '',
    temperature: r.temperature != null ? String(r.temperature) : '',
    spo2: r.spo2 != null ? String(r.spo2) : '',
    weight: r.weight != null ? String(r.weight) : '',
    respiratory_rate: r.respiratory_rate != null ? String(r.respiratory_rate) : '',
    blood_glucose: r.blood_glucose != null ? String(r.blood_glucose) : '',
    pain_score: r.pain_score != null ? String(r.pain_score) : '',
    notes: r.notes || '',
  };
}

function toNumOrUndef(v: string): number | undefined {
  const n = parseFloat(v);
  return Number.isNaN(n) ? undefined : n;
}

/**
 * Web-parity Vitals History & Record/Edit Vitals modal matching `planDetails.tsx`:
 * View mode: icon + Vitals History (+ badge if >0), dashed empty state, Close / + Record Vitals footer.
 * Form mode: BP (Sys/Dia), Pulse, Temperature, SpO2, Resp. Rate, Weight, Blood Glucose, Pain Score, Vitals Notes, Cancel / Save Vitals.
 */
export default function PlanVitalsModal({
  visible,
  planId,
  vitalsList,
  initialMode = 'list',
  initialEditReading = null,
  onClose,
  onSaved,
}: PlanVitalsModalProps) {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<'list' | 'form'>(
    initialMode === 'add' ? 'form' : 'list',
  );
  const [editingId, setEditingId] = useState<string | null>(
    initialEditReading?._id || null,
  );
  const [form, setForm] = useState<VitalsFormState>(() =>
    toFormState(initialEditReading),
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (initialEditReading) {
      setView('form');
      setEditingId(initialEditReading._id || null);
      setForm(toFormState(initialEditReading));
    } else if (initialMode === 'add') {
      setView('form');
      setEditingId(null);
      setForm({...EMPTY_VITALS});
    } else {
      setView('list');
      setEditingId(null);
      setForm({...EMPTY_VITALS});
    }
  }, [visible, initialMode, initialEditReading]);

  const setField = (k: keyof VitalsFormState, v: string) => {
    setForm(prev => ({...prev, [k]: v}));
  };

  const handleSubmit = async () => {
    const hasAnyValue = Object.entries(form).some(
      ([k, v]) => k !== 'notes' && v.trim() !== '',
    );
    if (!hasAnyValue && !form.notes.trim()) {
      Alert.alert('Empty Reading', 'Please enter at least one vital sign or note.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: Partial<VitalsReading> = {
        bp_systolic: toNumOrUndef(form.bp_systolic),
        bp_diastolic: toNumOrUndef(form.bp_diastolic),
        pulse: toNumOrUndef(form.pulse),
        temperature: toNumOrUndef(form.temperature),
        spo2: toNumOrUndef(form.spo2),
        weight: toNumOrUndef(form.weight),
        respiratory_rate: toNumOrUndef(form.respiratory_rate),
        blood_glucose: toNumOrUndef(form.blood_glucose),
        pain_score: toNumOrUndef(form.pain_score),
        notes: form.notes.trim() || undefined,
      };

      const res = editingId
        ? await editPlanVitals(planId, editingId, payload)
        : await addPlanVitals(planId, payload);

      if (res.success) {
        onSaved();
        onClose();
      } else {
        Alert.alert('Error', res.message || 'Failed to save vitals.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const sortedVitals = [...vitalsList].sort((a, b) => {
    const da = a.recorded_at ? new Date(a.recorded_at).getTime() : 0;
    const db = b.recorded_at ? new Date(b.recorded_at).getTime() : 0;
    return db - da;
  });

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
                name="heart-pulse"
                size={19}
                color="#007B8E"
              />
              <Text style={styles.title}>
                {view === 'list'
                  ? 'Vitals History'
                  : editingId
                  ? 'Edit Vitals'
                  : 'Record Vitals'}
              </Text>
              {view === 'list' && vitalsList.length > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>
                    {vitalsList.length} reading
                    {vitalsList.length !== 1 ? 's' : ''}
                  </Text>
                </View>
              )}
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {view === 'list' ? (
            <>
              <ScrollView
                contentContainerStyle={styles.body}
                showsVerticalScrollIndicator={false}>
                {sortedVitals.length === 0 ? (
                  <View style={styles.emptyDashedBox}>
                    <MaterialCommunityIcons
                      name="heart-pulse"
                      size={24}
                      color="#CBD5E1"
                    />
                    <Text style={styles.emptyText}>
                      No vitals recorded yet.
                    </Text>
                  </View>
                ) : (
                  sortedVitals.map((v, idx) => (
                    <View key={v._id || String(idx)} style={styles.readingCard}>
                      <View style={styles.readingHeader}>
                        <View>
                          <Text style={styles.readingDate}>
                            {v.recorded_at
                              ? new Date(v.recorded_at).toLocaleString()
                              : 'Recorded Vitals'}
                          </Text>
                          {v.recorded_by_name ? (
                            <Text style={styles.readingBy}>
                              By {v.recorded_by_name}
                            </Text>
                          ) : null}
                        </View>
                        {v._id ? (
                          <TouchableOpacity
                            onPress={() => {
                              setEditingId(v._id || null);
                              setForm(toFormState(v));
                              setView('form');
                            }}>
                            <MaterialCommunityIcons
                              name="square-edit-outline"
                              size={18}
                              color="#007B8E"
                            />
                          </TouchableOpacity>
                        ) : null}
                      </View>

                      <View style={styles.metricsGrid}>
                        {v.bp_systolic || v.bp_diastolic ? (
                          <MetricBadge
                            label="BP"
                            value={`${v.bp_systolic || '-'}/${
                              v.bp_diastolic || '-'
                            }`}
                          />
                        ) : null}
                        {v.pulse ? (
                          <MetricBadge label="HR" value={`${v.pulse} bpm`} />
                        ) : null}
                        {v.temperature ? (
                          <MetricBadge
                            label="Temp"
                            value={`${v.temperature}`}
                          />
                        ) : null}
                        {v.spo2 ? (
                          <MetricBadge label="SpO2" value={`${v.spo2}%`} />
                        ) : null}
                        {v.weight ? (
                          <MetricBadge label="Wt" value={`${v.weight}`} />
                        ) : null}
                        {v.respiratory_rate ? (
                          <MetricBadge
                            label="RR"
                            value={`${v.respiratory_rate}`}
                          />
                        ) : null}
                        {v.blood_glucose ? (
                          <MetricBadge
                            label="Glucose"
                            value={`${v.blood_glucose}`}
                          />
                        ) : null}
                        {v.pain_score !== undefined && v.pain_score !== '' ? (
                          <MetricBadge
                            label="Pain"
                            value={`${v.pain_score}`}
                          />
                        ) : null}
                      </View>

                      {v.notes ? (
                        <Text style={styles.notesText}>{v.notes}</Text>
                      ) : null}
                    </View>
                  ))
                )}
              </ScrollView>

              <View style={styles.footerRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                  <Text style={styles.cancelBtnText}>Close</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.primaryFooterBtn}
                  onPress={() => {
                    setEditingId(null);
                    setForm({...EMPTY_VITALS});
                    setView('form');
                  }}>
                  <Text style={styles.primaryFooterBtnText}>
                    + Record Vitals
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <ScrollView
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}>
                {/* Row 1: BP (Sys/Dia) | Pulse (bpm) */}
                <View style={styles.row}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>BP (Sys/Dia)</Text>
                    <View style={styles.bpRow}>
                      <TextInput
                        style={[styles.input, styles.bpInput]}
                        value={form.bp_systolic}
                        onChangeText={t => setField('bp_systolic', t)}
                        keyboardType="decimal-pad"
                        placeholder="120"
                        placeholderTextColor="#94A3B8"
                      />
                      <Text style={styles.bpSlash}>/</Text>
                      <TextInput
                        style={[styles.input, styles.bpInput]}
                        value={form.bp_diastolic}
                        onChangeText={t => setField('bp_diastolic', t)}
                        keyboardType="decimal-pad"
                        placeholder="80"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                  </View>
                  <InputBox
                    label="Pulse (bpm)"
                    value={form.pulse}
                    onChangeText={t => setField('pulse', t)}
                    placeholder="72"
                  />
                </View>

                {/* Row 2: Temperature | SpO2 */}
                <View style={styles.row}>
                  <InputBox
                    label="Temperature (°F/°C)"
                    value={form.temperature}
                    onChangeText={t => setField('temperature', t)}
                    placeholder="98.6°F"
                  />
                  <InputBox
                    label="SpO2 (%)"
                    value={form.spo2}
                    onChangeText={t => setField('spo2', t)}
                    placeholder="98"
                  />
                </View>

                {/* Row 3: Resp. Rate | Weight */}
                <View style={styles.row}>
                  <InputBox
                    label="Resp. Rate (breaths/min)"
                    value={form.respiratory_rate}
                    onChangeText={t => setField('respiratory_rate', t)}
                    placeholder="16"
                  />
                  <InputBox
                    label="Weight"
                    value={form.weight}
                    onChangeText={t => setField('weight', t)}
                    placeholder="70 kg"
                  />
                </View>

                {/* Row 4: Blood Glucose | Pain Score */}
                <View style={styles.row}>
                  <InputBox
                    label="Blood Glucose"
                    value={form.blood_glucose}
                    onChangeText={t => setField('blood_glucose', t)}
                    placeholder="100 mg/dL"
                  />
                  <InputBox
                    label="Pain Score (0-10)"
                    value={form.pain_score}
                    onChangeText={t => setField('pain_score', t)}
                    placeholder="0"
                  />
                </View>

                <Text style={styles.label}>Vitals Notes</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={form.notes}
                  onChangeText={t => setField('notes', t)}
                  placeholder="Any additional observations..."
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
                  onPress={handleSubmit}
                  disabled={submitting}>
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryFooterBtnText}>
                      {editingId ? 'Update Vitals' : 'Save Vitals'}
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

function MetricBadge({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.metricPill}>
      <Text style={styles.metricLabel}>{label}: </Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function InputBox({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
}) {
  return (
    <View style={styles.colHalf}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
      />
    </View>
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
  title: {fontSize: 16, fontWeight: '700', color: '#0F172A'},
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
  readingCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 10,
    gap: 8,
  },
  readingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  readingDate: {fontSize: 12.5, fontWeight: '700', color: '#0F172A'},
  readingBy: {fontSize: 11, color: '#64748B', marginTop: 1},
  metricsGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  metricPill: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metricLabel: {fontSize: 11, fontWeight: '700', color: '#64748B'},
  metricValue: {fontSize: 11, fontWeight: '700', color: '#0F172A'},
  notesText: {fontSize: 12, color: '#334155', fontStyle: 'italic'},
  row: {flexDirection: 'row', gap: 10},
  colHalf: {flex: 1},
  bpRow: {flexDirection: 'row', alignItems: 'center', gap: 4},
  bpInput: {flex: 1, textAlign: 'center'},
  bpSlash: {fontSize: 15, color: '#64748B', fontWeight: '600'},
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 10,
    marginBottom: 4,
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
  textArea: {minHeight: 68, textAlignVertical: 'top'},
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
  primaryFooterBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 6,
    backgroundColor: '#007B8E',
  },
  primaryFooterBtnText: {fontSize: 13, fontWeight: '600', color: '#FFFFFF'},
  btnDisabled: {opacity: 0.65},
});
