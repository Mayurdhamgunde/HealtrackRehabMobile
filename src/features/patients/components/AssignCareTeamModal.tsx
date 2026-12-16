/**
 * AssignCareTeamModal
 *
 * Mobile modal for assigning / editing a patient's care team,
 * matching the web Assign Care Team modal and backend APIs:
 * - GET /departments
 * - GET /department/:departmentId
 * - PUT /assigning/patient/:patientId
 */
import React, {useEffect, useState} from 'react';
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
import {
  assignCareTeam,
  getDepartmentMembers,
  getDepartments,
  type CareTeamMember,
  type Department,
  type DepartmentMember,
  type Patient,
} from '@/features/patients/api/patientRepository';

type CareTeamRole = 'Specialist' | 'Head Counselor';
type PickerMode = 'role' | 'department' | 'doctor' | null;

interface AssignCareTeamModalProps {
  visible: boolean;
  patientId: string;
  initialCareTeam: CareTeamMember[];
  onClose: () => void;
  onSaved: (updatedPatient: Patient | null) => void;
}

const ROLE_OPTIONS: {id: CareTeamRole; title: CareTeamRole; subtitle: string}[] = [
  {
    id: 'Specialist',
    title: 'Specialist',
    subtitle: 'Supporting specialist or therapist',
  },
  {
    id: 'Head Counselor',
    title: 'Head Counselor',
    subtitle: 'Primary counselor (replaces any existing Head Counselor)',
  },
];

