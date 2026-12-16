import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import SmartTextArea from '@/components/common/SmartTextArea';
import TimePickerModal from '@/components/common/TimePickerModal';
import {
  getOrgLocations,
  type OrgLocation,
} from '@/features/patients/api/patientRepository';
import type {RootStackParamList} from '@/app/navigation/types';
import {
  createManualSession,
  getPatientNextSessionNumber,
  type ClinicalObservationsData,
  type RehabIndicatorsData,
} from '../api/sessionsRepository';
import {
  ClinicalObservationsCard,
  PillSelector,
  RehabIndicatorsCard,
  SessionCardTitle,
  toggleWithdrawalSymptom,
} from '../components/SessionFormControls';
import {
  formatDateDDMMYYYY,
  formatLocalTime12h,
  getLocalDateString,
  getLocalTimeString,
} from '../utils/sessionConstants';

const SESSION_TYPES = ['Individual', 'Family'] as const;

/**
 * Record Session Notes screen (matches Web CreateSession.tsx + HospitalLocation.tsx + SmartTextArea).
 */
export default function CreateSessionScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'CreateSession'>>();
  const insets = useSafeAreaInsets();
  const {patientId} = route.params;

  const [nextSessionNumber, setNextSessionNumber] = useState(1);
  const [sessionType, setSessionType] = useState<'Individual' | 'Family'>(
    'Individual',
  );
  const [issueDealtWith, setIssueDealtWith] = useState('');
  const [counselorImpression, setCounselorImpression] = useState('');
  const [sessionDate, setSessionDate] = useState(getLocalDateString);
  const [sessionTime, setSessionTime] = useState(getLocalTimeString);

  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [timePickerOpen, setTimePickerOpen] = useState(false);

  const [locations, setLocations] = useState<OrgLocation[]>([]);
  const [locationsLoaded, setLocationsLoaded] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<OrgLocation | null>(
    null,
  );
  const [preferredLocId, setPreferredLocId] = useState<string | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [noLocationsOpen, setNoLocationsOpen] = useState(false);

  const [clinicalObservations, setClinicalObservations] =
    useState<ClinicalObservationsData>({
      withdrawal_symptoms: ['none'],
      appetite: null,
      physical_appearance: null,
    });
  const [rehabIndicators, setRehabIndicators] = useState<RehabIndicatorsData>({
    craving_intensity: null,
    behavioural_compliance: null,
    emotional_stability: null,
    sleep_quality: null,
    session_impression: null,
  });

  const [errors, setErrors] = useState<{
    issue?: string;
    impression?: string;
    location?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem('preferred_location')
      .then(stored => {
        if (mounted && stored) setPreferredLocId(stored);
      })
      .catch(() => {});

    getOrgLocations()
      .then(locs => {
        if (!mounted) return;
        setLocations(locs);
        setLocationsLoaded(true);
        if (locs.length === 0) {
          setNoLocationsOpen(true);
        }
      })
      .catch(() => {
        if (mounted) {
          setLocations([]);
          setLocationsLoaded(true);
        }
      });

    if (patientId) {
      getPatientNextSessionNumber(patientId)
        .then(num => {
          if (mounted) setNextSessionNumber(num);
        })
        .catch(() => {});
    }

    return () => {
      mounted = false;
    };
  }, [patientId]);

  // Match Web HospitalLocation autoSelectPreferred: only pre-select if preferred_location exists
  useEffect(() => {
    if (selectedLocation || !preferredLocId || locations.length === 0) return;
    const pref = locations.find(
      l => l._id === preferredLocId || l.locationId === preferredLocId,
    );
    if (pref) {
      setSelectedLocation(pref);
    }
  }, [locations, preferredLocId, selectedLocation]);

  const handleSetDefaultLocation = (loc: OrgLocation) => {
    const id = loc._id || loc.locationId || '';
    if (!id) return;
    Alert.alert(
      'Set Default Location',
      `Set "${loc.name}" as your default location for future sessions?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Set Default',
          onPress: async () => {
            setPreferredLocId(id);
            await AsyncStorage.setItem('preferred_location', id).catch(() => {});
          },
        },
      ],
    );
  };

  const openLocationPicker = () => {
    if (locationsLoaded && locations.length === 0) {
      setNoLocationsOpen(true);
      return;
    }
    setLocationModalOpen(true);
  };

  const validate = (): boolean => {
    const next: {issue?: string; impression?: string; location?: string} = {};
    if (!issueDealtWith.trim()) {
      next.issue = 'Please document the issues dealt with';
    }
    if (!counselorImpression.trim()) {
      next.impression = 'Counselor impression is required';
    }
    if (!selectedLocation) {
      next.location = 'Please select a facility location';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;

    setSubmitting(true);
    try {
      await createManualSession({
        contactId: patientId,
        session_number: nextSessionNumber,
        session_type: sessionType,
        issue_dealt_with: issueDealtWith,
        counselor_impression: counselorImpression,
        location_id: selectedLocation?._id,
        location_name: selectedLocation?.name,
        location_address: selectedLocation?.addressLink,
        session_date: sessionDate,
        session_time: sessionTime,
        clinical_observations:
          sessionType === 'Individual' ? clinicalObservations : null,
        rehab_indicators:
          sessionType === 'Individual' ? rehabIndicators : null,
      });

      Alert.alert('Success', 'Session recorded successfully!');
      navigation.goBack();
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.msg ||
          err?.response?.data?.error ||
          'Failed to record session.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Record Session Notes" />
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* 1. Clinical Notes (Top card matching Web) */}
          <View style={styles.card}>
            <SessionCardTitle title="Clinical Notes" />

            <Text style={styles.fieldLabel}>
              Issue Dealt With <Text style={styles.required}>*</Text>
            </Text>
            <SmartTextArea
              value={issueDealtWith}
              onChangeText={val => {
                setIssueDealtWith(val);
                if (errors.issue) {
                  setErrors(prev => ({...prev, issue: undefined}));
                }
              }}
              context="Issue Dealt With in therapy session"
              hasError={Boolean(errors.issue)}
              placeholder="Describe the main topics and issues discussed during the session..."
            />
            {errors.issue ? (
              <Text style={styles.errorText}>{errors.issue}</Text>
            ) : null}

            <Text style={[styles.fieldLabel, styles.mt14]}>
              Counselor Impression <Text style={styles.required}>*</Text>
            </Text>
            <SmartTextArea
              value={counselorImpression}
              onChangeText={val => {
                setCounselorImpression(val);
                if (errors.impression) {
                  setErrors(prev => ({...prev, impression: undefined}));
                }
              }}
              context="Counselor clinical impression and next steps"
              hasError={Boolean(errors.impression)}
              placeholder="Document your clinical impressions, patient progress, and next steps..."
            />
            {errors.impression ? (
              <Text style={styles.errorText}>{errors.impression}</Text>
            ) : null}
          </View>

          {/* 2. Session Info */}
          <View style={styles.card}>
            <SessionCardTitle title="Session Info" />

            <Text style={styles.fieldLabel}>
              Facility Location <Text style={styles.required}>*</Text>
            </Text>
            <TouchableOpacity
              style={[
                styles.selectBox,
                Boolean(errors.location) && styles.inputError,
              ]}
              activeOpacity={0.75}
              onPress={openLocationPicker}>
              <Text
                style={[
                  styles.selectText,
                  !selectedLocation && styles.placeholderText,
                ]}
                numberOfLines={1}>
                {selectedLocation?.name || 'Select a facility location...'}
              </Text>
              <MaterialCommunityIcons
                name="menu-down"
                size={20}
                color="#6B7280"
              />
            </TouchableOpacity>
            {errors.location ? (
              <Text style={styles.errorText}>{errors.location}</Text>
            ) : null}

            <Text style={[styles.fieldLabel, styles.mt14]}>
              Session Type <Text style={styles.required}>*</Text>
            </Text>
            <PillSelector
              options={SESSION_TYPES}
              value={sessionType}
              onSelect={v => setSessionType(v as 'Individual' | 'Family')}
            />

            <View style={[styles.row2, styles.mt14]}>
              <View style={styles.flex1}>
                <Text style={styles.fieldLabel}>
                  Date <Text style={styles.required}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.iconFieldBtn}
                  activeOpacity={0.75}
                  onPress={() => setDatePickerOpen(true)}>
                  <Text style={styles.iconFieldText}>
                    {formatDateDDMMYYYY(sessionDate)}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-blank-outline"
                    size={16}
                    color="#4B5563"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.flex1}>
                <Text style={styles.fieldLabel}>
                  Time <Text style={styles.required}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.iconFieldBtn}
                  activeOpacity={0.75}
                  onPress={() => setTimePickerOpen(true)}>
                  <Text style={styles.iconFieldText}>
                    {formatLocalTime12h(sessionTime)}
                  </Text>
                  <MaterialCommunityIcons
                    name="clock-outline"
                    size={16}
                    color="#4B5563"
                  />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* 3 & 4. Rehabilitation Indicators & Clinical Observations (Individual only) */}
          {sessionType === 'Individual' ? (
            <>
              <RehabIndicatorsCard
                value={rehabIndicators}
                onChange={(field, val) =>
                  setRehabIndicators(prev => ({...prev, [field]: val}))
                }
              />

              <ClinicalObservationsCard
                value={clinicalObservations}
                onToggleSymptom={sym =>
                  setClinicalObservations(prev => ({
                    ...prev,
                    withdrawal_symptoms: toggleWithdrawalSymptom(
                      prev.withdrawal_symptoms,
                      sym,
                    ),
                  }))
                }
                onChangeField={(field, val) =>
                  setClinicalObservations(prev => ({...prev, [field]: val}))
                }
              />
            </>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.footer,
            {paddingBottom: Math.max(insets.bottom + 10, 14)},
          ]}>
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => navigation.goBack()}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.disabledBtn]}
            disabled={submitting}
            onPress={handleSubmit}>
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.submitBtnText}>Save Session</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <CalendarPickerModal
        visible={datePickerOpen}
        initialDate={sessionDate}
        title="Select Session Date"
        theme="light"
        onClose={() => setDatePickerOpen(false)}
        onSelectDate={d => {
          setSessionDate(d);
          setDatePickerOpen(false);
        }}
      />

      <TimePickerModal
        visible={timePickerOpen}
        initialTime={sessionTime}
        title="Select Session Time"
        onClose={() => setTimePickerOpen(false)}
        onSelectTime={t => {
          setSessionTime(t);
          setTimePickerOpen(false);
        }}
      />

      {/* Facility Location Picker Modal */}
      <Modal
        visible={locationModalOpen}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setLocationModalOpen(false)}>
        <Pressable
          style={[
            styles.modalOverlay,
            {
              paddingTop: Math.max(insets.top + 12, 24),
              paddingBottom: Math.max(insets.bottom + 12, 24),
            },
          ]}
          onPress={() => setLocationModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Facility Location</Text>
              <TouchableOpacity onPress={() => setLocationModalOpen(false)}>
                <MaterialCommunityIcons
                  name="close"
                  size={20}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalBody}>
              {locations.map(loc => {
                const isSelected = selectedLocation?._id === loc._id;
                const isDefault =
                  preferredLocId &&
                  (loc._id === preferredLocId ||
                    loc.locationId === preferredLocId);
                return (
                  <TouchableOpacity
                    key={loc._id || loc.name}
                    style={[
                      styles.locOption,
                      isSelected && styles.locOptionSelected,
                    ]}
                    onPress={() => {
                      setSelectedLocation(loc);
                      if (errors.location) {
                        setErrors(prev => ({...prev, location: undefined}));
                      }
                      setLocationModalOpen(false);
                    }}>
                    <View style={styles.flex1}>
                      <Text
                        style={[
                          styles.locOptionName,
                          isSelected && styles.locOptionNameSelected,
                        ]}>
                        {loc.name}
                      </Text>
                      {loc.addressLink ? (
                        <TouchableOpacity
                          onPress={() => Linking.openURL(loc.addressLink!)}>
                          <Text style={styles.locMapLink} numberOfLines={1}>
                            Open in Maps
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                    <TouchableOpacity
                      style={[
                        styles.defaultPill,
                        isDefault && styles.defaultPillActive,
                      ]}
                      onPress={() => handleSetDefaultLocation(loc)}>
                      <Text
                        style={[
                          styles.defaultPillText,
                          isDefault && styles.defaultPillTextActive,
                        ]}>
                        {isDefault ? 'Default' : 'Set Default'}
                      </Text>
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* No Locations Available Modal */}
      <Modal
        visible={noLocationsOpen}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setNoLocationsOpen(false)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setNoLocationsOpen(false)}>
          <Pressable style={styles.timeModalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>No Locations Available</Text>
            <Text style={styles.noLocBody}>
              No locations have been configured for your organization yet.
              Please add locations in Organization Settings.
            </Text>
            <View style={styles.modalFooterRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setNoLocationsOpen(false)}>
                <Text style={styles.cancelBtnText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalApplyBtn}
                onPress={() => {
                  setNoLocationsOpen(false);
                  navigation.navigate('OrganizationSettings');
                }}>
                <Text style={styles.submitBtnText}>Org Settings</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F4F7F9'},
  flex1: {flex: 1},
  scrollContent: {padding: 14, paddingBottom: 24},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  required: {color: '#EF4444'},
  mt14: {marginTop: 14},
  row2: {flexDirection: 'row', gap: 10},
  errorText: {
    color: '#EF4444',
    fontSize: 11.5,
    marginTop: 4,
    fontWeight: '500',
  },
  inputError: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  selectBox: {
    height: 44,
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  selectText: {fontSize: 13.5, color: '#111827', flex: 1},
  placeholderText: {color: '#9CA3AF'},
  iconFieldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 42,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  iconFieldText: {fontSize: 13.5, fontWeight: '500', color: '#111827'},
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  cancelBtnText: {fontSize: 13.5, fontWeight: '600', color: '#374151'},
  submitBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {fontSize: 13.5, fontWeight: '700', color: '#FFFFFF'},
  disabledBtn: {opacity: 0.6},
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    maxHeight: '75%',
    overflow: 'hidden',
  },
  timeModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  modalTitle: {fontSize: 16, fontWeight: '700', color: '#111827'},
  modalBody: {maxHeight: 360},
  noLocBody: {fontSize: 13, color: '#4B5563', lineHeight: 19},
  locOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  locOptionSelected: {backgroundColor: '#F0FDFA'},
  locOptionName: {fontSize: 14, fontWeight: '600', color: '#111827'},
  locOptionNameSelected: {color: '#007B8E', fontWeight: '700'},
  locMapLink: {
    fontSize: 11.5,
    color: '#007B8E',
    textDecorationLine: 'underline',
    marginTop: 2,
  },
  defaultPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  defaultPillActive: {
    backgroundColor: '#E6F4F6',
    borderColor: '#007B8E',
  },
  defaultPillText: {fontSize: 11, fontWeight: '600', color: '#6B7280'},
  defaultPillTextActive: {color: '#007B8E', fontWeight: '700'},
  modalFooterRow: {flexDirection: 'row', gap: 10, marginTop: 4},
  modalCancelBtn: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalApplyBtn: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
