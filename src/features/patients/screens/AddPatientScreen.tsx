import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {
  getGovSchemeEnabled,
  getOrgLocations,
  registerPatient,
  type OrgLocation,
} from '@/features/patients/api/patientRepository';
import TransportationSupportCard from '@/features/patients/components/TransportationSupportCard';
import {
  COUNTRIES,
  captureCroppedPhotoWithCamera,
  cleanTempCroppedImages,
  pickCroppedPhotoFromGallery,
  type CountryOption,
  type SelectedPhotoFile,
} from '@/features/patients/utils/patientFormHelpers';
import type { RootStackParamList } from '@/app/navigation/types';

function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

const REFERRAL_SOURCES = [
  'Social Media',
  'Ex Client',
  'Self',
  'Family',
  'Awareness Program',
  'Other',
];

const SOCIAL_MEDIA_PLATFORMS = [
  'Instagram',
  'Facebook',
  'WhatsApp',
  'YouTube',
  'Google',
];

export default function AddPatientScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();

  // Form Fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<CountryOption>(COUNTRIES[0]);
  const [registrationDate, setRegistrationDate] = useState(() => {
    return getLocalDateString(); // YYYY-MM-DD
  });
  const [referralSource, setReferralSource] = useState('');
  const [referralDetails, setReferralDetails] = useState('');
  const [socialPlatform, setSocialPlatform] = useState('');
  const [transportationSupport, setTransportationSupport] = useState(false);
  const [govSchemeEnabled, setGovSchemeEnabled] = useState(false);
  const [isGovScheme, setIsGovScheme] = useState(false);

  // Photo
  const [patientImage, setPatientImage] = useState<SelectedPhotoFile | null>(null);

  // Facility Locations
  const [locations, setLocations] = useState<OrgLocation[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<OrgLocation | null>(null);
  const [defaultLocationId, setDefaultLocationId] = useState<string | null>(null);
  const [loadingLocations, setLoadingLocations] = useState(false);

  // Modals
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [facilityModalOpen, setFacilityModalOpen] = useState(false);
  const [referralModalOpen, setReferralModalOpen] = useState(false);
  const [socialModalOpen, setSocialModalOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);

  // Status & Validation
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Load preferred location, clinic locations & government scheme flag
  const loadInitialConfig = useCallback(async () => {
    setLoadingLocations(true);
    try {
      const [storedPref, locs, govEnabled] = await Promise.all([
        AsyncStorage.getItem('preferred_location'),
        getOrgLocations(),
        getGovSchemeEnabled(),
      ]);

      setGovSchemeEnabled(govEnabled);
      if (storedPref) {
        setDefaultLocationId(storedPref);
      }
      setLocations(locs);

      // Match Web HospitalLocation.tsx: only auto-select when user set a preferred default
      if (locs.length > 0 && storedPref) {
        const match = locs.find(l => l._id === storedPref);
        if (match) {
          setSelectedLocation(match);
        }
      }
    } finally {
      setLoadingLocations(false);
    }
  }, []);

  useEffect(() => {
    loadInitialConfig();
  }, [loadInitialConfig]);

  const handleSetDefaultLocation = async (loc: OrgLocation) => {
    try {
      await AsyncStorage.setItem('preferred_location', loc._id);
      setDefaultLocationId(loc._id);
      Alert.alert('Default Updated', `"${loc.name}" set as your default clinic facility.`);
    } catch {
      // ignore
    }
  };

  const openLocationInMaps = (addressLink?: string) => {
    if (addressLink) {
      Linking.openURL(addressLink).catch(() => {
        Alert.alert('Unable to open map link', addressLink);
      });
    } else {
      Alert.alert('No map link', 'No map location address configured for this facility.');
    }
  };

  // Form Validation
  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!firstName.trim()) {
      errs.firstName = 'First name is required';
    }
    if (!lastName.trim()) {
      errs.lastName = 'Last name is required';
    }

    if (email.trim() && !/\S+@\S+\.\S+/.test(email.trim())) {
      errs.email = 'Please enter a valid email address';
    }

    const cleanPhone = phone.replace(/[^0-9]/g, '');
    if (!cleanPhone) {
      errs.phone = 'Phone number is required';
    } else if (cleanPhone.length !== 10) {
      errs.phone = 'Please enter a valid 10-digit mobile number';
    }

    if (!selectedLocation && locations.length > 0) {
      errs.location = 'Facility location is required';
    }

    if (!referralSource.trim()) {
      errs.referralSource = 'Referral source is required';
    }

    const trimmedSource = referralSource.trim();
    const trimmedDetails = referralDetails.trim();
    if (trimmedSource === 'Other' && !trimmedDetails) {
      errs.referralDetails = 'Please specify the other referral source';
    } else if (
      trimmedDetails &&
      trimmedSource !== 'Social Media' &&
      trimmedSource !== 'Other' &&
      trimmedDetails.length < 5
    ) {
      errs.referralDetails = 'Referral details must be at least 5 characters long';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const resetForm = useCallback(() => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    setSelectedCountry(COUNTRIES[0]);
    setReferralSource('');
    setReferralDetails('');
    setSocialPlatform('');
    setTransportationSupport(false);
    setIsGovScheme(false);
    setSelectedLocation(
      defaultLocationId
        ? locations.find(l => l._id === defaultLocationId) || null
        : null,
    );
    setPatientImage(null);
    setRegistrationDate(getLocalDateString());
    setErrors({});
  }, [defaultLocationId, locations]);

  // Handle Registration
  const handleRegister = async () => {
    if (!validate()) {
      Alert.alert('Validation Error', 'Please complete the required fields marked with *');
      return;
    }

    setSubmitting(true);
    try {
      const cleanPhone = phone.replace(/[^0-9]/g, '');
      const fullPhone = `+${selectedCountry.callingCode}${cleanPhone}`;

      let effectiveDetails: string | undefined;
      if (referralSource === 'Social Media') {
        effectiveDetails = socialPlatform.trim() || undefined;
      } else if (referralSource === 'Self') {
        effectiveDetails = undefined;
      } else {
        effectiveDetails = referralDetails.trim() || undefined;
      }

      const res = await registerPatient({
        patient_first_name: firstName.trim(),
        patient_last_name: lastName.trim(),
        patient_email: email.trim().toLowerCase() || undefined,
        patient_phone: fullPhone,
        referral_source: referralSource.trim(),
        referral_details: effectiveDetails,
        location_name: selectedLocation?.name,
        location_id: selectedLocation?._id,
        patient_registration_date: new Date(registrationDate).toISOString(),
        is_gov_scheme: govSchemeEnabled ? isGovScheme : false,
        transportation_support: transportationSupport,
        patient_image: patientImage,
      });

      if (res.success && res.patient) {
        const newPatient = res.patient;
        cleanTempCroppedImages();
        Alert.alert(
          'Registration Successful',
          `Patient ${newPatient.patient_first_name} ${newPatient.patient_last_name} has been registered successfully.`,
          [
            {
              text: 'Register Another',
              style: 'cancel',
              onPress: resetForm,
            },
            {
              text: 'View Patient',
              onPress: () => {
                resetForm();
                navigation.navigate('PatientDetail', {
                  patientId: newPatient._id,
                  patientName: `${newPatient.patient_first_name} ${newPatient.patient_last_name}`,
                });
              },
            },
          ],
        );
      } else {
        Alert.alert('Registration Failed', res.message || 'Unable to register patient.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'A network error occurred. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectFile = async () => {
    const picked = await pickCroppedPhotoFromGallery('patient');
    if (picked) {
      setPatientImage(picked);
    }
  };

  const handleCaptureLive = async () => {
    const captured = await captureCroppedPhotoWithCamera(
      'patient',
      'HealTrack Rehab needs camera access to capture a patient identification photo.',
    );
    if (captured) {
      setPatientImage(captured);
    }
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Register Patient" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 24) + 32 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>

          {/* Compact Minimal Header Card */}
          <View style={styles.pageHeader}>
            <View style={styles.pageHeaderIconBadge}>
              <MaterialCommunityIcons name="account-plus-outline" size={20} color="#007B8E" />
            </View>
            <View style={styles.pageHeaderDivider} />
            <View style={styles.pageHeaderTextGroup}>
              <Text style={styles.pageTitle}>New Patient Registration</Text>
              <Text style={styles.pageSubtitle} numberOfLines={1}>
                Initialize patient profile & care records
              </Text>
            </View>
          </View>

          {/* 1. IDENTIFICATION PHOTO CARD (Web Left Column) */}
          <View style={styles.card}>
            <Text style={styles.photoCardHeader}>IDENTIFICATION PHOTO</Text>

            <View style={styles.dashedPhotoBox}>
              {patientImage ? (
                <View style={styles.previewWrapper}>
                  <Image source={{ uri: patientImage.uri }} style={styles.previewImage} />
                  <TouchableOpacity
                    style={styles.removeImageBadge}
                    onPress={() => setPatientImage(null)}
                    activeOpacity={0.8}>
                    <MaterialCommunityIcons name="close" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.emptyPhotoState}>
                  <MaterialCommunityIcons name="camera-plus-outline" size={38} color="#94A3B8" />
                  <Text style={styles.uploadPortraitText}>UPLOAD PORTRAIT</Text>
                </View>
              )}
            </View>

            <View style={styles.photoBtnRow}>
              <TouchableOpacity
                style={styles.photoActionButton}
                onPress={handleSelectFile}
                activeOpacity={0.75}>
                <MaterialCommunityIcons name="folder-image" size={16} color="#007B8E" />
                <Text style={styles.photoActionText}>SELECT FILE</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.photoActionButton}
                onPress={handleCaptureLive}
                activeOpacity={0.75}>
                <MaterialCommunityIcons name="camera-iris" size={16} color="#007B8E" />
                <Text style={styles.photoActionText}>Capture Live</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.photoHelperText}>
              Ensure the face is clear and centered.{'\n'}Supports JPG, PNG up to 5MB.
            </Text>
          </View>

          {/* 2. PATIENT INFORMATION CARD (Web Right Column) */}
          <View style={styles.card}>
            {/* Teal vertical accent bar + Header */}
            <View style={styles.sectionHeaderRow}>
              <View style={styles.verticalAccent} />
              <Text style={styles.sectionTitle}>Patient Information</Text>
            </View>

            {/* Name Fields */}
            <View style={styles.formRow}>
              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>
                  FIRST NAME <Text style={styles.requiredAsterisk}>*</Text>
                </Text>
                <TextInput
                  style={[styles.textInput, errors.firstName && styles.inputError]}
                  placeholder="Enter first name"
                  placeholderTextColor="#94A3B8"
                  value={firstName}
                  onChangeText={val => {
                    setFirstName(val);
                    if (errors.firstName) setErrors(prev => ({ ...prev, firstName: '' }));
                  }}
                />
                {errors.firstName ? <Text style={styles.errorText}>{errors.firstName}</Text> : null}
              </View>

              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>
                  LAST NAME <Text style={styles.requiredAsterisk}>*</Text>
                </Text>
                <TextInput
                  style={[styles.textInput, errors.lastName && styles.inputError]}
                  placeholder="Enter last name"
                  placeholderTextColor="#94A3B8"
                  value={lastName}
                  onChangeText={val => {
                    setLastName(val);
                    if (errors.lastName) setErrors(prev => ({ ...prev, lastName: '' }));
                  }}
                />
                {errors.lastName ? <Text style={styles.errorText}>{errors.lastName}</Text> : null}
              </View>
            </View>

            {/* Email Address */}
            <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
            <TextInput
              style={[styles.textInput, errors.email && styles.inputError]}
              placeholder="Enter email address"
              placeholderTextColor="#94A3B8"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={val => {
                setEmail(val);
                if (errors.email) setErrors(prev => ({ ...prev, email: '' }));
              }}
            />
            {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

            {/* Phone Number with Country Selector */}
            <Text style={styles.fieldLabel}>
              PHONE NUMBER <Text style={styles.requiredAsterisk}>*</Text>
            </Text>
            <View style={[styles.phoneInputRow, errors.phone && styles.inputError]}>
              <TouchableOpacity
                style={styles.countryDropdown}
                onPress={() => setCountryModalOpen(true)}
                activeOpacity={0.7}>
                <Text style={styles.countryFlagText}>{selectedCountry.flag}</Text>
                <Text style={styles.callingCodeText}>+{selectedCountry.callingCode}</Text>
                <MaterialCommunityIcons name="chevron-down" size={16} color="#64748B" />
              </TouchableOpacity>
              <TextInput
                style={styles.phoneInputField}
                placeholder="Enter phone number"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={val => {
                  setPhone(val);
                  if (errors.phone) setErrors(prev => ({ ...prev, phone: '' }));
                }}
              />
            </View>
            {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}

            {/* Facility Location Dropdown Field */}
            <Text style={styles.fieldLabel}>
              FACILITY LOCATION <Text style={styles.requiredAsterisk}>*</Text>
            </Text>
            <TouchableOpacity
              style={[styles.selectorField, errors.location && styles.inputError]}
              onPress={() => setFacilityModalOpen(true)}
              activeOpacity={0.75}>
              <View style={styles.selectorLeft}>
                <MaterialCommunityIcons name="hospital-building" size={20} color="#007B8E" />
                <Text
                  style={[
                    styles.selectorValueText,
                    !selectedLocation && styles.selectorPlaceholderText,
                  ]}>
                  {selectedLocation ? selectedLocation.name : 'Select a facility location...'}
                </Text>
                {selectedLocation && defaultLocationId === selectedLocation._id ? (
                  <View style={styles.defaultBadge}>
                    <Text style={styles.defaultBadgeText}>⭐ Default</Text>
                  </View>
                ) : null}
              </View>
              <MaterialCommunityIcons name="chevron-down" size={20} color="#64748B" />
            </TouchableOpacity>
            {errors.location ? <Text style={styles.errorText}>{errors.location}</Text> : null}

            {/* Registration Date Field */}
            <Text style={styles.fieldLabel}>
              REGISTRATION DATE <Text style={styles.requiredAsterisk}>*</Text>
            </Text>
            <TouchableOpacity
              style={styles.selectorField}
              onPress={() => setDateModalOpen(true)}
              activeOpacity={0.75}>
              <View style={styles.selectorLeft}>
                <MaterialCommunityIcons name="calendar-month-outline" size={20} color="#007B8E" />
                <Text style={styles.selectorValueText}>
                  {formatDisplayDate(registrationDate)}
                </Text>
              </View>
              <MaterialCommunityIcons name="calendar-edit" size={18} color="#64748B" />
            </TouchableOpacity>

            {/* Referral Source Dropdown */}
            <Text style={styles.fieldLabel}>
              REFERRAL SOURCE <Text style={styles.requiredAsterisk}>*</Text>
            </Text>
            <TouchableOpacity
              style={[styles.selectorField, errors.referralSource && styles.inputError]}
              onPress={() => setReferralModalOpen(true)}
              activeOpacity={0.75}>
              <Text
                style={[
                  styles.selectorValueText,
                  !referralSource && styles.selectorPlaceholderText,
                ]}>
                {referralSource || 'Select an option'}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={20} color="#64748B" />
            </TouchableOpacity>
            {errors.referralSource ? (
              <Text style={styles.errorText}>{errors.referralSource}</Text>
            ) : null}

            {/* Conditional Referral Details */}
            {referralSource && referralSource !== 'Self' ? (
              referralSource === 'Social Media' ? (
                <View style={styles.conditionalBlock}>
                  <Text style={styles.fieldLabel}>SOCIAL MEDIA PLATFORM</Text>
                  <TouchableOpacity
                    style={[styles.selectorField, errors.referralDetails && styles.inputError]}
                    onPress={() => setSocialModalOpen(true)}
                    activeOpacity={0.75}>
                    <Text
                      style={[
                        styles.selectorValueText,
                        !socialPlatform && styles.selectorPlaceholderText,
                      ]}>
                      {socialPlatform || 'Select a platform'}
                    </Text>
                    <MaterialCommunityIcons name="chevron-down" size={20} color="#64748B" />
                  </TouchableOpacity>
                  {errors.referralDetails ? (
                    <Text style={styles.errorText}>{errors.referralDetails}</Text>
                  ) : null}
                </View>
              ) : referralSource === 'Other' ? (
                <View style={styles.conditionalBlock}>
                  <Text style={styles.fieldLabel}>
                    SPECIFY OTHER SOURCE <Text style={styles.requiredAsterisk}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.textInput, errors.referralDetails && styles.inputError]}
                    placeholder="Enter other referral source"
                    placeholderTextColor="#94A3B8"
                    value={referralDetails}
                    onChangeText={val => {
                      setReferralDetails(val);
                      if (errors.referralDetails) {
                        setErrors(prev => ({ ...prev, referralDetails: '' }));
                      }
                    }}
                  />
                  {errors.referralDetails ? (
                    <Text style={styles.errorText}>{errors.referralDetails}</Text>
                  ) : null}
                </View>
              ) : (
                <View style={styles.conditionalBlock}>
                  <Text style={styles.fieldLabel}>
                    REFERRAL DETAILS{' '}
                    <Text style={styles.optionalSubLabel}>(optional, minimum 5 characters if provided)</Text>
                  </Text>
                  <TextInput
                    style={[styles.textInput, styles.textArea, errors.referralDetails && styles.inputError]}
                    placeholder={`Please provide details about your ${referralSource.toLowerCase()} (optional, minimum 5 characters if provided)`}
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={3}
                    value={referralDetails}
                    onChangeText={val => {
                      setReferralDetails(val);
                      if (errors.referralDetails) {
                        setErrors(prev => ({ ...prev, referralDetails: '' }));
                      }
                    }}
                  />
                  {errors.referralDetails ? (
                    <Text style={styles.errorText}>{errors.referralDetails}</Text>
                  ) : null}
                </View>
              )
            ) : null}

            {/* Transportation Support Toggle Card */}
            <TransportationSupportCard
              value={transportationSupport}
              onValueChange={setTransportationSupport}
              disabled={submitting}
              style={styles.transportSpacing}
            />

            {/* Registered under Government Scheme (only shown to gov de-addiction orgs) */}
            {govSchemeEnabled ? (
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={submitting}
                accessibilityRole="checkbox"
                accessibilityState={{checked: isGovScheme}}
                onPress={() => setIsGovScheme(prev => !prev)}
                style={styles.govSchemeCheckboxRow}>
                <MaterialCommunityIcons
                  name={isGovScheme ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={20}
                  color={isGovScheme ? '#007B8E' : '#64748B'}
                />
                <Text style={styles.govSchemeLabel}>
                  REGISTERED UNDER GOVERNMENT SCHEME (NMBA / IRCA)
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* 3. DUAL ACTION BUTTONS (Web Footer: Cancel & Register Patient) */}
          <View style={styles.actionBtnRow}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => navigation.goBack()}
              activeOpacity={0.8}
              disabled={submitting}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
              onPress={handleRegister}
              disabled={submitting}
              activeOpacity={0.85}>
              {submitting ? (
                <View style={styles.btnLoadingRow}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.submitButtonText}>Registering...</Text>
                </View>
              ) : (
                <Text style={styles.submitButtonText}>Register Patient</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ========================================================================= */}
      {/* MODAL 1: SELECT FACILITY (Matches Web HospitalLocation.tsx Modal)         */}
      {/* ========================================================================= */}
      <Modal
        visible={facilityModalOpen}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setFacilityModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.facilityModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Select Facility</Text>
              <TouchableOpacity
                style={styles.modalCloseCircle}
                onPress={() => setFacilityModalOpen(false)}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {loadingLocations ? (
              <View style={styles.modalLoadingBox}>
                <ActivityIndicator size="small" color="#007B8E" />
                <Text style={styles.modalLoadingText}>Loading clinic facilities...</Text>
              </View>
            ) : locations.length === 0 ? (
              <View style={styles.emptyFacilityBox}>
                <MaterialCommunityIcons name="map-marker-off" size={36} color="#94A3B8" />
                <Text style={styles.emptyFacilityTitle}>No locations available</Text>
                <Text style={styles.emptyFacilityDesc}>
                  Please contact your clinic administrator to configure clinic locations.
                </Text>
              </View>
            ) : (
              <ScrollView style={styles.facilityListScroll} showsVerticalScrollIndicator={false}>
                {locations.map(loc => {
                  const isSelected = selectedLocation?._id === loc._id;
                  const isDefault = defaultLocationId === loc._id;
                  return (
                    <TouchableOpacity
                      key={loc._id}
                      style={[styles.facilityItemCard, isSelected && styles.facilityItemCardSelected]}
                      onPress={() => {
                        setSelectedLocation(loc);
                        if (errors.location) setErrors(prev => ({ ...prev, location: '' }));
                        setFacilityModalOpen(false);
                      }}
                      activeOpacity={0.75}>
                      <View style={styles.facilityItemInfo}>
                        <View style={styles.facilityTitleRow}>
                          <Text style={[styles.facilityName, isSelected && styles.facilityNameSelected]}>
                            {loc.name}
                          </Text>
                          {isDefault && (
                            <View style={styles.facilityDefaultTag}>
                              <Text style={styles.facilityDefaultTagText}>⭐ Default</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.facilityIdText}>ID: {loc.locationId || loc._id.slice(-6)}</Text>
                      </View>

                      <View style={styles.facilityItemActions}>
                        {loc.addressLink ? (
                          <TouchableOpacity
                            style={styles.mapIconButton}
                            onPress={() => openLocationInMaps(loc.addressLink)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <MaterialCommunityIcons name="map-marker-radius" size={20} color="#007B8E" />
                          </TouchableOpacity>
                        ) : null}

                        {!isDefault && (
                          <TouchableOpacity
                            style={styles.starIconButton}
                            onPress={() => handleSetDefaultLocation(loc)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <MaterialCommunityIcons name="star-outline" size={20} color="#94A3B8" />
                          </TouchableOpacity>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 2: COUNTRY CODE SELECTOR                                            */}
      {/* ========================================================================= */}
      <Modal
        visible={countryModalOpen}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setCountryModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Select Country Code</Text>
              <TouchableOpacity
                style={styles.modalCloseCircle}
                onPress={() => setCountryModalOpen(false)}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>
            <View style={styles.modalOptionsContainer}>
              {COUNTRIES.map(item => {
                const isSelected = selectedCountry.code === item.code;
                return (
                  <TouchableOpacity
                    key={item.code}
                    style={[styles.pickerOptionRow, isSelected && styles.pickerOptionSelected]}
                    onPress={() => {
                      setSelectedCountry(item);
                      setCountryModalOpen(false);
                    }}
                    activeOpacity={0.7}>
                    <View style={styles.pickerOptionLeft}>
                      <Text style={styles.optionFlag}>{item.flag}</Text>
                      <Text style={styles.optionCountryName}>{item.name}</Text>
                    </View>
                    <Text style={styles.optionCallingCode}>+{item.callingCode}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 3: REFERRAL SOURCE SELECTOR                                         */}
      {/* ========================================================================= */}
      <Modal
        visible={referralModalOpen}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setReferralModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Select Referral Source</Text>
              <TouchableOpacity
                style={styles.modalCloseCircle}
                onPress={() => setReferralModalOpen(false)}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>
            <View style={styles.modalOptionsContainer}>
              {REFERRAL_SOURCES.map(source => {
                const isSelected = referralSource === source;
                return (
                  <TouchableOpacity
                    key={source}
                    style={[styles.pickerOptionRow, isSelected && styles.pickerOptionSelected]}
                    onPress={() => {
                      setReferralSource(source);
                      setReferralDetails('');
                      setSocialPlatform('');
                      if (errors.referralSource || errors.referralDetails) {
                        setErrors(prev => ({
                          ...prev,
                          referralSource: '',
                          referralDetails: '',
                        }));
                      }
                      setReferralModalOpen(false);
                    }}
                    activeOpacity={0.7}>
                    <Text
                      style={[
                        styles.pickerOptionText,
                        isSelected && styles.pickerOptionTextSelected,
                      ]}>
                      {source}
                    </Text>
                    {isSelected ? (
                      <MaterialCommunityIcons name="check" size={20} color="#007B8E" />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 4: SOCIAL MEDIA PLATFORM SELECTOR                                   */}
      {/* ========================================================================= */}
      <Modal
        visible={socialModalOpen}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setSocialModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.pickerModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalHeaderTitle}>Social Media Platform</Text>
              <TouchableOpacity
                style={styles.modalCloseCircle}
                onPress={() => setSocialModalOpen(false)}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>
            <View style={styles.modalOptionsContainer}>
              {SOCIAL_MEDIA_PLATFORMS.map(platform => {
                const isSelected = socialPlatform === platform;
                return (
                  <TouchableOpacity
                    key={platform}
                    style={[styles.pickerOptionRow, isSelected && styles.pickerOptionSelected]}
                    onPress={() => {
                      setSocialPlatform(platform);
                      if (errors.referralDetails) {
                        setErrors(prev => ({ ...prev, referralDetails: '' }));
                      }
                      setSocialModalOpen(false);
                    }}
                    activeOpacity={0.7}>
                    <Text
                      style={[
                        styles.pickerOptionText,
                        isSelected && styles.pickerOptionTextSelected,
                      ]}>
                      {platform}
                    </Text>
                    {isSelected ? (
                      <MaterialCommunityIcons name="check" size={20} color="#007B8E" />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL 5: REGISTRATION DATE CALENDAR PICKER (iOS & Android Friendly)       */}
      {/* ========================================================================= */}
      <CalendarPickerModal
        visible={dateModalOpen}
        initialDate={registrationDate}
        maxDate={getLocalDateString()}
        title="Registration Date"
        theme="light"
        onSelectDate={dateStr => setRegistrationDate(dateStr)}
        onClose={() => setDateModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },

  // Compact Minimal Page Header
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  pageHeaderIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageHeaderDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 12,
  },
  pageHeaderTextGroup: {
    flex: 1,
  },
  pageTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  pageSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },

  // Main Card
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },

  // Identification Photo Card Elements
  photoCardHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginBottom: 14,
  },
  dashedPhotoBox: {
    width: 180,
    height: 180,
    alignSelf: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 14,
  },
  emptyPhotoState: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadPortraitText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.6,
    marginTop: 8,
  },
  previewWrapper: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  removeImageBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
  },
  photoActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
  },
  photoActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
    letterSpacing: 0.4,
  },
  photoHelperText: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 16,
  },

  // Patient Info Header
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  verticalAccent: {
    width: 4,
    height: 18,
    backgroundColor: '#007B8E',
    borderRadius: 2,
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },

  // Form Fields
  formRow: {
    flexDirection: 'row',
    gap: 12,
  },
  halfCol: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 12,
  },
  requiredAsterisk: {
    color: '#EF4444',
  },
  optionalSubLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: '#94A3B8',
    textTransform: 'none',
  },
  textInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
  },
  textArea: {
    minHeight: 74,
    textAlignVertical: 'top',
  },
  inputError: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  errorText: {
    fontSize: 11,
    color: '#EF4444',
    marginTop: 4,
  },

  // Phone with Country Selector
  phoneInputRow: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    overflow: 'hidden',
  },
  countryDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
    gap: 4,
  },
  countryFlagText: {
    fontSize: 16,
  },
  callingCodeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  phoneInputField: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
  },

  // Dropdown selector trigger field
  selectorField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  selectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  selectorValueText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  selectorPlaceholderText: {
    color: '#94A3B8',
    fontWeight: '400',
  },
  defaultBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
  },
  defaultBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  conditionalBlock: {
    marginTop: 4,
  },
  transportSpacing: {
    marginTop: 14,
  },
  govSchemeCheckboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 4,
  },
  govSchemeLabel: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.4,
  },

  // Action Buttons
  actionBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  submitButton: {
    flex: 2,
    backgroundColor: '#007B8E',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#007B8E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  btnLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },

  // Modals Common
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  facilityModalCard: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  pickerModalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    maxHeight: '75%',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalHeaderTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalCloseCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOptionsContainer: {
    gap: 6,
  },
  pickerOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    marginBottom: 6,
  },
  pickerOptionSelected: {
    backgroundColor: '#E6F4F6',
    borderWidth: 1,
    borderColor: '#007B8E',
  },
  pickerOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  optionFlag: {
    fontSize: 18,
  },
  optionCountryName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  optionCallingCode: {
    fontSize: 14,
    fontWeight: '700',
    color: '#007B8E',
  },
  pickerOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  pickerOptionTextSelected: {
    color: '#007B8E',
    fontWeight: '800',
  },

  // Facility Modal specific
  modalLoadingBox: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 10,
  },
  modalLoadingText: {
    fontSize: 13,
    color: '#64748B',
  },
  emptyFacilityBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyFacilityTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 8,
  },
  emptyFacilityDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
  facilityListScroll: {
    maxHeight: 340,
  },
  facilityItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  facilityItemCardSelected: {
    backgroundColor: '#E6F4F6',
    borderColor: '#007B8E',
  },
  facilityItemInfo: {
    flex: 1,
  },
  facilityTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  facilityName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  facilityNameSelected: {
    color: '#007B8E',
  },
  facilityDefaultTag: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  facilityDefaultTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  facilityIdText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  facilityItemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 10,
  },
  mapIconButton: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  starIconButton: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
