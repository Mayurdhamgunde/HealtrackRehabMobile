import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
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
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import TimePickerModal from '@/components/common/TimePickerModal';
import {
  getDepartmentMembers,
  getDepartments,
  type CareTeamMember,
  type Department,
  type DepartmentMember,
} from '@/features/patients/api/patientRepository';
import {createAftercareSessions} from '../api/sessionsRepository';
import {
  calculateDefaultAftercareDate,
  formatDateDDMMYYYY,
  formatLocalTime12h,
} from '../utils/sessionConstants';

interface AftercareSessionBookingModalProps {
  visible: boolean;
  onClose: () => void;
  patientId: string;
  careTeam?: CareTeamMember[];
  onSuccess: () => void;
}

type DropdownKind =
  | 'physicianDept'
  | 'physicianDoc'
  | 'counsellorDept'
  | 'counsellorDoc'
  | null;

/**
 * Schedule Aftercare Sessions modal (mirrors web AftercareSessionBooking.tsx):
 * cascading physician/counsellor department & clinician pickers pre-filled
 * from the patient's care team, editable reference date (default +28d -> Sunday),
 * start/end times, and POST /create/aftercareSessions/:patientId.
 */
export default function AftercareSessionBookingModal({
  visible,
  onClose,
  patientId,
  careTeam,
  onSuccess,
}: AftercareSessionBookingModalProps) {
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [physicianDeptId, setPhysicianDeptId] = useState('');
  const [physicianDoctors, setPhysicianDoctors] = useState<DepartmentMember[]>([]);
  const [loadingPhysicians, setLoadingPhysicians] = useState(false);
  const [selectedPhysician, setSelectedPhysician] = useState('');

  const [counsellorDeptId, setCounsellorDeptId] = useState('');
  const [counsellorDoctors, setCounsellorDoctors] = useState<DepartmentMember[]>([]);
  const [loadingCounsellors, setLoadingCounsellors] = useState(false);
  const [selectedCounsellor, setSelectedCounsellor] = useState('');

  const [sessionDate, setSessionDate] = useState(calculateDefaultAftercareDate);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:30');
  const [openDropdown, setOpenDropdown] = useState<DropdownKind>(null);
  const [activePicker, setActivePicker] = useState<
    'date' | 'startTime' | 'endTime' | null
  >(null);

  useEffect(() => {
    if (!visible) {
      setActivePicker(null);
      return;
    }
    setSessionDate(calculateDefaultAftercareDate());
    setOpenDropdown(null);
    setActivePicker(null);

    if (departments.length > 0) return;

    getDepartments()
      .then(fetched => {
        setDepartments(fetched);

        const assignedSpecialist = careTeam?.find(
          m => m.role === 'Specialist',
        );
        if (assignedSpecialist?.department_id) {
          setPhysicianDeptId(assignedSpecialist.department_id);
        } else {
          const defaultPhysDept =
            fetched.find(
              d => !d.is_admin_department && d.privileges?.can_give_prescription,
            ) || fetched.find(d => d.privileges?.can_give_prescription);
          if (defaultPhysDept) setPhysicianDeptId(defaultPhysDept._id);
        }

        const assignedCounselor = careTeam?.find(
          m => m.role === 'Head Counselor',
        );
        if (assignedCounselor?.department_id) {
          setCounsellorDeptId(assignedCounselor.department_id);
        } else {
          const defaultCounsDept =
            fetched.find(
              d => !d.is_admin_department && d.privileges?.can_create_sessions,
            ) || fetched.find(d => d.privileges?.can_create_sessions);
          if (defaultCounsDept) setCounsellorDeptId(defaultCounsDept._id);
        }
      })
      .catch(err => console.warn('Failed to load departments:', err));
  }, [visible, departments.length, careTeam]);

  useEffect(() => {
    setSelectedPhysician('');
    if (!physicianDeptId) {
      setPhysicianDoctors([]);
      return;
    }
    setLoadingPhysicians(true);
    getDepartmentMembers(physicianDeptId)
      .then(members => {
        setPhysicianDoctors(members);
        const assignedSpecialist = careTeam?.find(
          m =>
            m.role === 'Specialist' && m.department_id === physicianDeptId,
        );
        if (
          assignedSpecialist?.doctor_id &&
          members.some(m => m._id === assignedSpecialist.doctor_id)
        ) {
          setSelectedPhysician(assignedSpecialist.doctor_id);
        }
      })
      .catch(err => console.warn('Failed to load physician doctors:', err))
      .finally(() => setLoadingPhysicians(false));
  }, [physicianDeptId, careTeam]);

  useEffect(() => {
    setSelectedCounsellor('');
    if (!counsellorDeptId) {
      setCounsellorDoctors([]);
      return;
    }
    setLoadingCounsellors(true);
    getDepartmentMembers(counsellorDeptId)
      .then(members => {
        setCounsellorDoctors(members);
        const assignedCounselor = careTeam?.find(
          m =>
            m.role === 'Head Counselor' && m.department_id === counsellorDeptId,
        );
        if (
          assignedCounselor?.doctor_id &&
          members.some(m => m._id === assignedCounselor.doctor_id)
        ) {
          setSelectedCounsellor(assignedCounselor.doctor_id);
        }
      })
      .catch(err => console.warn('Failed to load counsellor doctors:', err))
      .finally(() => setLoadingCounsellors(false));
  }, [counsellorDeptId, careTeam]);

  const handleBookSession = async () => {
    if (!patientId) return;
    if (!selectedPhysician || !selectedCounsellor) {
      Alert.alert(
        'Missing Selection',
        'Both a Physician and a Counsellor are required for Aftercare.',
      );
      return;
    }
    const physician = physicianDoctors.find(d => d._id === selectedPhysician);
    const counsellor = counsellorDoctors.find(
      d => d._id === selectedCounsellor,
    );
    if (!physician || !counsellor) return;

    setSubmitting(true);
    try {
      await createAftercareSessions(patientId, {
        physician_id: physician._id,
        physician_name: `${physician.doctor_first_name} ${physician.doctor_last_name}`.trim(),
        counsellor_id: counsellor._id,
        counsellor_name: `${counsellor.doctor_first_name} ${counsellor.doctor_last_name}`.trim(),
        reference_date: sessionDate,
        aftercare_config: {
          session_start_time: startTime.trim() || '10:00',
          session_end_time: endTime.trim() || '10:30',
        },
      });
      Alert.alert('Success', 'Aftercare session scheduled successfully!');
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg =
        err?.response?.data?.errors?.join(', ') ||
        err?.response?.data?.msg ||
        'Failed to schedule the session.';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const renderSelectBox = (
    label: string,
    dropdownKey: Exclude<DropdownKind, null>,
    displayText: string,
    items: {id: string; name: string}[],
    selectedId: string,
    onSelect: (id: string) => void,
    disabled?: boolean,
  ) => {
    const isOpen = openDropdown === dropdownKey;
    return (
      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{label}</Text>
        <TouchableOpacity
          style={[styles.selectBtn, disabled && styles.selectDisabled]}
          disabled={disabled}
          activeOpacity={0.75}
          onPress={() => setOpenDropdown(isOpen ? null : dropdownKey)}>
          <Text
            style={[
              styles.selectBtnText,
              !selectedId && styles.placeholderText,
            ]}
            numberOfLines={1}>
            {displayText}
          </Text>
          <MaterialCommunityIcons
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={18}
            color="#64748B"
          />
        </TouchableOpacity>
        {isOpen ? (
          <ScrollView
            style={styles.dropdownList}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled">
            {items.length === 0 ? (
              <Text style={styles.emptyDropdownText}>No options available</Text>
            ) : (
              items.map(it => {
                const active = it.id === selectedId;
                return (
                  <TouchableOpacity
                    key={it.id}
                    style={[
                      styles.dropdownItem,
                      active && styles.dropdownItemActive,
                    ]}
                    onPress={() => {
                      onSelect(it.id);
                      setOpenDropdown(null);
                    }}>
                    <Text
                      style={[
                        styles.dropdownItemText,
                        active && styles.dropdownItemTextActive,
                      ]}>
                      {it.name}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        ) : null}
      </View>
    );
  };

  const physDeptName =
    departments.find(d => d._id === physicianDeptId)?.department_name ||
    '-- Select Department --';
  const physDocObj = physicianDoctors.find(d => d._id === selectedPhysician);
  const physDocName = loadingPhysicians
    ? 'Loading...'
    : physDocObj
      ? `${physDocObj.doctor_first_name} ${physDocObj.doctor_last_name}`
      : '-- Select Physician --';

  const counsDeptName =
    departments.find(d => d._id === counsellorDeptId)?.department_name ||
    '-- Select Department --';
  const counsDocObj = counsellorDoctors.find(d => d._id === selectedCounsellor);
  const counsDocName = loadingCounsellors
    ? 'Loading...'
    : counsDocObj
      ? `${counsDocObj.doctor_first_name} ${counsDocObj.doctor_last_name}`
      : '-- Select Counsellor --';

  return (
    <>
      <Modal
        visible={visible && activePicker === null}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={onClose}>
        <Pressable
          style={[
            styles.overlay,
            {
              paddingTop: Math.max(insets.top + 12, 24),
              paddingBottom: Math.max(insets.bottom + 12, 24),
            },
          ]}
          onPress={onClose}>
          <Pressable style={styles.card} onPress={() => {}}>
            <View style={styles.header}>
              <Text style={styles.title}>Schedule Aftercare Session</Text>
              <TouchableOpacity
                onPress={onClose}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              {renderSelectBox(
                'Physician Department *',
                'physicianDept',
                physDeptName,
                departments.map(d => ({id: d._id, name: d.department_name})),
                physicianDeptId,
                setPhysicianDeptId,
              )}

              {renderSelectBox(
                'Assign Physician *',
                'physicianDoc',
                physDocName,
                physicianDoctors.map(d => ({
                  id: d._id,
                  name: `${d.doctor_first_name} ${d.doctor_last_name}`,
                })),
                selectedPhysician,
                setSelectedPhysician,
                !physicianDeptId || loadingPhysicians,
              )}

              {renderSelectBox(
                'Counsellor Department *',
                'counsellorDept',
                counsDeptName,
                departments.map(d => ({id: d._id, name: d.department_name})),
                counsellorDeptId,
                setCounsellorDeptId,
              )}

              {renderSelectBox(
                'Assign Counsellor *',
                'counsellorDoc',
                counsDocName,
                counsellorDoctors.map(d => ({
                  id: d._id,
                  name: `${d.doctor_first_name} ${d.doctor_last_name}`,
                })),
                selectedCounsellor,
                setSelectedCounsellor,
                !counsellorDeptId || loadingCounsellors,
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  Session Reference Date (Editable)
                </Text>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  activeOpacity={0.75}
                  onPress={() => {
                    setOpenDropdown(null);
                    setActivePicker('date');
                  }}>
                  <Text style={styles.pickerBtnText}>
                    {formatDateDDMMYYYY(sessionDate)}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-blank-outline"
                    size={17}
                    color="#4B5563"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.row2}>
                <View style={[styles.fieldGroup, styles.flex1]}>
                  <Text style={styles.label}>Start Time</Text>
                  <TouchableOpacity
                    style={styles.pickerBtn}
                    activeOpacity={0.75}
                    onPress={() => {
                      setOpenDropdown(null);
                      setActivePicker('startTime');
                    }}>
                    <Text style={styles.pickerBtnText}>
                      {formatLocalTime12h(startTime)}
                    </Text>
                    <MaterialCommunityIcons
                      name="clock-outline"
                      size={17}
                      color="#4B5563"
                    />
                  </TouchableOpacity>
                </View>
                <View style={[styles.fieldGroup, styles.flex1]}>
                  <Text style={styles.label}>End Time</Text>
                  <TouchableOpacity
                    style={styles.pickerBtn}
                    activeOpacity={0.75}
                    onPress={() => {
                      setOpenDropdown(null);
                      setActivePicker('endTime');
                    }}>
                    <Text style={styles.pickerBtnText}>
                      {formatLocalTime12h(endTime)}
                    </Text>
                    <MaterialCommunityIcons
                      name="clock-outline"
                      size={17}
                      color="#4B5563"
                    />
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>

            <View style={styles.footer}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, submitting && styles.disabledBtn]}
                onPress={handleBookSession}
                disabled={submitting}>
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Book Session</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <CalendarPickerModal
        visible={visible && activePicker === 'date'}
        initialDate={sessionDate}
        title="Session Reference Date"
        theme="light"
        onClose={() => setActivePicker(null)}
        onSelectDate={d => {
          setSessionDate(d);
          setActivePicker(null);
        }}
      />

      <TimePickerModal
        visible={
          visible &&
          (activePicker === 'startTime' || activePicker === 'endTime')
        }
        initialTime={activePicker === 'startTime' ? startTime : endTime}
        title={
          activePicker === 'startTime' ? 'Select Start Time' : 'Select End Time'
        }
        onClose={() => setActivePicker(null)}
        onSelectTime={t => {
          if (activePicker === 'startTime') setStartTime(t);
          else if (activePicker === 'endTime') setEndTime(t);
          setActivePicker(null);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    maxHeight: '88%',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  body: {
    maxHeight: 470,
  },
  bodyContent: {
    padding: 18,
    gap: 12,
  },
  fieldGroup: {
    gap: 5,
  },
  flex1: {
    flex: 1,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  selectBtn: {
    height: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectDisabled: {
    backgroundColor: '#F1F5F9',
    opacity: 0.7,
  },
  selectBtnText: {
    fontSize: 13.5,
    color: '#0F172A',
    flex: 1,
  },
  placeholderText: {
    color: '#94A3B8',
  },
  dropdownList: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    maxHeight: 160,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  dropdownItemActive: {
    backgroundColor: '#E6F4F6',
  },
  dropdownItemText: {
    fontSize: 13,
    color: '#334155',
  },
  dropdownItemTextActive: {
    color: '#007B8E',
    fontWeight: '700',
  },
  emptyDropdownText: {
    padding: 12,
    fontSize: 12.5,
    color: '#64748B',
    fontStyle: 'italic',
  },
  pickerBtn: {
    height: 42,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerBtnText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: '#0F172A',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  saveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#007B8E',
    minWidth: 110,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.6,
  },
});
