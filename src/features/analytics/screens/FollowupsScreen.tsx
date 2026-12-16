import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {
  exportFollowUpsReport,
  getFollowUpsByScope,
  type FollowUpPatientRecord,
  type FollowUpScope,
  type FollowUpsPagination,
} from '@/features/analytics/api/analyticsRepository';
import {
  addDaysToIso,
  formatFilterDateDdMmYyyy,
  formatFollowUpDayHeading,
  getDefaultFollowUpDates,
  getMonthWindowEnd,
  groupFollowUpsByDay,
  type FollowUpDaySection,
} from '@/features/analytics/utils/followupHelpers';
import {exportFollowUpsToExcel} from '@/features/analytics/utils/exportFollowupsExcel';
import FollowupPatientTile from '@/features/analytics/components/FollowupPatientTile';
import {formatLocalDateIso} from '@/utils/xlsxFileExporter';

type FetchDirection = 'init' | 'forward' | 'backward';

/**
 * Web-parity Follow-ups screen matching `DoctorHealtrackai/src/screens/AfterCareSession.tsx`
 * (`/get/aftercare`): My Follow-ups vs All Follow-ups scope toggle, From/To date filters,
 * Export Week/Month `.xlsx`, Load Previous / forward pagination, day-grouped overdue cards,
 * and direct tap-through to patient Rehab/Aftercare profile.
 */
