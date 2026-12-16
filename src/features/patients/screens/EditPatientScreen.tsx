/**
 * EditPatientScreen
 *
 * Full patient profile editor matching web updatePatient.tsx and backend
 * POST /patient/update/:patientId (`multipart/form-data`).
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {
  getGovSchemeEnabled,
  getOrgLocations,
  getPatientById,
  updatePatientProfile,
  type OrgLocation,
} from '@/features/patients/api/patientRepository';
import TransportationSupportCard from '@/features/patients/components/TransportationSupportCard';
import {
  COUNTRIES,
  calculateAgeFromDob,
  captureCroppedPhotoWithCamera,
  cleanTempCroppedImages,
  parsePhoneWithCountry,
  pickCroppedPhotoFromGallery,
  type CountryOption,
  type SelectedPhotoFile,
} from '@/features/patients/utils/patientFormHelpers';
import type { RootStackParamList } from '@/app/navigation/types';

type EditPatientRouteProp = RouteProp<RootStackParamList, 'EditPatient'>;

const GENDER_OPTIONS = ['Male', 'Female', 'Transgender'] as const;
const GUARDIAN_RELATIONS = [
  'Father',
  'Mother',
  'Wife',
  'Brother',
  'Sister',
  'Child',
  'Other',
] as const;
const WITNESS_RELATIONS = [
  'Mother',
  'Father',
  'Brother',
  'Sister',
  'Wife',
  'Child',
  'Guardian',
  'Friend',
  'Other',
] as const;
const STATE_OPTIONS = ['Maharashtra', 'Karnataka'] as const;
const CASTE_OPTIONS = ['General', 'OBC', 'SC', 'ST', 'Other'] as const;
const MARITAL_STATUS_OPTIONS = [
  'Unmarried',
  'Married',
  'Divorced',
  'Widowed',
] as const;
const ID_CARD_TYPES = [
  { label: 'Aadhar', value: 'AADHAR' },
  { label: 'PAN', value: 'PAN' },
] as const;
const PRIOR_TREATMENT_SUGGESTIONS = ['Ayush Institute For Addiction Management'];

type OptionPickerState =
  | {
    title: string;
    options: { label: string; value: string }[];
    selected: string;
    onSelect: (val: string) => void;
  }
  | null;

function todayLocalYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadableDob(ymd: string): string {
  if (!ymd) return '';
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function EditPatientScreen() {
  const route = useRoute<EditPatientRouteProp>();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { patientId, patientName } = route.params;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Photos
  const [patientPhotoPreview, setPatientPhotoPreview] = useState<string | null>(
    null,
  );
  const [newPatientPhoto, setNewPatientPhoto] =
    useState<SelectedPhotoFile | null>(null);
  const [witnessPhotoPreview, setWitnessPhotoPreview] = useState<string | null>(
    null,
  );
  const [newWitnessPhoto, setNewWitnessPhoto] =
    useState<SelectedPhotoFile | null>(null);

  // Personal Details
  const [uhid, setUhid] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [email, setEmail] = useState('');

  // Phones + Guardians
  const [phoneCountry, setPhoneCountry] = useState<CountryOption>(COUNTRIES[0]);
  const [phone, setPhone] = useState('');
  const [g1Country, setG1Country] = useState<CountryOption>(COUNTRIES[0]);
  const [g1Phone, setG1Phone] = useState('');
  const [g1Relation, setG1Relation] = useState('');
  const [g1OtherRelation, setG1OtherRelation] = useState('');
  const [g2Country, setG2Country] = useState<CountryOption>(COUNTRIES[0]);
  const [g2Phone, setG2Phone] = useState('');
  const [g2Relation, setG2Relation] = useState('');
  const [g2OtherRelation, setG2OtherRelation] = useState('');

  // Gov scheme & transport
  const [govSchemeEnabled, setGovSchemeEnabled] = useState(false);
  const [isGovScheme, setIsGovScheme] = useState(false);
  const [govSchemeId, setGovSchemeId] = useState('');
  const [transportationSupport, setTransportationSupport] = useState(false);

  // Location
  const [locations, setLocations] = useState<OrgLocation[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<OrgLocation | null>(
    null,
  );

  // Address
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [stateVal, setStateVal] = useState('Maharashtra');
  const [zip, setZip] = useState('');
  const [countryVal, setCountryVal] = useState('India');

  // Demographics & Legal & Financial
  const [education, setEducation] = useState('');
  const [caste, setCaste] = useState('');
  const [otherCaste, setOtherCaste] = useState('');
  const [occupation, setOccupation] = useState('');
  const [maritalStatus, setMaritalStatus] = useState('');
  const [iCardType, setICardType] = useState('AADHAR');
  const [iCardNumber, setICardNumber] = useState('');
  const [annualIncome, setAnnualIncome] = useState('');

  // Witness & Medical History
  const [witnessName, setWitnessName] = useState('');
  const [witnessRelation, setWitnessRelation] = useState('');
  const [witnessOtherRelation, setWitnessOtherRelation] = useState('');
  const [treatmentDays, setTreatmentDays] = useState('');
  const [priorTreatment, setPriorTreatment] = useState('');

  // Modals (mutually exclusive — zero concurrent RN Modals on Android)
  const [optionPicker, setOptionPicker] = useState<OptionPickerState>(null);
  const [dobPickerOpen, setDobPickerOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [p, locs, govEnabled] = await Promise.all([
        getPatientById(patientId),
        getOrgLocations(),
        getGovSchemeEnabled(),
      ]);
      setLocations(locs);
      setGovSchemeEnabled(govEnabled);

      if (!p) {
        Alert.alert('Not Found', 'Could not load patient record.');
        navigation.goBack();
        return;
      }

      setPatientPhotoPreview(p.patient_image || null);
      setWitnessPhotoPreview(p.witness_photo_url || null);
      setUhid(p.UHID || '');
      setFirstName(p.patient_first_name || '');
      setMiddleName(p.patient_middle_name || '');
      setLastName(p.patient_last_name || '');

      let formattedDob = '';
      if (p.date_of_birth) {
        const dt = new Date(p.date_of_birth);
        if (!Number.isNaN(dt.getTime())) {
          formattedDob = dt.toISOString().split('T')[0];
        }
      }
      setDob(formattedDob);
      setAge(
        formattedDob
          ? calculateAgeFromDob(formattedDob)
          : p.patient_age !== undefined && p.patient_age !== null
            ? String(p.patient_age)
            : '',
      );
      setGender(p.gender || p.patient_gender || '');
      setEmail(p.patient_email || '');

      const pPhone = parsePhoneWithCountry(p.patient_phone);
      setPhoneCountry(pPhone.country);
      setPhone(pPhone.localNumber);

      const pG1 = parsePhoneWithCountry(p.guardian_phone);
      setG1Country(pG1.country);
      setG1Phone(pG1.localNumber);

      const pG2 = parsePhoneWithCountry(p.guardian_phone_2);
      setG2Country(pG2.country);
      setG2Phone(pG2.localNumber);

      const stdG = GUARDIAN_RELATIONS.filter(x => x !== 'Other') as string[];
      if (p.guardian_relation && !stdG.includes(p.guardian_relation)) {
        setG1Relation('Other');
        setG1OtherRelation(p.guardian_relation);
      } else {
        setG1Relation(p.guardian_relation || '');
        setG1OtherRelation('');
      }

      if (p.guardian_relation_2 && !stdG.includes(p.guardian_relation_2)) {
        setG2Relation('Other');
        setG2OtherRelation(p.guardian_relation_2);
      } else {
        setG2Relation(p.guardian_relation_2 || '');
        setG2OtherRelation('');
      }

      const stdW = WITNESS_RELATIONS.filter(x => x !== 'Other') as string[];
      if (p.witness_relationship && !stdW.includes(p.witness_relationship)) {
        setWitnessRelation('Other');
        setWitnessOtherRelation(p.witness_relationship);
      } else {
        setWitnessRelation(p.witness_relationship || '');
        setWitnessOtherRelation('');
      }

      setIsGovScheme(Boolean(p.is_gov_scheme));
      setGovSchemeId(p.gov_scheme_id || '');
      setTransportationSupport(Boolean(p.transportation_support));

      if (locs.length > 0) {
        const matchedLoc =
          locs.find(l => l._id === p.location_id) ||
          locs.find(l => l.name === p.location_name) ||
          null;
        setSelectedLocation(matchedLoc);
      }

      setStreet(p.address?.street || '');
      setCity(p.address?.city || '');
      setStateVal(p.address?.state || 'Maharashtra');
      setZip(p.address?.zip || '');
      setCountryVal(p.address?.country || 'India');

      setEducation(p.education || '');
      const stdCastes = ['General', 'OBC', 'SC', 'ST'];
      if (p.caste && !stdCastes.includes(p.caste)) {
        setCaste('Other');
        setOtherCaste(p.caste);
      } else {
        setCaste(p.caste || '');
        setOtherCaste('');
      }
      setOccupation(p.occupation || '');
      setMaritalStatus(p.marital_status || p.patient_marital_status || '');
      setICardType(p.identity_card?.type || 'AADHAR');
      setICardNumber(p.identity_card?.number || '');
      setAnnualIncome(p.annual_income || '');
      setWitnessName(p.witness_name || '');
      setTreatmentDays(
        p.treatment_days !== undefined && p.treatment_days !== null
          ? String(p.treatment_days)
          : '',
      );
      setPriorTreatment(p.prior_treatment || '');
    } catch (err) {
      console.error('Failed loading patient for edit:', err);
      Alert.alert('Load Error', 'Unable to fetch patient details.');
    } finally {
      setLoading(false);
    }
  }, [patientId, navigation]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePickPhoto = async (
    target: 'patient' | 'witness',
    source: 'gallery' | 'camera',
  ) => {
    const file =
      source === 'gallery'
        ? await pickCroppedPhotoFromGallery(target)
        : await captureCroppedPhotoWithCamera(
          target,
          `HealTrack Rehab needs camera access to capture a ${target} photo.`,
        );
    if (!file) return;
    if (target === 'patient') {
      setNewPatientPhoto(file);
      setPatientPhotoPreview(file.uri);
    } else {
      setNewWitnessPhoto(file);
      setWitnessPhotoPreview(file.uri);
    }
  };

  const openCountryPicker = (
    current: CountryOption,
    onSelect: (c: CountryOption) => void,
  ) => {
    setOptionPicker({
      title: 'Select Country Code',
      options: COUNTRIES.map(c => ({
        label: `${c.flag}  ${c.name} (+${c.callingCode})`,
        value: c.code,
      })),
      selected: current.code,
      onSelect: code => {
        const matched = COUNTRIES.find(c => c.code === code);
        if (matched) onSelect(matched);
      },
    });
  };

  const handleSave = async () => {
    if (!firstName.trim()) {
      Alert.alert('Validation Error', 'First Name is required.');
      return;
    }
    if (!lastName.trim()) {
      Alert.alert('Validation Error', 'Last Name is required.');
      return;
    }
    if (!dob.trim()) {
      Alert.alert('Validation Error', 'Date of Birth is required.');
      return;
    }
    if (!age.trim() || Number.isNaN(Number(age))) {
      Alert.alert('Validation Error', 'Valid Age is required.');
      return;
    }
    if (!gender.trim()) {
      Alert.alert('Validation Error', 'Gender is required.');
      return;
    }

    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      Alert.alert(
        'Validation Error',
        'Please enter a valid 10-digit patient phone number.',
      );
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      Alert.alert('Validation Error', 'Please enter a valid email address.');
      return;
    }

    const cleanG1 = g1Phone.replace(/\D/g, '');
    if (cleanG1 && cleanG1.length !== 10) {
      Alert.alert(
        'Validation Error',
        'Guardian 1 phone number must be 10 digits.',
      );
      return;
    }
    const cleanG2 = g2Phone.replace(/\D/g, '');
    if (cleanG2 && cleanG2.length !== 10) {
      Alert.alert(
        'Validation Error',
        'Guardian 2 phone number must be 10 digits.',
      );
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('patient_first_name', firstName.trim());
      if (middleName.trim()) {
        formData.append('patient_middle_name', middleName.trim());
      }
      formData.append('patient_last_name', lastName.trim());
      formData.append('date_of_birth', dob.trim());
      formData.append('patient_age', age.trim());
      formData.append('gender', gender.trim());
      if (email.trim()) formData.append('patient_email', email.trim());
      formData.append(
        'patient_phone',
        `+${phoneCountry.callingCode}${cleanPhone}`,
      );

      if (cleanG1) {
        formData.append(
          'guardian_phone',
          `+${g1Country.callingCode}${cleanG1}`,
        );
      }
      if (cleanG2) {
        formData.append(
          'guardian_phone_2',
          `+${g2Country.callingCode}${cleanG2}`,
        );
      }

      const finalG1Rel =
        g1Relation === 'Other' ? g1OtherRelation.trim() : g1Relation;
      if (finalG1Rel) formData.append('guardian_relation', finalG1Rel);

      const finalG2Rel =
        g2Relation === 'Other' ? g2OtherRelation.trim() : g2Relation;
      if (finalG2Rel) formData.append('guardian_relation_2', finalG2Rel);

      const finalWitnessRel =
        witnessRelation === 'Other'
          ? witnessOtherRelation.trim()
          : witnessRelation;
      if (finalWitnessRel) {
        formData.append('witness_relationship', finalWitnessRel);
      }

      formData.append('address.street', street.trim());
      formData.append('address.city', city.trim());
      formData.append('address.state', stateVal.trim());
      formData.append('address.zip', zip.trim());
      formData.append('address.country', countryVal.trim());

      const finalCaste = caste === 'Other' ? otherCaste.trim() : caste;
      if (finalCaste) formData.append('caste', finalCaste);

      if (education.trim()) formData.append('education', education.trim());
      if (occupation.trim()) formData.append('occupation', occupation.trim());
      if (maritalStatus.trim()) {
        formData.append('marital_status', maritalStatus.trim());
      }

      formData.append('identity_card.type', iCardType || 'AADHAR');
      if (iCardNumber.trim()) {
        formData.append('identity_card.number', iCardNumber.trim());
      }
      if (annualIncome.trim()) {
        formData.append('annual_income', annualIncome.trim());
      }
      if (witnessName.trim()) {
        formData.append('witness_name', witnessName.trim());
      }
      if (treatmentDays.trim()) {
        formData.append('treatment_days', treatmentDays.trim());
      }
      if (priorTreatment.trim()) {
        formData.append('prior_treatment', priorTreatment.trim());
      }

      if (selectedLocation) {
        formData.append('location_id', selectedLocation._id);
        formData.append('location_name', selectedLocation.name);
      }

      formData.append('transportation_support', String(transportationSupport));

      if (govSchemeEnabled) {
        formData.append('is_gov_scheme', String(isGovScheme));
        formData.append('gov_scheme_id', isGovScheme ? govSchemeId.trim() : '');
      }

      if (newPatientPhoto) {
        formData.append('patient_image', newPatientPhoto as any);
      }
      if (newWitnessPhoto) {
        formData.append('witness_photo', newWitnessPhoto as any);
      }

      await updatePatientProfile(patientId, formData);
      cleanTempCroppedImages();
      Alert.alert('Updated', 'Patient details updated successfully.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err: any) {
      console.error('UpdatePatient failed:', err);
      Alert.alert(
        'Update Failed',
        err?.response?.data?.message ||
        err?.message ||
        'Failed to update patient profile.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName={patientName || 'Edit Patient'} />
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loaderText}>Loading patient profile...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Update Patient Profile" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, 24) + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* 1. PHOTOS CARD */}
          <View style={styles.card}>
            <SectionTitle icon="camera-account" title="Patient & Witness Photos" />

            <View style={styles.photosGrid}>
              <View style={styles.photoColumn}>
                <Text style={styles.photoLabel}>PATIENT PHOTO</Text>
                <View style={styles.photoFrame}>
                  {patientPhotoPreview ? (
                    <Image
                      source={{ uri: patientPhotoPreview }}
                      style={styles.photoImg}
                    />
                  ) : (
                    <MaterialCommunityIcons
                      name="account"
                      size={36}
                      color="#94A3B8"
                    />
                  )}
                </View>
                <View style={styles.photoBtnRow}>
                  <TouchableOpacity
                    style={styles.smallPhotoBtn}
                    onPress={() => handlePickPhoto('patient', 'gallery')}>
                    <MaterialCommunityIcons
                      name="folder-image"
                      size={14}
                      color="#007B8E"
                    />
                    <Text style={styles.smallPhotoBtnText}>Upload</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.smallPhotoBtn}
                    onPress={() => handlePickPhoto('patient', 'camera')}>
                    <MaterialCommunityIcons
                      name="camera-outline"
                      size={14}
                      color="#007B8E"
                    />
                    <Text style={styles.smallPhotoBtnText}>Capture</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.photoColumn}>
                <Text style={styles.photoLabel}>WITNESS PHOTO</Text>
                <View style={styles.photoFrame}>
                  {witnessPhotoPreview ? (
                    <Image
                      source={{ uri: witnessPhotoPreview }}
                      style={styles.photoImg}
                    />
                  ) : (
                    <MaterialCommunityIcons
                      name="account-multiple"
                      size={36}
                      color="#94A3B8"
                    />
                  )}
                </View>
                <View style={styles.photoBtnRow}>
                  <TouchableOpacity
                    style={styles.smallPhotoBtn}
                    onPress={() => handlePickPhoto('witness', 'gallery')}>
                    <MaterialCommunityIcons
                      name="folder-image"
                      size={14}
                      color="#007B8E"
                    />
                    <Text style={styles.smallPhotoBtnText}>Upload</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.smallPhotoBtn}
                    onPress={() => handlePickPhoto('witness', 'camera')}>
                    <MaterialCommunityIcons
                      name="camera-outline"
                      size={14}
                      color="#007B8E"
                    />
                    <Text style={styles.smallPhotoBtnText}>Capture</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>

          {/* 2. PERSONAL DETAILS */}
          <View style={styles.card}>
            <SectionTitle icon="card-account-details-outline" title="Personal Details" />

            <FieldLabel label="UHID" />
            <TextInput
              style={[styles.input, styles.readOnlyInput]}
              value={uhid}
              editable={false}
              placeholder="UHID"
              placeholderTextColor="#94A3B8"
            />

            <View style={styles.twoCol}>
              <View style={styles.colItem}>
                <FieldLabel label="FIRST NAME" required />
                <TextInput
                  style={styles.input}
                  value={firstName}
                  onChangeText={setFirstName}
                  placeholder="First name"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <View style={styles.colItem}>
                <FieldLabel label="MIDDLE NAME" />
                <TextInput
                  style={styles.input}
                  value={middleName}
                  onChangeText={setMiddleName}
                  placeholder="Middle name"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <FieldLabel label="LAST NAME" required />
            <TextInput
              style={styles.input}
              value={lastName}
              onChangeText={setLastName}
              placeholder="Last name"
              placeholderTextColor="#94A3B8"
            />

            <View style={styles.twoCol}>
              <View style={styles.colItem}>
                <FieldLabel label="DATE OF BIRTH" required />
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setDobPickerOpen(true)}>
                  <Text
                    style={[
                      styles.selectText,
                      !dob && styles.selectPlaceholder,
                    ]}
                    numberOfLines={1}>
                    {dob ? formatReadableDob(dob) : 'Select DOB'}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-outline"
                    size={16}
                    color="#64748B"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.colItem}>
                <FieldLabel label="AGE" required />
                <TextInput
                  style={styles.input}
                  value={age}
                  onChangeText={setAge}
                  keyboardType="numeric"
                  placeholder="Age"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <FieldLabel label="GENDER" required />
            <SelectField
              value={gender}
              placeholder="Select Gender"
              onPress={() =>
                setOptionPicker({
                  title: 'Select Gender',
                  options: GENDER_OPTIONS.map(g => ({ label: g, value: g })),
                  selected: gender,
                  onSelect: setGender,
                })
              }
            />

            <FieldLabel label="EMAIL ADDRESS" />
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="Email address"
              placeholderTextColor="#94A3B8"
            />

            <PhoneField
              label="PHONE NUMBER"
              required
              country={phoneCountry}
              value={phone}
              onChangeValue={v => setPhone(v.replace(/\D/g, '').slice(0, 10))}
              onPickCountry={() => openCountryPicker(phoneCountry, setPhoneCountry)}
            />

            <PhoneField
              label="GUARDIAN PHONE 1"
              country={g1Country}
              value={g1Phone}
              onChangeValue={v => setG1Phone(v.replace(/\D/g, '').slice(0, 10))}
              onPickCountry={() => openCountryPicker(g1Country, setG1Country)}
            />

            <FieldLabel label="GUARDIAN 1 RELATION" />
            <SelectField
              value={g1Relation}
              placeholder="Select Relation"
              onPress={() =>
                setOptionPicker({
                  title: 'Guardian 1 Relation',
                  options: GUARDIAN_RELATIONS.map(r => ({ label: r, value: r })),
                  selected: g1Relation,
                  onSelect: setG1Relation,
                })
              }
            />
            {g1Relation === 'Other' ? (
              <TextInput
                style={styles.input}
                value={g1OtherRelation}
                onChangeText={setG1OtherRelation}
                placeholder="Specify Relation"
                placeholderTextColor="#94A3B8"
              />
            ) : null}

            <PhoneField
              label="GUARDIAN PHONE 2"
              country={g2Country}
              value={g2Phone}
              onChangeValue={v => setG2Phone(v.replace(/\D/g, '').slice(0, 10))}
              onPickCountry={() => openCountryPicker(g2Country, setG2Country)}
              placeholder="Optional"
            />

            <FieldLabel label="GUARDIAN 2 RELATION" />
            <SelectField
              value={g2Relation}
              placeholder="Select Relation"
              onPress={() =>
                setOptionPicker({
                  title: 'Guardian 2 Relation',
                  options: GUARDIAN_RELATIONS.map(r => ({ label: r, value: r })),
                  selected: g2Relation,
                  onSelect: setG2Relation,
                })
              }
            />
            {g2Relation === 'Other' ? (
              <TextInput
                style={styles.input}
                value={g2OtherRelation}
                onChangeText={setG2OtherRelation}
                placeholder="Specify Relation"
                placeholderTextColor="#94A3B8"
              />
            ) : null}

            {locations.length > 0 ? (
              <>
                <FieldLabel label="FACILITY LOCATION" />
                <SelectField
                  value={selectedLocation?.name || ''}
                  placeholder="Select Facility Location"
                  onPress={() =>
                    setOptionPicker({
                      title: 'Facility Location',
                      options: locations.map(l => ({
                        label: l.name,
                        value: l._id,
                      })),
                      selected: selectedLocation?._id || '',
                      onSelect: locId => {
                        const found = locations.find(l => l._id === locId);
                        if (found) setSelectedLocation(found);
                      },
                    })
                  }
                />
              </>
            ) : null}

            <TransportationSupportCard
              value={transportationSupport}
              onValueChange={setTransportationSupport}
              disabled={saving}
              style={styles.transportSpacing}
            />

            {govSchemeEnabled ? (
              <View style={styles.govSchemeBox}>
                <View style={styles.govSchemeSwitchRow}>
                  <Text style={styles.govSchemeLabel}>
                    GOVERNMENT SCHEME (NMBA / IRCA)
                  </Text>
                  <Switch
                    value={isGovScheme}
                    onValueChange={checked => {
                      setIsGovScheme(checked);
                      if (!checked) setGovSchemeId('');
                    }}
                    trackColor={{ false: '#CBD5E1', true: '#80CDD8' }}
                    thumbColor={isGovScheme ? '#007B8E' : '#F8FAFC'}
                  />
                </View>
                {isGovScheme ? (
                  <TextInput
                    style={[styles.input, styles.govSchemeInput]}
                    value={govSchemeId}
                    onChangeText={setGovSchemeId}
                    placeholder="Government Scheme ID"
                    placeholderTextColor="#94A3B8"
                  />
                ) : null}
              </View>
            ) : null}
          </View>

          {/* 3. ADDRESS DETAILS */}
          <View style={styles.card}>
            <SectionTitle icon="map-marker-outline" title="Address Details" />
            <FieldLabel label="STREET" />
            <TextInput
              style={styles.input}
              value={street}
              onChangeText={setStreet}
              placeholder="Street / Locality"
              placeholderTextColor="#94A3B8"
            />
            <View style={styles.twoCol}>
              <View style={styles.colItem}>
                <FieldLabel label="CITY" />
                <TextInput
                  style={styles.input}
                  value={city}
                  onChangeText={setCity}
                  placeholder="City"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <View style={styles.colItem}>
                <FieldLabel label="STATE" />
                <SelectField
                  value={stateVal}
                  placeholder="Select State"
                  onPress={() =>
                    setOptionPicker({
                      title: 'Select State',
                      options: STATE_OPTIONS.map(s => ({ label: s, value: s })),
                      selected: stateVal,
                      onSelect: setStateVal,
                    })
                  }
                />
              </View>
            </View>
            <View style={styles.twoCol}>
              <View style={styles.colItem}>
                <FieldLabel label="ZIP / PIN CODE" />
                <TextInput
                  style={styles.input}
                  value={zip}
                  onChangeText={setZip}
                  keyboardType="numeric"
                  placeholder="PIN code"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <View style={styles.colItem}>
                <FieldLabel label="COUNTRY" />
                <TextInput
                  style={styles.input}
                  value={countryVal}
                  onChangeText={setCountryVal}
                  placeholder="Country"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>
          </View>

          {/* 4. SOCIO-DEMOGRAPHIC & IDENTITY & FINANCIAL */}
          <View style={styles.card}>
            <SectionTitle icon="account-group-outline" title="Demographics & Legal" />

            <View style={styles.twoCol}>
              <View style={styles.colItem}>
                <FieldLabel label="EDUCATION" />
                <TextInput
                  style={styles.input}
                  value={education}
                  onChangeText={setEducation}
                  placeholder="Education"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <View style={styles.colItem}>
                <FieldLabel label="OCCUPATION" />
                <TextInput
                  style={styles.input}
                  value={occupation}
                  onChangeText={setOccupation}
                  placeholder="Occupation"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.colItem}>
                <FieldLabel label="CASTE / CATEGORY" />
                <SelectField
                  value={caste}
                  placeholder="Select Category"
                  onPress={() =>
                    setOptionPicker({
                      title: 'Caste / Category',
                      options: CASTE_OPTIONS.map(c => ({ label: c, value: c })),
                      selected: caste,
                      onSelect: setCaste,
                    })
                  }
                />
              </View>
              <View style={styles.colItem}>
                <FieldLabel label="MARITAL STATUS" />
                <SelectField
                  value={maritalStatus}
                  placeholder="Select"
                  onPress={() =>
                    setOptionPicker({
                      title: 'Marital Status',
                      options: MARITAL_STATUS_OPTIONS.map(m => ({
                        label: m,
                        value: m,
                      })),
                      selected: maritalStatus,
                      onSelect: setMaritalStatus,
                    })
                  }
                />
              </View>
            </View>

            {caste === 'Other' ? (
              <TextInput
                style={styles.input}
                value={otherCaste}
                onChangeText={setOtherCaste}
                placeholder="Specify Category"
                placeholderTextColor="#94A3B8"
              />
            ) : null}

            <View style={styles.twoCol}>
              <View style={styles.colItem}>
                <FieldLabel label="IDENTITY CARD" />
                <SelectField
                  value={
                    ID_CARD_TYPES.find(t => t.value === iCardType)?.label ||
                    iCardType
                  }
                  placeholder="Select ID"
                  onPress={() =>
                    setOptionPicker({
                      title: 'Identity Card Type',
                      options: ID_CARD_TYPES.map(t => ({
                        label: t.label,
                        value: t.value,
                      })),
                      selected: iCardType,
                      onSelect: setICardType,
                    })
                  }
                />
              </View>
              <View style={styles.colItem}>
                <FieldLabel label="IDENTITY NUMBER" />
                <TextInput
                  style={styles.input}
                  value={iCardNumber}
                  onChangeText={setICardNumber}
                  placeholder="XXXX-XXXX-XXXX"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            <FieldLabel label="ANNUAL INCOME (EST. ₹)" />
            <TextInput
              style={styles.input}
              value={annualIncome}
              onChangeText={setAnnualIncome}
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
            />
          </View>

          {/* 5. WITNESS & MEDICAL HISTORY */}
          <View style={styles.card}>
            <SectionTitle icon="clipboard-check-outline" title="Witness & Medical Context" />

            <FieldLabel label="WITNESS NAME" />
            <TextInput
              style={styles.input}
              value={witnessName}
              onChangeText={setWitnessName}
              placeholder="Witness full name"
              placeholderTextColor="#94A3B8"
            />

            <FieldLabel label="WITNESS RELATIONSHIP" />
            <SelectField
              value={witnessRelation}
              placeholder="Select Relationship"
              onPress={() =>
                setOptionPicker({
                  title: 'Witness Relationship',
                  options: WITNESS_RELATIONS.map(w => ({ label: w, value: w })),
                  selected: witnessRelation,
                  onSelect: setWitnessRelation,
                })
              }
            />
            {witnessRelation === 'Other' ? (
              <TextInput
                style={styles.input}
                value={witnessOtherRelation}
                onChangeText={setWitnessOtherRelation}
                placeholder="Specify Relationship"
                placeholderTextColor="#94A3B8"
              />
            ) : null}

            <FieldLabel label="TREATMENT DAYS" />
            <TextInput
              style={styles.input}
              value={treatmentDays}
              onChangeText={setTreatmentDays}
              keyboardType="numeric"
              placeholder="e.g. 30"
              placeholderTextColor="#94A3B8"
            />

            <FieldLabel label="PRIOR TREATMENT / ALLERGIES" />
            <TextInput
              style={styles.input}
              value={priorTreatment}
              onChangeText={setPriorTreatment}
              placeholder="Search or type prior treatment..."
              placeholderTextColor="#94A3B8"
            />
            <View style={styles.suggestionsWrap}>
              {PRIOR_TREATMENT_SUGGESTIONS.map(sug => (
                <TouchableOpacity
                  key={sug}
                  style={styles.suggestionChip}
                  onPress={() => setPriorTreatment(sug)}>
                  <Text style={styles.suggestionChipText}>+ {sug}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* FOOTER SAVE / CANCEL */}
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={styles.discardBtn}
              disabled={saving}
              onPress={() => navigation.goBack()}>
              <Text style={styles.discardBtnText}>Discard</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && styles.btnDisabled]}
              disabled={saving}
              onPress={handleSave}>
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialCommunityIcons
                    name="check-circle-outline"
                    size={18}
                    color="#FFFFFF"
                  />
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Single unified dropdown selector modal */}
      <Modal
        visible={optionPicker !== null}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setOptionPicker(null)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setOptionPicker(null)}>
          <Pressable style={styles.pickerCard} onPress={() => { }}>
            <View style={styles.pickerHeader}>
              <Text style={styles.pickerTitle}>{optionPicker?.title}</Text>
              <TouchableOpacity onPress={() => setOptionPicker(null)}>
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.pickerScroll}>
              {optionPicker?.options.map(opt => {
                const active = opt.value === optionPicker.selected;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.pickerOption,
                      active && styles.pickerOptionActive,
                    ]}
                    onPress={() => {
                      optionPicker.onSelect(opt.value);
                      setOptionPicker(null);
                    }}>
                    <Text
                      style={[
                        styles.pickerOptionText,
                        active && styles.pickerOptionTextActive,
                      ]}>
                      {opt.label}
                    </Text>
                    {active ? (
                      <MaterialCommunityIcons
                        name="check"
                        size={18}
                        color="#007B8E"
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <CalendarPickerModal
        visible={dobPickerOpen}
        theme="light"
        title="Select Date of Birth"
        initialDate={dob || '1990-01-01'}
        maxDate={todayLocalYMD()}
        onSelectDate={dateStr => {
          setDob(dateStr);
          setAge(calculateAgeFromDob(dateStr));
          setDobPickerOpen(false);
        }}
        onClose={() => setDobPickerOpen(false)}
      />
    </View>
  );
}

function SectionTitle({ icon, title }: { icon: string; title: string }) {
  return (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionIconBadge}>
        <MaterialCommunityIcons name={icon} size={17} color="#007B8E" />
      </View>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

function FieldLabel({ label, required }: { label: string; required?: boolean }) {
  return (
    <Text style={styles.fieldLabel}>
      {label}
      {required ? <Text style={styles.reqStar}> *</Text> : null}
    </Text>
  );
}

function SelectField({
  value,
  placeholder,
  onPress,
}: {
  value: string;
  placeholder: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.selectBox} onPress={onPress}>
      <Text
        style={[styles.selectText, !value && styles.selectPlaceholder]}
        numberOfLines={1}>
        {value || placeholder}
      </Text>
      <MaterialCommunityIcons name="chevron-down" size={18} color="#64748B" />
    </TouchableOpacity>
  );
}

function PhoneField({
  label,
  required,
  country,
  value,
  onChangeValue,
  onPickCountry,
  placeholder,
}: {
  label: string;
  required?: boolean;
  country: CountryOption;
  value: string;
  onChangeValue: (v: string) => void;
  onPickCountry: () => void;
  placeholder?: string;
}) {
  return (
    <>
      <FieldLabel label={label} required={required} />
      <View style={styles.phoneRow}>
        <TouchableOpacity style={styles.countryBtn} onPress={onPickCountry}>
          <Text style={styles.countryFlag}>{country.flag}</Text>
          <Text style={styles.countryCode}>+{country.callingCode}</Text>
          <MaterialCommunityIcons
            name="chevron-down"
            size={15}
            color="#64748B"
          />
        </TouchableOpacity>
        <TextInput
          style={styles.phoneInput}
          value={value}
          onChangeText={onChangeValue}
          keyboardType="phone-pad"
          maxLength={10}
          placeholder={placeholder || '10-digit number'}
          placeholderTextColor="#94A3B8"
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7F9',
  },
  flex: {
    flex: 1,
  },
  loaderCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  loaderText: {
    fontSize: 13.5,
    color: '#64748B',
  },
  scrollContent: {
    padding: 14,
    gap: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  sectionIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: '#E6F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  photosGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  photoColumn: {
    flex: 1,
    alignItems: 'center',
  },
  photoLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 8,
    letterSpacing: 0.4,
  },
  photoFrame: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: 10,
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: 6,
  },
  smallPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F0FAFB',
    borderWidth: 1,
    borderColor: '#BBE4EA',
  },
  smallPhotoBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#007B8E',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.4,
    marginBottom: 5,
  },
  reqStar: {
    color: '#EF4444',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    marginBottom: 12,
  },
  readOnlyInput: {
    backgroundColor: '#F1F5F9',
    color: '#64748B',
  },
  transportSpacing: {
    marginBottom: 12,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#F8FAFC',
    marginBottom: 12,
  },
  selectText: {
    fontSize: 14,
    color: '#0F172A',
    flex: 1,
  },
  selectPlaceholder: {
    color: '#94A3B8',
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  colItem: {
    flex: 1,
  },
  phoneRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    marginBottom: 12,
    overflow: 'hidden',
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    backgroundColor: '#EEF2F6',
    borderRightWidth: 1,
    borderRightColor: '#CBD5E1',
  },
  countryFlag: {
    fontSize: 14,
  },
  countryCode: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  phoneInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  govSchemeBox: {
    backgroundColor: '#F0FAFB',
    borderWidth: 1,
    borderColor: '#BBE4EA',
    borderRadius: 10,
    padding: 12,
    marginTop: 2,
  },
  govSchemeSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  govSchemeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
    flex: 1,
  },
  govSchemeInput: {
    marginTop: 8,
    marginBottom: 0,
  },
  suggestionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: -4,
  },
  suggestionChip: {
    backgroundColor: '#E6F4F6',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  suggestionChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#007B8E',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  discardBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  discardBtnText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#475569',
  },
  saveBtn: {
    flex: 1.8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: '#007B8E',
  },
  saveBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.65,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  pickerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    width: '100%',
    maxWidth: 380,
    maxHeight: '72%',
    overflow: 'hidden',
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  pickerTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  pickerScroll: {
    paddingVertical: 6,
  },
  pickerOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  pickerOptionActive: {
    backgroundColor: '#F0FAFB',
  },
  pickerOptionText: {
    fontSize: 14,
    color: '#0F172A',
  },
  pickerOptionTextActive: {
    fontWeight: '700',
    color: '#007B8E',
  },
});
