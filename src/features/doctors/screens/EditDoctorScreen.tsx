import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import {useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import type {RootStackParamList} from '@/app/navigation/types';
import {useAppSelector} from '@/app/store/hooks';
import BackTopTab from '@/components/common/BackTopTab';
import {
  type Department,
  getDepartments,
} from '@/features/patients/api/patientRepository';
import {
  type DoctorActiveHours,
  type DoctorAssignedLocation,
  getDoctorForEdit,
  updateDoctorProfile,
} from '../api/doctorsRepository';
import EditDoctorLocationModal from '../components/EditDoctorLocationModal';
import {
  type EditDoctorValidationErrors,
  getDoctorInitials,
  parseDoctorPhoneParts,
  validateEditDoctorForm,
} from '../utils/doctorHelpers';

const EDIT_COUNTRIES = [
  {label: '+91 (IN)', code: '+91'},
  {label: '+1 (US)', code: '+1'},
  {label: '+44 (UK)', code: '+44'},
];

export default function EditDoctorScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const user = useAppSelector(state => state.session.user);
  const route = useRoute<RouteProp<RootStackParamList, 'EditDoctor'>>();
  const {doctorId} = route.params;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [qualification, setQualification] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('active');
  const [isAdmin, setIsAdmin] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | undefined>(undefined);
  const [assignedLocations, setAssignedLocations] = useState<
    DoctorAssignedLocation[]
  >([]);
  const [activeHours, setActiveHours] = useState<DoctorActiveHours>({
    type: '24h',
    start: '09:00',
    end: '18:00',
    enabled: false,
  });
  const [originalSnapshot, setOriginalSnapshot] = useState('');

  const [deptModalVisible, setDeptModalVisible] = useState(false);
  const [countryModalVisible, setCountryModalVisible] = useState(false);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [editingLocation, setEditingLocation] =
    useState<DoctorAssignedLocation | null>(null);
  const [isEditingLocation, setIsEditingLocation] = useState(false);
  const [errors, setErrors] = useState<EditDoctorValidationErrors>({});

  const buildSnapshot = useCallback(
    (vals: {
      firstName: string;
      lastName: string;
      qualification: string;
      organizationName: string;
      email: string;
      countryCode: string;
      phoneDigits: string;
      departmentId: string;
      status: string;
      assignedLocations: DoctorAssignedLocation[];
      activeHours: DoctorActiveHours;
    }) => JSON.stringify(vals),
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    Promise.all([
      getDepartments(),
      getDoctorForEdit(doctorId, controller.signal),
    ])
      .then(([depts, doc]) => {
        if (controller.signal.aborted) {
          return;
        }
        setDepartments(depts);
        const f = doc.doctor_first_name || '';
        const l = doc.doctor_last_name || '';
        const q = doc.qualification || '';
        const org = doc.organization_name || '';
        const em = doc.doctor_email || '';
        const parsed = parseDoctorPhoneParts(doc.doctor_phone);
        const dept = doc.department_id || '';
        const st = doc.status || 'active';
        const locs = doc.assigned_locations || [];
        const hrs: DoctorActiveHours = doc.active_hours
          ? {
              type: doc.active_hours.type || '24h',
              start: doc.active_hours.start || '09:00',
              end: doc.active_hours.end || '18:00',
              enabled: Boolean(doc.active_hours.enabled),
            }
          : {type: '24h', start: '09:00', end: '18:00', enabled: false};

        setFirstName(f);
        setLastName(l);
        setQualification(q);
        setOrganizationName(org);
        setEmail(em);
        setCountryCode(parsed.countryCode);
        setPhoneDigits(parsed.phoneDigits);
        setDepartmentId(dept);
        setStatus(st);
        setIsAdmin(Boolean(doc.is_admin));
        setPhotoUri(doc.doctors_photo);
        setAssignedLocations(locs);
        setActiveHours(hrs);
        setOriginalSnapshot(
          buildSnapshot({
            firstName: f,
            lastName: l,
            qualification: q,
            organizationName: org,
            email: em,
            countryCode: parsed.countryCode,
            phoneDigits: parsed.phoneDigits,
            departmentId: dept,
            status: st,
            assignedLocations: locs,
            activeHours: hrs,
          }),
        );
      })
      .catch(err => {
        if (!controller.signal.aborted) {
          console.warn('Error loading doctor profile:', err);
          Alert.alert('Error', 'Failed to load doctor information.', [
            {text: 'OK', onPress: () => navigation.goBack()},
          ]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [buildSnapshot, doctorId, navigation]);

  const currentSnapshot = useMemo(
    () =>
      buildSnapshot({
        firstName,
        lastName,
        qualification,
        organizationName,
        email,
        countryCode,
        phoneDigits,
        departmentId,
        status,
        assignedLocations,
        activeHours,
      }),
    [
      activeHours,
      assignedLocations,
      buildSnapshot,
      countryCode,
      departmentId,
      email,
      firstName,
      lastName,
      organizationName,
      phoneDigits,
      qualification,
      status,
    ],
  );

  const hasChanges = Boolean(originalSnapshot) && currentSnapshot !== originalSnapshot;

  const selectedDept = useMemo(
    () => departments.find(d => d._id === departmentId) || null,
    [departmentId, departments],
  );

  const selectedCountryLabel = useMemo(() => {
    const found = EDIT_COUNTRIES.find(c => c.code === countryCode);
    return found ? found.label : countryCode;
  }, [countryCode]);

  const handleSaveLocation = useCallback(
    (loc: DoctorAssignedLocation) => {
      if (isEditingLocation) {
        setAssignedLocations(prev =>
          prev.map(item =>
            item.location_id === loc.location_id ? loc : item,
          ),
        );
      } else {
        setAssignedLocations(prev => [...prev, loc]);
      }
    },
    [isEditingLocation],
  );

  const handleDeleteLocation = useCallback((locationId: string) => {
    Alert.alert(
      'Remove Location',
      'Are you sure you want to remove this location?',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            setAssignedLocations(prev =>
              prev.filter(item => item.location_id !== locationId),
            ),
        },
      ],
    );
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!hasChanges) {
      return;
    }
    const validationErrors = validateEditDoctorForm({
      doctor_first_name: firstName,
      doctor_last_name: lastName,
      qualification,
      doctor_email: email,
      countryCode,
      phoneDigits,
      department_id: departmentId,
      active_hours: user?.isAdmin ? activeHours : undefined,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstError =
        validationErrors.doctor_first_name ||
        validationErrors.doctor_last_name ||
        validationErrors.qualification ||
        validationErrors.department_id ||
        validationErrors.doctor_email ||
        validationErrors.doctor_phone ||
        validationErrors.active_hours ||
        'Please complete all required fields.';
      Alert.alert('Validation Error', firstError);
      return;
    }

    setSaving(true);
    try {
      await updateDoctorProfile(doctorId, {
        doctor_first_name: firstName.trim(),
        doctor_last_name: lastName.trim(),
        qualification: qualification.trim(),
        organization_name: organizationName.trim(),
        doctor_email: email.trim().toLowerCase(),
        doctor_phone: `${countryCode}${phoneDigits}`,
        department_id: departmentId,
        is_admin: isAdmin,
        status,
        assigned_locations: assignedLocations,
        ...(user?.isAdmin ? {active_hours: activeHours} : {}),
      });

      setOriginalSnapshot(currentSnapshot);
      Alert.alert('Success!', 'Your profile has been updated successfully.', [
        {text: 'Continue', onPress: () => navigation.goBack()},
        {text: 'Keep Editing', style: 'cancel'},
      ]);
    } catch (err: any) {
      const msg =
        err?.response?.data?.msg ||
        err?.response?.data?.error ||
        'Failed to update profile.';
      Alert.alert('Update Failed', msg);
    } finally {
      setSaving(false);
    }
  }, [
    activeHours,
    assignedLocations,
    countryCode,
    currentSnapshot,
    departmentId,
    doctorId,
    email,
    firstName,
    hasChanges,
    isAdmin,
    lastName,
    navigation,
    organizationName,
    phoneDigits,
    qualification,
    status,
    user?.isAdmin,
  ]);

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Edit Doctor Profile" />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading doctor information...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Edit Doctor Profile" />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={styles.pageHeading}>Edit Doctor Profile</Text>

          {/* Top Profile Card (mirrors Web profileHeader + additionalInfo) */}
          <View style={styles.card}>
            <View style={styles.identityHeader}>
              {photoUri ? (
                <Image source={{uri: photoUri}} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText}>
                    {getDoctorInitials(firstName, lastName)}
                  </Text>
                </View>
              )}
              <View style={styles.identityNameInputs}>
                <Text style={styles.fieldLabel}>
                  FIRST NAME <Text style={styles.requiredMark}>*</Text>
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    errors.doctor_first_name
                      ? styles.inputErrorBorder
                      : undefined,
                  ]}
                  value={firstName}
                  onChangeText={val => {
                    setFirstName(val);
                    if (errors.doctor_first_name && val.trim()) {
                      setErrors(prev => ({
                        ...prev,
                        doctor_first_name: undefined,
                      }));
                    }
                  }}
                />
              </View>
            </View>

            <View style={styles.spacedBlock}>
              <Text style={styles.fieldLabel}>
                LAST NAME <Text style={styles.requiredMark}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.input,
                  errors.doctor_last_name ? styles.inputErrorBorder : undefined,
                ]}
                value={lastName}
                onChangeText={val => {
                  setLastName(val);
                  if (errors.doctor_last_name && val.trim()) {
                    setErrors(prev => ({...prev, doctor_last_name: undefined}));
                  }
                }}
              />
            </View>

            <View style={styles.twoColRowSpaced}>
              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>
                  QUALIFICATION <Text style={styles.requiredMark}>*</Text>
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    errors.qualification ? styles.inputErrorBorder : undefined,
                  ]}
                  value={qualification}
                  onChangeText={val => {
                    setQualification(val);
                    if (errors.qualification && val.trim()) {
                      setErrors(prev => ({...prev, qualification: undefined}));
                    }
                  }}
                />
              </View>
              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>ORGANIZATION NAME</Text>
                <TextInput
                  style={styles.input}
                  value={organizationName}
                  onChangeText={setOrganizationName}
                />
              </View>
            </View>

            <View style={styles.divider} />

            {/* Department */}
            <View style={styles.labelWithIcon}>
              <Icon name="cube-outline" size={14} color="#007B8E" />
              <Text style={styles.fieldLabelInline}>
                DEPARTMENT <Text style={styles.requiredMark}>*</Text>
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.selectField,
                errors.department_id ? styles.inputErrorBorder : undefined,
              ]}
              onPress={() => setDeptModalVisible(true)}>
              <Text
                style={
                  selectedDept
                    ? styles.selectValueText
                    : styles.selectPlaceholderText
                }>
                {selectedDept
                  ? selectedDept.department_name
                  : 'Select a department'}
              </Text>
              <Icon name="chevron-down" size={20} color="#64748B" />
            </TouchableOpacity>
            {errors.department_id ? (
              <Text style={styles.errorText}>{errors.department_id}</Text>
            ) : null}

            {/* Email Address */}
            <Text style={[styles.fieldLabel, styles.spacedLabel]}>
              EMAIL ADDRESS <Text style={styles.requiredMark}>*</Text>
            </Text>
            <TextInput
              style={[
                styles.input,
                errors.doctor_email ? styles.inputErrorBorder : undefined,
              ]}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={val => {
                setEmail(val.toLowerCase());
                if (errors.doctor_email) {
                  setErrors(prev => ({...prev, doctor_email: undefined}));
                }
              }}
            />
            {errors.doctor_email ? (
              <Text style={styles.errorText}>{errors.doctor_email}</Text>
            ) : null}

            {/* Contact Number */}
            <Text style={[styles.fieldLabel, styles.spacedLabel]}>
              CONTACT NUMBER <Text style={styles.requiredMark}>*</Text>
            </Text>
            <View style={styles.phoneRow}>
              <TouchableOpacity
                style={styles.countryBtn}
                onPress={() => setCountryModalVisible(true)}>
                <Text style={styles.countryBtnText}>{selectedCountryLabel}</Text>
                <Icon name="chevron-down" size={16} color="#64748B" />
              </TouchableOpacity>
              <TextInput
                style={[
                  styles.phoneInput,
                  errors.doctor_phone ? styles.inputErrorBorder : undefined,
                ]}
                keyboardType="phone-pad"
                maxLength={10}
                value={phoneDigits}
                onChangeText={val => {
                  setPhoneDigits(val.replace(/\D/g, '').slice(0, 10));
                  if (errors.doctor_phone) {
                    setErrors(prev => ({...prev, doctor_phone: undefined}));
                  }
                }}
              />
            </View>
            {errors.doctor_phone ? (
              <Text style={styles.errorText}>{errors.doctor_phone}</Text>
            ) : null}
          </View>

          {/* Locations Card (mirrors Web Locations section) */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Locations</Text>
            <Text style={styles.helperDesc}>
              Manage practice locations and working hours for this doctor.
            </Text>

            {assignedLocations.length === 0 ? (
              <View style={styles.emptyLocBox}>
                <Icon name="map-marker-outline" size={26} color="#94A3B8" />
                <Text style={styles.emptyLocText}>No locations assigned yet</Text>
              </View>
            ) : (
              <View style={styles.locationsStack}>
                {assignedLocations.map(loc => (
                  <View key={loc.location_id} style={styles.locationRowCard}>
                    <Icon name="map-marker-outline" size={18} color="#007B8E" />
                    <View style={styles.locationRowInfo}>
                      <Text style={styles.locationRowName}>
                        {loc.location_name}
                      </Text>
                      {loc.schedule_notes ? (
                        <Text style={styles.locationRowNotes} numberOfLines={1}>
                          {loc.schedule_notes}
                        </Text>
                      ) : null}
                      <Text style={styles.locationRowStatus}>
                        {loc.is_active ? 'Active' : 'Inactive'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.locActionIcon}
                      onPress={() => {
                        setEditingLocation(loc);
                        setIsEditingLocation(true);
                        setLocationModalVisible(true);
                      }}>
                      <Icon name="pencil-outline" size={17} color="#007B8E" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.locActionIcon}
                      onPress={() => handleDeleteLocation(loc.location_id)}>
                      <Icon name="trash-can-outline" size={17} color="#DC2626" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            <TouchableOpacity
              style={styles.addLocationDashedBtn}
              onPress={() => {
                setEditingLocation(null);
                setIsEditingLocation(false);
                setLocationModalVisible(true);
              }}
              activeOpacity={0.75}>
              <Icon name="plus" size={17} color="#007B8E" />
              <Text style={styles.addLocationDashedText}>Add Location</Text>
            </TouchableOpacity>
          </View>

          {/* Active Hours Card (Admin Only) */}
          {user?.isAdmin ? (
            <View style={styles.card}>
              <View style={styles.activeHoursHeaderRow}>
                <Icon name="clock-outline" size={17} color="#007B8E" />
                <Text style={styles.sectionTitleInline}>Active Hours</Text>
              </View>
              <Text style={styles.helperDesc}>
                Restrict when this doctor can access the app. Set to{' '}
                <Text style={styles.boldText}>Fixed window</Text> and enable to
                enforce login hours.
              </Text>

              <View style={styles.toggleRowLeft}>
                <Switch
                  value={activeHours.enabled}
                  onValueChange={val =>
                    setActiveHours(prev => ({...prev, enabled: val}))
                  }
                  trackColor={{false: '#CBD5E1', true: '#99F6E4'}}
                  thumbColor={activeHours.enabled ? '#007B8E' : '#FFFFFF'}
                />
                <Text style={styles.switchUppercaseLabel}>
                  {activeHours.enabled
                    ? 'RESTRICTION ENABLED'
                    : 'NO RESTRICTION (ALWAYS ALLOWED)'}
                </Text>
              </View>

              <View style={styles.radioRow}>
                <TouchableOpacity
                  style={styles.radioOption}
                  onPress={() => {
                    setActiveHours(prev => ({...prev, type: '24h'}));
                    setErrors(prev => ({...prev, active_hours: undefined}));
                  }}>
                  <Icon
                    name={
                      activeHours.type === '24h'
                        ? 'radiobox-marked'
                        : 'radiobox-blank'
                    }
                    size={19}
                    color={activeHours.type === '24h' ? '#007B8E' : '#64748B'}
                  />
                  <Text style={styles.radioText}>
                    24-HOUR SHIFT (FULL DAY)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.radioOption}
                  onPress={() =>
                    setActiveHours(prev => ({...prev, type: 'fixed'}))
                  }>
                  <Icon
                    name={
                      activeHours.type === 'fixed'
                        ? 'radiobox-marked'
                        : 'radiobox-blank'
                    }
                    size={19}
                    color={activeHours.type === 'fixed' ? '#007B8E' : '#64748B'}
                  />
                  <Text style={styles.radioText}>FIXED WINDOW</Text>
                </TouchableOpacity>
              </View>

              {activeHours.type === 'fixed' ? (
                <View style={styles.twoColRowSpaced}>
                  <View style={styles.halfCol}>
                    <Text style={styles.fieldLabel}>START TIME</Text>
                    <TextInput
                      style={styles.input}
                      value={activeHours.start}
                      placeholder="09:00"
                      placeholderTextColor="#94A3B8"
                      maxLength={5}
                      onChangeText={val => {
                        setActiveHours(prev => ({...prev, start: val}));
                        setErrors(prev => ({...prev, active_hours: undefined}));
                      }}
                    />
                  </View>
                  <View style={styles.halfCol}>
                    <Text style={styles.fieldLabel}>END TIME</Text>
                    <TextInput
                      style={styles.input}
                      value={activeHours.end}
                      placeholder="18:00"
                      placeholderTextColor="#94A3B8"
                      maxLength={5}
                      onChangeText={val => {
                        setActiveHours(prev => ({...prev, end: val}));
                        setErrors(prev => ({...prev, active_hours: undefined}));
                      }}
                    />
                  </View>
                </View>
              ) : null}

              {errors.active_hours ? (
                <Text style={styles.errorText}>{errors.active_hours}</Text>
              ) : null}

              <View style={styles.summaryPillBox}>
                <Icon
                  name={
                    activeHours.enabled
                      ? 'clock-check-outline'
                      : 'lock-open-outline'
                  }
                  size={15}
                  color={activeHours.enabled ? '#007B8E' : '#D97706'}
                />
                <Text style={styles.summaryPillText}>
                  {activeHours.enabled
                    ? activeHours.type === '24h'
                      ? '24-hour shift — doctor can log in at any time'
                      : `Allowed: ${activeHours.start} – ${activeHours.end} (IST)`
                    : 'No time restriction applied'}
                </Text>
              </View>
            </View>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.stickyFooter,
            {paddingBottom: Math.max(insets.bottom + 10, 14)},
          ]}>
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => navigation.goBack()}
            disabled={saving}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.saveBtn,
              !hasChanges || saving ? styles.saveBtnDisabled : undefined,
            ]}
            onPress={handleSubmit}
            disabled={!hasChanges || saving}
            activeOpacity={0.85}>
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text
                style={[
                  styles.saveBtnText,
                  !hasChanges ? styles.saveBtnTextDisabled : undefined,
                ]}>
                Save Changes
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Country Picker Modal */}
      <Modal
        visible={countryModalVisible}
        animationType="slide"
        transparent
        navigationBarTranslucent={false}
        onRequestClose={() => setCountryModalVisible(false)}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.flexOne}
            activeOpacity={1}
            onPress={() => setCountryModalVisible(false)}
          />
          <View
            style={[
              styles.sheetCard,
              {paddingBottom: Math.max(insets.bottom + 16, 20)},
            ]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Select Country Code</Text>
            {EDIT_COUNTRIES.map(c => (
              <TouchableOpacity
                key={c.code}
                style={[
                  styles.sheetOption,
                  countryCode === c.code
                    ? styles.sheetOptionSelected
                    : undefined,
                ]}
                onPress={() => {
                  setCountryCode(c.code);
                  setCountryModalVisible(false);
                }}>
                <Text style={styles.sheetOptionText}>{c.label}</Text>
                {countryCode === c.code ? (
                  <Icon name="check-circle" size={19} color="#007B8E" />
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Department Picker Modal */}
      <Modal
        visible={deptModalVisible}
        animationType="slide"
        transparent
        navigationBarTranslucent={false}
        onRequestClose={() => setDeptModalVisible(false)}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.flexOne}
            activeOpacity={1}
            onPress={() => setDeptModalVisible(false)}
          />
          <View
            style={[
              styles.sheetCard,
              {paddingBottom: Math.max(insets.bottom + 16, 20)},
            ]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Select Department</Text>
            <ScrollView style={styles.sheetList}>
              {departments.map(dept => {
                const isSelected = dept._id === departmentId;
                return (
                  <TouchableOpacity
                    key={dept._id}
                    style={[
                      styles.sheetOption,
                      isSelected ? styles.sheetOptionSelected : undefined,
                    ]}
                    onPress={() => {
                      setDepartmentId(dept._id);
                      setErrors(prev => ({...prev, department_id: undefined}));
                      setDeptModalVisible(false);
                    }}>
                    <Text style={styles.sheetOptionText}>
                      {dept.department_name}
                    </Text>
                    {isSelected ? (
                      <Icon name="check-circle" size={19} color="#007B8E" />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <EditDoctorLocationModal
        visible={locationModalVisible}
        location={editingLocation}
        isEdit={isEditingLocation}
        assignedLocations={assignedLocations}
        onClose={() => {
          setLocationModalVisible(false);
          setEditingLocation(null);
          setIsEditingLocation(false);
        }}
        onSave={handleSaveLocation}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  flexOne: {
    flex: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 10,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 24,
    gap: 12,
  },
  pageHeading: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    paddingHorizontal: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  identityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarImage: {
    width: 58,
    height: 58,
    borderRadius: 14,
  },
  avatarCircle: {
    width: 58,
    height: 58,
    borderRadius: 14,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  identityNameInputs: {
    flex: 1,
  },
  spacedBlock: {
    marginTop: 12,
  },
  twoColRowSpaced: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  halfCol: {
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 14,
  },
  labelWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  fieldLabelInline: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  spacedLabel: {
    marginTop: 12,
  },
  requiredMark: {
    color: '#DC2626',
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  selectField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  selectValueText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  selectPlaceholderText: {
    flex: 1,
    fontSize: 14,
    color: '#94A3B8',
  },
  phoneRow: {
    flexDirection: 'row',
    gap: 8,
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 11,
  },
  countryBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  phoneInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  inputErrorBorder: {
    borderColor: '#DC2626',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  sectionTitleInline: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  helperDesc: {
    fontSize: 12.5,
    color: '#64748B',
    marginBottom: 12,
    lineHeight: 17,
  },
  boldText: {
    fontWeight: '700',
    color: '#334155',
  },
  emptyLocBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyLocText: {
    fontSize: 13,
    color: '#64748B',
  },
  locationsStack: {
    gap: 8,
  },
  locationRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  locationRowInfo: {
    flex: 1,
  },
  locationRowName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  locationRowNotes: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  locationRowStatus: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#007B8E',
    marginTop: 2,
  },
  locActionIcon: {
    padding: 6,
  },
  addLocationDashedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  addLocationDashedText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#007B8E',
  },
  activeHoursHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 4,
  },
  toggleRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  switchUppercaseLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  radioRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginBottom: 4,
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  radioText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  summaryPillBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryPillText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  stickyFooter: {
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
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 12,
  },
  saveBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  saveBtnTextDisabled: {
    color: '#94A3B8',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '55%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  sheetList: {
    maxHeight: 280,
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  sheetOptionSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#F0FDFA',
  },
  sheetOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
});