export default function FollowupsScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const [patients, setPatients] = useState<FollowUpPatientRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [loadingPrev, setLoadingPrev] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [dateFilter, setDateFilter] = useState(getDefaultFollowUpDates);
  const [dateModalTarget, setDateModalTarget] = useState<'from' | 'to' | null>(
    null,
  );
  const [activeScope, setActiveScope] = useState<FollowUpScope>('my');
  const [exporting, setExporting] = useState<'week' | 'month' | null>(null);

  const [forwardWindow, setForwardWindow] = useState(getDefaultFollowUpDates);
  const [forwardPage, setForwardPage] = useState<number>(1);
  const [forwardPagination, setForwardPagination] =
    useState<FollowUpsPagination | null>(null);

  const [backwardWindow, setBackwardWindow] = useState(getDefaultFollowUpDates);
  const [backwardPage, setBackwardPage] = useState<number>(1);
  const [backwardPagination, setBackwardPagination] =
    useState<FollowUpsPagination | null>(null);

  const requestIdRef = useRef<number>(0);
  const pagingRef = useRef<boolean>(false);
  const hasBlurredRef = useRef<boolean>(false);

  const fetchFollowUps = useCallback(
    async (
      from: string,
      to: string,
      pageNum: number,
      direction: FetchDirection,
      scope: FollowUpScope,
      silent = false,
    ) => {
      if (direction !== 'init' && pagingRef.current) return;

      let myRequestId = requestIdRef.current;
      if (direction === 'init') {
        requestIdRef.current += 1;
        myRequestId = requestIdRef.current;
        pagingRef.current = false;
      } else {
        pagingRef.current = true;
      }

      setError(null);
      if (direction === 'init' && !silent) setLoading(true);
      else if (direction === 'forward') setLoadingMore(true);
      else if (direction === 'backward') setLoadingPrev(true);

      try {
        const res = await getFollowUpsByScope({
          scope,
          page: pageNum,
          limit: 20,
          from: from || undefined,
          to: to || undefined,
        });

        // Ignore stale responses if scope or date filters changed mid-flight
        if (requestIdRef.current !== myRequestId) return;

        const newPatients = res.patients;
        setPatients(prev => {
          if (direction === 'init') return newPatients;
          const existingIds = new Set(prev.map(p => p._id));
          return [
            ...prev,
            ...newPatients.filter(p => !existingIds.has(p._id)),
          ];
        });

        if (direction === 'backward') {
          setBackwardWindow({from, to});
          setBackwardPage(pageNum);
          setBackwardPagination(res.pagination);
        } else {
          setForwardWindow({from, to});
          setForwardPage(pageNum);
          setForwardPagination(res.pagination);
          if (direction === 'init') {
            setBackwardWindow({from, to});
            setBackwardPage(1);
            setBackwardPagination(null);
          }
        }
      } catch (err: any) {
        if (requestIdRef.current !== myRequestId) return;
        setError(
          err?.response?.data?.message ||
            err?.message ||
            'Failed to load follow-ups.',
        );
        if (direction === 'init') setPatients([]);
      } finally {
        if (requestIdRef.current === myRequestId) {
          if (direction === 'init') setLoading(false);
          else if (direction === 'forward') setLoadingMore(false);
          else setLoadingPrev(false);
          setRefreshing(false);
        }
        if (direction !== 'init') {
          pagingRef.current = false;
        }
      }
    },
    [],
  );

  // Reload whenever date filter or My/All scope changes
  useEffect(() => {
    fetchFollowUps(dateFilter.from, dateFilter.to, 1, 'init', activeScope);
  }, [dateFilter.from, dateFilter.to, activeScope, fetchFollowUps]);

  // Silently refresh after returning from PatientDetail
  useEffect(() => {
    const unsubBlur = navigation.addListener('blur', () => {
      hasBlurredRef.current = true;
    });
    const unsubFocus = navigation.addListener('focus', () => {
      if (!hasBlurredRef.current) return;
      hasBlurredRef.current = false;
      fetchFollowUps(
        dateFilter.from,
        dateFilter.to,
        1,
        'init',
        activeScope,
        true,
      );
    });
    return () => {
      unsubBlur();
      unsubFocus();
    };
  }, [navigation, dateFilter.from, dateFilter.to, activeScope, fetchFollowUps]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchFollowUps(
      dateFilter.from,
      dateFilter.to,
      1,
      'init',
      activeScope,
      true,
    );
  };

  const loadPrevious = () => {
    if (pagingRef.current || loadingPrev || loading) return;
    if (backwardPagination?.has_next) {
      fetchFollowUps(
        backwardWindow.from,
        backwardWindow.to,
        backwardPage + 1,
        'backward',
        activeScope,
      );
    } else {
      const prevTo = addDaysToIso(backwardWindow.from, -1);
      const prevFrom = addDaysToIso(prevTo, -7);
      fetchFollowUps(prevFrom, prevTo, 1, 'backward', activeScope);
    }
  };

  const loadNextPageOrWeek = (shiftWeekIfDone: boolean) => {
    if (pagingRef.current || loading || loadingMore) return;
    if (forwardPagination?.has_next) {
      fetchFollowUps(
        forwardWindow.from,
        forwardWindow.to,
        forwardPage + 1,
        'forward',
        activeScope,
      );
    } else if (shiftWeekIfDone) {
      const nextFrom = addDaysToIso(forwardWindow.to, 1);
      const nextTo = addDaysToIso(nextFrom, 7);
      fetchFollowUps(nextFrom, nextTo, 1, 'forward', activeScope);
    }
  };

  const handleDatePick = (pickedIso: string) => {
    if (dateModalTarget === 'from') {
      setDateFilter(prev => ({
        from: pickedIso,
        to: prev.to && prev.to < pickedIso ? addDaysToIso(pickedIso, 7) : prev.to,
      }));
    } else if (dateModalTarget === 'to') {
      if (dateFilter.from && pickedIso < dateFilter.from) {
        setDateModalTarget(null);
        Alert.alert(
          'Invalid Range',
          '"To" date cannot be earlier than "From" date.',
        );
        return;
      }
      setDateFilter(prev => ({...prev, to: pickedIso}));
    }
    setDateModalTarget(null);
  };

  const handleExport = async (range: 'week' | 'month') => {
    if (exporting) return;
    setExporting(range);
    try {
      const from = dateFilter.from || formatLocalDateIso(new Date());
      const to =
        range === 'week' ? addDaysToIso(from, 6) : getMonthWindowEnd(from);

      const data = await exportFollowUpsReport({
        from,
        to,
        scope: activeScope,
      });

      if (!data.patients.length) {
        Alert.alert(
          'No Follow-ups Found',
          `No follow-ups found between ${from} and ${to}.`,
        );
        return;
      }
      if (data.truncated) {
        Alert.alert(
          'Export Truncated',
          'Too many follow-ups in this range. The export was limited to the first 5000 rows.',
        );
      }

      await exportFollowUpsToExcel(data.patients, {
        scope: activeScope,
        range,
        from,
        to,
      });
    } catch (err: any) {
      Alert.alert(
        'Export Failed',
        err?.response?.data?.message ||
          err?.message ||
          'Failed to export follow-ups. Please try again.',
      );
    } finally {
      setExporting(null);
    }
  };

  const handleOpenPatient = (patient: FollowUpPatientRecord) => {
    const fullName = `${patient.patient_first_name || ''} ${patient.patient_last_name || ''}`.trim();
    navigation.navigate('PatientDetail', {
      patientId: patient._id,
      patientName: fullName || 'Patient',
      initialTab: 'rehab',
    });
  };

  const daySections = useMemo(() => groupFollowUpsByDay(patients), [patients]);

  const renderHeroAndControls = () => (
    <View style={styles.listHeaderWrap}>
      {/* Clean Full-Bleed White Hero Header */}
      <View style={styles.heroCard}>
        <View style={styles.heroBanner}>
          <View style={styles.heroIconTile}>
            <MaterialCommunityIcons
              name="calendar-check-outline"
              size={19}
              color="#0D6E7A"
            />
          </View>
          <View style={styles.heroBannerBody}>
            <Text style={styles.heroTitle}>
              {activeScope === 'my'
                ? 'My Upcoming Follow-ups'
                : 'All Upcoming Follow-ups'}
            </Text>
            <Text style={styles.heroSubtitle}>
              {activeScope === 'my'
                ? 'Patients assigned to you or your care team due for follow-up'
                : 'All clinic patients due for aftercare and routine follow-up'}
            </Text>
          </View>
        </View>

        {/* Stacked Date Filter Card */}
        <View style={styles.dateFilterBox}>
          <MaterialCommunityIcons
            name="filter-outline"
            size={18}
            color="#0D6E7A"
          />
          <TouchableOpacity
            style={styles.dateChipBtn}
            activeOpacity={0.75}
            onPress={() => setDateModalTarget('from')}>
            <View style={styles.dateTextStack}>
              <Text style={styles.dateChipLabel}>From:</Text>
              <Text style={styles.dateChipValue}>
                {formatFilterDateDdMmYyyy(dateFilter.from)}
              </Text>
            </View>
            <MaterialCommunityIcons
              name="calendar-blank-outline"
              size={16}
              color="#94A3B8"
            />
          </TouchableOpacity>

          <View style={styles.dateDivider} />

          <TouchableOpacity
            style={styles.dateChipBtn}
            activeOpacity={0.75}
            onPress={() => setDateModalTarget('to')}>
            <View style={styles.dateTextStack}>
              <Text style={styles.dateChipLabel}>To:</Text>
              <Text style={styles.dateChipValue}>
                {formatFilterDateDdMmYyyy(dateFilter.to)}
              </Text>
            </View>
            <MaterialCommunityIcons
              name="calendar-blank-outline"
              size={16}
              color="#94A3B8"
            />
          </TouchableOpacity>
        </View>

        {/* Outlined Mint-Teal Export Buttons */}
        <View style={styles.exportRow}>
          <TouchableOpacity
            style={[styles.exportBtn, exporting === 'week' && styles.btnBusy]}
            disabled={Boolean(exporting)}
            activeOpacity={0.78}
            onPress={() => handleExport('week')}>
            {exporting === 'week' ? (
              <ActivityIndicator size="small" color="#0D6E7A" />
            ) : (
              <MaterialCommunityIcons
                name="file-excel-outline"
                size={16}
                color="#0D6E7A"
              />
            )}
            <Text style={styles.exportBtnText}>
              {exporting === 'week' ? 'Exporting...' : 'Export Week'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.exportBtn, exporting === 'month' && styles.btnBusy]}
            disabled={Boolean(exporting)}
            activeOpacity={0.78}
            onPress={() => handleExport('month')}>
            {exporting === 'month' ? (
              <ActivityIndicator size="small" color="#0D6E7A" />
            ) : (
              <MaterialCommunityIcons
                name="file-excel-outline"
                size={16}
                color="#0D6E7A"
              />
            )}
            <Text style={styles.exportBtnText}>
              {exporting === 'month' ? 'Exporting...' : 'Export Month'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            onPress={() =>
              fetchFollowUps(
                dateFilter.from,
                dateFilter.to,
                1,
                'init',
                activeScope,
              )
            }>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Centered Pill Load Previous Button */}
      {!loading ? (
        <View style={styles.loadPrevRow}>
          <TouchableOpacity
            style={[styles.loadPrevBtn, loadingPrev && styles.btnBusy]}
            disabled={loadingPrev}
            activeOpacity={0.8}
            onPress={loadPrevious}>
            {loadingPrev ? (
              <ActivityIndicator size="small" color="#0D6E7A" />
            ) : (
              <MaterialCommunityIcons
                name="history"
                size={16}
                color="#0D6E7A"
              />
            )}
            <Text style={styles.loadPrevText}>
              {loadingPrev ? 'Loading...' : 'Load Previous'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );

  const renderDaySection = ({item}: {item: FollowUpDaySection}) => (
    <View style={styles.daySection}>
      <View style={styles.dayHeaderCard}>
        <View style={styles.dayAccentBar} />
        <View style={styles.dayHeaderContent}>
          <View style={styles.dayTitleGroup}>
            <Text
              style={[
                styles.dayTitle,
                item.overdue && styles.dayTitleOverdue,
              ]}>
              {formatFollowUpDayHeading(item.dateKey)}
            </Text>
            {item.overdue ? (
              <View style={styles.overdueBadge}>
                <Text style={styles.overdueBadgeText}>Overdue</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.dayPatientCount}>
            {item.patients.length}{' '}
            {item.patients.length === 1 ? 'Patient' : 'Patients'}
          </Text>
        </View>
      </View>

      <View style={styles.tilesStack}>
        {item.patients.map(patient => (
          <FollowupPatientTile
            key={patient._id}
            patient={patient}
            onPress={handleOpenPatient}
          />
        ))}
      </View>
    </View>
  );

  const renderFooter = () => {
    if (loadingMore) {
      return (
        <View style={styles.footerLoader}>
          <ActivityIndicator size="small" color="#0D6E7A" />
        </View>
      );
    }
    if (daySections.length === 0 || forwardPagination?.has_next) {
      return undefined;
    }
    return (
      <View style={styles.loadNextRow}>
        <TouchableOpacity
          style={styles.loadNextBtn}
          activeOpacity={0.8}
          onPress={() => loadNextPageOrWeek(true)}>
          <MaterialCommunityIcons
            name="calendar-arrow-right"
            size={16}
            color="#0D6E7A"
          />
          <Text style={styles.loadNextText}>Load Next Week</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Follow-ups" />

      <FlatList
        data={loading ? [] : daySections}
        keyExtractor={item => item.dateKey}
        renderItem={renderDaySection}
        ListHeaderComponent={renderHeroAndControls()}
        ListFooterComponent={renderFooter()}
        onEndReachedThreshold={0.35}
        onEndReached={() => {
          if (forwardPagination?.has_next) {
            loadNextPageOrWeek(false);
          }
        }}
        ListEmptyComponent={
          loading ? (
            <View style={styles.centeredState}>
              <ActivityIndicator size="large" color="#0D6E7A" />
              <Text style={styles.loadingText}>Loading patients...</Text>
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                No {activeScope === 'my' ? 'personal' : 'clinic'} upcoming
                follow-ups found for the selected dates.
              </Text>
            </View>
          )
        }
        contentContainerStyle={[
          styles.listContent,
          {paddingBottom: Math.max(insets.bottom + 90, 108)},
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={['#0D6E7A']}
          />
        }
        showsVerticalScrollIndicator={false}
      />

      {/* Floating My Follow-ups / All Follow-ups Toggle */}
      <View
        style={[
          styles.floatingWrap,
          {bottom: Math.max(insets.bottom + 14, 18)},
        ]}>
        <View style={styles.floatingCapsule}>
          <TouchableOpacity
            style={[
              styles.floatingBtn,
              activeScope === 'my' && styles.floatingBtnActive,
            ]}
            activeOpacity={0.85}
            onPress={() => {
              if (activeScope !== 'my') setActiveScope('my');
            }}>
            <Text
              style={[
                styles.floatingBtnText,
                activeScope === 'my' && styles.floatingBtnTextActive,
              ]}>
              My Follow-ups
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.floatingBtn,
              activeScope === 'all' && styles.floatingBtnActive,
            ]}
            activeOpacity={0.85}
            onPress={() => {
              if (activeScope !== 'all') setActiveScope('all');
            }}>
            <Text
              style={[
                styles.floatingBtnText,
                activeScope === 'all' && styles.floatingBtnTextActive,
              ]}>
              All Follow-ups
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <CalendarPickerModal
        visible={dateModalTarget !== null}
        theme="light"
        title={
          dateModalTarget === 'from'
            ? 'Select From Date'
            : 'Select To Date'
        }
        initialDate={
          dateModalTarget === 'from' ? dateFilter.from : dateFilter.to
        }
        onSelectDate={handleDatePick}
        onClose={() => setDateModalTarget(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  listContent: {
    padding: 16,
  },
  listHeaderWrap: {
    gap: 14,
    marginBottom: 14,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: -16,
    marginTop: -16,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  heroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#F0FDFA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBEBF0',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  heroIconTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroBannerBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  heroSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
    lineHeight: 16.5,
  },
  dateFilterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  dateChipBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  dateTextStack: {
    flex: 1,
    gap: 2,
  },
  dateChipLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  dateChipValue: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  dateDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },
  exportRow: {
    flexDirection: 'row',
    gap: 10,
  },
  exportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  btnBusy: {
    opacity: 0.65,
  },
  exportBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  errorBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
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
  loadPrevRow: {
    alignItems: 'center',
  },
  loadPrevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 8.5,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  loadPrevText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  centeredState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 12,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#475569',
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    paddingHorizontal: 20,
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: '#475569',
    textAlign: 'center',
  },
  daySection: {
    marginBottom: 20,
    gap: 10,
  },
  dayHeaderCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  dayAccentBar: {
    width: 4,
    backgroundColor: '#0D6E7A',
  },
  dayHeaderContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  dayTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  dayTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#131B2E',
  },
  dayTitleOverdue: {
    color: '#BA1A1A',
  },
  overdueBadge: {
    backgroundColor: '#FFEBEE',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  overdueBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#C62828',
  },
  dayPatientCount: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
  tilesStack: {
    gap: 10,
  },
  footerLoader: {
    paddingVertical: 18,
    alignItems: 'center',
  },
  loadNextRow: {
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 8,
  },
  loadNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0D6E7A',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  loadNextText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  floatingWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  floatingCapsule: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 5,
    gap: 4,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
  floatingBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 24,
  },
  floatingBtnActive: {
    backgroundColor: '#0D6E7A',
  },
  floatingBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  floatingBtnTextActive: {
    color: '#FFFFFF',
  },
});
