import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {
  getActivePlans,
  getCompletedPlans,
  type ActivePlanItem,
  type CompletedPlanItem,
  type CompletedPlansTimeFilter,
} from '@/features/plans/api/plansRepository';
import {
  TIME_FILTER_OPTIONS,
  formatPlanDateDdMmYyyy,
} from '@/features/plans/utils/planListHelpers';
import PlanListItemCard from '@/features/plans/components/PlanListItemCard';
import PlanListTableView from '@/features/plans/components/PlanListTableView';
import type {RootStackParamList} from '@/app/navigation/types';

type PlanTab = 'active' | 'completed';
type ViewMode = 'card' | 'table';

const COMPLETED_PAGE_LIMIT = 10;

/**
 * Web-parity Active & Completed Therapy Plans screen (`ActivePlansList.tsx` &
 * `CompletedPlansList.tsx`): supports Active/Completed tabs with live badges,
 * Card & Table view toggle, patient search, Completed time/custom range
 * filtering, and server-side pagination.
 */
export default function ActivePlansScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'ActivePlans'>>();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<PlanTab>(
    route.params?.initialTab || 'active',
  );
  const [viewMode, setViewMode] = useState<ViewMode>('card');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');

  // Active plans state
  const [activePlans, setActivePlans] = useState<ActivePlanItem[]>([]);
  const [activeLoading, setActiveLoading] = useState<boolean>(true);
  const [activeLoadedOnce, setActiveLoadedOnce] = useState<boolean>(false);
  const [activeError, setActiveError] = useState<string | null>(null);

  // Completed plans state
  const [completedPlans, setCompletedPlans] = useState<CompletedPlanItem[]>([]);
  const [completedInitialLoading, setCompletedInitialLoading] =
    useState<boolean>(false);
  const [completedFetching, setCompletedFetching] = useState<boolean>(false);
  const [completedLoadedOnce, setCompletedLoadedOnce] =
    useState<boolean>(false);
  const [completedError, setCompletedError] = useState<string | null>(null);
  const [timeFilter, setTimeFilter] =
    useState<CompletedPlansTimeFilter>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [dateModalTarget, setDateModalTarget] = useState<
    'start' | 'end' | null
  >(null);
  const [completedPage, setCompletedPage] = useState<number>(1);
  const [completedTotalPages, setCompletedTotalPages] = useState<number>(1);
  const [completedTotalCount, setCompletedTotalCount] = useState<number>(0);

  const [refreshing, setRefreshing] = useState<boolean>(false);
  const activeLoadedRef = useRef(false);
  const completedLoadedRef = useRef(false);
  const hasBlurredRef = useRef(false);
  const otherTabStaleRef = useRef(false);

  useEffect(() => {
    if (route.params?.initialTab) {
      setActiveTab(route.params.initialTab);
    }
  }, [route.params?.initialTab]);

  // 400ms debounced search for server-side Completed Plans query
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchQuery.trim();
      setDebouncedSearch(prev => {
        if (prev !== trimmed) {
          setCompletedPage(1);
        }
        return trimmed;
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchActive = useCallback(async (silent = false) => {
    if (!silent) setActiveLoading(true);
    setActiveError(null);
    try {
      const data = await getActivePlans();
      setActivePlans(data);
      activeLoadedRef.current = true;
      setActiveLoadedOnce(true);
    } catch (err: any) {
      setActiveError(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to load active plans.',
      );
    } finally {
      setActiveLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchCompleted = useCallback(
    async (silent = false) => {
      if (timeFilter === 'custom' && (!customStartDate || !customEndDate)) {
        setCompletedFetching(false);
        setRefreshing(false);
        return;
      }

      if (!completedLoadedRef.current && !silent) {
        setCompletedInitialLoading(true);
      }
      if (!silent) {
        setCompletedFetching(true);
      }
      setCompletedError(null);

      try {
        const res = await getCompletedPlans({
          page: completedPage,
          limit: COMPLETED_PAGE_LIMIT,
          filter: timeFilter,
          startDate: customStartDate,
          endDate: customEndDate,
          search: debouncedSearch,
        });
        setCompletedPlans(res.completed_plans);
        setCompletedTotalPages(res.pagination.totalPages);
        setCompletedTotalCount(res.pagination.totalCount);
        completedLoadedRef.current = true;
        setCompletedLoadedOnce(true);
      } catch (err: any) {
        setCompletedError(
          err?.response?.data?.message ||
            err?.message ||
            'Failed to load completed plans.',
        );
      } finally {
        setCompletedInitialLoading(false);
        setCompletedFetching(false);
        setRefreshing(false);
      }
    },
    [
      completedPage,
      timeFilter,
      customStartDate,
      customEndDate,
      debouncedSearch,
    ],
  );

  // Reactive fetch: initial Active load, Completed query/filter/page updates,
  // and refreshing stale tab when returning from PlanDetails.
  useEffect(() => {
    if (activeTab === 'active') {
      if (!activeLoadedRef.current || otherTabStaleRef.current) {
        otherTabStaleRef.current = false;
        fetchActive(activeLoadedRef.current);
      }
    } else {
      otherTabStaleRef.current = false;
      fetchCompleted(false);
    }
  }, [activeTab, fetchActive, fetchCompleted]);

  // Refresh silently only after returning from another screen (e.g. PlanDetails/ClosePlan).
  useEffect(() => {
    const unsubBlur = navigation.addListener('blur', () => {
      hasBlurredRef.current = true;
    });
    const unsubFocus = navigation.addListener('focus', () => {
      if (!hasBlurredRef.current) return;
      hasBlurredRef.current = false;
      otherTabStaleRef.current = true;
      if (activeTab === 'active') {
        fetchActive(true);
      } else {
        fetchCompleted(true);
      }
    });
    return () => {
      unsubBlur();
      unsubFocus();
    };
  }, [navigation, activeTab, fetchActive, fetchCompleted]);

  const handleRefresh = () => {
    setRefreshing(true);
    if (activeTab === 'active') {
      fetchActive(true);
    } else {
      fetchCompleted(true);
    }
  };

  const handleOpenPlan = (plan: ActivePlanItem) => {
    navigation.navigate('PlanDetails', {
      planId: plan._id,
      planName: plan.therapy_name,
      patientId: plan.patient_id,
    });
  };

  const handleTimeFilterSelect = (filterKey: CompletedPlansTimeFilter) => {
    setTimeFilter(filterKey);
    setCompletedPage(1);
    if (filterKey !== 'custom') {
      setCustomStartDate('');
      setCustomEndDate('');
    }
  };

  const handleCustomDatePick = (pickedIso: string) => {
    if (dateModalTarget === 'start') {
      setCustomStartDate(pickedIso);
      setCompletedPage(1);
    } else if (dateModalTarget === 'end') {
      if (customStartDate && pickedIso < customStartDate) {
        setDateModalTarget(null);
        Alert.alert(
          'Invalid Range',
          'End date cannot be earlier than start date.',
        );
        return;
      }
      setCustomEndDate(pickedIso);
      setCompletedPage(1);
    }
    setDateModalTarget(null);
  };

  const filteredActivePlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activePlans;
    return activePlans.filter(p =>
      (p.patient_name || '').toLowerCase().includes(q),
    );
  }, [activePlans, searchQuery]);

  const isCompletedTab = activeTab === 'completed';
  const themeColor = isCompletedTab ? '#16A34A' : '#007B8E';

  const displayedPlans = isCompletedTab ? completedPlans : filteredActivePlans;
  const isInitialLoading = isCompletedTab
    ? completedInitialLoading || (!completedLoadedOnce && completedFetching)
    : activeLoading && !activeLoadedOnce;
  const currentError = isCompletedTab ? completedError : activeError;
  const awaitingCustomDates =
    isCompletedTab &&
    timeFilter === 'custom' &&
    (!customStartDate || !customEndDate);

  const renderPaginationFooter = () => {
    if (!isCompletedTab || completedFetching || completedTotalPages <= 1) {
      return undefined;
    }
    return (
      <View style={styles.paginationWrapper}>
        <TouchableOpacity
          style={[
            styles.paginationBtn,
            completedPage <= 1 && styles.paginationBtnDisabled,
          ]}
          disabled={completedPage <= 1}
          onPress={() => setCompletedPage(p => Math.max(1, p - 1))}>
          <MaterialCommunityIcons
            name="chevron-left"
            size={18}
            color="#1E293B"
          />
          <Text style={styles.paginationBtnText}>Prev</Text>
        </TouchableOpacity>

        <Text style={styles.paginationInfo}>
          Page {completedPage} of {completedTotalPages}
        </Text>

        <TouchableOpacity
          style={[
            styles.paginationBtn,
            completedPage >= completedTotalPages &&
              styles.paginationBtnDisabled,
          ]}
          disabled={completedPage >= completedTotalPages}
          onPress={() =>
            setCompletedPage(p => Math.min(completedTotalPages, p + 1))
          }>
          <Text style={styles.paginationBtnText}>Next</Text>
          <MaterialCommunityIcons
            name="chevron-right"
            size={18}
            color="#1E293B"
          />
        </TouchableOpacity>
      </View>
    );
  };

  const renderHeaderAndControls = () => (
    <View style={styles.controlsSection}>
      {/* Compact Stylish Title Bar + Segmented View Switcher */}
      <View style={styles.titleCard}>
        <View style={styles.titleLeftGroup}>
          <View
            style={[
              styles.titleIconBadge,
              isCompletedTab
                ? styles.titleIconBadgeGreen
                : styles.titleIconBadgeTeal,
            ]}>
            <MaterialCommunityIcons
              name={isCompletedTab ? 'check-decagram-outline' : 'pulse'}
              size={16}
              color={themeColor}
            />
          </View>
          <Text style={styles.pageTitle} numberOfLines={1}>
            {isCompletedTab
              ? 'Completed Therapy Plans'
              : 'Active Therapy Plans'}
          </Text>
        </View>

        <View style={styles.viewToggle}>
          <TouchableOpacity
            style={[
              styles.toggleBtn,
              viewMode === 'card' && styles.toggleBtnRaised,
            ]}
            activeOpacity={0.75}
            onPress={() => setViewMode('card')}>
            <MaterialCommunityIcons
              name="view-grid-outline"
              size={16}
              color={viewMode === 'card' ? themeColor : '#64748B'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.toggleBtn,
              viewMode === 'table' && styles.toggleBtnRaised,
            ]}
            activeOpacity={0.75}
            onPress={() => setViewMode('table')}>
            <MaterialCommunityIcons
              name="table-large"
              size={16}
              color={viewMode === 'table' ? themeColor : '#64748B'}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Minimal Segmented Tabs (Active Plans | Completed Plans) */}
      <View style={styles.planTabs}>
        <TouchableOpacity
          style={[
            styles.planTab,
            activeTab === 'active' && styles.planTabRaised,
          ]}
          activeOpacity={0.75}
          onPress={() => setActiveTab('active')}>
          <MaterialCommunityIcons
            name="clock-outline"
            size={14}
            color={activeTab === 'active' ? '#007B8E' : '#64748B'}
          />
          <Text
            style={[
              styles.planTabText,
              activeTab === 'active' && styles.planTabTextActiveTeal,
            ]}
            numberOfLines={1}>
            Active Plans
          </Text>
          {activeLoadedOnce ? (
            <View
              style={[
                styles.tabCountBadge,
                activeTab === 'active'
                  ? styles.tabCountTeal
                  : styles.tabCountMuted,
              ]}>
              <Text
                style={[
                  styles.tabCountText,
                  activeTab === 'active'
                    ? styles.tabCountTextTeal
                    : styles.tabCountTextMuted,
                ]}>
                {activePlans.length}
              </Text>
            </View>
          ) : null}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.planTab,
            activeTab === 'completed' && styles.planTabRaised,
          ]}
          activeOpacity={0.75}
          onPress={() => setActiveTab('completed')}>
          <MaterialCommunityIcons
            name="check-circle-outline"
            size={14}
            color={activeTab === 'completed' ? '#16A34A' : '#64748B'}
          />
          <Text
            style={[
              styles.planTabText,
              activeTab === 'completed' && styles.planTabTextActiveGreen,
            ]}
            numberOfLines={1}>
            Completed Plans
          </Text>
          {completedLoadedOnce ? (
            <View
              style={[
                styles.tabCountBadge,
                activeTab === 'completed'
                  ? styles.tabCountGreen
                  : styles.tabCountMuted,
              ]}>
              <Text
                style={[
                  styles.tabCountText,
                  activeTab === 'completed'
                    ? styles.tabCountTextGreen
                    : styles.tabCountTextMuted,
                ]}>
                {completedTotalCount}
              </Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchWrapper}>
        <MaterialCommunityIcons name="magnify" size={18} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search patient..."
          placeholderTextColor="#94A3B8"
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
        />
        {searchQuery.length > 0 ? (
          <TouchableOpacity
            onPress={() => setSearchQuery('')}
            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
            <MaterialCommunityIcons
              name="close-circle"
              size={17}
              color="#94A3B8"
            />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Completed Time Filter Pills + Custom Date Pickers */}
      {isCompletedTab ? (
        <View style={styles.timeFilterContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterPillsRow}>
            {TIME_FILTER_OPTIONS.map(opt => {
              const selected = timeFilter === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  activeOpacity={0.75}
                  style={[
                    styles.filterPill,
                    selected && styles.filterPillActiveGreen,
                  ]}
                  onPress={() => handleTimeFilterSelect(opt.key)}>
                  {opt.key === 'all' ? (
                    <MaterialCommunityIcons
                      name="calendar-outline"
                      size={13}
                      color={selected ? '#FFFFFF' : '#64748B'}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.filterPillText,
                      selected && styles.filterPillTextActive,
                    ]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {timeFilter === 'custom' ? (
            <View style={styles.customDateRow}>
              <TouchableOpacity
                style={styles.customDateBtn}
                onPress={() => setDateModalTarget('start')}>
                <MaterialCommunityIcons
                  name="calendar-range"
                  size={14}
                  color="#64748B"
                />
                <Text style={styles.customDateText}>
                  {customStartDate
                    ? formatPlanDateDdMmYyyy(customStartDate)
                    : 'Start Date'}
                </Text>
              </TouchableOpacity>

              <Text style={styles.rangeToText}>to</Text>

              <TouchableOpacity
                style={styles.customDateBtn}
                onPress={() => setDateModalTarget('end')}>
                <MaterialCommunityIcons
                  name="calendar-range"
                  size={14}
                  color="#64748B"
                />
                <Text style={styles.customDateText}>
                  {customEndDate
                    ? formatPlanDateDdMmYyyy(customEndDate)
                    : 'End Date'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : null}

      {currentError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{currentError}</Text>
          <TouchableOpacity
            onPress={() =>
              isCompletedTab ? fetchCompleted(false) : fetchActive(false)
            }>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );

  const renderBodyContent = () => {
    if (isInitialLoading || (isCompletedTab && completedFetching)) {
      return (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.centerContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[themeColor]}
            />
          }>
          <ActivityIndicator size="large" color={themeColor} />
          <Text style={styles.loadingText}>
            {isCompletedTab
              ? 'Loading completed plans...'
              : 'Loading active plans...'}
          </Text>
        </ScrollView>
      );
    }

    if (awaitingCustomDates) {
      return (
        <View style={styles.emptyBox}>
          <MaterialCommunityIcons
            name="calendar-range"
            size={40}
            color="#CBD5E1"
          />
          <Text style={styles.emptyTitle}>Select Custom Date Range</Text>
          <Text style={styles.emptySubtitle}>
            Choose both a Start Date and an End Date above to filter completed
            plans.
          </Text>
        </View>
      );
    }

    if (displayedPlans.length === 0) {
      return (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.emptyBox}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[themeColor]}
            />
          }>
          <MaterialCommunityIcons
            name={isCompletedTab ? 'check-circle-outline' : 'heart-pulse'}
            size={46}
            color="#CBD5E1"
          />
          <Text style={styles.emptyTitle}>
            {isCompletedTab ? 'No Completed Plans' : 'No Active Plans Found'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {isCompletedTab
              ? 'No completed plans found matching your criteria.'
              : 'No plans found matching your criteria.'}
          </Text>
        </ScrollView>
      );
    }

    if (viewMode === 'table') {
      return (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollBody,
            {paddingBottom: Math.max(insets.bottom + 24, 36)},
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[themeColor]}
            />
          }
          showsVerticalScrollIndicator={false}>
          <PlanListTableView
            plans={displayedPlans}
            mode={activeTab}
            onPress={handleOpenPlan}
          />
          {renderPaginationFooter()}
        </ScrollView>
      );
    }

    return (
      <FlatList
        data={displayedPlans}
        keyExtractor={item => item._id}
        renderItem={({item}) => (
          <PlanListItemCard
            plan={item}
            mode={activeTab}
            onPress={handleOpenPlan}
          />
        )}
        ItemSeparatorComponent={ListCardGap}
        ListFooterComponent={renderPaginationFooter()}
        contentContainerStyle={[
          styles.scrollBody,
          {paddingBottom: Math.max(insets.bottom + 24, 36)},
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[themeColor]}
          />
        }
      />
    );
  };

  return (
    <View style={styles.container}>
      <BackTopTab
        screenName={
          isCompletedTab ? 'Completed Therapy Plans' : 'Active Therapy Plans'
        }
      />

      {renderHeaderAndControls()}

      <View style={styles.flex}>{renderBodyContent()}</View>

      <CalendarPickerModal
        visible={dateModalTarget !== null}
        theme="light"
        title={
          dateModalTarget === 'start' ? 'Select Start Date' : 'Select End Date'
        }
        initialDate={
          dateModalTarget === 'start'
            ? customStartDate || undefined
            : customEndDate || customStartDate || undefined
        }
        maxDate={
          dateModalTarget === 'start' ? customEndDate || undefined : undefined
        }
        onSelectDate={handleCustomDatePick}
        onClose={() => setDateModalTarget(null)}
      />
    </View>
  );
}

function ListCardGap() {
  return <View style={styles.cardGap} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F9FA',
  },
  flex: {
    flex: 1,
  },
  controlsSection: {
    backgroundColor: '#F7F9FA',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 10,
  },
  titleCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 6,
    paddingLeft: 10,
    paddingRight: 6,
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  titleLeftGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minWidth: 0,
  },
  titleIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleIconBadgeTeal: {
    backgroundColor: '#E6F4F6',
  },
  titleIconBadgeGreen: {
    backgroundColor: '#DCFCE7',
  },
  pageTitle: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.2,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 3,
    gap: 2,
    flexShrink: 0,
  },
  toggleBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnRaised: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  planTabs: {
    flexDirection: 'row',
    backgroundColor: '#E9EFF4',
    borderRadius: 11,
    padding: 3,
    gap: 3,
  },
  planTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 6.5,
    borderRadius: 8,
  },
  planTabRaised: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  planTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    flexShrink: 1,
  },
  planTabTextActiveTeal: {
    color: '#007B8E',
    fontWeight: '700',
  },
  planTabTextActiveGreen: {
    color: '#16A34A',
    fontWeight: '700',
  },
  tabCountBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  tabCountTeal: {
    backgroundColor: '#E6F4F6',
  },
  tabCountGreen: {
    backgroundColor: '#DCFCE7',
  },
  tabCountMuted: {
    backgroundColor: '#DCE4EC',
  },
  tabCountText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  tabCountTextTeal: {
    color: '#007B8E',
  },
  tabCountTextGreen: {
    color: '#16A34A',
  },
  tabCountTextMuted: {
    color: '#475569',
  },
  searchWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  timeFilterContainer: {
    gap: 8,
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 1,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterPillActiveGreen: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
  },
  customDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customDateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  customDateText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  rangeToText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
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
  scrollBody: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  cardGap: {
    height: 14,
  },
  centerContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 32,
  },
  loadingText: {
    fontSize: 13.5,
    color: '#64748B',
  },
  emptyBox: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    margin: 16,
    borderRadius: 12,
    padding: 36,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#334155',
    marginTop: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 19,
  },
  paginationWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginTop: 18,
    paddingVertical: 10,
  },
  paginationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  paginationBtnDisabled: {
    opacity: 0.45,
  },
  paginationBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  paginationInfo: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
});
