/**
 * MedicinesHubScreen (Web-synced Medicines -> List & Templates)
 *
 * Mirrors Web `DoctorHealtrackai/src/screens/MedicineMaster.tsx` on the List tab:
 * - Standardized clinic formulary (`GET /search/drug`) with Brand Name, Generic Molecule,
 *   Strength, Meal Timing (Before Lunch / After Lunch), Medicine Type, debounced search,
 *   drug type filter pills, server pagination (10/page), Add/Edit Medicine modal, and Delete
 *   confirmation modal.
 * - Mirrors Web `DoctorHealtrackai/src/screens/PrescriptionTemplateMaster.tsx` on the
 *   Templates tab: Organization Templates (`GET /prescription-templates`), search by template
 *   name/creator, medications count, creator display, multi-medication phased dosing template
 *   builder (`POST`/`PUT`), and Delete confirmation modal (`DELETE`).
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
import {useRoute, type RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import type {RootStackParamList} from '@/app/navigation/types';
import {
  DRUG_TYPES,
  extractMedicineError,
  formatMedicationSummary,
  getPrescriptionTemplates,
  searchDrugs,
  type DrugItem,
  type PrescriptionTemplate,
} from '../api/medicinesRepository';
import DeleteMedicineModal from '../components/DeleteMedicineModal';
import DeletePrescriptionTemplateModal from '../components/DeletePrescriptionTemplateModal';
import MedicineFormModal from '../components/MedicineFormModal';
import PrescriptionTemplateFormModal from '../components/PrescriptionTemplateFormModal';

type ActiveTab = 'drugs' | 'templates';
type MedicinesRouteProp = RouteProp<RootStackParamList, 'MedicinesHub'>;

const PAGE_SIZE = 10;

type ActiveModalState =
  | {kind: 'medicineForm'; editing: DrugItem | null}
  | {kind: 'deleteMedicine'; drug: DrugItem}
  | {kind: 'templateForm'; editing: PrescriptionTemplate | null}
  | {kind: 'deleteTemplate'; template: PrescriptionTemplate}
  | null;

export default function MedicinesHubScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;
  const route = useRoute<MedicinesRouteProp>();
  const initialTab = route.params?.initialTab;

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    initialTab === 'templates' ? 'templates' : 'drugs',
  );

  useEffect(() => {
    if (initialTab === 'drugs' || initialTab === 'templates') {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Medicine List (Drug Master) state
  const [drugs, setDrugs] = useState<DrugItem[]>([]);
  const [drugSearch, setDrugSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingDrugs, setLoadingDrugs] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Template Master state
  const [templates, setTemplates] = useState<PrescriptionTemplate[]>([]);
  const [templateSearch, setTemplateSearch] = useState('');
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  // Single modal coordinator
  const [activeModal, setActiveModal] = useState<ActiveModalState>(null);

  const fetchDrugs = useCallback(
    async (isRefresh = false) => {
      if (!isRefresh) {
        setLoadingDrugs(true);
      }
      try {
        const res = await searchDrugs(
          drugSearch,
          page,
          PAGE_SIZE,
          typeFilter || undefined,
        );
        setDrugs(res.drugs);
        setTotalPages(res.pages);
        setTotalCount(res.total);
      } catch (err) {
        Alert.alert(
          'Load Error',
          extractMedicineError(err, 'Failed to fetch medicines.'),
        );
      } finally {
        setLoadingDrugs(false);
        setRefreshing(false);
      }
    },
    [drugSearch, page, typeFilter],
  );

  const fetchTemplates = useCallback(async (isRefresh = false) => {
    if (!isRefresh) {
      setLoadingTemplates(true);
    }
    try {
      const res = await getPrescriptionTemplates();
      setTemplates(res);
    } catch (err) {
      Alert.alert(
        'Load Error',
        extractMedicineError(err, 'Failed to fetch prescription templates.'),
      );
    } finally {
      setLoadingTemplates(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'drugs') {
      return;
    }
    const timer = setTimeout(() => {
      fetchDrugs();
    }, 350);
    return () => clearTimeout(timer);
  }, [activeTab, fetchDrugs]);

  useEffect(() => {
    if (activeTab === 'templates') {
      fetchTemplates();
    }
  }, [activeTab, fetchTemplates]);

  const onRefresh = () => {
    setRefreshing(true);
    if (activeTab === 'drugs') {
      fetchDrugs(true);
    } else {
      fetchTemplates(true);
    }
  };

  const hasDrugFilter = Boolean(drugSearch.trim() || typeFilter);
  const normalizedTemplateQuery = templateSearch.trim().toLowerCase();
  const filteredTemplates = normalizedTemplateQuery
    ? templates.filter(
        t =>
          t.template_name.toLowerCase().includes(normalizedTemplateQuery) ||
          (t.created_by_doctor_name || '')
            .toLowerCase()
            .includes(normalizedTemplateQuery),
      )
    : templates;

  return (
    <View style={styles.screen}>
      <BackTopTab screenName="Medicines" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: bottomInset + 24},
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#0D6E7A']}
          />
        }>
        {/* Header Card */}
        <View style={styles.headerBanner}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerIconBox}>
              <MaterialCommunityIcons
                name={activeTab === 'drugs' ? 'pill' : 'file-document-outline'}
                size={20}
                color="#0D6E7A"
              />
            </View>
            <View style={styles.headerTextCol}>
              <Text style={styles.headerTitle}>
                {activeTab === 'drugs' ? 'Medicines' : 'Prescription Templates'}
              </Text>
              <Text style={styles.headerSubtitle}>
                {activeTab === 'drugs'
                  ? "Manage and maintain your clinic's standardized medication formulary."
                  : 'Create and manage organization-wide prescription templates for faster charting.'}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.ctaButton}
            activeOpacity={0.85}
            onPress={() => {
              if (activeTab === 'drugs') {
                setActiveModal({kind: 'medicineForm', editing: null});
              } else {
                setActiveModal({kind: 'templateForm', editing: null});
              }
            }}>
            <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
            <Text style={styles.ctaButtonText}>
              {activeTab === 'drugs'
                ? 'Add New Medicine'
                : 'Add New Template'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Sub-Tab Switcher */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'drugs' && styles.tabBtnActive,
            ]}
            onPress={() => setActiveTab('drugs')}>
            <MaterialCommunityIcons
              name="pill"
              size={15}
              color={activeTab === 'drugs' ? '#0D6E7A' : '#64748B'}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'drugs' && styles.tabTextActive,
              ]}>
              List ({totalCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'templates' && styles.tabBtnActive,
            ]}
            onPress={() => setActiveTab('templates')}>
            <MaterialCommunityIcons
              name="file-document-outline"
              size={15}
              color={activeTab === 'templates' ? '#0D6E7A' : '#64748B'}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'templates' && styles.tabTextActive,
              ]}>
              Templates
            </Text>
          </TouchableOpacity>
        </View>

        {/* ======================= MEDICINES LIST TAB ======================= */}
        {activeTab === 'drugs' && (
          <>
            <View style={styles.controlsCard}>
              <View style={styles.controlsHeader}>
                <Text style={styles.sectionHeading}>
                  Medicine Directory ({totalCount})
                </Text>
                {hasDrugFilter ? (
                  <TouchableOpacity
                    onPress={() => {
                      setDrugSearch('');
                      setTypeFilter('');
                      setPage(1);
                    }}>
                    <Text style={styles.clearLink}>Clear filters</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.searchBar}>
                <MaterialCommunityIcons
                  name="magnify"
                  size={18}
                  color="#64748B"
                />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search Brand or Molecule..."
                  placeholderTextColor="#94A3B8"
                  value={drugSearch}
                  onChangeText={val => {
                    setDrugSearch(val);
                    setPage(1);
                  }}
                />
                {drugSearch.length > 0 && (
                  <TouchableOpacity
                    onPress={() => {
                      setDrugSearch('');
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

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterPillsRow}>
                <TouchableOpacity
                  style={[
                    styles.filterChip,
                    typeFilter === '' && styles.filterChipActive,
                  ]}
                  onPress={() => {
                    setTypeFilter('');
                    setPage(1);
                  }}>
                  <Text
                    style={[
                      styles.filterChipText,
                      typeFilter === '' && styles.filterChipTextActive,
                    ]}>
                    All Types
                  </Text>
                </TouchableOpacity>
                {DRUG_TYPES.map(t => {
                  const selected = typeFilter === t;
                  return (
                    <TouchableOpacity
                      key={t}
                      style={[
                        styles.filterChip,
                        selected && styles.filterChipActive,
                      ]}
                      onPress={() => {
                        setTypeFilter(selected ? '' : t);
                        setPage(1);
                      }}>
                      <Text
                        style={[
                          styles.filterChipText,
                          selected && styles.filterChipTextActive,
                        ]}>
                        {t}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {loadingDrugs ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color="#0D6E7A" />
                <Text style={styles.centerText}>Loading medicines...</Text>
              </View>
            ) : drugs.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="pill-off"
                  size={34}
                  color="#94A3B8"
                />
                <Text style={styles.emptyText}>
                  {hasDrugFilter
                    ? 'No matching medicines found.'
                    : 'No medicines found. Create one above!'}
                </Text>
              </View>
            ) : (
              <View style={styles.list}>
                {drugs.map(drug => {
                  const timingLabel = (
                    drug.meal_timing || 'After Lunch'
                  ).toUpperCase();
                  const typeLabel = (drug.drug_type || 'Tablet').toUpperCase();
                  return (
                    <TouchableOpacity
                      key={drug._id}
                      style={styles.itemCard}
                      activeOpacity={0.8}
                      onPress={() =>
                        setActiveModal({kind: 'medicineForm', editing: drug})
                      }>
                      <View style={styles.itemHeader}>
                        <View style={styles.itemBadge}>
                          <MaterialCommunityIcons
                            name="pill"
                            size={18}
                            color="#0D6E7A"
                          />
                        </View>
                        <View style={styles.itemTitleCol}>
                          <Text style={styles.itemTitle} numberOfLines={1}>
                            {drug.drug_name}
                          </Text>
                          {drug.generic_name ? (
                            <Text style={styles.itemSubtitle} numberOfLines={1}>
                              {drug.generic_name}
                            </Text>
                          ) : null}
                        </View>
                        <View style={styles.typePill}>
                          <Text style={styles.typePillText}>{typeLabel}</Text>
                        </View>
                      </View>

                      <View style={styles.metaStrip}>
                        <View style={styles.metaCell}>
                          <Text style={styles.metaLabel}>STRENGTH</Text>
                          <Text style={styles.metaValue} numberOfLines={1}>
                            {drug.strength || '-'}
                          </Text>
                        </View>
                        <View style={styles.metaDivider} />
                        <View style={styles.metaCell}>
                          <Text style={styles.metaLabel}>TIMING</Text>
                          <View style={styles.timingPill}>
                            <Text style={styles.timingPillText}>
                              {timingLabel}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.itemFooter}>
                        <Text style={styles.tapHintText}>
                          Tap card to edit medicine
                        </Text>
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={styles.actionPill}
                            onPress={() =>
                              setActiveModal({
                                kind: 'medicineForm',
                                editing: drug,
                              })
                            }>
                            <MaterialCommunityIcons
                              name="pencil-outline"
                              size={14}
                              color="#475569"
                            />
                            <Text style={styles.actionPillText}>Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.actionPill, styles.actionDanger]}
                            onPress={() =>
                              setActiveModal({kind: 'deleteMedicine', drug})
                            }>
                            <MaterialCommunityIcons
                              name="trash-can-outline"
                              size={14}
                              color="#DC2626"
                            />
                            <Text style={styles.actionDangerText}>Delete</Text>
                          </TouchableOpacity>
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
                  Showing page {page} of {totalPages} ({totalCount} total items)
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
                      page >= totalPages && styles.pageArrowDisabled,
                    ]}
                    disabled={page >= totalPages}
                    onPress={() => setPage(p => Math.min(p + 1, totalPages))}>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={18}
                      color={page >= totalPages ? '#CBD5E1' : '#334155'}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}

        {/* ======================== RX TEMPLATES TAB ======================== */}
        {activeTab === 'templates' && (
          <>
            <View style={styles.controlsCard}>
              <View style={styles.controlsHeader}>
                <Text style={styles.sectionHeading}>
                  Organization Templates ({filteredTemplates.length})
                </Text>
                {templateSearch.trim() ? (
                  <TouchableOpacity onPress={() => setTemplateSearch('')}>
                    <Text style={styles.clearLink}>Clear search</Text>
                  </TouchableOpacity>
                ) : null}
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
                  value={templateSearch}
                  onChangeText={setTemplateSearch}
                />
                {templateSearch.length > 0 && (
                  <TouchableOpacity onPress={() => setTemplateSearch('')}>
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
            ) : filteredTemplates.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="clipboard-text-outline"
                  size={34}
                  color="#94A3B8"
                />
                <Text style={styles.emptyText}>
                  {templateSearch.trim()
                    ? `No templates found matching "${templateSearch.trim()}"`
                    : 'No prescription templates created yet. Click "+ Add New Template" to get started.'}
                </Text>
              </View>
            ) : (
              <View style={styles.list}>
                {filteredTemplates.map(item => {
                  const meds = Array.isArray(item.medications)
                    ? item.medications
                    : [];
                  const medCount = meds.length;
                  const creatorName =
                    item.created_by_doctor_name?.trim() || 'System';

                  return (
                    <TouchableOpacity
                      key={item._id}
                      style={styles.itemCard}
                      activeOpacity={0.85}
                      onPress={() =>
                        setActiveModal({kind: 'templateForm', editing: item})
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
                            {item.template_name}
                          </Text>
                          <Text style={styles.itemSubtitle} numberOfLines={1}>
                            Created by {creatorName}
                          </Text>
                        </View>
                        <View style={styles.typePill}>
                          <Text style={styles.typePillText}>
                            {medCount} MEDS
                          </Text>
                        </View>
                      </View>

                      {meds.length > 0 && (
                        <View style={styles.templateMedsList}>
                          {meds.slice(0, 3).map((m, idx) => {
                            const summary = formatMedicationSummary(m);
                            return (
                              <View key={idx} style={styles.templateMedRow}>
                                <Text
                                  style={styles.templateMedName}
                                  numberOfLines={1}>
                                  • {m.drug_name}
                                </Text>
                                {summary ? (
                                  <Text
                                    style={styles.templateMedFreq}
                                    numberOfLines={1}>
                                    {summary}
                                  </Text>
                                ) : null}
                              </View>
                            );
                          })}
                          {meds.length > 3 && (
                            <Text style={styles.moreMedsText}>
                              +{meds.length - 3} more medication
                              {meds.length - 3 > 1 ? 's' : ''}
                            </Text>
                          )}
                        </View>
                      )}

                      {item.notes ? (
                        <Text style={styles.templateNotesText} numberOfLines={2}>
                          {item.notes}
                        </Text>
                      ) : null}

                      <View style={styles.itemFooter}>
                        <Text style={styles.tapHintText}>
                          Tap card to edit template
                        </Text>
                        <View style={styles.actionRow}>
                          <TouchableOpacity
                            style={styles.actionPill}
                            onPress={() =>
                              setActiveModal({
                                kind: 'templateForm',
                                editing: item,
                              })
                            }>
                            <MaterialCommunityIcons
                              name="pencil-outline"
                              size={14}
                              color="#475569"
                            />
                            <Text style={styles.actionPillText}>Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.actionPill, styles.actionDanger]}
                            onPress={() =>
                              setActiveModal({
                                kind: 'deleteTemplate',
                                template: item,
                              })
                            }>
                            <MaterialCommunityIcons
                              name="trash-can-outline"
                              size={14}
                              color="#DC2626"
                            />
                            <Text style={styles.actionDangerText}>Delete</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* ============================== MODALS ============================== */}
      <MedicineFormModal
        visible={activeModal?.kind === 'medicineForm'}
        editingDrug={
          activeModal?.kind === 'medicineForm' ? activeModal.editing : null
        }
        onClose={() => setActiveModal(null)}
        onSaved={() => {
          setActiveModal(null);
          fetchDrugs();
        }}
      />

      <DeleteMedicineModal
        visible={activeModal?.kind === 'deleteMedicine'}
        drug={
          activeModal?.kind === 'deleteMedicine' ? activeModal.drug : null
        }
        onClose={() => setActiveModal(null)}
        onDeleted={() => {
          setActiveModal(null);
          if (drugs.length === 1 && page > 1) {
            setPage(page - 1);
          } else {
            fetchDrugs();
          }
        }}
      />

      <PrescriptionTemplateFormModal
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

      <DeletePrescriptionTemplateModal
        visible={activeModal?.kind === 'deleteTemplate'}
        template={
          activeModal?.kind === 'deleteTemplate' ? activeModal.template : null
        }
        onClose={() => setActiveModal(null)}
        onDeleted={() => {
          setActiveModal(null);
          fetchTemplates();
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
  controlsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  controlsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  clearLink: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0D6E7A',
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
  filterPillsRow: {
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
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F0FDFA',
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
    fontStyle: 'italic',
  },
  typePill: {
    backgroundColor: '#F0FDFA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  metaCell: {
    flex: 1,
    paddingHorizontal: 4,
    gap: 3,
  },
  metaDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: '#E2E8F0',
    marginVertical: 2,
    marginHorizontal: 6,
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  timingPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  timingPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#9A3412',
  },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 2,
  },
  tapHintText: {
    fontSize: 11,
    color: '#64748B',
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
  actionDanger: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  actionDangerText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#DC2626',
  },
  templateMedsList: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  templateMedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  templateMedName: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  templateMedFreq: {
    fontSize: 12,
    color: '#64748B',
  },
  moreMedsText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#0D6E7A',
    marginTop: 2,
  },
  templateNotesText: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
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
