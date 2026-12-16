import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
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
import {getClinicLocations} from '@/features/appointments/api/sessionsRepository';
import {SessionCardTitle} from '@/features/appointments/components/SessionFormControls';
import {
  formatShortDate,
  getLocalDateString,
} from '@/features/appointments/utils/sessionConstants';
import {
  createGroupSession,
  getActivePatientsForGroups,
  searchActivePatientsForGroups,
  SessionActivePatient,
} from '../api/groupsRepository';
import {
  buildCreateGroupSessionPayload,
  filterGroupPatientsLocally,
  getGroupPatientInitials,
  getGroupPatientName,
  getGroupPatientSubtitle,
  GroupLocationOption,
  GroupSessionValidationErrors,
  validateGroupSessionForm,
} from '../utils/groupSessionHelpers';

const MAX_VISIBLE_CHIPS = 8;

export default function CreateGroupSessionScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const [patients, setPatients] = useState<SessionActivePatient[]>([]);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [locations, setLocations] = useState<GroupLocationOption[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [selectedLocation, setSelectedLocation] =
    useState<GroupLocationOption | null>(null);
  const [locationModalVisible, setLocationModalVisible] = useState(false);

  const [selectedPatientIds, setSelectedPatientIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedPatientsMap, setSelectedPatientsMap] = useState<
    Record<string, SessionActivePatient>
  >({});

  const [pickerVisible, setPickerVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    SessionActivePatient[] | null
  >(null);
  const [searching, setSearching] = useState(false);

  const [issueDealtWith, setIssueDealtWith] = useState('');
  const [counselorImpression, setCounselorImpression] = useState('');
  const [errors, setErrors] = useState<GroupSessionValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const formattedToday = useMemo(
    () => formatShortDate(getLocalDateString()),
    [],
  );

  const loadInitialData = useCallback(async (signal?: AbortSignal) => {
    setPatientsLoading(true);
    setLocationsLoading(true);

    const [patientsOutcome, locationsOutcome] = await Promise.allSettled([
      getActivePatientsForGroups(signal),
      getClinicLocations(),
    ]);

    if (signal?.aborted) {
      return;
    }

    if (patientsOutcome.status === 'fulfilled') {
      const list = Array.isArray(patientsOutcome.value)
        ? patientsOutcome.value
        : [];
      setPatients(list);
      setSelectedPatientsMap(prev => {
        if (Object.keys(prev).length === 0) {
          return prev;
        }
        const next = {...prev};
        list.forEach(p => {
          if (p._id && next[p._id]) {
            next[p._id] = p;
          }
        });
        return next;
      });
    } else {
      Alert.alert('Error', 'Failed to load active patients.');
    }

    if (locationsOutcome.status === 'fulfilled') {
      const rawLocations = Array.isArray(locationsOutcome.value)
        ? locationsOutcome.value
        : [];
      const mappedLocations: GroupLocationOption[] = rawLocations
        .filter((loc: any) => loc && (loc._id || loc.id) && loc.name)
        .map((loc: any) => ({
          _id: String(loc._id || loc.id),
          name: String(loc.name),
          addressLink: loc.addressLink ? String(loc.addressLink) : undefined,
        }));
      setLocations(mappedLocations);
    }

    setPatientsLoading(false);
    setLocationsLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadInitialData(controller.signal);
    return () => controller.abort();
  }, [loadInitialData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadInitialData();
    setRefreshing(false);
  }, [loadInitialData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 450);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    searchActivePatientsForGroups(trimmed, controller.signal)
      .then(results => {
        if (!controller.signal.aborted) {
          setSearchResults(results);
        }
      })
      .catch((err: any) => {
        if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          setSearchResults(filterGroupPatientsLocally(patients, trimmed));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      });

    return () => controller.abort();
  }, [debouncedQuery, patients]);

  const displayedPickerPatients = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return patients;
    }
    if (searchResults !== null && debouncedQuery.trim() === trimmed) {
      return searchResults;
    }
    return filterGroupPatientsLocally(patients, trimmed);
  }, [debouncedQuery, patients, searchQuery, searchResults]);

  const selectedPatientsList = useMemo(() => {
    const fromIds: SessionActivePatient[] = [];
    selectedPatientIds.forEach(id => {
      const found =
        selectedPatientsMap[id] || patients.find(item => item._id === id);
      if (found) {
        fromIds.push(found);
      }
    });
    return fromIds;
  }, [patients, selectedPatientIds, selectedPatientsMap]);

  const visibleChips = useMemo(
    () => selectedPatientsList.slice(0, MAX_VISIBLE_CHIPS),
    [selectedPatientsList],
  );
  const hiddenChipCount = Math.max(
    0,
    selectedPatientsList.length - MAX_VISIBLE_CHIPS,
  );

  const togglePatient = useCallback((patient: SessionActivePatient) => {
    const id = patient._id;
    if (!id) {
      return;
    }
    setSelectedPatientIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setSelectedPatientsMap(prev => {
      const next = {...prev};
      if (next[id]) {
        delete next[id];
      } else {
        next[id] = patient;
      }
      return next;
    });
    setErrors(prev => ({...prev, patients: undefined}));
  }, []);

  const allMainPatientsSelected =
    patients.length > 0 &&
    patients.every(p => p._id && selectedPatientIds.has(p._id));

  const handleToggleSelectAllMain = useCallback(() => {
    if (patients.length === 0) {
      return;
    }
    if (allMainPatientsSelected) {
      setSelectedPatientIds(new Set());
      setSelectedPatientsMap({});
    } else {
      const nextIds = new Set<string>();
      const nextMap: Record<string, SessionActivePatient> = {};
      patients.forEach(p => {
        if (p._id) {
          nextIds.add(p._id);
          nextMap[p._id] = p;
        }
      });
      setSelectedPatientIds(nextIds);
      setSelectedPatientsMap(nextMap);
      setErrors(prev => ({...prev, patients: undefined}));
    }
  }, [allMainPatientsSelected, patients]);

  const allDisplayedSelected =
    displayedPickerPatients.length > 0 &&
    displayedPickerPatients.every(p => p._id && selectedPatientIds.has(p._id));

  const handleToggleSelectAllDisplayed = useCallback(() => {
    if (displayedPickerPatients.length === 0) {
      return;
    }
    if (allDisplayedSelected) {
      setSelectedPatientIds(prev => {
        const next = new Set(prev);
        displayedPickerPatients.forEach(p => {
          if (p._id) {
            next.delete(p._id);
          }
        });
        return next;
      });
      setSelectedPatientsMap(prev => {
        const next = {...prev};
        displayedPickerPatients.forEach(p => {
          if (p._id) {
            delete next[p._id];
          }
        });
        return next;
      });
    } else {
      setSelectedPatientIds(prev => {
        const next = new Set(prev);
        displayedPickerPatients.forEach(p => {
          if (p._id) {
            next.add(p._id);
          }
        });
        return next;
      });
      setSelectedPatientsMap(prev => {
        const next = {...prev};
        displayedPickerPatients.forEach(p => {
          if (p._id) {
            next[p._id] = p;
          }
        });
        return next;
      });
      setErrors(prev => ({...prev, patients: undefined}));
    }
  }, [allDisplayedSelected, displayedPickerPatients]);

  const handleCancel = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Main', {screen: 'Home'});
    }
  }, [navigation]);

  const handleSubmit = useCallback(async () => {
    const validationErrors = validateGroupSessionForm({
      selectedCount: selectedPatientIds.size,
      location: selectedLocation,
      issueDealtWith,
      counselorImpression,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstMessage =
        validationErrors.patients ||
        validationErrors.location ||
        validationErrors.issue_dealt_with ||
        validationErrors.counselor_impression ||
        'Please complete all required fields.';
      Alert.alert('Required Details Missing', firstMessage);
      return;
    }

    if (!selectedLocation) {
      return;
    }

    setSubmitting(true);
    try {
      const payload = buildCreateGroupSessionPayload({
        selectedIds: Array.from(selectedPatientIds),
        issueDealtWith,
        counselorImpression,
        location: selectedLocation,
      });

      const response = await createGroupSession(payload);
      const msg =
        response?.msg || 'Group session recorded successfully for all.';

      Alert.alert('Session Saved', msg, [
        {
          text: 'OK',
          onPress: () => handleCancel(),
        },
      ]);
    } catch (err: any) {
      const msg =
        err?.response?.data?.msg ||
        err?.response?.data?.error ||
        err?.message ||
        'Failed to create group session.';
      Alert.alert('Could Not Save Session', msg);
    } finally {
      setSubmitting(false);
    }
  }, [
    counselorImpression,
    handleCancel,
    issueDealtWith,
    selectedLocation,
    selectedPatientIds,
  ]);

  const renderPatientPickerItem = useCallback(
    ({item}: {item: SessionActivePatient}) => {
      const isSelected = Boolean(item._id && selectedPatientIds.has(item._id));
      const fullName = getGroupPatientName(item);
      const initials = getGroupPatientInitials(item);
      const subtitle = getGroupPatientSubtitle(item);

      return (
        <TouchableOpacity
          style={[
            styles.pickerRow,
            isSelected ? styles.pickerRowSelected : undefined,
          ]}
          onPress={() => togglePatient(item)}
          activeOpacity={0.75}>
          <Icon
            name={isSelected ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={22}
            color={isSelected ? '#007B8E' : '#94A3B8'}
          />
          {item.patient_image ? (
            <Image
              source={{uri: item.patient_image}}
              style={styles.pickerAvatarImage}
            />
          ) : (
            <View
              style={[
                styles.pickerAvatarCircle,
                isSelected ? styles.pickerAvatarCircleSelected : undefined,
              ]}>
              <Text
                style={[
                  styles.pickerAvatarText,
                  isSelected ? styles.pickerAvatarTextSelected : undefined,
                ]}>
                {initials}
              </Text>
            </View>
          )}
          <View style={styles.pickerInfo}>
            <Text style={styles.pickerName} numberOfLines={1}>
              {fullName}
            </Text>
            {subtitle ? (
              <Text style={styles.pickerSubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>
      );
    },
    [selectedPatientIds, togglePatient],
  );

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Group Session" />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={['#007B8E']}
              tintColor="#007B8E"
            />
          }>
          {/* Header Intro Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroIconBox}>
              <Icon name="account-group-outline" size={22} color="#007B8E" />
            </View>
            <View style={styles.heroTextWrap}>
              <Text style={styles.heroTitle}>Conduct Group Session</Text>
              <Text style={styles.heroSubtitle}>
                Select participants and record shared clinical notes.
              </Text>
            </View>
          </View>

          {/* 1. Participants Card */}
          <View style={styles.card}>
            <SessionCardTitle
              title={`Participants (${selectedPatientIds.size})`}
              rightBadge={
                patients.length > 0 ? (
                  <TouchableOpacity
                    onPress={handleToggleSelectAllMain}
                    activeOpacity={0.7}
                    hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                    <Text style={styles.selectAllLink}>
                      {allMainPatientsSelected ? 'Deselect All' : 'Select All'}
                    </Text>
                  </TouchableOpacity>
                ) : undefined
              }
            />

            <TouchableOpacity
              style={[
                styles.participantTrigger,
                errors.patients ? styles.inputErrorBorder : undefined,
              ]}
              onPress={() => setPickerVisible(true)}
              activeOpacity={0.75}>
              <Icon name="magnify" size={18} color="#64748B" />
              <Text style={styles.participantTriggerText} numberOfLines={1}>
                {selectedPatientIds.size > 0
                  ? `${selectedPatientIds.size} patient${
                      selectedPatientIds.size === 1 ? '' : 's'
                    } selected — tap to manage`
                  : 'Search or browse active patients...'}
              </Text>
              <View style={styles.triggerRightBadge}>
                <Text style={styles.triggerRightBadgeText}>Browse</Text>
                <Icon name="chevron-right" size={16} color="#007B8E" />
              </View>
            </TouchableOpacity>

            {patientsLoading && patients.length === 0 ? (
              <View style={styles.loadingInlineRow}>
                <ActivityIndicator size="small" color="#007B8E" />
                <Text style={styles.loadingInlineText}>
                  Loading active patients...
                </Text>
              </View>
            ) : selectedPatientsList.length > 0 ? (
              <View style={styles.chipsWrap}>
                {visibleChips.map(patient => {
                  const fullName = getGroupPatientName(patient);
                  const initials = getGroupPatientInitials(patient);
                  return (
                    <TouchableOpacity
                      key={patient._id}
                      style={styles.patientChip}
                      onPress={() => togglePatient(patient)}
                      activeOpacity={0.75}>
                      {patient.patient_image ? (
                        <Image
                          source={{uri: patient.patient_image}}
                          style={styles.chipAvatarImage}
                        />
                      ) : (
                        <View style={styles.chipAvatarCircle}>
                          <Text style={styles.chipAvatarText}>{initials}</Text>
                        </View>
                      )}
                      <Text style={styles.chipName} numberOfLines={1}>
                        {fullName}
                      </Text>
                      <Icon name="close-circle" size={16} color="#007B8E" />
                    </TouchableOpacity>
                  );
                })}
                {hiddenChipCount > 0 ? (
                  <TouchableOpacity
                    style={styles.moreChip}
                    onPress={() => setPickerVisible(true)}
                    activeOpacity={0.75}>
                    <Text style={styles.moreChipText}>
                      +{hiddenChipCount} more
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <Text style={styles.emptyHintText}>
                Tap Browse to select participants or tap Select All above.
              </Text>
            )}

            {errors.patients ? (
              <Text style={styles.errorText}>{errors.patients}</Text>
            ) : null}
          </View>

          {/* 2. Session Details Card */}
          <View style={styles.card}>
            <SessionCardTitle title="Session Details" />

            <Text style={styles.fieldLabel}>
              FACILITY LOCATION <Text style={styles.requiredMark}>*</Text>
            </Text>
            <TouchableOpacity
              style={[
                styles.selectField,
                errors.location ? styles.inputErrorBorder : undefined,
              ]}
              onPress={() => setLocationModalVisible(true)}
              activeOpacity={0.75}>
              <View style={styles.selectFieldLeft}>
                <Icon
                  name="map-marker-outline"
                  size={18}
                  color={selectedLocation ? '#007B8E' : '#94A3B8'}
                />
                <Text
                  style={
                    selectedLocation
                      ? styles.selectFieldValue
                      : styles.selectFieldPlaceholder
                  }
                  numberOfLines={1}>
                  {selectedLocation
                    ? selectedLocation.name
                    : locationsLoading
                    ? 'Loading facility locations...'
                    : 'Select a facility location...'}
                </Text>
              </View>
              <Icon name="chevron-down" size={20} color="#64748B" />
            </TouchableOpacity>
            {errors.location ? (
              <Text style={styles.errorText}>{errors.location}</Text>
            ) : null}

            <View style={styles.twoColRow}>
              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>DATE</Text>
                <View style={styles.readOnlyField}>
                  <Icon name="calendar-today" size={15} color="#64748B" />
                  <Text style={styles.readOnlyText} numberOfLines={1}>
                    {formattedToday}
                  </Text>
                </View>
              </View>

              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>
                  TYPE <Text style={styles.requiredMark}>*</Text>
                </Text>
                <View style={styles.readOnlyField}>
                  <Icon name="account-group" size={15} color="#007B8E" />
                  <Text style={styles.readOnlyTextStrong} numberOfLines={1}>
                    Group
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* 3. Clinical Notes Card */}
          <View style={styles.card}>
            <SessionCardTitle title="Clinical Notes" />

            <Text style={styles.fieldLabel}>
              ISSUE DEALT WITH <Text style={styles.requiredMark}>*</Text>
            </Text>
            <TextInput
              style={[
                styles.textArea,
                errors.issue_dealt_with ? styles.inputErrorBorder : undefined,
              ]}
              placeholder="Main topics discussed..."
              placeholderTextColor="#94A3B8"
              value={issueDealtWith}
              onChangeText={val => {
                setIssueDealtWith(val);
                if (errors.issue_dealt_with && val.trim()) {
                  setErrors(prev => ({...prev, issue_dealt_with: undefined}));
                }
              }}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            {errors.issue_dealt_with ? (
              <Text style={styles.errorText}>{errors.issue_dealt_with}</Text>
            ) : null}

            <Text style={[styles.fieldLabel, styles.fieldLabelSpaced]}>
              COUNSELOR IMPRESSION <Text style={styles.requiredMark}>*</Text>
            </Text>
            <TextInput
              style={[
                styles.textArea,
                errors.counselor_impression
                  ? styles.inputErrorBorder
                  : undefined,
              ]}
              placeholder="Overall group dynamic..."
              placeholderTextColor="#94A3B8"
              value={counselorImpression}
              onChangeText={val => {
                setCounselorImpression(val);
                if (errors.counselor_impression && val.trim()) {
                  setErrors(prev => ({
                    ...prev,
                    counselor_impression: undefined,
                  }));
                }
              }}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
            {errors.counselor_impression ? (
              <Text style={styles.errorText}>
                {errors.counselor_impression}
              </Text>
            ) : null}
          </View>
        </ScrollView>

        {/* Safe-area sticky footer */}
        <View
          style={[
            styles.stickyFooter,
            {paddingBottom: Math.max(insets.bottom + 10, 14)},
          ]}>
          <View style={styles.footerCountRow}>
            <View style={styles.footerCountPill}>
              <Text style={styles.footerCountNumber}>
                {selectedPatientIds.size}
              </Text>
            </View>
            <Text style={styles.footerCountLabel}>
              {selectedPatientIds.size === 1
                ? 'Patient Selected'
                : 'Patients Selected'}
            </Text>
          </View>

          <View style={styles.footerButtonsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleCancel}
              disabled={submitting}
              activeOpacity={0.75}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.saveBtn,
                submitting ? styles.saveBtnDisabled : undefined,
              ]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.8}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Icon name="check-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.saveBtnText}>Save Session for All</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Participants Picker Modal */}
      <Modal
        visible={pickerVisible}
        animationType="slide"
        transparent={false}
        navigationBarTranslucent={false}
        onRequestClose={() => setPickerVisible(false)}>
        <View
          style={[
            styles.modalRoot,
            {paddingTop: Math.max(insets.top, 12)},
          ]}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderLeft}>
              <Text style={styles.modalTitle}>Select Participants</Text>
              <View style={styles.modalCountBadge}>
                <Text style={styles.modalCountBadgeText}>
                  {selectedPatientIds.size}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setPickerVisible(false)}
              hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
              <Icon name="close" size={22} color="#475569" />
            </TouchableOpacity>
          </View>

          <View style={styles.modalSearchWrap}>
            <View style={styles.modalSearchBox}>
              <Icon name="magnify" size={19} color="#64748B" />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search patients by name, email, phone..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCorrect={false}
                autoCapitalize="none"
              />
              {searching ? (
                <ActivityIndicator size="small" color="#007B8E" />
              ) : searchQuery.length > 0 ? (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                  <Icon name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.modalActionStrip}>
              <Text style={styles.modalResultMeta}>
                {displayedPickerPatients.length} patient
                {displayedPickerPatients.length === 1 ? '' : 's'} shown
              </Text>
              {displayedPickerPatients.length > 0 ? (
                <TouchableOpacity
                  onPress={handleToggleSelectAllDisplayed}
                  activeOpacity={0.7}>
                  <Text style={styles.selectAllLink}>
                    {allDisplayedSelected ? 'Deselect All' : 'Select All'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          <FlatList
            data={displayedPickerPatients}
            keyExtractor={item => item._id}
            renderItem={renderPatientPickerItem}
            contentContainerStyle={styles.pickerListContent}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.modalEmptyWrap}>
                <Icon
                  name="account-search-outline"
                  size={36}
                  color="#94A3B8"
                />
                <Text style={styles.modalEmptyTitle}>
                  {patientsLoading || searching
                    ? 'Searching patients...'
                    : 'No active patients found'}
                </Text>
                <Text style={styles.modalEmptySub}>
                  Try another name, email, phone number, or UHID.
                </Text>
              </View>
            }
          />

          <View
            style={[
              styles.modalFooter,
              {paddingBottom: Math.max(insets.bottom + 12, 16)},
            ]}>
            <TouchableOpacity
              style={styles.modalDoneBtn}
              onPress={() => setPickerVisible(false)}
              activeOpacity={0.85}>
              <Text style={styles.modalDoneBtnText}>
                Confirm ({selectedPatientIds.size} Selected)
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Facility Location Picker Modal */}
      <Modal
        visible={locationModalVisible}
        animationType="slide"
        transparent
        navigationBarTranslucent={false}
        onRequestClose={() => setLocationModalVisible(false)}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.flexOne}
            activeOpacity={1}
            onPress={() => setLocationModalVisible(false)}
          />
          <View
            style={[
              styles.sheetCard,
              {paddingBottom: Math.max(insets.bottom + 16, 20)},
            ]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Facility Location</Text>
              <TouchableOpacity
                onPress={() => setLocationModalVisible(false)}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <Icon name="close" size={22} color="#475569" />
              </TouchableOpacity>
            </View>

            {locationsLoading ? (
              <View style={styles.sheetLoadingWrap}>
                <ActivityIndicator size="small" color="#007B8E" />
                <Text style={styles.loadingInlineText}>
                  Loading facility locations...
                </Text>
              </View>
            ) : locations.length === 0 ? (
              <View style={styles.sheetEmptyWrap}>
                <Text style={styles.modalEmptyTitle}>
                  No facility locations available
                </Text>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => loadInitialData()}>
                  <Text style={styles.retryBtnText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView
                style={styles.sheetList}
                showsVerticalScrollIndicator={false}>
                {locations.map(loc => {
                  const isSelected = selectedLocation?._id === loc._id;
                  return (
                    <TouchableOpacity
                      key={loc._id}
                      style={[
                        styles.locationItem,
                        isSelected ? styles.locationItemSelected : undefined,
                      ]}
                      onPress={() => {
                        setSelectedLocation(loc);
                        setErrors(prev => ({...prev, location: undefined}));
                        setLocationModalVisible(false);
                      }}
                      activeOpacity={0.75}>
                      <View style={styles.locationItemLeft}>
                        <Icon
                          name="office-building-marker-outline"
                          size={20}
                          color={isSelected ? '#007B8E' : '#64748B'}
                        />
                        <Text
                          style={[
                            styles.locationItemName,
                            isSelected
                              ? styles.locationItemNameSelected
                              : undefined,
                          ]}>
                          {loc.name}
                        </Text>
                      </View>
                      {isSelected ? (
                        <Icon name="check-circle" size={20} color="#007B8E" />
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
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
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 24,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  heroIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  heroTextWrap: {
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
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  selectAllLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#007B8E',
  },
  participantTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  participantTriggerText: {
    flex: 1,
    fontSize: 13.5,
    color: '#334155',
    marginLeft: 8,
    marginRight: 8,
  },
  triggerRightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E6F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  triggerRightBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
  },
  loadingInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  loadingInlineText: {
    fontSize: 12.5,
    color: '#64748B',
    marginLeft: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  patientChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 20,
    paddingVertical: 5,
    paddingLeft: 6,
    paddingRight: 8,
    maxWidth: '48%',
  },
  chipAvatarImage: {
    width: 22,
    height: 22,
    borderRadius: 11,
    marginRight: 6,
  },
  chipAvatarCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  chipAvatarText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  chipName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
    marginRight: 5,
    flexShrink: 1,
  },
  moreChip: {
    backgroundColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  moreChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  emptyHintText: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 10,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  fieldLabelSpaced: {
    marginTop: 12,
  },
  requiredMark: {
    color: '#DC2626',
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
  selectFieldLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  selectFieldValue: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    marginLeft: 8,
  },
  selectFieldPlaceholder: {
    flex: 1,
    fontSize: 14,
    color: '#94A3B8',
    marginLeft: 8,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  halfCol: {
    flex: 1,
  },
  readOnlyField: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  readOnlyText: {
    fontSize: 13.5,
    color: '#475569',
    marginLeft: 7,
    flexShrink: 1,
  },
  readOnlyTextStrong: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginLeft: 7,
    flexShrink: 1,
  },
  textArea: {
    minHeight: 88,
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
    marginTop: 5,
  },
  stickyFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  footerCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  footerCountPill: {
    minWidth: 26,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
    marginRight: 8,
  },
  footerCountNumber: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  footerCountLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  footerButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 6,
  },
  saveBtnDisabled: {
    opacity: 0.65,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalRoot: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalCountBadge: {
    backgroundColor: '#E6F4F6',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  modalCountBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#007B8E',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalSearchWrap: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  modalActionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  modalResultMeta: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  pickerListContent: {
    padding: 12,
    gap: 8,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pickerRowSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#F0FDFA',
  },
  pickerAvatarImage: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginLeft: 10,
  },
  pickerAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  pickerAvatarCircleSelected: {
    backgroundColor: '#007B8E',
  },
  pickerAvatarText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  pickerAvatarTextSelected: {
    color: '#FFFFFF',
  },
  pickerInfo: {
    flex: 1,
    marginLeft: 11,
  },
  pickerName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  pickerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalEmptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  modalEmptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#334155',
    marginTop: 10,
    textAlign: 'center',
  },
  modalEmptySub: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  modalFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  modalDoneBtn: {
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  modalDoneBtnText: {
    fontSize: 14.5,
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
    maxHeight: '65%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  sheetLoadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
  },
  sheetEmptyWrap: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  retryBtn: {
    marginTop: 12,
    backgroundColor: '#007B8E',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sheetList: {
    marginTop: 10,
  },
  locationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  locationItemSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#F0FDFA',
  },
  locationItemLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  locationItemName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#1E293B',
    marginLeft: 10,
    flexShrink: 1,
  },
  locationItemNameSelected: {
    color: '#007B8E',
  },
});
