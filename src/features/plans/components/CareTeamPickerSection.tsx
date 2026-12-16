import React, {useEffect, useState} from 'react';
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
import {
  getDepartmentMembers,
  getDepartments,
  type CareTeamMember,
  type Department,
  type DepartmentMember,
} from '@/features/patients/api/patientRepository';

interface CareTeamPickerSectionProps {
  draftTeam: CareTeamMember[];
  onChange: (team: CareTeamMember[]) => void;
  hideTeamList?: boolean;
  onMemberAdded?: () => void;
}

const ROLE_OPTIONS: Array<'Specialist' | 'Head Counselor'> = [
  'Specialist',
  'Head Counselor',
];

function formatMemberName(doc: DepartmentMember): string {
  return [doc.doctor_first_name, doc.doctor_last_name]
    .filter(Boolean)
    .join(' ')
    .trim() || 'Specialist';
}

/**
 * Reusable inline Care Team builder used inside Create/Edit Therapy Plan forms.
 */
export default function CareTeamPickerSection({
  draftTeam,
  onChange,
  hideTeamList = false,
  onMemberAdded,
}: CareTeamPickerSectionProps) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [selectedDept, setSelectedDept] = useState<Department | null>(null);
  const [doctors, setDoctors] = useState<DepartmentMember[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);

  const [role, setRole] = useState<'Specialist' | 'Head Counselor'>('Specialist');
  const [selectedDoctor, setSelectedDoctor] = useState<DepartmentMember | null>(
    null,
  );

  const [pickerType, setPickerType] = useState<'role' | 'dept' | 'doctor' | null>(
    null,
  );

  useEffect(() => {
    let mounted = true;
    getDepartments().then(list => {
      if (mounted) setDepartments(list);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSelectDept = async (dept: Department) => {
    setSelectedDept(dept);
    setSelectedDoctor(null);
    setPickerType(null);
    setLoadingDoctors(true);
    try {
      const members = await getDepartmentMembers(dept._id);
      setDoctors(members);
    } finally {
      setLoadingDoctors(false);
    }
  };

  const handleAddMember = () => {
    if (!selectedDoctor || !selectedDept) return;
    const docId = selectedDoctor._id;
    const docName = formatMemberName(selectedDoctor);

    let next = [...draftTeam];
    if (role === 'Head Counselor') {
      next = next.filter(m => m.role !== 'Head Counselor');
    }
    if (next.some(m => m.doctor_id === docId)) {
      return;
    }

    next.push({
      doctor_id: docId,
      doctor_name: docName,
      role,
      department_id: selectedDept._id,
      department_name: selectedDept.department_name || 'Clinical',
      doctor_photo: selectedDoctor.doctors_photo || null,
    });
    onChange(next);
    setSelectedDoctor(null);
    onMemberAdded?.();
  };

  const handleRemove = (docId?: string) => {
    if (!docId) return;
    onChange(draftTeam.filter(m => m.doctor_id !== docId));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>ROLE</Text>
      <TouchableOpacity style={styles.selector} onPress={() => setPickerType('role')}>
        <Text style={styles.selectorText}>{role}</Text>
        <MaterialCommunityIcons name="chevron-down" size={18} color="#64748B" />
      </TouchableOpacity>

      <Text style={styles.label}>DEPARTMENT</Text>
      <TouchableOpacity style={styles.selector} onPress={() => setPickerType('dept')}>
        <Text style={selectedDept ? styles.selectorText : styles.placeholderText}>
          {selectedDept ? selectedDept.department_name : 'Select Dept...'}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={18} color="#64748B" />
      </TouchableOpacity>

      <Text style={styles.label}>DOCTOR / COUNSELOR</Text>
      <View style={styles.docRow}>
        <TouchableOpacity
          style={[styles.selector, styles.docSelector]}
          disabled={!selectedDept}
          onPress={() => setPickerType('doctor')}>
          {loadingDoctors ? (
            <ActivityIndicator size="small" color="#007B8E" />
          ) : (
            <Text style={selectedDoctor ? styles.selectorText : styles.placeholderText}>
              {selectedDoctor
                ? formatMemberName(selectedDoctor)
                : 'Select Doctor...'}
            </Text>
          )}
          <MaterialCommunityIcons name="chevron-down" size={18} color="#64748B" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.addBtn, !selectedDoctor && styles.addBtnDisabled]}
          disabled={!selectedDoctor}
          onPress={handleAddMember}>
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      {!hideTeamList &&
        (draftTeam.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>No specialists assigned yet.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {draftTeam.map((m, idx) => (
              <View key={m.doctor_id || String(idx)} style={styles.memberRow}>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>
                    {m.doctor_name || 'Specialist'}
                  </Text>
                  <Text style={styles.memberSub}>
                    {m.role || 'Specialist'} • {m.department_name || 'Clinical'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => handleRemove(m.doctor_id)}>
                  <MaterialCommunityIcons
                    name="close-circle"
                    size={18}
                    color="#EF4444"
                  />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ))}

      <Modal
        visible={pickerType !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerType(null)}>
        <Pressable style={styles.overlay} onPress={() => setPickerType(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>
              {pickerType === 'role'
                ? 'Select Role'
                : pickerType === 'dept'
                ? 'Select Department'
                : 'Select Doctor'}
            </Text>
            <ScrollView style={styles.modalList}>
              {pickerType === 'role' &&
                ROLE_OPTIONS.map(r => (
                  <TouchableOpacity
                    key={r}
                    style={styles.modalOption}
                    onPress={() => {
                      setRole(r);
                      setPickerType(null);
                    }}>
                    <Text style={styles.modalOptionText}>{r}</Text>
                  </TouchableOpacity>
                ))}

              {pickerType === 'dept' &&
                departments.map(d => (
                  <TouchableOpacity
                    key={d._id}
                    style={styles.modalOption}
                    onPress={() => handleSelectDept(d)}>
                    <Text style={styles.modalOptionText}>{d.department_name}</Text>
                  </TouchableOpacity>
                ))}

              {pickerType === 'doctor' &&
                (doctors.length === 0 ? (
                  <Text style={styles.emptyModalText}>
                    No doctors found in this department.
                  </Text>
                ) : (
                  doctors.map(doc => (
                    <TouchableOpacity
                      key={doc._id}
                      style={styles.modalOption}
                      onPress={() => {
                        setSelectedDoctor(doc);
                        setPickerType(null);
                      }}>
                      <Text style={styles.modalOptionText}>
                        {formatMemberName(doc)}
                      </Text>
                    </TouchableOpacity>
                  ))
                ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {gap: 4},
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 8,
    marginBottom: 4,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectorText: {fontSize: 13.5, color: '#0F172A', fontWeight: '600'},
  placeholderText: {fontSize: 13.5, color: '#94A3B8'},
  docRow: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  docSelector: {flex: 1},
  addBtn: {
    backgroundColor: '#007B8E',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 8,
  },
  addBtnDisabled: {opacity: 0.45},
  addBtnText: {color: '#FFFFFF', fontSize: 13, fontWeight: '700'},
  emptyBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  emptyText: {fontSize: 12, color: '#94A3B8'},
  list: {marginTop: 10, gap: 6},
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  memberInfo: {flex: 1},
  memberName: {fontSize: 13, fontWeight: '700', color: '#0F172A'},
  memberSub: {fontSize: 11.5, color: '#64748B', marginTop: 1},
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    maxHeight: '65%',
  },
  modalTitle: {fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 10},
  modalList: {maxHeight: 280},
  modalOption: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalOptionText: {fontSize: 14, fontWeight: '600', color: '#0F172A'},
  emptyModalText: {fontSize: 13, color: '#64748B', paddingVertical: 14, textAlign: 'center'},
});
