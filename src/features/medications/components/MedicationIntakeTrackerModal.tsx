import React, {useCallback, useEffect, useMemo, useState} from 'react';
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
import {
  getPrescriptionAdherence,
  getPrescriptionDoseLogs,
  logMedicationDose,
  type AdherenceRow,
  type DoseStatus,
  type MarkDoseStatus,
  type MedicationIntakeLog,
  type MedicationSlot,
} from '@/features/medications/api/medicationIntakeRepository';
import {
  SLOTS,
  extractMedicationApiError,
  formatDoseAmount,
  formatIntakeTime,
  formatPrettyShortDate,
  getAdherenceLevel,
  idOf,
  localDateKey,
  parseFrequency,
  scheduleForDate,
  shiftDateKey,
  type TrackablePrescriptionLike,
} from '@/features/medications/utils/medicationHelpers';

interface MedicationIntakeTrackerModalProps {
  visible: boolean;
  prescription: TrackablePrescriptionLike | null;
  readOnly?: boolean;
  onClose: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const STATUS_BADGE_STYLE: Record<DoseStatus, {bg: string; text: string}> = {
  Pending: {bg: '#F1F5F9', text: '#64748B'},
  Taken: {bg: '#DCFCE7', text: '#15803D'},
  Missed: {bg: '#FEE2E2', text: '#B91C1C'},
  Skipped: {bg: '#FEF3C7', text: '#B45309'},
};

const LEVEL_COLORS = {
  good: {bg: '#DCFCE7', text: '#15803D'},
  mid: {bg: '#FEF3C7', text: '#B45309'},
  low: {bg: '#FEE2E2', text: '#B91C1C'},
};

const TRACKER_ACTIONS: Array<{
  status: MarkDoseStatus;
  label: string;
  icon: string;
  activeColor: string;
}> = [
  {
    status: 'Taken',
    label: 'Taken',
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

function buildMonthGrid(year: number, monthIndex: number): Array<string | null> {
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < firstDay; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    const m = String(monthIndex + 1).padStart(2, '0');
    const day = String(d).padStart(2, '0');
    cells.push(`${year}-${m}-${day}`);
  }
  return cells;
}

/**
 * Prescription daily Medication Intake modal matching Web `MedicationIntakeTracker.tsx`
 * inside `planDetails.tsx` (defaults to `readOnly` view, supports day-by-day navigation
 * and inline calendar date jump without nesting a second RN Modal).
 */
export default function MedicationIntakeTrackerModal({
  visible,
  prescription,
  readOnly = true,
  onClose,
}: MedicationIntakeTrackerModalProps) {
  const insets = useSafeAreaInsets();
  const prescriptionId = idOf(prescription?._id);
  const today = localDateKey();

  const [date, setDate] = useState<string>(today);
  const [calendarOpen, setCalendarOpen] = useState<boolean>(false);
  const [viewMonth, setViewMonth] = useState<{year: number; month: number}>(
    () => {
      const now = new Date();
      return {year: now.getFullYear(), month: now.getMonth()};
    },
  );
  const [logs, setLogs] = useState<Record<string, MedicationIntakeLog>>({});
  const [summary, setSummary] = useState<Record<string, AdherenceRow>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const t = localDateKey();
    setDate(t);
    setCalendarOpen(false);
    const [y, m] = t.split('-').map(Number);
    setViewMonth({year: y, month: m - 1});
  }, [visible, prescriptionId]);

  const fetchSummary = useCallback(async () => {
    if (!prescriptionId) return;
    try {
      const rows = await getPrescriptionAdherence(prescriptionId);
      const map: Record<string, AdherenceRow> = {};
      rows.forEach(r => {
        map[String(r.medication_id)] = r;
      });
      setSummary(map);
    } catch (err) {
      console.warn('Error fetching prescription adherence:', err);
    }
  }, [prescriptionId]);

