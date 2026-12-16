/**
 * PackagesScreen (Web-synced Revenue -> Packages)
 *
 * Mobile-optimized layout mirroring Web `DoctorHealtrackai/src/screens/package.tsx`:
 * - Compact header bar with contextual + Assign Package / + New Template CTA
 * - Segmented tabs: Patient Packages | Package Templates
 * - 3-column KPI strip (Total Billed, Collected, Outstanding)
 * - 1-tap Active / Cancelled / All filter chips + search bar
 * - Un-nested, scannable cards with labeled action pills & pagination
 */
import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {formatINR} from '@/features/payments/api/paymentsRepository';
import {
  extractPackageError,
  formatPackageDay,
  getPackageDetail,
  listPackageTemplates,
  listPackages,
  type PackageDetailResponse,
  type PackageTemplate,
  type PatientPackage,
} from '../api/packagesRepository';
import AssignEditPackageModal, {
  createEditPackageDraft,
  createEmptyPackageDraft,
  type PackageFormDraft,
} from '../components/AssignEditPackageModal';
import CancelPackageModal from '../components/CancelPackageModal';
import DeleteTemplateModal from '../components/DeleteTemplateModal';
import PackageDetailModal from '../components/PackageDetailModal';
import TemplateFormModal from '../components/TemplateFormModal';

type TabKey = 'packages' | 'templates';
type StatusFilter = 'ACTIVE' | 'CANCELLED' | 'ALL';

const STATUS_OPTIONS: {value: StatusFilter; label: string}[] = [
  {value: 'ACTIVE', label: 'Active'},
  {value: 'CANCELLED', label: 'Cancelled'},
  {value: 'ALL', label: 'All'},
];

const PAGE_SIZE = 10;

type ActiveModalState =
  | {kind: 'packageForm'; editing: PatientPackage | null}
  | {kind: 'calendar'; editing: PatientPackage | null}
  | {kind: 'detail'; loading: boolean; data: PackageDetailResponse | null}
  | {kind: 'cancelPackage'; pkg: PatientPackage}
  | {kind: 'templateForm'; editing: PackageTemplate | null}
  | {kind: 'deleteTemplate'; tpl: PackageTemplate}
  | null;

