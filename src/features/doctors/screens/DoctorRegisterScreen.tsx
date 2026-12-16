import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import BackTopTab from '@/components/common/BackTopTab';
import {
  type Department,
  getDepartments,
} from '@/features/patients/api/patientRepository';
import {registerDoctor} from '../api/doctorsRepository';
import {
  DOCTOR_COUNTRY_OPTIONS,
  type DoctorCountryOption,
  type RegisterDoctorErrors,
  validateDoctorRegisterForm,
} from '../utils/doctorHelpers';

export default function DoctorRegisterScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [qualification, setQualification] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [selectedCountry, setSelectedCountry] = useState<DoctorCountryOption>(
    DOCTOR_COUNTRY_OPTIONS[0],
  );
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loadingDepartments, setLoadingDepartments] = useState(true);
  const [selectedDeptId, setSelectedDeptId] = useState('');

  const [countryModalVisible, setCountryModalVisible] = useState(false);
  const [deptModalVisible, setDeptModalVisible] = useState(false);

  const [errors, setErrors] = useState<RegisterDoctorErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLoadingDepartments(true);
    getDepartments()
      .then(list => setDepartments(list))
      .catch(err => console.warn('Failed to fetch departments:', err))
      .finally(() => setLoadingDepartments(false));
  }, []);

  const selectedDept = useMemo(
    () => departments.find(d => d._id === selectedDeptId) || null,
    [departments, selectedDeptId],
  );

  const handleSubmit = useCallback(async () => {
    const validationErrors = validateDoctorRegisterForm({
      doctor_first_name: firstName,
      doctor_last_name: lastName,
      doctor_email: email,
      doctor_phone: phone,
      qualification,
      doctor_password: password,
      department_id: selectedDeptId,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstError =
        validationErrors.doctor_first_name ||
        validationErrors.doctor_last_name ||
        validationErrors.doctor_email ||
        validationErrors.doctor_phone ||
        validationErrors.qualification ||
        validationErrors.doctor_password ||
        validationErrors.department_id ||
        'Please complete all required fields.';
      Alert.alert('Validation Error', firstError);
      return;
    }

    setSubmitting(true);
    try {
      await registerDoctor({
        doctor_first_name: firstName.trim(),
        doctor_last_name: lastName.trim(),
        doctor_email: email.trim().toLowerCase(),
        doctor_phone: `+${selectedCountry.callingCode}${phone.trim()}`,
        qualification: qualification.trim(),
        doctor_password: password,
        department_id: selectedDeptId,
        is_admin: false,
      });

      Alert.alert('Success', 'Doctor registered successfully', [
        {text: 'OK', onPress: () => navigation.goBack()},
      ]);
    } catch (err: any) {
      const data = err?.response?.data;
      let msg = 'Registration failed. Please try again.';
      if (data?.error?.includes('doctor_phone')) {
        msg =
          'Invalid phone number. Please ensure the number is valid for the selected country.';
        setErrors(prev => ({...prev, doctor_phone: msg}));
      } else if (
        data?.error?.includes('duplicate') ||
        data?.msg?.includes('already exists')
      ) {
        msg = 'A doctor with this email or phone number already exists.';
      } else if (data?.error || data?.msg) {
        msg = data.error || data.msg;
      }
      Alert.alert('Registration Failed', msg);
    } finally {
      setSubmitting(false);
    }
  }, [
    email,
    firstName,
    lastName,
    navigation,
    password,
    phone,
    qualification,
    selectedCountry.callingCode,
    selectedDeptId,
  ]);

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Doctor Registration" />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={[
            styles.scrollContent,
            {paddingBottom: Math.max(insets.bottom + 24, 32)},
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Compact Hero Header */}
          <View style={styles.heroCard}>
            <View style={styles.heroIconBox}>
              <Icon name="doctor" size={24} color="#007B8E" />
            </View>
            <View style={styles.heroTextCol}>
              <Text style={styles.heroTitle}>Doctor Registration</Text>
              <Text style={styles.heroSubtitle}>
                Please fill out the form below to register as a new doctor
              </Text>
            </View>
          </View>

          {/* Form Card */}
          <View style={styles.card}>
            {/* First Name */}
            <View style={styles.labelRow}>
              <Icon name="account-outline" size={14} color="#007B8E" />
              <Text style={styles.fieldLabel}>
                FIRST NAME <Text style={styles.requiredMark}>*</Text>
              </Text>
            </View>
            <TextInput
              style={[
                styles.input,
                errors.doctor_first_name ? styles.inputErrorBorder : undefined,
              ]}
              placeholder="Enter first name"
              placeholderTextColor="#94A3B8"
              value={firstName}
              onChangeText={val => {
                setFirstName(val.replace(/[^a-zA-Z\s]/g, ''));
                if (errors.doctor_first_name) {
                  setErrors(prev => ({
                    ...prev,
                    doctor_first_name: undefined,
                  }));
                }
              }}
            />
            {errors.doctor_first_name ? (
              <Text style={styles.errorText}>{errors.doctor_first_name}</Text>
            ) : null}

            {/* Last Name */}
            <View style={[styles.labelRow, styles.spacedLabel]}>
              <Icon name="account-outline" size={14} color="#007B8E" />
              <Text style={styles.fieldLabel}>
                LAST NAME <Text style={styles.requiredMark}>*</Text>
              </Text>
            </View>
            <TextInput
              style={[
                styles.input,
                errors.doctor_last_name ? styles.inputErrorBorder : undefined,
              ]}
              placeholder="Enter last name"
              placeholderTextColor="#94A3B8"
              value={lastName}
              onChangeText={val => {
                setLastName(val.replace(/[^a-zA-Z\s]/g, ''));
                if (errors.doctor_last_name) {
                  setErrors(prev => ({
                    ...prev,
                    doctor_last_name: undefined,
                  }));
                }
              }}
            />
            {errors.doctor_last_name ? (
              <Text style={styles.errorText}>{errors.doctor_last_name}</Text>
            ) : null}

            {/* Email Address */}
            <View style={[styles.labelRow, styles.spacedLabel]}>
              <Icon name="email-outline" size={14} color="#007B8E" />
              <Text style={styles.fieldLabel}>
                EMAIL ADDRESS <Text style={styles.requiredMark}>*</Text>
              </Text>
            </View>
            <TextInput
              style={[
                styles.input,
                errors.doctor_email ? styles.inputErrorBorder : undefined,
              ]}
              placeholder="Enter email address"
              placeholderTextColor="#94A3B8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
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

            {/* Phone Number */}
            <View style={[styles.labelRow, styles.spacedLabel]}>
              <Icon name="phone-outline" size={14} color="#007B8E" />
              <Text style={styles.fieldLabel}>
                PHONE NUMBER <Text style={styles.requiredMark}>*</Text>
              </Text>
            </View>
            <View style={styles.phoneRow}>
              <TouchableOpacity
                style={[
                  styles.countryBtn,
                  errors.doctor_phone ? styles.inputErrorBorder : undefined,
                ]}
                onPress={() => setCountryModalVisible(true)}
                activeOpacity={0.75}>
                <Text style={styles.countryBtnText}>
                  {selectedCountry.code} +{selectedCountry.callingCode}
                </Text>
                <Icon name="chevron-down" size={16} color="#64748B" />
              </TouchableOpacity>
              <TextInput
                style={[
                  styles.phoneInput,
                  errors.doctor_phone ? styles.inputErrorBorder : undefined,
                ]}
                placeholder="Enter phone number"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={val => {
                  setPhone(val.replace(/\D/g, '').slice(0, 10));
                  if (errors.doctor_phone) {
                    setErrors(prev => ({...prev, doctor_phone: undefined}));
                  }
                }}
              />
            </View>
            {errors.doctor_phone ? (
              <Text style={styles.errorText}>{errors.doctor_phone}</Text>
            ) : null}

            {/* Qualification */}
            <View style={[styles.labelRow, styles.spacedLabel]}>
              <Icon name="map-marker-outline" size={14} color="#007B8E" />
              <Text style={styles.fieldLabel}>
                QUALIFICATION <Text style={styles.requiredMark}>*</Text>
              </Text>
            </View>
            <TextInput
              style={[
                styles.input,
                errors.qualification ? styles.inputErrorBorder : undefined,
              ]}
              placeholder="Enter qualification"
              placeholderTextColor="#94A3B8"
              value={qualification}
              onChangeText={val => {
                setQualification(val);
                if (errors.qualification) {
                  setErrors(prev => ({...prev, qualification: undefined}));
                }
              }}
            />
            {errors.qualification ? (
              <Text style={styles.errorText}>{errors.qualification}</Text>
            ) : null}

            {/* Password */}
            <View style={[styles.labelRow, styles.spacedLabel]}>
              <Icon name="lock-outline" size={14} color="#007B8E" />
              <Text style={styles.fieldLabel}>
                PASSWORD <Text style={styles.requiredMark}>*</Text>
              </Text>
            </View>
            <View
              style={[
                styles.passwordBox,
                errors.doctor_password ? styles.inputErrorBorder : undefined,
              ]}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter temporary password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                value={password}
                onChangeText={val => {
                  setPassword(val);
                  if (errors.doctor_password) {
                    setErrors(prev => ({...prev, doctor_password: undefined}));
                  }
                }}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(prev => !prev)}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <Icon
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>
            {errors.doctor_password ? (
              <Text style={styles.errorText}>{errors.doctor_password}</Text>
            ) : null}

            {/* Department */}
            <View style={[styles.labelRow, styles.spacedLabel]}>
              <Icon name="cube-outline" size={14} color="#007B8E" />
              <Text style={styles.fieldLabel}>
                DEPARTMENT <Text style={styles.requiredMark}>*</Text>
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.selectField,
                errors.department_id ? styles.inputErrorBorder : undefined,
              ]}
              onPress={() => setDeptModalVisible(true)}
              activeOpacity={0.75}>
              <Text
                style={
                  selectedDept
                    ? styles.selectValueText
                    : styles.selectPlaceholderText
                }
                numberOfLines={1}>
                {loadingDepartments
                  ? 'Loading departments...'
                  : selectedDept
                  ? selectedDept.department_name
                  : 'Select a department'}
              </Text>
              <Icon name="chevron-down" size={20} color="#64748B" />
            </TouchableOpacity>
            {errors.department_id ? (
              <Text style={styles.errorText}>{errors.department_id}</Text>
            ) : null}

            {/* Submit Button inside Form Card matching Web */}
            <TouchableOpacity
              style={[
                styles.submitBtn,
                submitting ? styles.submitBtnDisabled : undefined,
              ]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.85}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>Register Doctor</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Country Picker Sheet */}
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
            {DOCTOR_COUNTRY_OPTIONS.map(c => {
              const isSelected = c.code === selectedCountry.code;
              return (
                <TouchableOpacity
                  key={c.code}
                  style={[
                    styles.sheetOption,
                    isSelected ? styles.sheetOptionSelected : undefined,
                  ]}
                  onPress={() => {
                    setSelectedCountry(c);
                    setCountryModalVisible(false);
                  }}>
                  <Text style={styles.sheetOptionText}>
                    {c.name} (+{c.callingCode})
                  </Text>
                  {isSelected ? (
                    <Icon name="check-circle" size={19} color="#007B8E" />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* Department Picker Sheet */}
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
                const isSelected = dept._id === selectedDeptId;
                return (
                  <TouchableOpacity
                    key={dept._id}
                    style={[
                      styles.sheetOption,
                      isSelected ? styles.sheetOptionSelected : undefined,
                    ]}
                    onPress={() => {
                      setSelectedDeptId(dept._id);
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7F9',
  },
  flexOne: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 12,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextCol: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  spacedLabel: {
    marginTop: 13,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
    letterSpacing: 0.4,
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
  passwordBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  passwordInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 10,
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
    color: '#64748B',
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
  submitBtn: {
    marginTop: 22,
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.65,
  },
  submitBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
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
