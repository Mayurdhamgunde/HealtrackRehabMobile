import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  searchActivePatientsForGroups,
  type SessionActivePatient,
} from '../api/groupsRepository';
import {
  filterGroupPatientsLocally,
  getGroupPatientInitials,
  getGroupPatientName,
  getGroupPatientSubtitle,
} from '../utils/groupSessionHelpers';

interface Props {
  visible: boolean;
  onClose: () => void;
  patients: SessionActivePatient[];
  absentIds: Set<string>;
  onToggleAbsent: (patientId: string) => void;
  onToggleAllDisplayed: (
    displayedPatients: SessionActivePatient[],
    shouldMarkAllAbsent: boolean,
  ) => void;
  loadingPatients?: boolean;
  enableServerSearch?: boolean;
}

export default function LectureAbsenteesModal({
  visible,
  onClose,
  patients,
  absentIds,
  onToggleAbsent,
  onToggleAllDisplayed,
  loadingPatients = false,
  enableServerSearch = true,
}: Props) {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    SessionActivePatient[] | null
  >(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 450);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!enableServerSearch || !trimmed) {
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
  }, [debouncedQuery, enableServerSearch, patients]);

  const displayedPatients = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return patients;
    }
    if (
      enableServerSearch &&
      searchResults !== null &&
      debouncedQuery.trim() === trimmed
    ) {
      return searchResults;
    }
    return filterGroupPatientsLocally(patients, trimmed);
  }, [debouncedQuery, enableServerSearch, patients, searchQuery, searchResults]);

  const allDisplayedAbsent =
    displayedPatients.length > 0 &&
    displayedPatients.every(p => p._id && absentIds.has(p._id));

  const renderPatientItem = useCallback(
    ({item}: {item: SessionActivePatient}) => {
      const isAbsent = Boolean(item._id && absentIds.has(item._id));
      const fullName = getGroupPatientName(item);
      const initials = getGroupPatientInitials(item);
      const subtitle = getGroupPatientSubtitle(item);

      return (
        <TouchableOpacity
          style={[
            styles.rowCard,
            isAbsent ? styles.rowCardAbsent : undefined,
          ]}
          onPress={() => item._id && onToggleAbsent(item._id)}
          activeOpacity={0.75}>
          <Icon
            name={isAbsent ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={22}
            color={isAbsent ? '#DC2626' : '#94A3B8'}
          />
          {item.patient_image ? (
            <Image
              source={{uri: item.patient_image}}
              style={styles.avatarImage}
            />
          ) : (
            <View
              style={[
                styles.avatarCircle,
                isAbsent ? styles.avatarCircleAbsent : undefined,
              ]}>
              <Text
                style={[
                  styles.avatarText,
                  isAbsent ? styles.avatarTextAbsent : undefined,
                ]}>
                {initials}
              </Text>
            </View>
          )}
          <View style={styles.patientInfo}>
            <Text style={styles.patientName} numberOfLines={1}>
              {fullName}
            </Text>
            <Text
              style={[
                styles.patientSub,
                isAbsent ? styles.patientSubAbsent : undefined,
              ]}
              numberOfLines={1}>
              {isAbsent ? 'Marked Absent' : subtitle || 'Attending'}
            </Text>
          </View>
          {isAbsent ? (
            <View style={styles.absentBadge}>
              <Text style={styles.absentBadgeText}>Absent</Text>
            </View>
          ) : (
            <View style={styles.presentBadge}>
              <Text style={styles.presentBadgeText}>Present</Text>
            </View>
          )}
        </TouchableOpacity>
      );
    },
    [absentIds, onToggleAbsent],
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      navigationBarTranslucent={false}
      onRequestClose={onClose}>
      <View
        style={[styles.modalRoot, {paddingTop: Math.max(insets.top, 12)}]}>
        <View style={styles.modalHeader}>
          <View style={styles.modalHeaderLeft}>
            <Text style={styles.modalTitle}>Mark Absentees</Text>
            <View style={styles.modalCountBadge}>
              <Text style={styles.modalCountBadgeText}>
                {absentIds.size}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.modalCloseBtn}
            onPress={onClose}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
            <Icon name="close" size={22} color="#475569" />
          </TouchableOpacity>
        </View>

        <View style={styles.searchSection}>
          <View style={styles.searchBox}>
            <Icon name="magnify" size={19} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search to mark absent..."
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

          <View style={styles.actionStrip}>
            <Text style={styles.resultMeta}>
              {displayedPatients.length} patient
              {displayedPatients.length === 1 ? '' : 's'} shown
            </Text>
            {displayedPatients.length > 0 ? (
              <TouchableOpacity
                onPress={() =>
                  onToggleAllDisplayed(displayedPatients, !allDisplayedAbsent)
                }
                activeOpacity={0.7}>
                <Text style={styles.toggleAllLink}>
                  {allDisplayedAbsent ? 'Deselect All' : 'Select All'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <FlatList
          data={displayedPatients}
          keyExtractor={item => item._id}
          renderItem={renderPatientItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Icon name="account-search-outline" size={36} color="#94A3B8" />
              <Text style={styles.emptyTitle}>
                {loadingPatients || searching
                  ? 'Searching patients...'
                  : 'No patients found'}
              </Text>
              <Text style={styles.emptySub}>
                All active patients default to Present unless marked absent.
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
            style={styles.doneBtn}
            onPress={onClose}
            activeOpacity={0.85}>
            <Text style={styles.doneBtnText}>
              Confirm ({absentIds.size} Absent)
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  modalCountBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  modalCloseBtn: {
    padding: 4,
  },
  searchSection: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  actionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  resultMeta: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  toggleAllLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#007B8E',
  },
  listContent: {
    padding: 12,
    gap: 8,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rowCardAbsent: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  avatarImage: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginLeft: 10,
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  avatarCircleAbsent: {
    backgroundColor: '#DC2626',
  },
  avatarText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  avatarTextAbsent: {
    color: '#FFFFFF',
  },
  patientInfo: {
    flex: 1,
    marginLeft: 11,
    marginRight: 8,
  },
  patientName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  patientSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  patientSubAbsent: {
    color: '#B91C1C',
  },
  absentBadge: {
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  absentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  presentBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  presentBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#334155',
    marginTop: 10,
    textAlign: 'center',
  },
  emptySub: {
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
  doneBtn: {
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