export default function PackagesScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;
  const [tab, setTab] = useState<TabKey>('packages');

  // Patient Packages state
  const [packages, setPackages] = useState<PatientPackage[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totals, setTotals] = useState({
    billed: 0,
    collected: 0,
    outstanding: 0,
  });

  // Templates state
  const [templates, setTemplates] = useState<PackageTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [tplSearch, setTplSearch] = useState('');
  const [tplPage, setTplPage] = useState(1);
  const [tplTotalPages, setTplTotalPages] = useState(1);
  const [tplTotalCount, setTplTotalCount] = useState(0);

  // Single-modal coordinator + preserved package form draft across calendar swaps
  const [activeModal, setActiveModal] = useState<ActiveModalState>(null);
  const [packageDraft, setPackageDraft] = useState<PackageFormDraft>(
    createEmptyPackageDraft(),
  );

  const fetchPackages = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) {
        setLoadingPackages(true);
      }
      try {
        const res = await listPackages({
          page,
          limit: PAGE_SIZE,
          search: searchTerm,
          status: statusFilter,
        });
        setPackages(res.packages);
        setTotalPages(res.pagination.pages);
        setTotalCount(res.pagination.total);
        setTotals(res.totals);
      } catch (err) {
        Alert.alert(
          'Error',
          extractPackageError(err, 'Failed to fetch packages'),
        );
      } finally {
        setLoadingPackages(false);
        setRefreshing(false);
      }
    },
    [page, searchTerm, statusFilter],
  );

  const fetchTemplates = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) {
        setLoadingTemplates(true);
      }
      try {
        const res = await listPackageTemplates({
          page: tplPage,
          limit: PAGE_SIZE,
          search: tplSearch,
        });
        setTemplates(res.templates);
        setTplTotalPages(res.pagination.pages);
        setTplTotalCount(res.pagination.total);
      } catch (err) {
        Alert.alert(
          'Error',
          extractPackageError(err, 'Failed to fetch templates'),
        );
      } finally {
        setLoadingTemplates(false);
        setRefreshing(false);
      }
    },
    [tplPage, tplSearch],
  );

  useEffect(() => {
    if (tab !== 'packages') {
      return;
    }
    const timer = setTimeout(() => {
      fetchPackages();
    }, 350);
    return () => clearTimeout(timer);
  }, [fetchPackages, tab]);

  useEffect(() => {
    if (tab !== 'templates') {
      return;
    }
    const timer = setTimeout(() => {
      fetchTemplates();
    }, 350);
    return () => clearTimeout(timer);
  }, [fetchTemplates, tab]);

  const handleRefresh = () => {
    setRefreshing(true);
    if (tab === 'packages') {
      fetchPackages(true);
    } else {
      fetchTemplates(true);
    }
  };

  const openCreatePackage = () => {
    setPackageDraft(createEmptyPackageDraft());
    setActiveModal({kind: 'packageForm', editing: null});
  };

  const openEditPackage = (pkg: PatientPackage) => {
    setPackageDraft(createEditPackageDraft(pkg));
    setActiveModal({kind: 'packageForm', editing: pkg});
  };

  const openPackageDetail = async (id: string) => {
    setActiveModal({kind: 'detail', loading: true, data: null});
    try {
      const data = await getPackageDetail(id);
      setActiveModal({kind: 'detail', loading: false, data});
    } catch (err) {
      setActiveModal(null);
      Alert.alert(
        'Error',
        extractPackageError(err, 'Failed to load package details.'),
      );
    }
  };

  return (
    <View style={styles.screen}>
      <BackTopTab screenName="Patient Packages" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: bottomInset + 24},
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={['#0D6E7A']}
          />
        }>
        {/* Header Card */}
        <View style={styles.headerBanner}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerIconBox}>
              <MaterialCommunityIcons
                name="package-variant-closed"
                size={20}
                color="#0D6E7A"
              />
            </View>
            <View style={styles.headerTextCol}>
              <Text style={styles.headerTitle}>Patient Packages</Text>
              <Text style={styles.headerSubtitle}>
                Set what each patient is charged and track balances.
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.ctaButton}
            activeOpacity={0.85}
            onPress={() => {
              if (tab === 'packages') {
                openCreatePackage();
              } else {
                setActiveModal({kind: 'templateForm', editing: null});
              }
            }}>
            <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
            <Text style={styles.ctaButtonText}>
              {tab === 'packages' ? 'Assign Package' : 'New Template'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Segmented Tabs */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'packages' && styles.tabBtnActive]}
            onPress={() => setTab('packages')}>
            <MaterialCommunityIcons
              name="package-variant-closed"
              size={15}
              color={tab === 'packages' ? '#0D6E7A' : '#64748B'}
            />
            <Text
              style={[
                styles.tabText,
                tab === 'packages' && styles.tabTextActive,
              ]}>
              Patient Packages
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'templates' && styles.tabBtnActive]}
            onPress={() => setTab('templates')}>
            <MaterialCommunityIcons
              name="file-document-outline"
              size={15}
              color={tab === 'templates' ? '#0D6E7A' : '#64748B'}
            />
            <Text
              style={[
                styles.tabText,
                tab === 'templates' && styles.tabTextActive,
              ]}>
              Package Templates
            </Text>
          </TouchableOpacity>
        </View>

        {/* ========================= PATIENT PACKAGES ========================= */}
        {tab === 'packages' && (
          <>
            {/* KPI Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <View style={styles.statIcon}>
                  <MaterialCommunityIcons
                    name="currency-inr"
                    size={20}
                    color="#0D6E7A"
                  />
                </View>
                <View style={styles.statBody}>
                  <Text style={styles.statLabel}>TOTAL BILLED</Text>
                  <Text style={styles.statValue} numberOfLines={1}>
                    {formatINR(totals.billed)}
                  </Text>
                </View>
              </View>

              <View style={styles.statCard}>
                <View style={styles.statIcon}>
                  <MaterialCommunityIcons
                    name="wallet-outline"
                    size={20}
                    color="#0D6E7A"
                  />
                </View>
                <View style={styles.statBody}>
                  <Text style={styles.statLabel}>COLLECTED</Text>
                  <Text style={styles.statValue} numberOfLines={1}>
                    {formatINR(totals.collected)}
                  </Text>
                </View>
              </View>

              <View style={styles.statCard}>
                <View style={[styles.statIcon, styles.statIconMuted]}>
                  <MaterialCommunityIcons
                    name="alert-circle-outline"
                    size={20}
                    color="#64748B"
                  />
                </View>
                <View style={styles.statBody}>
                  <Text style={styles.statLabel}>OUTSTANDING</Text>
                  <Text style={styles.statValue} numberOfLines={1}>
                    {formatINR(totals.outstanding)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Search & Inline Filter Chips */}
            <View style={styles.controlsCard}>
              <View style={styles.controlsTop}>
                <Text style={styles.sectionHeading}>
                  Assigned Packages ({totalCount})
                </Text>
                <View style={styles.filterPills}>
                  {STATUS_OPTIONS.map(opt => {
                    const active = statusFilter === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[
                          styles.filterChip,
                          active && styles.filterChipActive,
                        ]}
                        onPress={() => {
                          setStatusFilter(opt.value);
                          setPage(1);
                        }}>
                        <Text
                          style={[
                            styles.filterChipText,
                            active && styles.filterChipTextActive,
                          ]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.searchBar}>
                <MaterialCommunityIcons
                  name="magnify"
                  size={18}
                  color="#64748B"
                />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search patient name, UHID, phone..."
                  placeholderTextColor="#94A3B8"
                  value={searchTerm}
                  onChangeText={val => {
                    setSearchTerm(val);
                    setPage(1);
                  }}
                />
                {searchTerm.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setSearchTerm('');
                      setPage(1);
                    }}>
                    <MaterialCommunityIcons
                      name="close-circle"
                      size={18}
                      color="#94A3B8"
                    />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {loadingPackages ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color="#0D6E7A" />
                <Text style={styles.centerText}>Loading packages...</Text>
              </View>
            ) : packages.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="package-variant"
                  size={34}
                  color="#94A3B8"
                />
                <Text style={styles.emptyText}>
                  {searchTerm || statusFilter !== 'ACTIVE'
                    ? 'No packages match your filters.'
                    : 'No packages assigned yet. Tap + Assign Package above.'}
                </Text>
              </View>
            ) : (
              <View style={styles.list}>
                {packages.map(pkg => {
                  const isActive = pkg.status === 'ACTIVE';
                  return (
                    <TouchableOpacity
                      key={pkg._id}
                      style={[
                        styles.itemCard,
                        !isActive && styles.itemCardCancelled,
                      ]}
                      activeOpacity={0.8}
                      onPress={() => openPackageDetail(pkg._id)}>
                      <View style={styles.itemHeader}>
                        <View style={styles.itemBadge}>
                          <MaterialCommunityIcons
                            name="package-variant-closed"
                            size={18}
                            color={isActive ? '#0D6E7A' : '#94A3B8'}
                          />
                        </View>
                        <View style={styles.itemTitleCol}>
                          <Text style={styles.itemTitle} numberOfLines={1}>
                            {pkg.patient?.name || 'Unknown patient'}
                          </Text>
                          <Text style={styles.itemSubtitle} numberOfLines={1}>
                            {pkg.name}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.statusPill,
                            isActive
                              ? styles.statusActive
                              : styles.statusCancelled,
                          ]}>
                          <Text
                            style={[
                              styles.statusText,
                              isActive
                                ? styles.statusActiveText
                                : styles.statusCancelledText,
                            ]}>
                            {isActive ? 'ACTIVE' : 'CANCELLED'}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.metricsStrip}>
                        <View style={styles.metricCell}>
                          <Text style={styles.metricLabel}>CHARGED</Text>
                          <Text style={styles.metricValue} numberOfLines={1}>
                            {formatINR(pkg.net_amount)}
                          </Text>
                          {pkg.discount_amount > 0 && (
                            <Text style={styles.discountNote} numberOfLines={1}>
                              -{formatINR(pkg.discount_amount)} disc.
                            </Text>
                          )}
                        </View>
                        <View style={styles.metricDivider} />
                        <View style={styles.metricCell}>
                          <Text style={styles.metricLabel}>PAID</Text>
                          <Text style={styles.metricValue} numberOfLines={1}>
                            {formatINR(pkg.paid)}
                          </Text>
                        </View>
                        <View style={styles.metricDivider} />
                        <View style={styles.metricCell}>
                          <Text style={styles.metricLabel}>BALANCE</Text>
                          {isActive ? (
                            <Text
                              style={[
                                styles.metricValue,
                                pkg.balance > 0
                                  ? styles.balanceDue
                                  : styles.balanceClear,
                              ]}
                              numberOfLines={1}>
                              {formatINR(pkg.balance)}
                            </Text>
                          ) : (
                            <Text style={styles.mutedDash}>-</Text>
                          )}
                        </View>
                      </View>

                      <View style={styles.itemFooter}>
                        <View style={styles.dateRow}>
                          <MaterialCommunityIcons
                            name="calendar-outline"
                            size={13}
                            color="#64748B"
                          />
                          <Text style={styles.startDateText}>
                            {formatPackageDay(pkg.start_date)}
                          </Text>
                        </View>
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={styles.actionPill}
                            onPress={() => openPackageDetail(pkg._id)}>
                            <MaterialCommunityIcons
                              name="eye-outline"
                              size={14}
                              color="#475569"
                            />
                            <Text style={styles.actionPillText}>View</Text>
                          </TouchableOpacity>
                          {isActive && (
                            <>
                              <TouchableOpacity
                                style={styles.actionPill}
                                onPress={() => openEditPackage(pkg)}>
                                <MaterialCommunityIcons
                                  name="pencil-outline"
                                  size={14}
                                  color="#475569"
                                />
                                <Text style={styles.actionPillText}>Edit</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={styles.actionPill}
                                onPress={() =>
                                  setActiveModal({kind: 'cancelPackage', pkg})
                                }>
                                <MaterialCommunityIcons
                                  name="cancel"
                                  size={14}
                                  color="#64748B"
                                />
                                <Text style={styles.actionPillText}>
                                  Cancel
                                </Text>
                              </TouchableOpacity>
                            </>
                          )}
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {totalCount > 0 && (
              <View style={styles.paginationCard}>
                <Text style={styles.pageInfo}>
                  Page {page} of {totalPages} · {totalCount} packages
                </Text>
                <View style={styles.pageControls}>
                  <TouchableOpacity
                    style={[
                      styles.pageArrow,
                      page === 1 && styles.pageArrowDisabled,
                    ]}
                    disabled={page === 1}
                    onPress={() => setPage(p => Math.max(p - 1, 1))}>
                    <MaterialCommunityIcons
                      name="chevron-left"
                      size={18}
                      color={page === 1 ? '#CBD5E1' : '#334155'}
                    />
                  </TouchableOpacity>
                  <View style={styles.pageBadge}>
                    <Text style={styles.pageBadgeText}>{page}</Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.pageArrow,
                      page === totalPages && styles.pageArrowDisabled,
                    ]}
                    disabled={page === totalPages}
                    onPress={() => setPage(p => Math.min(p + 1, totalPages))}>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color={page === totalPages ? '#CBD5E1' : '#334155'}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}

        {/* ======================== PACKAGE TEMPLATES ========================= */}
        {tab === 'templates' && (
          <>
            <View style={styles.controlsCard}>
              <View style={styles.controlsTop}>
                <Text style={styles.sectionHeading}>
                  Package Templates ({tplTotalCount})
                </Text>
              </View>
              <View style={styles.searchBar}>
                <MaterialCommunityIcons
                  name="magnify"
                  size={18}
                  color="#64748B"
                />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search templates..."
                  placeholderTextColor="#94A3B8"
                  value={tplSearch}
                  onChangeText={val => {
                    setTplSearch(val);
                    setTplPage(1);
                  }}
                />
                {tplSearch.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setTplSearch('');
                      setTplPage(1);
                    }}>
                    <MaterialCommunityIcons
                      name="close-circle"
                      size={18}
                      color="#94A3B8"
                    />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {loadingTemplates ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color="#0D6E7A" />
                <Text style={styles.centerText}>Loading templates...</Text>
              </View>
            ) : templates.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="file-document-outline"
                  size={34}
                  color="#94A3B8"
                />
                <Text style={styles.emptyText}>
                  {tplSearch
                    ? 'No templates match your search.'
                    : "No templates yet. Create a price list entry so staff don't retype charges."}
                </Text>
              </View>
            ) : (
              <View style={styles.list}>
                {templates.map(tpl => (
                  <TouchableOpacity
                    key={tpl._id}
                    style={styles.itemCard}
                    activeOpacity={0.8}
                    onPress={() =>
                      setActiveModal({kind: 'templateForm', editing: tpl})
                    }>
                    <View style={styles.itemHeader}>
                      <View style={styles.itemBadge}>
                        <MaterialCommunityIcons
                          name="file-document-outline"
                          size={18}
                          color="#0D6E7A"
                        />
                      </View>
                      <View style={styles.itemTitleCol}>
                        <Text style={styles.itemTitle} numberOfLines={1}>
                          {tpl.name}
                        </Text>
                        {tpl.description ? (
                          <Text style={styles.itemSubtitle} numberOfLines={2}>
                            {tpl.description}
                          </Text>
                        ) : null}
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          tpl.is_active
                            ? styles.statusActive
                            : styles.statusCancelled,
                        ]}>
                        <Text
                          style={[
                            styles.statusText,
                            tpl.is_active
                              ? styles.statusActiveText
                              : styles.statusCancelledText,
                          ]}>
                          {tpl.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metricsStrip}>
                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>ITEMS</Text>
                        <Text style={styles.metricValue}>
                          {tpl.items.length} item
                          {tpl.items.length === 1 ? '' : 's'}
                        </Text>
                      </View>
                      <View style={styles.metricDivider} />
                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>TOTAL</Text>
                        <Text style={styles.metricValue}>
                          {formatINR(tpl.total_amount)}
                        </Text>
                      </View>
                      <View style={styles.metricDivider} />
                      <View style={styles.metricCell}>
                        <Text style={styles.metricLabel}>DURATION</Text>
                        <Text style={styles.metricValue}>
                          {tpl.duration_days ? `${tpl.duration_days} days` : '-'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.itemFooter}>
                      <Text style={styles.startDateText}>
                        Tap card to edit template
                      </Text>
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          style={styles.actionPill}
                          onPress={() =>
                            setActiveModal({kind: 'templateForm', editing: tpl})
                          }>
                          <MaterialCommunityIcons
                            name="pencil-outline"
                            size={14}
                            color="#475569"
                          />
                          <Text style={styles.actionPillText}>Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.actionPill}
                          onPress={() =>
                            setActiveModal({kind: 'deleteTemplate', tpl})
                          }>
                          <MaterialCommunityIcons
                            name="trash-can-outline"
                            size={14}
                            color="#64748B"
                          />
                          <Text style={styles.actionPillText}>Delete</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {tplTotalCount > 0 && (
              <View style={styles.paginationCard}>
                <Text style={styles.pageInfo}>
                  Page {tplPage} of {tplTotalPages} · {tplTotalCount} templates
                </Text>
                <View style={styles.pageControls}>
                  <TouchableOpacity
                    style={[
                      styles.pageArrow,
                      tplPage === 1 && styles.pageArrowDisabled,
                    ]}
                    disabled={tplPage === 1}
                    onPress={() => setTplPage(p => Math.max(p - 1, 1))}>
                    <MaterialCommunityIcons
                      name="chevron-left"
                      size={18}
                      color={tplPage === 1 ? '#CBD5E1' : '#334155'}
                    />
                  </TouchableOpacity>
                  <View style={styles.pageBadge}>
                    <Text style={styles.pageBadgeText}>{tplPage}</Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.pageArrow,
                      tplPage === tplTotalPages && styles.pageArrowDisabled,
                    ]}
                    disabled={tplPage === tplTotalPages}
                    onPress={() =>
                      setTplPage(p => Math.min(p + 1, tplTotalPages))
                    }>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color={tplPage === tplTotalPages ? '#CBD5E1' : '#334155'}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* ============================== MODALS ============================== */}
      <AssignEditPackageModal
        visible={activeModal?.kind === 'packageForm'}
        editingPackage={
          activeModal?.kind === 'packageForm' ? activeModal.editing : null
        }
        form={packageDraft}
        onChangeForm={setPackageDraft}
        onOpenCalendar={() =>
          setActiveModal({
            kind: 'calendar',
            editing:
              activeModal?.kind === 'packageForm' ? activeModal.editing : null,
          })
        }
        onEditExisting={existingPkg => {
          openEditPackage(existingPkg);
        }}
        onClose={() => setActiveModal(null)}
        onSaved={() => {
          setActiveModal(null);
          fetchPackages();
        }}
      />

      <CalendarPickerModal
        visible={activeModal?.kind === 'calendar'}
        initialDate={packageDraft.start_date}
        title="Select Start Date"
        theme="light"
        onSelectDate={dateStr => {
          const editing =
            activeModal?.kind === 'calendar' ? activeModal.editing : null;
          setPackageDraft(f => ({...f, start_date: dateStr}));
          setActiveModal({kind: 'packageForm', editing});
        }}
        onClose={() => {
          const editing =
            activeModal?.kind === 'calendar' ? activeModal.editing : null;
          setActiveModal({kind: 'packageForm', editing});
        }}
      />

      <PackageDetailModal
        visible={activeModal?.kind === 'detail'}
        loading={activeModal?.kind === 'detail' ? activeModal.loading : false}
        data={activeModal?.kind === 'detail' ? activeModal.data : null}
        onClose={() => setActiveModal(null)}
        onEdit={pkg => openEditPackage(pkg)}
        onCancel={pkg => setActiveModal({kind: 'cancelPackage', pkg})}
      />

      <CancelPackageModal
        visible={activeModal?.kind === 'cancelPackage'}
        pkg={activeModal?.kind === 'cancelPackage' ? activeModal.pkg : null}
        onClose={() => setActiveModal(null)}
        onCancelled={() => {
          setActiveModal(null);
          fetchPackages();
        }}
      />

      <TemplateFormModal
        visible={activeModal?.kind === 'templateForm'}
        editingTemplate={
          activeModal?.kind === 'templateForm' ? activeModal.editing : null
        }
        onClose={() => setActiveModal(null)}
        onSaved={() => {
          setActiveModal(null);
          fetchTemplates();
        }}
      />

      <DeleteTemplateModal
        visible={activeModal?.kind === 'deleteTemplate'}
        template={
          activeModal?.kind === 'deleteTemplate' ? activeModal.tpl : null
        }
        onClose={() => setActiveModal(null)}
        onDeleted={() => {
          setActiveModal(null);
          if (templates.length === 1 && tplPage > 1) {
            setTplPage(tplPage - 1);
          } else {
            fetchTemplates();
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 12,
    gap: 10,
  },
  headerBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0D6E7A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  ctaButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 11,
    padding: 3,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  tabTextActive: {
    color: '#0D6E7A',
    fontWeight: '700',
  },
  statsRow: {
    gap: 10,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statIconMuted: {
    backgroundColor: '#F1F5F9',
  },
  statBody: {
    flex: 1,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  controlsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  controlsTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  filterPills: {
    flexDirection: 'row',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  filterChipActive: {
    backgroundColor: '#0D6E7A',
    borderColor: '#0D6E7A',
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    backgroundColor: '#F8FAFC',
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  centerText: {
    fontSize: 13,
    color: '#64748B',
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 14,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  list: {
    gap: 10,
  },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  itemCardCancelled: {
    opacity: 0.72,
    borderColor: '#E2E8F0',
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitleCol: {
    flex: 1,
    gap: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  itemSubtitle: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusActive: {
    backgroundColor: '#F0FDFA',
  },
  statusCancelled: {
    backgroundColor: '#F1F5F9',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  statusActiveText: {
    color: '#0D6E7A',
  },
  statusCancelledText: {
    color: '#64748B',
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  metricCell: {
    flex: 1,
    paddingHorizontal: 4,
  },
  metricDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 2,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  discountNote: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  balanceDue: {
    color: '#0F172A',
  },
  balanceClear: {
    color: '#0D6E7A',
  },
  mutedDash: {
    fontSize: 13,
    color: '#94A3B8',
  },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  startDateText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  actionPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  paginationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pageInfo: {
    flex: 1,
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  pageControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pageArrow: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  pageArrowDisabled: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  pageBadge: {
    minWidth: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#0D6E7A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pageBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
