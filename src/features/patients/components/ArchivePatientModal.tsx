/**
 * ArchivePatientModal
 *
 * Matches web components/Archive.tsx: shows Follow-up Date (+28 days rounded forward
 * to the next Sunday, DD-MM-YYYY display) first and optional Discharge Reason second,
 * with pinned Cancel / Discharge footer buttons that never clip inside ScrollView.
 */
import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {archivePatient} from '@/features/patients/api/patientRepository';

interface ArchivePatientModalProps {
  visible: boolean;
  patientId: string;
  patientName: string;
  onClose: () => void;
  onArchived: () => void;
}

function getDefaultFollowUpSunday(): string {
  const date = new Date();
  date.setDate(date.getDate() + 28);
  while (date.getDay() !== 0) {
    date.setDate(date.getDate() + 1);
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateDdMmYyyy(dateStr: string): string {
  if (!dateStr) return 'Not Scheduled';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

export default function ArchivePatientModal({
  visible,
  patientId,
  patientName,
  onClose,
  onArchived,
}: ArchivePatientModalProps) {
  const [reason, setReason] = useState('');
  const [followUpDate, setFollowUpDate] = useState(getDefaultFollowUpSunday);
  const [submitting, setSubmitting] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    if (visible) {
      setReason('');
      setFollowUpDate(getDefaultFollowUpSunday());
      setCalendarOpen(false);
    }
  }, [visible]);

  const handleClose = () => {
    if (submitting) return;
    setReason('');
    onClose();
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const ok = await archivePatient(patientId, {
        archived_reason: reason.trim() || undefined,
        follow_Up_Date: followUpDate || undefined,
      });
      if (ok) {
        setReason('');
        onClose();
        onArchived();
      } else {
        Alert.alert('Error', 'Failed to discharge patient');
      }
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.message ||
          err?.message ||
          'Failed to discharge patient',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        visible={visible && !calendarOpen}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={handleClose}>
        <Pressable style={styles.overlay} onPress={handleClose}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.kbdWrap}>
            <Pressable style={styles.card} onPress={() => {}}>
              {/* Pinned Header */}
              <View style={styles.headerRow}>
                <MaterialCommunityIcons
                  name="archive"
                  size={25}
                  color="#FF6B6B"
                />
                <Text style={styles.title}>Discharge Patient</Text>
              </View>

              {/* Scrollable Form Body */}
              <ScrollView
                style={styles.bodyScroll}
                contentContainerStyle={styles.bodyContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled">
                <Text style={styles.bodyDesc}>
                  Are you sure you want to Discharge{' '}
                  <Text style={styles.boldName}>{patientName}</Text>?
                </Text>

                {/* Follow-up Date (First — matches Web Archive.tsx) */}
                <View style={styles.dateLabelRow}>
                  <Text style={styles.fieldLabel}>FOLLOW-UP DATE</Text>
                  {followUpDate ? (
                    <TouchableOpacity
                      onPress={() => setFollowUpDate('')}
                      disabled={submitting}
                      hitSlop={{top: 6, bottom: 6, left: 8, right: 8}}>
                      <Text style={styles.clearText}>Clear</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <TouchableOpacity
                  style={styles.datePickerBtn}
                  activeOpacity={0.75}
                  disabled={submitting}
                  onPress={() => setCalendarOpen(true)}>
                  <Text
                    style={[
                      styles.datePickerText,
                      !followUpDate && styles.datePlaceholderText,
                    ]}>
                    {followUpDate
                      ? formatDateDdMmYyyy(followUpDate)
                      : 'Select follow-up date (optional)'}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-outline"
                    size={18}
                    color="#334155"
                  />
                </TouchableOpacity>

                {/* Reason (Optional) (Second — matches Web Archive.tsx) */}
                <Text style={[styles.fieldLabel, styles.reasonLabelSpacing]}>
                  REASON <Text style={styles.optionalText}>(Optional)</Text>
                </Text>
                <TextInput
                  style={styles.textArea}
                  value={reason}
                  onChangeText={setReason}
                  placeholder="e.g., Treatment completed, Moved to another clinic..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  editable={!submitting}
                />
              </ScrollView>

              {/* Pinned Footer Actions — outside ScrollView so never clipped */}
              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={[styles.cancelBtn, submitting && styles.btnDisabled]}
                  disabled={submitting}
                  onPress={handleClose}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmBtn, submitting && styles.btnDisabled]}
                  disabled={submitting}
                  onPress={handleConfirm}>
                  {submitting ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.confirmBtnText}>Discharging...</Text>
                    </View>
                  ) : (
                    <Text style={styles.confirmBtnText}>Discharge</Text>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      <CalendarPickerModal
        visible={calendarOpen}
        theme="light"
        title="Select Follow-up Date"
        initialDate={followUpDate || getDefaultFollowUpSunday()}
        onSelectDate={dateStr => {
          setFollowUpDate(dateStr);
          setCalendarOpen(false);
        }}
        onClose={() => setCalendarOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  kbdWrap: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '88%',
  },
  card: {
    width: '100%',
    maxHeight: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    color: '#1E293B',
  },
  bodyScroll: {
    flexShrink: 1,
  },
  bodyContent: {
    paddingBottom: 4,
  },
  bodyDesc: {
    fontSize: 14,
    color: '#64748B',
    lineHeight: 20,
    marginBottom: 16,
  },
  boldName: {
    fontWeight: '700',
    color: '#1E293B',
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  reasonLabelSpacing: {
    marginTop: 16,
  },
  optionalText: {
    fontSize: 12,
    fontWeight: '400',
    fontStyle: 'italic',
    color: '#94A3B8',
    letterSpacing: 0,
  },
  dateLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#007B8E',
    marginBottom: 7,
  },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(17, 159, 179, 0.35)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: 'rgba(17, 159, 179, 0.05)',
  },
  datePickerText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '500',
    color: '#1E293B',
  },
  datePlaceholderText: {
    color: '#94A3B8',
  },
  textArea: {
    borderWidth: 1,
    borderColor: 'rgba(17, 159, 179, 0.35)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1E293B',
    backgroundColor: 'rgba(17, 159, 179, 0.05)',
    minHeight: 82,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(17, 159, 179, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333333',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#FF6B6B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
