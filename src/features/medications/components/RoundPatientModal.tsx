import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {
  MarkDoseStatus,
  MedicationSlot,
  RoundPatient,
} from '@/features/medications/api/medicationIntakeRepository';
import {
  SLOT_LABEL,
  formatDoseAmount,
  formatIntakeTime,
  sortDosesBySlot,
  summarizePatientRound,
} from '@/features/medications/utils/medicationHelpers';
import {RoundPatientAvatar} from '@/features/medications/components/RoundPatientCard';

interface RoundPatientModalProps {
  patient: RoundPatient | null;
  savingKey: string | null;
  saveError: string | null;
  onMark: (
    prescriptionId: string,
    medicationId: string,
    slot: MedicationSlot,
    status: MarkDoseStatus,
  ) => void;
  onClose: () => void;
}

const DOSE_ACTIONS: Array<{
  status: MarkDoseStatus;
  label: string;
  icon: string;
  activeColor: string;
}> = [
  {
    status: 'Taken',
    label: 'Given',
    icon: 'check-circle-outline',
    activeColor: '#16A34A',
  },
  {
    status: 'Missed',
    label: 'Missed',
    icon: 'close-circle-outline',
    activeColor: '#DC2626',
  },
  {
    status: 'Skipped',
    label: 'Skipped',
    icon: 'minus-circle-outline',
    activeColor: '#D97706',
  },
];

/**
 * Medication administration modal for a single patient on the Round screen,
 * matching Web `RoundPatientModal.tsx`.
 */
