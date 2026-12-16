import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import ExportExcelButton from '@/features/patients/components/ExportExcelButton';
import {
  exportActivePatients,
  getAllPatients,
  getArchivedPatients,
  getMyPatients,
  isPatientArchived,
  searchDoctorPatients,
  searchPatients,
  unarchivePatient,
  type Patient,
} from '@/features/patients/api/patientRepository';
import {exportPatientsToExcel} from '@/features/patients/utils/exportPatientsExcel';

type PatientTab = 'my' | 'all' | 'discharged';

export default function PatientsScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();

  const [activeTab, setActiveTab] = useState<PatientTab>(() => {
    return route.params?.initialTab || 'my';
  });

  useEffect(() => {
    if (route.params?.initialTab) {
      setActiveTab(route.params.initialTab);
    }
  }, [route.params?.initialTab]);
  type StatusFilter = 'active' | 'archived' | 'all';
  type TimeFilter = 'all' | 'oneWeek' | 'oneMonth' | 'oneYear';
  type SortField =
    | 'patient_registration_date'
    | 'patient_first_name'
    | 'patient_last_name'
    | 'patient_email';
  type SortOrder = 'desc' | 'asc';

  const [patients, setPatients] = useState<Patient[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const loadingMoreRef = useRef(false);

  // Filter & Sort States
  const [patientStatus, setPatientStatus] = useState<StatusFilter>('active');
  const [filterOption, setFilterOption] = useState<TimeFilter>('all');
  const [sortField, setSortField] = useState<SortField>('patient_registration_date');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  // Draft States for Filter Modal
  const [draftStatus, setDraftStatus] = useState<StatusFilter>('active');
  const [draftTime, setDraftTime] = useState<TimeFilter>('all');
  const [draftSort, setDraftSort] = useState<SortField>('patient_registration_date');
  const [draftOrder, setDraftOrder] = useState<SortOrder>('desc');
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  // Dynamic filter options based on active tab (matching web dashboard exactly)
  const statusOptions: Array<{label: string; value: StatusFilter}> =
    activeTab === 'discharged'
      ? []
      : activeTab === 'all'
      ? [
          {label: 'Active Patients', value: 'active'},
          {label: 'All Patients', value: 'all'},
        ]
      : [
          {label: 'Active Patients', value: 'active'},
          {label: 'Discharged Patients', value: 'archived'},
          {label: 'All Patients', value: 'all'},
        ];

  const sortOptions: Array<{label: string; value: SortField}> =
    activeTab === 'my'
      ? [
          {label: 'Registration Date', value: 'patient_registration_date'},
          {label: 'First Name', value: 'patient_first_name'},
          {label: 'Last Name', value: 'patient_last_name'},
        ]
      : [
          {label: 'Registration Date', value: 'patient_registration_date'},
          {label: 'First Name', value: 'patient_first_name'},
          {label: 'Last Name', value: 'patient_last_name'},
          {label: 'Email', value: 'patient_email'},
        ];

  // Adjust filters when switching tabs if current filter is not supported in that tab
  useEffect(() => {
    if (activeTab === 'all' && patientStatus === 'archived') {
      setPatientStatus('active');
    }
    if (activeTab === 'my' && sortField === 'patient_email') {
      setSortField('patient_registration_date');
    }
  }, [activeTab, patientStatus, sortField]);

  const isFilterActive =
    (activeTab !== 'discharged' && patientStatus !== 'active') ||
    filterOption !== 'all' ||
    sortField !== 'patient_registration_date' ||
    sortOrder !== 'desc';

  const openFilterModal = () => {
    const safeStatus = activeTab === 'all' && patientStatus === 'archived' ? 'active' : patientStatus;
    const safeSort = activeTab === 'my' && sortField === 'patient_email' ? 'patient_registration_date' : sortField;
    setDraftStatus(safeStatus);
    setDraftTime(filterOption);
    setDraftSort(safeSort);
    setDraftOrder(sortOrder);
    setFilterModalVisible(true);
  };

  const fetchPatients = useCallback(async () => {
    loadingMoreRef.current = false;
    try {
      const statusParam = activeTab === 'discharged' ? 'archived' : patientStatus;
      if (activeTab === 'my') {
        const res = await getMyPatients({
          page: 1,
          limit: 20,
          status: statusParam,
          filterByTime: filterOption,
          sortBy: sortField,
          sortOrder: sortOrder,
        });
        setPatients(res.patients);
        setTotalCount(res.totalCount ?? res.patients.length);
        setCurrentPage(res.currentPage ?? 1);
        setTotalPages(res.totalPages ?? 1);
      } else if (activeTab === 'all') {
        const res = await getAllPatients({
          page: 1,
          limit: 20,
          status: statusParam,
          filterByTime: filterOption,
          sortBy: sortField,
          sortOrder: sortOrder,
        });
        setPatients(res.patients);
        setTotalCount(res.totalCount ?? res.patients.length);
        setCurrentPage(res.currentPage ?? 1);
        setTotalPages(res.totalPages ?? 1);
      } else {
        const archived = await getArchivedPatients();
        let processed = [...archived];

        // Apply Time Filter for Discharged patients
        if (filterOption !== 'all') {
          const now = Date.now();
          const msMap: Record<string, number> = {
            oneWeek: 7 * 24 * 60 * 60 * 1000,
            oneMonth: 30 * 24 * 60 * 60 * 1000,
            oneYear: 365 * 24 * 60 * 60 * 1000,
          };
          const limitMs = msMap[filterOption] || 0;
          if (limitMs > 0) {
            processed = processed.filter(p => {
              const dateVal =
                p.archived_at ||
                p.archived_date ||
                p.discharge_date ||
                p.patient_registration_date;
              if (!dateVal) return false;
              const time = new Date(dateVal).getTime();
              return !isNaN(time) && now - time <= limitMs;
            });
          }
        }

        // Apply Sorting for Discharged patients
        processed.sort((a, b) => {
          let valA = '';
          let valB = '';
          if (sortField === 'patient_first_name') {
            valA = (a.patient_first_name || '').toLowerCase();
            valB = (b.patient_first_name || '').toLowerCase();
          } else if (sortField === 'patient_last_name') {
            valA = (a.patient_last_name || '').toLowerCase();
            valB = (b.patient_last_name || '').toLowerCase();
          } else if (sortField === 'patient_email') {
            valA = (a.patient_email || '').toLowerCase();
            valB = (b.patient_email || '').toLowerCase();
          } else {
            valA =
              a.archived_at ||
              a.archived_date ||
              a.discharge_date ||
              a.patient_registration_date ||
              '';
            valB =
              b.archived_at ||
              b.archived_date ||
              b.discharge_date ||
              b.patient_registration_date ||
              '';
          }
          if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
          if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
          return 0;
        });

        setPatients(processed);
        setTotalCount(processed.length);
        setCurrentPage(1);
        setTotalPages(1);
      }
    } catch (err: any) {
      console.error('Error fetching patients:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab, patientStatus, filterOption, sortField, sortOrder]);

  const handleLoadMore = async () => {
    if (loading || loadingMoreRef.current || refreshing || searchQuery.trim()) return;
    if (currentPage >= totalPages) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    const nextPage = currentPage + 1;
    const statusParam = activeTab === 'discharged' ? 'archived' : patientStatus;
    try {
      if (activeTab === 'my') {
        const res = await getMyPatients({
          page: nextPage,
          limit: 20,
          status: statusParam,
          filterByTime: filterOption,
          sortBy: sortField,
          sortOrder: sortOrder,
        });
        if (res.patients && res.patients.length > 0) {
          setPatients(prev => {
            const existingIds = new Set(prev.map(p => p._id));
            const uniqueIncoming = res.patients.filter(p => !existingIds.has(p._id));
            return [...prev, ...uniqueIncoming];
          });
          setCurrentPage(res.currentPage ?? nextPage);
        } else {
          setTotalPages(currentPage);
        }
        if (res.totalCount) setTotalCount(res.totalCount);
        if (res.totalPages) setTotalPages(res.totalPages);
      } else if (activeTab === 'all') {
        const res = await getAllPatients({
          page: nextPage,
          limit: 20,
          status: statusParam,
          filterByTime: filterOption,
          sortBy: sortField,
          sortOrder: sortOrder,
        });
        if (res.patients && res.patients.length > 0) {
          setPatients(prev => {
            const existingIds = new Set(prev.map(p => p._id));
            const uniqueIncoming = res.patients.filter(p => !existingIds.has(p._id));
            return [...prev, ...uniqueIncoming];
          });
          setCurrentPage(res.currentPage ?? nextPage);
        } else {
          setTotalPages(currentPage);
        }
        if (res.totalCount) setTotalCount(res.totalCount);
        if (res.totalPages) setTotalPages(res.totalPages);
      }
    } catch (err) {
      console.error('Failed to load more patients:', err);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    setSearchQuery('');
    fetchPatients();
  }, [fetchPatients]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchPatients();
  };

  // Search logic with debouncing
  useEffect(() => {
    if (!searchQuery.trim()) {
      fetchPatients();
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const filterSearchByStatus = (list: Patient[]) => {
          if (activeTab === 'discharged') {
            return list.filter(isPatientArchived);
          }
          if (patientStatus === 'archived') {
            return list.filter(isPatientArchived);
          }
          if (patientStatus === 'active') {
            return list.filter(p => !isPatientArchived(p));
          }
          return list;
        };

        const rawResults =
          activeTab === 'my'
            ? await searchDoctorPatients(searchQuery)
            : await searchPatients(searchQuery);
        const filtered = filterSearchByStatus(rawResults);
        setPatients(filtered);
        setTotalCount(filtered.length);
      } catch (err) {
        console.error('Search failed:', err);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery, activeTab, patientStatus, fetchPatients]);

  const handleUnarchive = async (patient: Patient) => {
    const patientFullName = `${patient.patient_first_name || ''} ${patient.patient_last_name || ''}`.trim();
    Alert.alert(
      'Un-discharge Patient',
      `Are you sure you want to un-discharge ${patientFullName || 'this patient'} and restore them to Active status?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Un-discharge',
          style: 'default',
          onPress: async () => {
            setActionLoadingId(patient._id);
            try {
              const success = await unarchivePatient(patient._id);
              if (success) {
                Alert.alert(
                  'Success',
                  `${patient.patient_first_name || 'Patient'} un-discharged successfully.`,
                );
                fetchPatients();
              } else {
                Alert.alert(
                  'Error',
                  'Failed to un-discharge patient. Please try again.',
                );
              }
            } catch (err: any) {
              Alert.alert(
                'Error',
                err?.response?.data?.message ||
                  err?.message ||
                  'Failed to un-discharge patient. Please try again.',
              );
            } finally {
              setActionLoadingId(null);
            }
          },
        },
      ],
    );
  };

  const handleExportExcel = async () => {
    if (isExporting || activeTab === 'my') {
      return;
    }

    setIsExporting(true);
    try {
      if (activeTab === 'all') {
        const exportData = await exportActivePatients({
          sortBy: sortField,
          sortOrder,
          filterByTime: filterOption,
          status: patientStatus,
        });

        if (!exportData || exportData.length === 0) {
          Alert.alert('No Patients', 'No patients found to export.');
          return;
        }

        await exportPatientsToExcel(exportData, 'active');
      } else {
        const exportData = await getArchivedPatients();

        if (!exportData || exportData.length === 0) {
          Alert.alert('No Patients', 'No discharged patients found to export.');
          return;
        }

        await exportPatientsToExcel(exportData, 'discharged');
      }
    } catch (err: any) {
      console.error('Excel export failed:', err);
      Alert.alert(
        'Export Failed',
        err?.response?.data?.message ||
          err?.message ||
          'Failed to export patients. Please try again.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const renderPatientCard = ({item}: {item: Patient}) => {
    const fullName = `${item.patient_first_name || ''} ${item.patient_last_name || ''}`.trim() || 'Unknown Patient';
    const initials =
      `${item.patient_first_name?.[0] || ''}${item.patient_last_name?.[0] || ''}`.toUpperCase() || 'PT';
    const isDischarged = activeTab === 'discharged' || isPatientArchived(item);
    const dateStr = item.patient_registration_date
      ? new Date(item.patient_registration_date).toLocaleDateString('en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : null;
    const followUpStr = item.follow_Up_Date
      ? new Date(item.follow_Up_Date).toLocaleDateString('en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : null;

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.7}
        onPress={() => {
          navigation.navigate('PatientDetail', {
            patientId: item._id,
            patientName: fullName,
          });
        }}>
        <View style={styles.cardHeader}>
          {/* Avatar Initials */}
          <View style={[styles.avatar, isDischarged && styles.avatarDischarged]}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>

          {/* Patient Details */}
          <View style={styles.patientInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.patientName} numberOfLines={1}>
                {fullName}
              </Text>
              <View style={[styles.statusBadge, isDischarged ? styles.badgeDischarged : styles.badgeActive]}>
                <Text style={[styles.statusText, isDischarged ? styles.statusDischargedText : styles.statusActiveText]}>
                  {isDischarged ? 'Discharged' : 'Active'}
                </Text>
              </View>
            </View>

            {item.UHID ? (
              <Text style={styles.patientIdText}>UHID: {item.UHID}</Text>
            ) : item.patient_id ? (
              <Text style={styles.patientIdText}>ID: {item.patient_id}</Text>
            ) : null}

            {item.patient_phone ? (
              <View style={styles.metaRow}>
                <MaterialCommunityIcons name="phone-outline" size={13} color="#64748B" />
                <Text style={styles.metaText}>{item.patient_phone}</Text>
              </View>
            ) : null}

            {isDischarged ? (
              <View style={styles.metaRow}>
                <MaterialCommunityIcons
                  name="calendar-clock-outline"
                  size={13}
                  color={followUpStr ? '#10B981' : '#64748B'}
                />
                <Text
                  style={[
                    styles.metaText,
                    followUpStr ? styles.followUpScheduledText : undefined,
                  ]}>
                  Follow-up: {followUpStr || 'Not Scheduled'}
                </Text>
              </View>
            ) : null}

            {dateStr ? (
              <View style={styles.metaRow}>
                <MaterialCommunityIcons name="calendar-outline" size={13} color="#64748B" />
                <Text style={styles.metaText}>Registered: {dateStr}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Footer / Action row */}
        <View style={styles.cardFooter}>
          {item.location_name ? (
            <View style={styles.locationTag}>
              <MaterialCommunityIcons name="hospital-building" size={12} color="#007B8E" />
              <Text style={styles.locationTagText} numberOfLines={1}>
                {item.location_name}
              </Text>
            </View>
          ) : (
            <View />
          )}

          {isDischarged ? (
            <TouchableOpacity
              style={styles.unarchiveBtn}
              onPress={() => handleUnarchive(item)}
              disabled={actionLoadingId === item._id}>
              {actionLoadingId === item._id ? (
                <ActivityIndicator size="small" color="#007B8E" />
              ) : (
                <>
                  <MaterialCommunityIcons name="restore" size={15} color="#007B8E" />
                  <Text style={styles.unarchiveBtnText}>Un-discharge</Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <View style={styles.viewArrowRow}>
              <Text style={styles.viewProfileText}>View Profile</Text>
              <MaterialCommunityIcons name="chevron-right" size={18} color="#007B8E" />
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Patients" />

      {/* Top Action Header Card */}
      <View style={styles.topActionCard}>
        <View style={styles.topActionHeaderRow}>
          <View style={styles.topActionLeft}>
            <MaterialCommunityIcons name="account-group-outline" size={26} color="#007B8E" />
            <View style={styles.topActionDivider} />
            <View style={styles.topActionTextContainer}>
              <Text style={styles.topActionTitle}>Patients Hub</Text>
              <Text style={styles.topActionSubtitle}>Manage clinic patients & admissions</Text>
            </View>
          </View>

          {activeTab === 'discharged' ? (
            <ExportExcelButton
              variant="pill"
              isExporting={isExporting}
              onPress={handleExportExcel}
            />
          ) : (
            <TouchableOpacity
              style={styles.registerPatientTopBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('AddPatient')}>
              <MaterialCommunityIcons name="account-plus" size={16} color="#FFFFFF" />
              <Text style={styles.registerPatientTopText}>Register</Text>
            </TouchableOpacity>
          )}
        </View>

        {activeTab === 'all' ? (
          <View style={styles.topActionFooterRow}>
            <ExportExcelButton
              isExporting={isExporting}
              onPress={handleExportExcel}
            />
          </View>
        ) : null}
      </View>

      {/* Segmented Tab Switcher */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'my' && styles.tabButtonActive]}
          onPress={() => setActiveTab('my')}
          activeOpacity={0.7}>
          <Text style={[styles.tabText, activeTab === 'my' && styles.tabTextActive]}>
            My Patients
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'all' && styles.tabButtonActive]}
          onPress={() => setActiveTab('all')}
          activeOpacity={0.7}>
          <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
            Active Patients
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'discharged' && styles.tabButtonActive]}
          onPress={() => setActiveTab('discharged')}
          activeOpacity={0.7}>
          <Text style={[styles.tabText, activeTab === 'discharged' && styles.tabTextActive]}>
            Discharged
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search Input Row with Filter Button */}
      <View style={styles.searchRow}>
        <View style={styles.searchContainer}>
          <MaterialCommunityIcons name="magnify" size={20} color="#64748B" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, phone, or ID..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>

        <TouchableOpacity
          style={[styles.filterButton, isFilterActive && styles.filterButtonActive]}
          activeOpacity={0.7}
          onPress={openFilterModal}>
          <MaterialCommunityIcons
            name="tune-variant"
            size={20}
            color={isFilterActive ? '#FFFFFF' : '#007B8E'}
          />
          {isFilterActive ? <View style={styles.filterActiveBadge} /> : null}
        </TouchableOpacity>
      </View>

      {/* Active Filter Chips */}
      {isFilterActive ? (
        <View style={styles.activeFiltersRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeFiltersScroll}>
            {activeTab !== 'discharged' && patientStatus !== 'active' ? (
              <View style={styles.activeFilterPill}>
                <Text style={styles.activeFilterPillText}>
                  Status: {patientStatus === 'archived' ? 'Discharged' : 'All'}
                </Text>
                <TouchableOpacity onPress={() => setPatientStatus('active')}>
                  <MaterialCommunityIcons name="close" size={13} color="#007B8E" />
                </TouchableOpacity>
              </View>
            ) : null}

            {filterOption !== 'all' ? (
              <View style={styles.activeFilterPill}>
                <Text style={styles.activeFilterPillText}>
                  {filterOption === 'oneWeek'
                    ? 'Last 7 Days'
                    : filterOption === 'oneMonth'
                    ? 'Last 30 Days'
                    : 'Last Year'}
                </Text>
                <TouchableOpacity onPress={() => setFilterOption('all')}>
                  <MaterialCommunityIcons name="close" size={13} color="#007B8E" />
                </TouchableOpacity>
              </View>
            ) : null}

            {sortField !== 'patient_registration_date' || sortOrder !== 'desc' ? (
              <View style={styles.activeFilterPill}>
                <Text style={styles.activeFilterPillText}>
                  {sortField === 'patient_first_name'
                    ? 'First Name'
                    : sortField === 'patient_last_name'
                    ? 'Last Name'
                    : sortField === 'patient_email'
                    ? 'Email'
                    : 'Reg Date'} ({sortOrder === 'asc' ? 'Asc' : 'Desc'})
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setSortField('patient_registration_date');
                    setSortOrder('desc');
                  }}>
                  <MaterialCommunityIcons name="close" size={13} color="#007B8E" />
                </TouchableOpacity>
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.clearAllFiltersBtn}
              onPress={() => {
                setPatientStatus('active');
                setFilterOption('all');
                setSortField('patient_registration_date');
                setSortOrder('desc');
              }}>
              <Text style={styles.clearAllFiltersText}>Clear all</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      ) : null}

      {/* Results Header Count */}
      <View style={styles.countRow}>
        <Text style={styles.countText}>
          {loading
            ? 'Loading patients...'
            : searchQuery
            ? `Found ${patients.length} matching patient${patients.length === 1 ? '' : 's'}`
            : totalCount > 0 && patients.length < totalCount
            ? `Showing ${patients.length} of ${totalCount} patients`
            : `Showing all ${patients.length} patient${patients.length === 1 ? '' : 's'}`}
        </Text>
      </View>

      {/* Patient List */}
      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Fetching patient records...</Text>
        </View>
      ) : patients.length === 0 ? (
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="account-search-outline" size={56} color="#CBD5E1" />
          <Text style={styles.emptyTitle}>No patients found</Text>
          <Text style={styles.emptySubtitle}>
            {searchQuery
              ? `No matching records found for "${searchQuery}".`
              : activeTab === 'discharged'
              ? 'No discharged patients in archive.'
              : 'Start by registering a new patient into the system.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={patients}
          keyExtractor={(item, index) => item._id || `pt_${index}`}
          renderItem={renderPatientCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.2}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#007B8E']} />
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color="#007B8E" />
                <Text style={styles.footerLoaderText}>Loading more patients...</Text>
              </View>
            ) : undefined
          }
        />
      )}

      {/* Filter & Sort Bottom Sheet Modal */}
      <Modal
        visible={filterModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setFilterModalVisible(false)}
          />
          <View style={styles.filterModalCard}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleContainer}>
                <View style={styles.modalHeaderRow}>
                  <MaterialCommunityIcons name="tune-variant" size={20} color="#007B8E" />
                  <Text style={styles.modalTitle}>Filter & Sort</Text>
                </View>
                <Text style={styles.modalSubtitle}>Refine patients by status, date and sorting</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setFilterModalVisible(false)}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={false}>
              {/* Section 1: Patient Status (only shown for My Patients and Active Patients tabs) */}
              {statusOptions.length > 0 ? (
                <View style={styles.filterSection}>
                  <Text style={styles.filterSectionTitle}>Patient Status</Text>
                  <View style={styles.chipsWrap}>
                    {statusOptions.map(item => {
                      const isSelected = draftStatus === item.value;
                      return (
                        <TouchableOpacity
                          key={item.value}
                          style={[styles.filterChip, isSelected && styles.filterChipActive]}
                          onPress={() => setDraftStatus(item.value)}
                          activeOpacity={0.7}>
                          {isSelected ? (
                            <MaterialCommunityIcons
                              name="check-circle"
                              size={15}
                              color="#FFFFFF"
                              style={styles.chipCheck}
                            />
                          ) : null}
                          <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                            {item.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Section 2: Time Range */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Time Range</Text>
                <View style={styles.chipsWrap}>
                  {[
                    {label: 'All Time', value: 'all'},
                    {label: 'Last 7 Days', value: 'oneWeek'},
                    {label: 'Last 30 Days', value: 'oneMonth'},
                    {label: 'Last Year', value: 'oneYear'},
                  ].map(item => {
                    const isSelected = draftTime === item.value;
                    return (
                      <TouchableOpacity
                        key={item.value}
                        style={[styles.filterChip, isSelected && styles.filterChipActive]}
                        onPress={() => setDraftTime(item.value as any)}
                        activeOpacity={0.7}>
                        {isSelected ? (
                          <MaterialCommunityIcons
                            name="check-circle"
                            size={15}
                            color="#FFFFFF"
                            style={styles.chipCheck}
                          />
                        ) : null}
                        <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Section 3: Sort By */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Sort By</Text>
                <View style={styles.chipsWrap}>
                  {sortOptions.map(item => {
                    const isSelected = draftSort === item.value;
                    return (
                      <TouchableOpacity
                        key={item.value}
                        style={[styles.filterChip, isSelected && styles.filterChipActive]}
                        onPress={() => setDraftSort(item.value)}
                        activeOpacity={0.7}>
                        {isSelected ? (
                          <MaterialCommunityIcons
                            name="check-circle"
                            size={15}
                            color="#FFFFFF"
                            style={styles.chipCheck}
                          />
                        ) : null}
                        <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Section 4: Sort Order */}
              <View style={styles.filterSection}>
                <Text style={styles.filterSectionTitle}>Order</Text>
                <View style={styles.chipsWrap}>
                  {[
                    {label: 'Descending (Newest / Z-A)', value: 'desc', icon: 'sort-descending'},
                    {label: 'Ascending (Oldest / A-Z)', value: 'asc', icon: 'sort-ascending'},
                  ].map(item => {
                    const isSelected = draftOrder === item.value;
                    return (
                      <TouchableOpacity
                        key={item.value}
                        style={[styles.filterChip, isSelected && styles.filterChipActive]}
                        onPress={() => setDraftOrder(item.value as any)}
                        activeOpacity={0.7}>
                        <MaterialCommunityIcons
                          name={item.icon as any}
                          size={15}
                          color={isSelected ? '#FFFFFF' : '#64748B'}
                          style={styles.chipCheck}
                        />
                        <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            {/* Modal Actions */}
            <View style={[styles.modalFooter, {paddingBottom: Math.max(insets.bottom, 24) + 12}]}>
              <TouchableOpacity
                style={styles.modalResetBtn}
                onPress={() => {
                  setDraftStatus('active');
                  setDraftTime('all');
                  setDraftSort('patient_registration_date');
                  setDraftOrder('desc');
                }}>
                <Text style={styles.modalResetText}>Reset All</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalApplyBtn}
                onPress={() => {
                  setPatientStatus(draftStatus);
                  setFilterOption(draftTime);
                  setSortField(draftSort);
                  setSortOrder(draftOrder);
                  setFilterModalVisible(false);
                }}>
                <Text style={styles.modalApplyText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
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
  topActionCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  topActionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topActionFooterRow: {
    marginTop: 10,
  },
  topActionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  topActionDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 10,
  },
  topActionTextContainer: {
    flex: 1,
  },
  topActionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  topActionSubtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  registerPatientTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007B8E',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    shadowColor: '#007B8E',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  registerPatientTopText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabButtonActive: {
    backgroundColor: '#007B8E',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 10,
    gap: 8,
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 42,
    fontSize: 14,
    color: '#0F172A',
  },
  filterButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  filterButtonActive: {
    backgroundColor: '#007B8E',
    borderColor: '#007B8E',
  },
  filterActiveBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF4757',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  activeFiltersRow: {
    marginTop: 8,
    marginHorizontal: 16,
  },
  activeFiltersScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E0F2F5',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 16,
    gap: 6,
    borderWidth: 1,
    borderColor: '#B2E2E8',
  },
  activeFilterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#007B8E',
  },
  clearAllFiltersBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  clearAllFiltersText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#EF4444',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  filterModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: -4},
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitleContainer: {
    flex: 1,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
  },
  modalScroll: {
    paddingHorizontal: 20,
  },
  modalScrollContent: {
    paddingVertical: 14,
    gap: 18,
  },
  filterSection: {
    gap: 10,
  },
  filterSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  filterChipActive: {
    backgroundColor: '#007B8E',
    borderColor: '#007B8E',
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  chipCheck: {
    marginRight: 2,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 12,
  },
  modalResetBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalResetText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  modalApplyBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalApplyText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  countRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 6,
  },
  countText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  footerLoader: {
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  footerLoaderText: {
    fontSize: 13,
    color: '#64748B',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#007B8E',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarDischarged: {
    backgroundColor: '#64748B',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  patientInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  patientName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
    marginRight: 8,
  },
  patientIdText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#007B8E',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeActive: {
    backgroundColor: '#DCFCE7',
  },
  badgeDischarged: {
    backgroundColor: '#FEE2E2',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  statusActiveText: {
    color: '#15803D',
  },
  statusDischargedText: {
    color: '#EF4444',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
  },
  followUpScheduledText: {
    color: '#10B981',
    fontWeight: '600',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  locationTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E0F2F5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
    maxWidth: '55%',
  },
  locationTagText: {
    fontSize: 11,
    color: '#007B8E',
    fontWeight: '500',
  },
  viewArrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewProfileText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#007B8E',
  },
  unarchiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E0F2F5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  unarchiveBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#007B8E',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 10,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#334155',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
});
