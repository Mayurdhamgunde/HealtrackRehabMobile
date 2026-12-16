import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {getClinicLocations} from '@/features/appointments/api/sessionsRepository';
import type {
  DoctorAssignedLocation,
  DoctorWorkingHours,
} from '../api/doctorsRepository';
import {createDefaultWorkingHours, DAYS_OF_WEEK} from '../utils/doctorHelpers';

interface OrgLocationOption {
  locationId: string;
  name: string;
}

interface Props {
  visible: boolean;
  location: DoctorAssignedLocation | null;
  isEdit: boolean;
  assignedLocations: DoctorAssignedLocation[];
  onClose: () => void;
  onSave: (location: DoctorAssignedLocation) => void;
}

const TIME_FORMAT_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export default function EditDoctorLocationModal({
  visible,
  location,
  isEdit,
  assignedLocations,
  onClose,
  onSave,
}: Props) {
  const insets = useSafeAreaInsets();
  const [locations, setLocations] = useState<OrgLocationOption[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);

  const [current, setCurrent] = useState<DoctorAssignedLocation>(() => ({
    location_id: '',
    location_name: '',
    working_hours: createDefaultWorkingHours(),
    has_fixed_schedule: true,
    schedule_notes: '',
    assigned_at: new Date().toISOString(),
    is_active: true,
  }));

  useEffect(() => {
    if (!visible) {
      return;
    }

    if (location) {
      setCurrent({
        ...location,
        working_hours: location.working_hours || createDefaultWorkingHours(),
      });
    } else {
      setCurrent({
        location_id: '',
        location_name: '',
        working_hours: createDefaultWorkingHours(),
        has_fixed_schedule: true,
        schedule_notes: '',
        assigned_at: new Date().toISOString(),
        is_active: true,
      });
    }

    setLoadingLocations(true);
    getClinicLocations()
      .then(raw => {
        const mapped: OrgLocationOption[] = raw
          .filter(
            (item: any) => item && (item.locationId || item._id) && item.name,
          )
          .map((item: any) => ({
            locationId: String(item.locationId || item._id),
            name: String(item.name),
          }));
        setLocations(mapped);
      })
      .finally(() => setLoadingLocations(false));
  }, [location, visible]);

  const availableLocations = useMemo(() => {
    const usedIds = new Set(assignedLocations.map(l => l.location_id));
    if (isEdit && location?.location_id) {
      usedIds.delete(location.location_id);
    }
    return locations.filter(l => !usedIds.has(l.locationId));
  }, [assignedLocations, isEdit, location?.location_id, locations]);

  const handleToggleDay = (day: keyof DoctorWorkingHours) => {
    setCurrent(prev => {
      const prevDay = prev.working_hours[day];
      const nextEnabled = !prevDay.enabled;
      const nextSlots =
        nextEnabled && prevDay.slots.length === 0
          ? [{start: '09:00', end: '17:00'}]
          : prevDay.slots;
      return {
        ...prev,
        working_hours: {
          ...prev.working_hours,
          [day]: {
            enabled: nextEnabled,
            slots: nextSlots,
          },
        },
      };
    });
  };

  const handleAddSlot = (day: keyof DoctorWorkingHours) => {
    setCurrent(prev => ({
      ...prev,
      working_hours: {
        ...prev.working_hours,
        [day]: {
          ...prev.working_hours[day],
          slots: [
            ...prev.working_hours[day].slots,
            {start: '09:00', end: '17:00'},
          ],
        },
      },
    }));
  };

  const handleRemoveSlot = (day: keyof DoctorWorkingHours, idx: number) => {
    setCurrent(prev => ({
      ...prev,
      working_hours: {
        ...prev.working_hours,
        [day]: {
          ...prev.working_hours[day],
          slots: prev.working_hours[day].slots.filter((_, i) => i !== idx),
        },
      },
    }));
  };

  const handleSlotChange = (
    day: keyof DoctorWorkingHours,
    idx: number,
    field: 'start' | 'end',
    val: string,
  ) => {
    setCurrent(prev => {
      const updatedSlots = [...prev.working_hours[day].slots];
      updatedSlots[idx] = {...updatedSlots[idx], [field]: val};
      return {
        ...prev,
        working_hours: {
          ...prev.working_hours,
          [day]: {
            ...prev.working_hours[day],
            slots: updatedSlots,
          },
        },
      };
    });
  };

  const handleSave = () => {
    if (!current.location_id || !current.location_name.trim()) {
      Alert.alert('Location Required', 'Please select a location.');
      return;
    }

    for (const day of DAYS_OF_WEEK) {
      const daySchedule = current.working_hours[day];
      if (daySchedule?.enabled) {
        if (!daySchedule.slots || daySchedule.slots.length === 0) {
          Alert.alert(
            'Schedule Incomplete',
            `Day "${day}" is enabled but has no time slots.`,
          );
          return;
        }
        for (const slot of daySchedule.slots) {
          if (
            !TIME_FORMAT_RE.test(slot.start.trim()) ||
            !TIME_FORMAT_RE.test(slot.end.trim())
          ) {
            Alert.alert(
              'Invalid Time Format',
              `Use HH:MM 24-hour format for ${day} slots (e.g. 09:00 - 17:00).`,
            );
            return;
          }
        }
      }
    }

    onSave(current);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      navigationBarTranslucent={false}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.root, {paddingTop: Math.max(insets.top, 12)}]}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>
              {isEdit ? 'Edit Location' : 'Add Location'}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
              <Icon name="close" size={22} color="#475569" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled">
            {/* Location Selection */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>LOCATION *</Text>
              {loadingLocations ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color="#007B8E" />
                  <Text style={styles.loadingText}>Loading locations...</Text>
                </View>
              ) : availableLocations.length === 0 ? (
                <Text style={styles.emptyText}>
                  No additional facility locations available.
                </Text>
              ) : (
                <View style={styles.locationGrid}>
                  {availableLocations.map(item => {
                    const isSelected = current.location_id === item.locationId;
                    return (
                      <TouchableOpacity
                        key={item.locationId}
                        disabled={isEdit}
                        style={[
                          styles.locationChip,
                          isSelected ? styles.locationChipSelected : undefined,
                          isEdit ? styles.locationChipLocked : undefined,
                        ]}
                        onPress={() =>
                          setCurrent(prev => ({
                            ...prev,
                            location_id: item.locationId,
                            location_name: item.name,
                          }))
                        }>
                        <Icon
                          name="map-marker-outline"
                          size={16}
                          color={isSelected ? '#007B8E' : '#64748B'}
                        />
                        <Text
                          style={[
                            styles.locationChipText,
                            isSelected
                              ? styles.locationChipTextSelected
                              : undefined,
                          ]}>
                          {item.name}
                        </Text>
                        {isSelected ? (
                          <Icon name="check-circle" size={16} color="#007B8E" />
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Active Status</Text>
                <Switch
                  value={current.is_active}
                  onValueChange={val =>
                    setCurrent(prev => ({...prev, is_active: val}))
                  }
                  trackColor={{false: '#CBD5E1', true: '#99F6E4'}}
                  thumbColor={current.is_active ? '#007B8E' : '#F8FAFC'}
                />
              </View>
            </View>

            {/* Schedule Notes */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>SCHEDULE NOTES</Text>
              <TextInput
                style={styles.notesInput}
                placeholder="Add any schedule notes"
                placeholderTextColor="#94A3B8"
                value={current.schedule_notes}
                onChangeText={val =>
                  setCurrent(prev => ({...prev, schedule_notes: val}))
                }
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            {/* Weekly Working Hours */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>WORKING HOURS</Text>
              <Text style={styles.subHelperText}>
                Configure weekly schedule for this location
              </Text>
              {DAYS_OF_WEEK.map(day => {
                const schedule = current.working_hours[day];
                return (
                  <View key={day} style={styles.dayBox}>
                    <View style={styles.dayHeader}>
                      <TouchableOpacity
                        style={styles.dayCheckRow}
                        onPress={() => handleToggleDay(day)}>
                        <Icon
                          name={
                            schedule?.enabled
                              ? 'checkbox-marked'
                              : 'checkbox-blank-outline'
                          }
                          size={20}
                          color={schedule?.enabled ? '#007B8E' : '#94A3B8'}
                        />
                        <Text style={styles.dayLabel}>
                          {day.charAt(0).toUpperCase() + day.slice(1)}
                        </Text>
                      </TouchableOpacity>
                      {schedule?.enabled ? (
                        <TouchableOpacity
                          style={styles.addSlotBtn}
                          onPress={() => handleAddSlot(day)}>
                          <Icon name="plus" size={14} color="#007B8E" />
                          <Text style={styles.addSlotText}>Add Time Slot</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>

                    {schedule?.enabled
                      ? schedule.slots.map((slot, idx) => (
                          <View key={`${day}-${idx}`} style={styles.slotRow}>
                            <TextInput
                              style={styles.timeInput}
                              value={slot.start}
                              onChangeText={val =>
                                handleSlotChange(day, idx, 'start', val)
                              }
                              placeholder="09:00"
                              placeholderTextColor="#94A3B8"
                              maxLength={5}
                            />
                            <Text style={styles.slotSep}>to</Text>
                            <TextInput
                              style={styles.timeInput}
                              value={slot.end}
                              onChangeText={val =>
                                handleSlotChange(day, idx, 'end', val)
                              }
                              placeholder="17:00"
                              placeholderTextColor="#94A3B8"
                              maxLength={5}
                            />
                            <TouchableOpacity
                              onPress={() => handleRemoveSlot(day, idx)}
                              style={styles.removeSlotBtn}>
                              <Icon
                                name="trash-can-outline"
                                size={17}
                                color="#DC2626"
                              />
                            </TouchableOpacity>
                          </View>
                        ))
                      : null}
                  </View>
                );
              })}
            </View>
          </ScrollView>

          <View
            style={[
              styles.footer,
              {paddingBottom: Math.max(insets.bottom + 12, 16)},
            ]}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
              <Text style={styles.saveBtnText}>
                {isEdit ? 'Update' : 'Add Location'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  root: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  subHelperText: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 8,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
  },
  locationGrid: {
    gap: 8,
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  locationChipSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#F0FDFA',
  },
  locationChipLocked: {
    opacity: 0.85,
  },
  locationChipText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  locationChipTextSelected: {
    color: '#007B8E',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  dayBox: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingVertical: 10,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  addSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E6F4F6',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  addSlotText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingLeft: 28,
  },
  timeInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13.5,
    color: '#0F172A',
    textAlign: 'center',
  },
  slotSep: {
    fontSize: 12.5,
    color: '#64748B',
  },
  removeSlotBtn: {
    padding: 6,
  },
  notesInput: {
    minHeight: 74,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
  saveBtn: {
    flex: 1,
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