export default function RoundPatientModal({
  patient,
  savingKey,
  saveError,
  onMark,
  onClose,
}: RoundPatientModalProps) {
  const insets = useSafeAreaInsets();

  const baseMeta = patient
    ? [
        patient.uhid,
        patient.age ? `${patient.age} yrs` : null,
        patient.gender,
      ]
        .filter(Boolean)
        .join(' · ') || '—'
    : '—';

  const sum = patient ? summarizePatientRound(patient) : null;
  const done = sum ? sum.total - sum.pending : 0;
  const meta =
    sum && sum.total > 0
      ? `${baseMeta} · ${done} of ${sum.total} doses done`
      : baseMeta;

  return (
    <Modal
      visible={Boolean(patient)}
      transparent
      navigationBarTranslucent={false}
      animationType="slide"
      onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.modalBox,
            {
              marginTop: Math.max(insets.top + 12, 24),
              marginBottom: Math.max(insets.bottom + 12, 20),
            },
          ]}>
          {/* Header */}
          <View style={styles.modalHead}>
            {patient ? (
              <RoundPatientAvatar name={patient.name} image={patient.image} />
            ) : null}
            <View style={styles.headInfo}>
              <Text style={styles.patientName} numberOfLines={1}>
                {patient?.name || ''}
              </Text>
              <Text style={styles.patientMeta}>{meta}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}>
            {saveError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{saveError}</Text>
              </View>
            ) : null}

            {patient && (patient.prescriptions?.length || 0) === 0 ? (
              <Text style={styles.mutedNote}>No doses scheduled today.</Text>
            ) : (
              patient?.prescriptions.map(rx => (
                <View key={String(rx.prescription_id)} style={styles.rxBlock}>
                  <Text style={styles.rxLabel}>
                    RX {rx.prescription_number || '—'}
                    {rx.doctor_name ? ` · ${rx.doctor_name}` : ''}
                  </Text>

                  {(rx.medications || []).map(med => (
                    <View
                      key={String(med.medication_id)}
                      style={styles.medBlock}>
                      <View style={styles.medNameRow}>
                        <MaterialCommunityIcons
                          name="pill"
                          size={15}
                          color="#007B8E"
                        />
                        <Text style={styles.medNameText}>{med.drug_name}</Text>
                        {med.strength ? (
                          <View style={styles.chip}>
                            <Text style={styles.chipText}>{med.strength}</Text>
                          </View>
                        ) : null}
                        {med.route ? (
                          <View style={styles.chip}>
                            <Text style={styles.chipText}>{med.route}</Text>
                          </View>
                        ) : null}
                      </View>

                      {med.instructions ? (
                        <View style={styles.medInstrBox}>
                          <Text style={styles.medInstrText}>
                            {med.instructions}
                          </Text>
                        </View>
                      ) : null}

                      {med.untrackable ? (
                        <Text style={styles.mutedNote}>
                          Frequency "{med.frequency || '—'}" can't be split into
                          time slots, so this medicine can't be tracked here.
                        </Text>
                      ) : (
                        sortDosesBySlot(med.doses || []).map(dose => {
                          const key = `${med.medication_id}|${dose.slot}`;
                          const isSaving = savingKey === key;
                          const recordedMeta =
                            dose.status !== 'Pending' &&
                            (dose.taken_at || dose.recorded_by_name)
                              ? [
                                  dose.status === 'Taken' && dose.taken_at
                                    ? formatIntakeTime(dose.taken_at)
                                    : null,
                                  dose.recorded_by_name
                                    ? `by ${dose.recorded_by_name}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')
                              : null;

                          return (
                            <View key={dose.slot} style={styles.doseRow}>
                              <View style={styles.doseInfoRow}>
                                <Text style={styles.slotName}>
                                  {SLOT_LABEL[dose.slot]}
                                </Text>
                                <Text style={styles.slotDose}>
                                  × {formatDoseAmount(dose.amount)}
                                </Text>
                                {recordedMeta ? (
                                  <Text style={styles.doneBy}>
                                    {recordedMeta}
                                  </Text>
                                ) : null}
                              </View>

                              <View style={styles.btnGroup}>
                                {isSaving ? (
                                  <ActivityIndicator
                                    size="small"
                                    color="#007B8E"
                                    style={styles.savingSpinner}
                                  />
                                ) : null}
                                {DOSE_ACTIONS.map(action => {
                                  const isActive = dose.status === action.status;
                                  return (
                                    <TouchableOpacity
                                      key={action.status}
                                      disabled={isSaving}
                                      activeOpacity={0.75}
                                      style={[
                                        styles.statusBtn,
                                        isActive && {
                                          backgroundColor: action.activeColor,
                                          borderColor: action.activeColor,
                                        },
                                        isSaving && styles.btnDisabled,
                                      ]}
                                      onPress={() => {
                                        if (!isActive) {
                                          onMark(
                                            String(rx.prescription_id),
                                            String(med.medication_id),
                                            dose.slot,
                                            action.status,
                                          );
                                        }
                                      }}>
                                      <MaterialCommunityIcons
                                        name={action.icon}
                                        size={13}
                                        color={isActive ? '#FFFFFF' : '#64748B'}
                                      />
                                      <Text
                                        style={[
                                          styles.statusBtnText,
                                          isActive &&
                                            styles.statusBtnTextActive,
                                        ]}>
                                        {action.label}
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            </View>
                          );
                        })
                      )}
                    </View>
                  ))}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    maxHeight: '86%',
    overflow: 'hidden',
    elevation: 10,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  headInfo: {
    flex: 1,
    minWidth: 0,
  },
  patientName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
  },
  patientMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 16,
    gap: 14,
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#B91C1C',
  },
  mutedNote: {
    fontSize: 12.5,
    color: '#94A3B8',
  },
  rxBlock: {
    gap: 10,
  },
  rxLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#94A3B8',
  },
  medBlock: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  medNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  medNameText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  medInstrBox: {
    borderLeftWidth: 2,
    borderLeftColor: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  medInstrText: {
    fontSize: 12,
    color: '#475569',
  },
  doseRow: {
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F6',
    gap: 8,
  },
  doseInfoRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  slotDose: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  doneBy: {
    fontSize: 11.5,
    color: '#94A3B8',
  },
  btnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  savingSpinner: {
    marginRight: 2,
  },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  statusBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  statusBtnTextActive: {
    color: '#FFFFFF',
  },
});