  const fetchLogs = useCallback(async () => {
    if (!prescriptionId || !visible) return;
    setLoading(true);
    setError(null);
    try {
      const list = await getPrescriptionDoseLogs(prescriptionId, {
        from: date,
        to: date,
      });
      const map: Record<string, MedicationIntakeLog> = {};
      list.forEach(l => {
        map[`${l.medication_id}|${l.slot}`] = l;
      });
      setLogs(map);
    } catch (err: any) {
      setError(
        extractMedicationApiError(err, 'Could not load intake records.'),
      );
    } finally {
      setLoading(false);
    }
  }, [prescriptionId, date, visible]);

  useEffect(() => {
    if (visible && prescriptionId) {
      fetchLogs();
    }
  }, [visible, prescriptionId, fetchLogs]);

  useEffect(() => {
    if (visible && prescriptionId) {
      fetchSummary();
    }
  }, [visible, prescriptionId, fetchSummary]);

  const markDose = async (
    medId: string,
    slot: MedicationSlot,
    status: MarkDoseStatus,
  ) => {
    const key = `${medId}|${slot}`;
    if (!prescriptionId || logs[key]?.status === status) return;
    setSavingKey(key);
    setError(null);
    try {
      const saved = await logMedicationDose({
        prescription_id: prescriptionId,
        medication_id: medId,
        scheduled_date: date,
        slot,
        status,
      });
      setLogs(prev => ({
        ...prev,
        [key]: {
          medication_id: medId,
          slot,
          status: saved?.status || status,
          taken_at: saved?.taken_at ?? null,
        },
      }));
      fetchSummary();
    } catch (err: any) {
      setError(extractMedicationApiError(err, 'Could not save this dose.'));
    } finally {
      setSavingKey(null);
    }
  };