/** Modal for managing a patient's care team members (Role, Department, Doctor, Draft Team). */
export default function AssignCareTeamModal({
  visible,
  patientId,
  initialCareTeam,
  onClose,
  onSaved,
}: AssignCareTeamModalProps) {
  const [draftCareTeam, setDraftCareTeam] = useState<CareTeamMember[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<DepartmentMember[]>([]);

  const [loadingDepts, setLoadingDepts] = useState(false);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [saving, setSaving] = useState(false);

  const [selectedRole, setSelectedRole] = useState<CareTeamRole>('Specialist');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);

  // Sync draft team & load departments whenever modal opens
  useEffect(() => {
    if (!visible) return;
    setDraftCareTeam(initialCareTeam ? [...initialCareTeam] : []);
    setSelectedRole('Specialist');
    setSelectedDeptId('');
    setSelectedDoctorId('');
    setDoctors([]);
    setPickerMode(null);

    let active = true;
    setLoadingDepts(true);
    getDepartments()
      .then(list => {
        if (active) setDepartments(list);
      })
      .catch(err => {
        console.error('Failed to load departments:', err);
        if (active) Alert.alert('Error', 'Failed to load departments.');
      })
      .finally(() => {
        if (active) setLoadingDepts(false);
      });

    return () => {
      active = false;
    };
  }, [visible, initialCareTeam]);

  // Load doctors for selected department
  useEffect(() => {
    setSelectedDoctorId('');
    if (!selectedDeptId) {
      setDoctors([]);
      return;
    }

    let active = true;
    setLoadingDoctors(true);
    getDepartmentMembers(selectedDeptId)
      .then(members => {
        if (active) setDoctors(members);
      })
      .catch(err => {
        console.error('Failed to load doctors for department:', err);
        if (active) setDoctors([]);
      })
      .finally(() => {
        if (active) setLoadingDoctors(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDeptId]);

  const selectedDept = departments.find(d => d._id === selectedDeptId);
  const selectedDoctor = doctors.find(d => d._id === selectedDoctorId);

  /** Add selected professional to the draft team using web assignment rules. */
  const handleAddMember = () => {
    if (!selectedDept || !selectedDoctor) return;

    const fullName = `${selectedDoctor.doctor_first_name ?? ''} ${selectedDoctor.doctor_last_name ?? ''}`.trim();
    if (draftCareTeam.some(m => m.doctor_id === selectedDoctor._id)) {
      Alert.alert('Already Added', `${fullName} is already in the draft team.`);
      return;
    }

    const newMember: CareTeamMember = {
      department_id: selectedDept._id,
      department_name: selectedDept.department_name,
      doctor_id: selectedDoctor._id,
      doctor_name: fullName,
      role: selectedRole,
    };

    setDraftCareTeam(prev => {
      // Only one Head Counselor allowed per team (mirrors web)
      if (selectedRole === 'Head Counselor') {
        return [...prev.filter(m => m.role !== 'Head Counselor'), newMember];
      }
      return [...prev, newMember];
    });

    setSelectedDeptId('');
    setSelectedDoctorId('');
    setDoctors([]);
  };

  /** Remove a member from the draft team by doctor ID. */
  const handleRemoveMember = (doctorId?: string) => {
    if (!doctorId) return;
    setDraftCareTeam(prev => prev.filter(m => m.doctor_id !== doctorId));
  };

  /** Persist draft care team via PUT /assigning/patient/:patientId. */
  const handleSave = async () => {
    if (draftCareTeam.length === 0) {
      Alert.alert('Empty Team', 'Please add at least one care team member before saving.');
      return;
    }
    setSaving(true);
    try {
      const updated = await assignCareTeam(patientId, draftCareTeam);
      Alert.alert('Success', 'Care team updated successfully');
      onSaved(updated);
      onClose();
    } catch (err: any) {
      console.error('Failed to assign care team:', err);
      const msg =
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        'Failed to update care team.';
      Alert.alert('Error', msg);
    } finally {
      setSaving(false);
    }
  };

  const canAdd = Boolean(selectedDeptId && selectedDoctorId && !loadingDoctors);

  // Render inline selection list when picking Role, Department, or Doctor (avoids nested Modal issues)
  const renderPickerView = () => {
    if (!pickerMode) return null;

    const pickerConfig = {
      role: {
        title: 'Role',
        loading: false,
        loadingText: '',
        emptyText: 'No roles available.',
        items: ROLE_OPTIONS.map(r => ({
          id: r.id,
          title: r.title,
          subtitle: r.subtitle,
          selected: r.id === selectedRole,
        })),
        onSelect: (id: string) => setSelectedRole(id as CareTeamRole),
      },
      department: {
        title: 'Department',
        loading: loadingDepts,
        loadingText: 'Loading departments...',
        emptyText: 'No departments available.',
        items: departments.map(d => ({
          id: d._id,
          title: d.department_name,
          subtitle: d.department_code || undefined,
          selected: d._id === selectedDeptId,
        })),
        onSelect: (id: string) => setSelectedDeptId(id),
      },
      doctor: {
        title: 'Doctor',
        loading: loadingDoctors,
        loadingText: 'Loading doctors...',
        emptyText: 'No doctors found in this department.',
        items: doctors.map(doc => ({
          id: doc._id,
          title: `${doc.doctor_first_name ?? ''} ${doc.doctor_last_name ?? ''}`.trim(),
          subtitle: doc.specialization || undefined,
          selected: doc._id === selectedDoctorId,
        })),
        onSelect: (id: string) => setSelectedDoctorId(id),
      },
    }[pickerMode];

    return (
      <View style={styles.pickerContainer}>
        <TouchableOpacity
          style={styles.pickerBackRow}
          onPress={() => setPickerMode(null)}
          activeOpacity={0.7}>
          <MaterialCommunityIcons name="arrow-left" size={18} color="#007B8E" />
          <Text style={styles.pickerBackText}>
            Back · Select {pickerConfig.title}
          </Text>
        </TouchableOpacity>

        {pickerConfig.loading ? (
          <View style={styles.centeredBox}>
            <ActivityIndicator size="small" color="#007B8E" />
            <Text style={styles.helperText}>{pickerConfig.loadingText}</Text>
          </View>
        ) : pickerConfig.items.length === 0 ? (
          <View style={styles.centeredBox}>
            <MaterialCommunityIcons name="account-off-outline" size={30} color="#CBD5E1" />
            <Text style={styles.helperText}>{pickerConfig.emptyText}</Text>
          </View>
        ) : (
          <ScrollView style={styles.pickerScroll} showsVerticalScrollIndicator={false}>
            {pickerConfig.items.map(item => (
              <TouchableOpacity
                key={item.id}
                style={[styles.pickerOption, item.selected && styles.pickerOptionActive]}
                onPress={() => {
                  pickerConfig.onSelect(item.id);
                  setPickerMode(null);
                }}
                activeOpacity={0.7}>
                <View style={styles.pickerOptionInfo}>
                  <Text
                    style={[
                      styles.pickerOptionTitle,
                      item.selected && styles.pickerOptionTitleActive,
                    ]}>
                    {item.title}
                  </Text>
                  {item.subtitle ? (
                    <Text style={styles.pickerOptionSub}>{item.subtitle}</Text>
                  ) : null}
                </View>
                {item.selected && (
                  <MaterialCommunityIcons name="check" size={18} color="#007B8E" />
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Assign Care Team</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
              <MaterialCommunityIcons name="close" size={20} color="#EF4444" />
            </TouchableOpacity>
          </View>

          {pickerMode ? (
            renderPickerView()
          ) : (
            <ScrollView
              style={styles.bodyScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled">
              {/* Role Selector */}
              <Text style={styles.fieldLabel}>ROLE</Text>
              <TouchableOpacity
                style={styles.selectBox}
                onPress={() => setPickerMode('role')}
                activeOpacity={0.75}>
                <Text style={styles.selectBoxText} numberOfLines={1}>
                  {selectedRole}
                </Text>
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={18}
                  color="#64748B"
                />
              </TouchableOpacity>

              {/* Department Selector */}
              <Text style={styles.fieldLabel}>DEPARTMENT</Text>
              <TouchableOpacity
                style={styles.selectBox}
                onPress={() => setPickerMode('department')}
                activeOpacity={0.75}>
                <Text
                  style={[
                    styles.selectBoxText,
                    !selectedDept && styles.selectPlaceholder,
                  ]}
                  numberOfLines={1}>
                  {loadingDepts
                    ? 'Loading departments...'
                    : selectedDept?.department_name || 'Select Dept...'}
                </Text>
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={18}
                  color="#64748B"
                />
              </TouchableOpacity>

              {/* Doctor Selector + Add Button */}
              <Text style={styles.fieldLabel}>DOCTOR</Text>
              <View style={styles.doctorAddRow}>
                <TouchableOpacity
                  style={[
                    styles.selectBox,
                    styles.flex1,
                    (!selectedDeptId || loadingDoctors) && styles.selectDisabled,
                  ]}
                  disabled={!selectedDeptId || loadingDoctors}
                  onPress={() => setPickerMode('doctor')}
                  activeOpacity={0.75}>
                  <Text
                    style={[
                      styles.selectBoxText,
                      !selectedDoctor && styles.selectPlaceholder,
                    ]}
                    numberOfLines={1}>
                    {loadingDoctors
                      ? 'Loading...'
                      : selectedDoctor
                        ? `${selectedDoctor.doctor_first_name} ${selectedDoctor.doctor_last_name}`
                        : 'Select Doctor...'}
                  </Text>
                  <MaterialCommunityIcons
                    name="chevron-down"
                    size={18}
                    color="#64748B"
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.addBtn, !canAdd && styles.addBtnDisabled]}
                  disabled={!canAdd}
                  onPress={handleAddMember}
                  activeOpacity={0.8}>
                  <Text
                    style={[
                      styles.addBtnText,
                      !canAdd && styles.addBtnTextDisabled,
                    ]}>
                    Add
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Draft Team List */}
              <Text style={styles.draftHeading}>Draft Team</Text>
              {draftCareTeam.length === 0 ? (
                <View style={styles.emptyDraftBox}>
                  <Text style={styles.emptyDraftText}>No members added.</Text>
                </View>
              ) : (
                <View style={styles.draftList}>
                  {draftCareTeam.map((member, idx) => (
                    <View
                      key={member.doctor_id || idx}
                      style={styles.draftMemberRow}>
                      <View style={styles.draftMemberInfo}>
                        <Text style={styles.draftMemberTitle}>
                          <Text style={styles.draftMemberRole}>
                            {member.role}
                          </Text>
                          {' — '}
                          {member.doctor_name}
                        </Text>
                        {member.department_name ? (
                          <View style={styles.deptBadge}>
                            <Text style={styles.deptBadgeText}>
                              {member.department_name}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <TouchableOpacity
                        style={styles.removeBtn}
                        onPress={() => handleRemoveMember(member.doctor_id)}
                        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                        <MaterialCommunityIcons
                          name="trash-can-outline"
                          size={18}
                          color="#EF4444"
                        />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          )}

          {/* Footer */}
          {!pickerMode && (
            <View style={styles.footer}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={onClose}
                disabled={saving}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.saveBtn,
                  (saving || draftCareTeam.length === 0) && styles.saveBtnDisabled,
                ]}
                onPress={handleSave}
                disabled={saving || draftCareTeam.length === 0}>
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Team</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 4,
  },
  bodyScroll: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 16,
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 10,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  selectDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  selectBoxText: {
    flex: 1,
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '500',
    marginRight: 8,
  },
  selectPlaceholder: {
    color: '#94A3B8',
    fontWeight: '400',
  },
  doctorAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flex1: {
    flex: 1,
  },
  addBtn: {
    backgroundColor: '#007B8E',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtnDisabled: {
    backgroundColor: '#F1F5F9',
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  addBtnTextDisabled: {
    color: '#94A3B8',
  },
  draftHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 18,
    marginBottom: 10,
  },
  emptyDraftBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 20,
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyDraftText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  draftList: {
    gap: 8,
    marginBottom: 14,
  },
  draftMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  draftMemberInfo: {
    flex: 1,
  },
  draftMemberTitle: {
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '500',
  },
  draftMemberRole: {
    fontWeight: '700',
    color: '#007B8E',
  },
  deptBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E0F2F5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  deptBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#007B8E',
  },
  removeBtn: {
    padding: 6,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
  },
  footer: {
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
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  cancelBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#475569',
  },
  saveBtn: {
    backgroundColor: '#007B8E',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 9,
    minWidth: 106,
    alignItems: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // ── Inline Picker Panel ──
  pickerContainer: {
    maxHeight: 360,
    paddingBottom: 12,
  },
  pickerBackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  pickerBackText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#007B8E',
  },
  pickerScroll: {
    maxHeight: 290,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  pickerOptionActive: {
    backgroundColor: '#F0FDFA',
  },
  pickerOptionInfo: {
    flex: 1,
    marginRight: 8,
  },
  pickerOptionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  pickerOptionTitleActive: {
    color: '#007B8E',
  },
  pickerOptionSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  centeredBox: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 8,
  },
  helperText: {
    fontSize: 13,
    color: '#64748B',
  },
});

