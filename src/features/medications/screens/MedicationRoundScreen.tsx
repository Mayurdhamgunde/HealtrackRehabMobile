import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import {
  getMedicationRoundPatients,
  logMedicationDose,
  type MarkDoseStatus,
  type MedicationSlot,
  type RoundFilter,
  type RoundPatient,
} from '@/features/medications/api/medicationIntakeRepository';
import {
  extractMedicationApiError,
  formatPrettyFullDate,
  summarizePatientRound,
} from '@/features/medications/utils/medicationHelpers';
import RoundPatientCard from '@/features/medications/components/RoundPatientCard';
import RoundPatientModal from '@/features/medications/components/RoundPatientModal';

const PAGE_SIZE = 12;

const FILTERS: Array<{key: RoundFilter; label: string}> = [
  {key: 'all', label: 'All patients'},
  {key: 'due', label: 'Due today'},
  {key: 'pending', label: 'Pending doses'},
];

/**
 * Nurse/doctor daily Medication Round screen mirroring Web `MedicationRound.tsx`:
 * searches active in-patients by name/UHID, filters by due/pending doses,
 * paginates cleanly, and opens per-patient dose marking modal.
 */
export default function MedicationRoundScreen() {
  const insets = useSafeAreaInsets();
  const [patients, setPatients] = useState<RoundPatient[]>([]);
  const [date, setDate] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [filter, setFilter] = useState<RoundFilter>('all');
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await getMedicationRoundPatients({
        page,
        limit: PAGE_SIZE,
        filter,
        q: debouncedSearch,
      });
      setPatients(data.patients);
      setDate(data.date);
      setTotalPages(Math.max(1, data.totalPages || 0));
      setTotalCount(data.totalCount);
    } catch (err: any) {
      setError(
        extractMedicationApiError(err, 'Could not load medication round.'),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, filter, debouncedSearch]);

  useEffect(() => {
    load(false);
  }, [load]);

  const handleMark = async (
    prescriptionId: string,
    medicationId: string,
    slot: MedicationSlot,
    status: MarkDoseStatus,
  ) => {
    const key = `${medicationId}|${slot}`;
    setSavingKey(key);
    setSaveError(null);
    try {
      const saved = await logMedicationDose({
        prescription_id: prescriptionId,
        medication_id: medicationId,
        scheduled_date: date,
        slot,
        status,
      });

      // Update the patient in place so cards do not reshuffle mid-round
      // when viewing the "Pending doses" filter.
      setPatients(prev =>
        prev.map(p => {
          if (String(p.patient_id) !== String(selectedId)) return p;
          const nextPrescriptions = p.prescriptions.map(rx =>
            String(rx.prescription_id) !== String(prescriptionId)
              ? rx
              : {
                  ...rx,
                  medications: rx.medications.map(m =>
                    String(m.medication_id) !== String(medicationId)
                      ? m
                      : {
                          ...m,
                          doses: m.doses.map(d =>
                            d.slot === slot
                              ? {
                                  ...d,
                                  status: saved?.status || status,
                                  taken_at: saved?.taken_at ?? null,
                                  recorded_by_name:
                                    saved?.recorded_by_name ?? null,
                                }
                              : d,
                          ),
                        },
                  ),
                },
          );
          const updatedPatient: RoundPatient = {
            ...p,
            prescriptions: nextPrescriptions,
          };
          return {
            ...updatedPatient,
            summary: summarizePatientRound(updatedPatient),
          };
        }),
      );
    } catch (err: any) {
      setSaveError(
        extractMedicationApiError(err, 'Could not record this dose.'),
      );
    } finally {
      setSavingKey(null);
    }
  };

  const selectedPatient = useMemo(
    () =>
      selectedId
        ? patients.find(p => String(p.patient_id) === String(selectedId)) ||
          null
        : null,
    [patients, selectedId],
  );

  const pagePending = useMemo(
    () =>
      patients.reduce((n, p) => n + summarizePatientRound(p).pending, 0),
    [patients],
  );

  const renderListHeader = () => (
    <View style={styles.headerSection}>
      {/* Hero Summary Header */}
      <View style={styles.headerCard}>
        <View style={styles.headerTop}>
          <View style={styles.titleRow}>
            <MaterialCommunityIcons name="pill" size={22} color="#007B8E" />
            <Text style={styles.titleText}>Medication Round</Text>
          </View>
          <Text style={styles.subtitleText}>
            {date ? formatPrettyFullDate(date) : 'Today'}
          </Text>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBlock}>
            <Text style={styles.statNum}>{totalCount}</Text>
            <Text style={styles.statLabel}>PATIENTS</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBlock}>
            <Text style={styles.statNum}>{pagePending}</Text>
            <Text style={styles.statLabel}>PENDING ON THIS PAGE</Text>
          </View>
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchBox}>
        <MaterialCommunityIcons
          name="magnify"
          size={18}
          color="#94A3B8"
          style={styles.searchIcon}
        />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name or UHID…"
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {search.length > 0 ? (
          <TouchableOpacity
            onPress={() => setSearch('')}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
            <MaterialCommunityIcons
              name="close-circle"
              size={17}
              color="#94A3B8"
            />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Filter Pills */}
      <View style={styles.filterGroup}>
        {FILTERS.map(f => {
          const active = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              activeOpacity={0.75}
              style={[styles.filterBtn, active && styles.filterActive]}
              onPress={() => {
                setFilter(f.key);
                setPage(1);
                setSelectedId(null);
              }}>
              <Text
                style={[
                  styles.filterBtnText,
                  active && styles.filterBtnTextActive,
                ]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => load(false)}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );

  const renderFooter = () => {
    if (totalPages <= 1) return undefined;
    return (
      <View style={styles.pagination}>
        <TouchableOpacity
          style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}
          disabled={page <= 1}
          onPress={() => setPage(p => Math.max(1, p - 1))}>
          <MaterialCommunityIcons
            name="chevron-left"
            size={16}
            color="#1E293B"
          />
          <Text style={styles.pageBtnText}>Prev</Text>
        </TouchableOpacity>
        <Text style={styles.pageInfo}>
          Page {page} of {totalPages}
        </Text>
        <TouchableOpacity
          style={[styles.pageBtn, page >= totalPages && styles.pageBtnDisabled]}
          disabled={page >= totalPages}
          onPress={() => setPage(p => p + 1)}>
          <Text style={styles.pageBtnText}>Next</Text>
          <MaterialCommunityIcons
            name="chevron-right"
            size={16}
            color="#1E293B"
          />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Medication Round" />

      <FlatList
        data={loading ? [] : patients}
        keyExtractor={item => String(item.patient_id)}
        ListHeaderComponent={renderListHeader()}
        ListFooterComponent={renderFooter()}
        renderItem={({item}) => (
          <RoundPatientCard
            patient={item}
            onOpen={p => {
              setSaveError(null);
              setSelectedId(String(p.patient_id));
            }}
          />
        )}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centerNote}>
              <ActivityIndicator size="large" color="#007B8E" />
              <Text style={styles.centerNoteText}>Loading round…</Text>
            </View>
          ) : (
            <View style={styles.centerNote}>
              <MaterialCommunityIcons
                name="clipboard-check-outline"
                size={34}
                color="#CBD5E1"
              />
              <Text style={styles.centerNoteText}>
                {filter === 'all' && !debouncedSearch
                  ? 'No patients with an active prescription.'
                  : 'No patients match this filter.'}
              </Text>
            </View>
          )
        }
        ItemSeparatorComponent={ListSeparator}
        contentContainerStyle={[
          styles.listContent,
          {paddingBottom: Math.max(insets.bottom + 24, 36)},
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            colors={['#007B8E']}
          />
        }
        showsVerticalScrollIndicator={false}
      />

      <RoundPatientModal
        patient={selectedPatient}
        savingKey={savingKey}
        saveError={saveError}
        onMark={handleMark}
        onClose={() => setSelectedId(null)}
      />
    </View>
  );
}

function ListSeparator() {
  return <View style={styles.itemGap} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  listContent: {
    padding: 16,
  },
  headerSection: {
    gap: 12,
    marginBottom: 14,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 16,
    gap: 14,
  },
  headerTop: {
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titleText: {
    fontSize: 19,
    fontWeight: '700',
    color: '#1E293B',
  },
  subtitleText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 16,
  },
  statBlock: {
    flex: 1,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: '#E2E8F0',
  },
  statNum: {
    fontSize: 20,
    fontWeight: '700',
    color: '#007B8E',
    lineHeight: 24,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#64748B',
    marginTop: 2,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 42,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#1E293B',
    paddingVertical: 0,
  },
  filterGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterActive: {
    backgroundColor: '#007B8E',
    borderColor: '#007B8E',
  },
  filterBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  filterBtnTextActive: {
    color: '#FFFFFF',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#B91C1C',
  },
  retryText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#991B1B',
  },
  itemGap: {
    height: 12,
  },
  centerNote: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 48,
  },
  centerNoteText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    marginTop: 18,
  },
  pageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pageBtnDisabled: {
    opacity: 0.4,
  },
  pageBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  pageInfo: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
});