  const meds = useMemo(
    () => prescription?.medications || [],
    [prescription?.medications],
  );
  const calendarCells = useMemo(
    () => buildMonthGrid(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const shiftMonth = (delta: number) => {
    setViewMonth(prev => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return {year: next.getFullYear(), month: next.getMonth()};
    });
  };

  return (
    <Modal
      visible={visible}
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
            <View style={styles.modalTitleRow}>
              <MaterialCommunityIcons name="pill" size={19} color="#007B8E" />
              <Text style={styles.modalTitle}>Medication Intake</Text>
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
            {/* Date bar */}
            <View style={styles.dateBar}>
              <TouchableOpacity
                style={styles.navBtn}
                onPress={() => setDate(d => shiftDateKey(d, -1))}>
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={18}
                  color="#64748B"
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.dateCenterBtn}
                activeOpacity={0.75}
                onPress={() => setCalendarOpen(o => !o)}>
                <Text style={styles.dateLabel}>
                  {formatPrettyShortDate(date)}
                </Text>
                {date === today ? (
                  <View style={styles.todayChip}>
                    <Text style={styles.todayChipText}>TODAY</Text>
                  </View>
                ) : null}
                <MaterialCommunityIcons
                  name="calendar-month-outline"
                  size={16}
                  color="#007B8E"
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.navBtn, date >= today && styles.navBtnDisabled]}
                disabled={date >= today}
                onPress={() => setDate(d => shiftDateKey(d, 1))}>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={18}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>

            {/* Inline date selector (never spawns a nested Modal) */}
            {calendarOpen ? (
              <View style={styles.calendarBox}>
                <View style={styles.calHeader}>
                  <TouchableOpacity
                    style={styles.calMonthBtn}
                    onPress={() => shiftMonth(-1)}>
                    <MaterialCommunityIcons
                      name="chevron-left"
                      size={18}
                      color="#1E293B"
                    />
                  </TouchableOpacity>
                  <Text style={styles.calMonthTitle}>
                    {MONTHS[viewMonth.month]} {viewMonth.year}
                  </Text>
                  <TouchableOpacity
                    style={styles.calMonthBtn}
                    onPress={() => shiftMonth(1)}>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color="#1E293B"
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.calWeekRow}>
                  {WEEKDAYS.map(w => (
                    <Text key={w} style={styles.calWeekday}>
                      {w}
                    </Text>
                  ))}
                </View>

                <View style={styles.calGrid}>
                  {calendarCells.map((cellDate, idx) => {
                    if (!cellDate) {
                      return <View key={`e-${idx}`} style={styles.calCell} />;
                    }
                    const disabled = cellDate > today;
                    const selected = cellDate === date;
                    const dayNum = Number(cellDate.slice(8, 10));
                    return (
                      <TouchableOpacity
                        key={cellDate}
                        disabled={disabled}
                        style={[
                          styles.calCell,
                          selected && styles.calCellSelected,
                          disabled && styles.calCellDisabled,
                        ]}
                        onPress={() => {
                          setDate(cellDate);
                          setCalendarOpen(false);
                        }}>
                        <Text
                          style={[
                            styles.calCellText,
                            selected && styles.calCellTextSelected,
                            disabled && styles.calCellTextDisabled,
                          ]}>
                          {dayNum}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {date !== today ? (
                  <TouchableOpacity
                    style={styles.jumpTodayBtn}
                    onPress={() => {
                      const t = localDateKey();
                      const [y, m] = t.split('-').map(Number);
                      setDate(t);
                      setViewMonth({year: y, month: m - 1});
                      setCalendarOpen(false);
                    }}>
                    <Text style={styles.jumpTodayText}>Jump to Today</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : null}

            {error ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {loading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color="#007B8E" />
                <Text style={styles.loadingText}>Loading…</Text>
              </View>
            ) : meds.length === 0 ? (
              <Text style={styles.emptyNote}>
                No medications in this prescription.
              </Text>
            ) : (
              <View style={styles.medList}>
                {meds.map((med, mIdx) => {
                  const medId = idOf(med._id);
                  const schedule = scheduleForDate(
                    med,
                    date,
                    prescription?.prescription_date || prescription?.date,
                  );
                  const perSlot = schedule
                    ? parseFrequency(schedule.frequency)
                    : null;
                  const stats = medId ? summary[medId] : undefined;
                  const statColors =
                    stats && stats.adherence_pct !== null
                      ? LEVEL_COLORS[getAdherenceLevel(stats.adherence_pct)]
                      : null;

                  return (
                    <View key={medId || String(mIdx)} style={styles.medCard}>
                      <View style={styles.medHead}>
                        <View style={styles.medTitleCol}>
                          <View style={styles.medNameRow}>
                            <MaterialCommunityIcons
                              name="pill"
                              size={15}
                              color="#007B8E"
                            />
                            <Text style={styles.medName}>{med.drug_name}</Text>
                            {med.strength ? (
                              <View style={styles.medStrengthChip}>
                                <Text style={styles.medStrengthText}>
                                  {med.strength}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                          {med.instructions ? (
                            <Text style={styles.medInstr}>
                              {med.instructions}
                            </Text>
                          ) : null}
                        </View>

                        {stats &&
                        stats.adherence_pct !== null &&
                        statColors ? (
                          <View
                            style={[
                              styles.adherenceChip,
                              {backgroundColor: statColors.bg},
                            ]}>
                            <Text
                              style={[
                                styles.adherenceChipText,
                                {color: statColors.text},
                              ]}>
                              {stats.adherence_pct}% adherence
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {!schedule ? (
                        <Text style={styles.mutedNote}>
                          Not scheduled on this date.
                        </Text>
                      ) : !perSlot ? (
                        <Text style={styles.mutedNote}>
                          Frequency "{schedule.frequency}" can't be split into
                          time slots, so doses can't be tracked for this
                          medicine.
                        </Text>
                      ) : (
                        SLOTS.filter(s => perSlot[s.key] > 0).map(s => {
                          const key = `${medId}|${s.key}`;
                          const log = logs[key];
                          const isSaving = savingKey === key;
                          const badgeStatus: DoseStatus =
                            log?.status || 'Pending';
                          const badgePalette = STATUS_BADGE_STYLE[badgeStatus];

                          return (
                            <View key={s.key} style={styles.slotRow}>
                              <View style={styles.slotInfo}>
                                <Text style={styles.slotName}>{s.label}</Text>
                                <Text style={styles.slotDose}>
                                  × {formatDoseAmount(perSlot[s.key])}
                                </Text>
                                {log?.status === 'Taken' && log.taken_at ? (
                                  <Text style={styles.slotTime}>
                                    at {formatIntakeTime(log.taken_at)}
                                  </Text>
                                ) : null}
                              </View>

                              {readOnly ? (
                                <View
                                  style={[
                                    styles.statusBadge,
                                    {backgroundColor: badgePalette.bg},
                                  ]}>
                                  <Text
                                    style={[
                                      styles.statusBadgeText,
                                      {color: badgePalette.text},
                                    ]}>
                                    {badgeStatus === 'Taken'
                                      ? 'Given'
                                      : badgeStatus}
                                  </Text>
                                </View>
                              ) : (
                                <View style={styles.statusGroup}>
                                  {isSaving ? (
                                    <ActivityIndicator
                                      size="small"
                                      color="#007B8E"
                                    />
                                  ) : null}
                                  {TRACKER_ACTIONS.map(action => {
                                    const isActive =
                                      log?.status === action.status;
                                    return (
                                      <TouchableOpacity
                                        key={action.status}
                                        disabled={isSaving}
                                        style={[
                                          styles.statusBtn,
                                          isActive && {
                                            backgroundColor: action.activeColor,
                                            borderColor: action.activeColor,
                                          },
                                          isSaving && styles.btnDisabled,
                                        ]}
                                        onPress={() =>
                                          markDose(
                                            medId,
                                            s.key,
                                            action.status,
                                          )
                                        }>
                                        <MaterialCommunityIcons
                                          name={action.icon}
                                          size={13}
                                          color={
                                            isActive ? '#FFFFFF' : '#64748B'
                                          }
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
                              )}
                            </View>
                          );
                        })
                      )}
                    </View>
                  );
                })}
              </View>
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  closeBtn: {
    padding: 4,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 16,
    gap: 12,
  },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnDisabled: {
    opacity: 0.4,
  },
  dateCenterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 7,
  },
  dateLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  todayChip: {
    backgroundColor: '#E0F2F5',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  todayChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#007B8E',
  },
  calendarBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calMonthBtn: {
    padding: 4,
  },
  calMonthTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  calWeekRow: {
    flexDirection: 'row',
  },
  calWeekday: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCell: {
    width: '14.285%',
    aspectRatio: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  calCellSelected: {
    backgroundColor: '#007B8E',
  },
  calCellDisabled: {
    opacity: 0.35,
  },
  calCellText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  calCellTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  calCellTextDisabled: {
    color: '#94A3B8',
  },
  jumpTodayBtn: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#E0F2F5',
  },
  jumpTodayText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
  },
  errorBanner: {
    backgroundColor: '#FEE2E2',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: {
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '600',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 24,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
  },
  emptyNote: {
    textAlign: 'center',
    paddingVertical: 24,
    fontSize: 13,
    color: '#94A3B8',
  },
  medList: {
    gap: 10,
  },
  medCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#FFFFFF',
    gap: 9,
  },
  medHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  medTitleCol: {
    flex: 1,
  },
  medNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  medName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  medStrengthChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  medStrengthText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  medInstr: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  adherenceChip: {
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  adherenceChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  mutedNote: {
    fontSize: 12,
    color: '#94A3B8',
  },
  slotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  slotInfo: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  slotDose: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  slotTime: {
    fontSize: 11.5,
    color: '#94A3B8',
  },
  statusBadge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  statusBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  statusBtnTextActive: {
    color: '#FFFFFF',
  },
});
