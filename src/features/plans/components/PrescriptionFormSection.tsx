import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {
  getPlanPrescriptionTemplates,
  getPreviousPrescriptions,
  searchMasterDrugs,
  type MasterDrugItem,
  type PlanMedicationItem,
  type PlanScheduleItem,
  type PrescriptionFormPayload,
  type PrescriptionRecordItem,
} from '@/features/plans/api/plansRepository';

const STRENGTH_PRESETS = ['100mg', '250mg', '500mg', '1g', '5ml', '10ml'];
const DOSE_OPTIONS = ['0', '1/2', '1', '1 1/2', '2'];
const SLOT_LETTERS = ['M', 'A', 'E', 'N'] as const;

function getLocalToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function formatDDMMYYYY(iso?: string): string {
  if (!iso) return '-';
  const clean = iso.includes('T') ? iso.split('T')[0] : iso;
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function createEmptySchedule(
  startDate: string = getLocalToday(),
): PlanScheduleItem {
  return {
    frequency: '0-0-0-0',
    duration: '',
    start_date: startDate,
    end_date: '',
    quantity: '0',
  };
}

function createEmptyMed(): PlanMedicationItem {
  return {
    drug_name: '',
    generic_name: '',
    drug_type: '',
    strength: '',
    route: 'Oral',
    instructions: 'After Lunch',
    schedules: [createEmptySchedule()],
  };
}

function recalculateSchedules(schedules: PlanScheduleItem[]): PlanScheduleItem[] {
  return schedules.map(sch => {
    let newQty = '0';
    let newEndDate = '';
    const days = parseInt(sch.duration, 10) || 0;

    if (days > 0) {
      const pattern = (sch.frequency || '0-0-0-0').split('-');
      let dosesPerDay = 0;
      pattern.forEach(val => {
        if (val === '1/2') dosesPerDay += 0.5;
        else if (val === '1 1/2') dosesPerDay += 1.5;
        else dosesPerDay += parseFloat(val) || 0;
      });
      newQty = String(dosesPerDay * days);

      if (sch.start_date) {
        const [y, m, d] = sch.start_date.split('-').map(Number);
        if (y && m && d) {
          const dt = new Date(y, m - 1, d);
          dt.setDate(dt.getDate() + days - 1);
          newEndDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
            2,
            '0',
          )}-${String(dt.getDate()).padStart(2, '0')}`;
        }
      }
    }

    return {...sch, quantity: newQty, end_date: newEndDate};
  });
}

function normalizeInitialMed(med: any): PlanMedicationItem {
  const schedules: PlanScheduleItem[] =
    Array.isArray(med.schedules) && med.schedules.length > 0
      ? med.schedules.map((s: any) => ({
          frequency: s.frequency || '0-0-0-0',
          duration: s.duration ? String(s.duration) : '',
          start_date: (s.start_date || getLocalToday()).split('T')[0],
          end_date: s.end_date ? String(s.end_date).split('T')[0] : '',
          quantity: s.quantity ? String(s.quantity) : '0',
        }))
      : [
          {
            frequency: med.frequency || '1-0-0-1',
            duration: med.duration ? String(med.duration).replace(/\D/g, '') : '',
            start_date: getLocalToday(),
            end_date: '',
            quantity: '0',
          },
        ];

  return {
    drug_name: med.drug_name || med.medicineName || '',
    generic_name: med.generic_name || '',
    drug_type: med.drug_type || '',
    strength: med.strength || '',
    route: med.route || 'Oral',
    instructions: med.instructions || 'After Lunch',
    schedules: recalculateSchedules(schedules),
  };
}

export interface PrescriptionFormSectionProps {
  initialData?: Partial<PrescriptionFormPayload> & {date?: string};
  planId?: string;
  patientId?: string;
  onDataChange?: (data: PrescriptionFormPayload) => void;
  onSubmit?: (data: PrescriptionFormPayload) => void | Promise<void>;
  hideFooter?: boolean;
  isSubmitting?: boolean;
  submitLabel?: string;
  useInlinePickers?: boolean;
}

/**
 * Reusable Prescription Builder matching Web `PrescriptionFormComponent`:
 * Date / Weight / BP top row -> Prescribed medicines (when non-empty) ->
 * Add new medication (Search master database, Strength presets + Other,
 * Meal timing / Instructions, Dosing Schedules Phases M-A-E-N + Qty,
 * Medication notes, Add to prescription) -> Save prescription.
 */
export default function PrescriptionFormSection({
  initialData,
  planId,
  patientId,
  onDataChange,
  onSubmit,
  hideFooter = true,
  isSubmitting = false,
  submitLabel = 'Save prescription',
  useInlinePickers = false,
}: PrescriptionFormSectionProps) {
  const [formData, setFormData] = useState<PrescriptionFormPayload>({
    weight: initialData?.weight || '',
    bp: initialData?.bp || '',
    notes: initialData?.notes || '',
    prescriptionDate: (
      initialData?.prescriptionDate ||
      initialData?.date ||
      getLocalToday()
    ).split('T')[0],
    medications: Array.isArray(initialData?.medications)
      ? initialData!.medications.map(normalizeInitialMed)
      : [],
  });

  const [currentMed, setCurrentMed] = useState<PlanMedicationItem>(createEmptyMed);
  const [editingMedIndex, setEditingMedIndex] = useState<number | null>(null);
  const [activeSlot, setActiveSlot] = useState<{
    schIdx: number;
    slotIdx: number;
  } | null>(null);

  const [drugResults, setDrugResults] = useState<MasterDrugItem[]>([]);
  const [searchingDrugs, setSearchingDrugs] = useState(false);
  const [showDrugDropdown, setShowDrugDropdown] = useState(false);

  const [previousList, setPreviousList] = useState<PrescriptionRecordItem[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const [dateTarget, setDateTarget] = useState<
    | {type: 'prescription'}
    | {type: 'schedule'; index: number}
    | null
  >(null);

  useEffect(() => {
    onDataChange?.(formData);
  }, [formData, onDataChange]);

  useEffect(() => {
    let mounted = true;
    getPreviousPrescriptions(patientId, planId).then(list => {
      if (mounted) setPreviousList(list);
    });
    getPlanPrescriptionTemplates().then(list => {
      if (mounted) setTemplates(list);
    });
    return () => {
      mounted = false;
    };
  }, [patientId, planId]);

  const handleDrugSearch = useCallback(async (text: string) => {
    setCurrentMed(prev => ({...prev, drug_name: text}));
    if (text.trim().length < 2) {
      setDrugResults([]);
      setShowDrugDropdown(false);
      return;
    }
    setShowDrugDropdown(true);
    setSearchingDrugs(true);
    try {
      const results = await searchMasterDrugs(text, 10);
      setDrugResults(results);
    } finally {
      setSearchingDrugs(false);
    }
  }, []);

  const handleSelectDrug = (drug: MasterDrugItem) => {
    const dType = drug.drug_type || '';
    setCurrentMed(prev => ({
      ...prev,
      drug_name: drug.drug_name,
      generic_name: drug.generic_name || '',
      drug_type: dType,
      strength: drug.strength || '',
      route: ['Tablet', 'Capsule', 'Syrup'].includes(dType) ? 'Oral' : 'Other',
      instructions: drug.meal_timing || 'After Lunch',
    }));
    setShowDrugDropdown(false);
    setDrugResults([]);
  };

  const applyTemplateOrHistory = (source: any) => {
    const meds = (source.medications || source.medicines || []).map((m: any) => {
      const normalized = normalizeInitialMed(m);
      const reset = (normalized.schedules || [createEmptySchedule()]).map(s => ({
        ...s,
        start_date: getLocalToday(),
      }));
      return {...normalized, schedules: recalculateSchedules(reset)};
    });

    setFormData(prev => ({
      ...prev,
      weight: source.vitals?.weight || prev.weight,
      bp: source.vitals?.bp || prev.bp,
      notes: source.notes || prev.notes,
      medications: meds,
    }));
  };

  const updateScheduleField = (
    idx: number,
    field: keyof PlanScheduleItem,
    val: string,
  ) => {
    setCurrentMed(prev => {
      const list = [...(prev.schedules || [createEmptySchedule()])];
      list[idx] = {...list[idx], [field]: val};
      return {...prev, schedules: recalculateSchedules(list)};
    });
  };

  const setDoseSlotValue = (
    scheduleIdx: number,
    slotIdx: number,
    newVal: string,
  ) => {
    const sch = (currentMed.schedules || [])[scheduleIdx];
    if (!sch) return;
    const parts = (sch.frequency || '0-0-0-0').split('-');
    while (parts.length < 4) parts.push('0');
    parts[slotIdx] = newVal;
    updateScheduleField(scheduleIdx, 'frequency', parts.slice(0, 4).join('-'));
    setActiveSlot(null);
  };

  const addNextPhase = () => {
    const list = currentMed.schedules || [];
    const last = list[list.length - 1];
    let nextStart = getLocalToday();
    if (last?.end_date) {
      const [y, m, d] = last.end_date.split('-').map(Number);
      if (y && m && d) {
        const dt = new Date(y, m - 1, d);
        dt.setDate(dt.getDate() + 1);
        nextStart = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
          2,
          '0',
        )}-${String(dt.getDate()).padStart(2, '0')}`;
      }
    }
    setCurrentMed(prev => ({
      ...prev,
      schedules: [...(prev.schedules || []), createEmptySchedule(nextStart)],
    }));
  };

  const removePhase = (idx: number) => {
    setActiveSlot(null);
    setCurrentMed(prev => ({
      ...prev,
      schedules: (prev.schedules || []).filter((_, i) => i !== idx),
    }));
  };

  const isReadyToAdd = Boolean(
    currentMed.drug_name.trim() &&
      currentMed.schedules?.length &&
      currentMed.schedules.every(
        sch =>
          sch.duration &&
          parseInt(sch.duration, 10) > 0 &&
          sch.frequency &&
          sch.frequency !== '0-0-0-0' &&
          sch.start_date,
      ),
  );

  const isEditing = editingMedIndex !== null;

  const handleSaveMed = () => {
    if (!currentMed.drug_name.trim()) {
      Alert.alert('Missing Medicine', 'Please select or enter a medicine.');
      return;
    }
    const schedules = currentMed.schedules || [];
    for (let i = 0; i < schedules.length; i++) {
      const sch = schedules[i];
      if (!sch.frequency || sch.frequency === '0-0-0-0') {
        Alert.alert(
          'Missing Dosage',
          `Phase ${i + 1}: Please select dosing amounts (M-A-E-N).`,
        );
        return;
      }
      if (!sch.duration || parseInt(sch.duration, 10) <= 0) {
        Alert.alert(
          'Missing Duration',
          `Phase ${i + 1}: Please enter duration (Days).`,
        );
        return;
      }
      if (!sch.start_date) {
        Alert.alert(
          'Missing Start Date',
          `Phase ${i + 1}: Please select a start date.`,
        );
        return;
      }
    }

    if (editingMedIndex !== null) {
      setFormData(prev => {
        const updated = [...prev.medications];
        updated[editingMedIndex] = {...currentMed};
        return {...prev, medications: updated};
      });
      setEditingMedIndex(null);
    } else {
      setFormData(prev => ({
        ...prev,
        medications: [...prev.medications, {...currentMed}],
      }));
    }
    setCurrentMed(createEmptyMed());
    setActiveSlot(null);
    setShowDrugDropdown(false);
  };

  const handleCancelEdit = () => {
    setEditingMedIndex(null);
    setCurrentMed(createEmptyMed());
    setActiveSlot(null);
  };

  const handleEditMed = (idx: number) => {
    const med = formData.medications[idx];
    setCurrentMed(normalizeInitialMed(med));
    setEditingMedIndex(idx);
  };

  const handleRemoveMed = (idx: number) => {
    if (editingMedIndex === idx) {
      handleCancelEdit();
    } else if (editingMedIndex !== null && editingMedIndex > idx) {
      setEditingMedIndex(prev => (prev !== null ? prev - 1 : null));
    }
    setFormData(prev => ({
      ...prev,
      medications: prev.medications.filter((_, i) => i !== idx),
    }));
  };

  return (
    <View style={styles.container}>
      {/* Optional History & Template Loaders matching Web */}
      {(previousList.length > 0 || templates.length > 0) && (
        <View style={styles.quickLoadRow}>
          {previousList.length > 0 && (
            <TouchableOpacity
              style={styles.quickLoadBtn}
              onPress={() => setHistoryModalOpen(true)}>
              <MaterialCommunityIcons name="history" size={14} color="#007B8E" />
              <Text style={styles.quickLoadBtnText}>
                Load previous prescription
              </Text>
            </TouchableOpacity>
          )}
          {templates.length > 0 && (
            <TouchableOpacity
              style={styles.quickLoadBtn}
              onPress={() => setTemplateModalOpen(true)}>
              <MaterialCommunityIcons
                name="file-document-outline"
                size={14}
                color="#007B8E"
              />
              <Text style={styles.quickLoadBtnText}>Load from template</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Web Top Row: Date + 2-column Weight (kg) | BP (120/80) */}
      <View style={styles.topSectionBlock}>
        <View style={styles.dateFullRow}>
          <Text style={styles.sectionLabel}>Date</Text>
          {useInlinePickers ? (
            <View style={styles.dateBox}>
              <TextInput
                style={styles.dateInlineInput}
                value={formData.prescriptionDate}
                onChangeText={v =>
                  setFormData(prev => ({...prev, prescriptionDate: v}))
                }
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94A3B8"
              />
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={16}
                color="#475569"
              />
            </View>
          ) : (
            <TouchableOpacity
              style={styles.dateBox}
              onPress={() => setDateTarget({type: 'prescription'})}>
              <Text style={styles.dateBoxText} numberOfLines={1}>
                {formatDDMMYYYY(formData.prescriptionDate)}
              </Text>
              <MaterialCommunityIcons
                name="calendar-blank-outline"
                size={16}
                color="#475569"
              />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.topVitalsRow}>
          <View style={styles.topVitalCol}>
            <Text style={styles.sectionLabel}>Weight (kg)</Text>
            <TextInput
              style={styles.compactInput}
              value={formData.weight}
              onChangeText={v => setFormData(prev => ({...prev, weight: v}))}
              placeholder="Weight (kg)"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
            />
          </View>

          <View style={styles.topVitalCol}>
            <Text style={styles.sectionLabel}>BP (120/80)</Text>
            <TextInput
              style={styles.compactInput}
              value={formData.bp}
              onChangeText={v => setFormData(prev => ({...prev, bp: v}))}
              placeholder="BP (120/80)"
              placeholderTextColor="#94A3B8"
            />
          </View>
        </View>
      </View>

      <View style={styles.divider} />

      {/* Prescribed medicines list (ONLY rendered if non-empty, matching Web) */}
      {formData.medications.length > 0 && (
        <View style={styles.medListSection}>
          <Text style={styles.sectionLabel}>Prescribed medicines</Text>
          {formData.medications.map((med, idx) => (
            <View
              key={`${med.drug_name}_${idx}`}
              style={[
                styles.medItemCard,
                editingMedIndex === idx && styles.medItemCardEditing,
              ]}>
              <View style={styles.medCheckBadge}>
                <MaterialCommunityIcons
                  name={editingMedIndex === idx ? 'pencil' : 'check'}
                  size={13}
                  color="#007B8E"
                />
              </View>
              <View style={styles.medItemInfo}>
                <Text style={styles.medItemTitle}>
                  {med.drug_name} {med.strength ? `(${med.strength})` : ''}
                </Text>
                {med.generic_name ? (
                  <Text style={styles.medGeneric}>{med.generic_name}</Text>
                ) : null}
                {(med.schedules || []).map((s, sIdx) => (
                  <Text key={sIdx} style={styles.phaseDisplayText}>
                    Phase {sIdx + 1}: Take {s.frequency} for {s.duration || '0'}{' '}
                    Days ({formatDDMMYYYY(s.start_date)} to{' '}
                    {formatDDMMYYYY(s.end_date)}) • Qty: {s.quantity}
                  </Text>
                ))}
                <Text style={styles.medInstrText}>
                  Instr: {med.instructions || '-'}
                </Text>
              </View>
              <View style={styles.medItemActions}>
                <TouchableOpacity
                  onPress={() => handleEditMed(idx)}
                  style={styles.smallActionBtn}>
                  <MaterialCommunityIcons
                    name="pencil-outline"
                    size={16}
                    color="#007B8E"
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleRemoveMed(idx)}
                  style={styles.smallActionBtn}>
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={16}
                    color="#EF4444"
                  />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Add new medication card (matches Web Images 3 & 4) */}
      <View
        style={[
          styles.addMedicationCard,
          isEditing && styles.addMedicationCardEditing,
        ]}>
        <View style={styles.composerHeader}>
          <Text style={styles.sectionLabel}>
            {isEditing
              ? `Editing: ${formData.medications[editingMedIndex!]?.drug_name}`
              : 'Add new medication'}
          </Text>
          {isEditing && (
            <TouchableOpacity onPress={handleCancelEdit}>
              <Text style={styles.cancelEditText}>Cancel edit</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.searchInputWrap}>
          <MaterialCommunityIcons
            name="magnify"
            size={18}
            color="#94A3B8"
          />
          <TextInput
            style={styles.searchInput}
            value={currentMed.drug_name}
            onChangeText={handleDrugSearch}
            placeholder="Search master database (e.g. Paracetamol)"
            placeholderTextColor="#94A3B8"
          />
        </View>

        {showDrugDropdown && (
          <View style={styles.drugDropdown}>
            {searchingDrugs ? (
              <View style={styles.drugSearching}>
                <ActivityIndicator size="small" color="#007B8E" />
                <Text style={styles.drugSearchingText}>Searching drugs...</Text>
              </View>
            ) : drugResults.length === 0 ? (
              <Text style={styles.drugEmptyText}>
                No matches found. Entered name will be used.
              </Text>
            ) : (
              drugResults.map((d, i) => (
                <TouchableOpacity
                  key={d._id || `${d.drug_name}_${i}`}
                  style={styles.drugOption}
                  onPress={() => handleSelectDrug(d)}>
                  <Text style={styles.drugOptionTitle}>
                    {d.drug_name} {d.strength ? `(${d.strength})` : ''}
                  </Text>
                  <Text style={styles.drugOptionSub}>
                    {[d.drug_type, d.generic_name].filter(Boolean).join(' • ') ||
                      'Medication'}
                  </Text>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        {/* Strength / power */}
        <Text style={styles.fieldSubLabel}>Strength / power</Text>
        <View style={styles.strengthContainer}>
          <View style={styles.pillWrapGroup}>
            {STRENGTH_PRESETS.map(s => {
              const active = currentMed.strength === s;
              return (
                <TouchableOpacity
                  key={s}
                  style={[styles.presetPill, active && styles.presetPillActive]}
                  onPress={() =>
                    setCurrentMed(p => ({
                      ...p,
                      strength: p.strength === s ? '' : s,
                    }))
                  }>
                  <Text
                    style={[
                      styles.presetPillText,
                      active && styles.presetPillTextActive,
                    ]}>
                    {s}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={styles.otherStrengthInput}
            placeholder="Other strength (e.g. 650mg)"
            placeholderTextColor="#94A3B8"
            value={
              STRENGTH_PRESETS.includes(currentMed.strength || '')
                ? ''
                : currentMed.strength
            }
            onChangeText={v => setCurrentMed(p => ({...p, strength: v}))}
          />
        </View>

        {/* Meal timing / Instructions */}
        <Text style={styles.fieldSubLabel}>Meal timing / Instructions</Text>
        <TextInput
          style={styles.compactInput}
          value={currentMed.drug_name ? currentMed.instructions : ''}
          placeholder="Awaiting selection..."
          placeholderTextColor="#94A3B8"
          onChangeText={v => setCurrentMed(p => ({...p, instructions: v}))}
        />

        {/* Dosing Schedules (Phases) */}
        <Text style={[styles.sectionLabel, styles.mt14]}>
          Dosing Schedules (Phases)
        </Text>

        {(currentMed.schedules || []).map((sch, schIdx) => {
          const isLastPhase = schIdx === (currentMed.schedules?.length || 1) - 1;
          const parts = (sch.frequency || '0-0-0-0').split('-');
          while (parts.length < 4) parts.push('0');

          return (
            <View key={schIdx} style={styles.phaseCard}>
              <View style={styles.phaseHeader}>
                <Text style={styles.phaseTitle}>Phase {schIdx + 1}</Text>
                {schIdx > 0 && (
                  <TouchableOpacity onPress={() => removePhase(schIdx)}>
                    <Text style={styles.removePhaseText}>× Remove</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* M A E N */}
              <View style={styles.maenRow}>
                {SLOT_LETTERS.map((letter, slotIdx) => {
                  const val = parts[slotIdx] || '0';
                  const isSet = val !== '0';
                  const isSelectedSlot =
                    activeSlot?.schIdx === schIdx &&
                    activeSlot?.slotIdx === slotIdx;
                  return (
                    <View key={letter} style={styles.maenSlotWrap}>
                      <Text style={styles.maenTopLabel}>{letter}</Text>
                      <TouchableOpacity
                        style={[
                          styles.maenBox,
                          isSet && styles.maenBoxSet,
                          isSelectedSlot && styles.maenBoxFocused,
                        ]}
                        onPress={() =>
                          setActiveSlot(
                            isSelectedSlot ? null : {schIdx, slotIdx},
                          )
                        }>
                        <Text
                          style={[
                            styles.maenBoxText,
                            isSet && styles.maenBoxTextSet,
                          ]}>
                          {isSet ? val : letter}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>

              {activeSlot?.schIdx === schIdx && (
                <View style={styles.dosePickerBar}>
                  <Text style={styles.dosePickerHint}>
                    {SLOT_LETTERS[activeSlot.slotIdx]} dose:
                  </Text>
                  {DOSE_OPTIONS.map(opt => {
                    const currVal = parts[activeSlot.slotIdx] || '0';
                    const active = currVal === opt;
                    return (
                      <TouchableOpacity
                        key={opt}
                        style={[
                          styles.doseOptBtn,
                          active && styles.doseOptBtnActive,
                        ]}
                        onPress={() =>
                          setDoseSlotValue(schIdx, activeSlot.slotIdx, opt)
                        }>
                        <Text
                          style={[
                            styles.doseOptText,
                            active && styles.doseOptTextActive,
                          ]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Duration (Days) & Start Date */}
              <View style={styles.phaseRow}>
                <View style={styles.phaseCol}>
                  <Text style={styles.fieldSubLabel}>Duration (Days)</Text>
                  <TextInput
                    style={styles.compactInput}
                    placeholder="Days"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    value={sch.duration}
                    onChangeText={v =>
                      updateScheduleField(
                        schIdx,
                        'duration',
                        v.replace(/[^0-9]/g, ''),
                      )
                    }
                  />
                </View>
                <View style={styles.phaseCol}>
                  <Text style={styles.fieldSubLabel}>Start Date</Text>
                  {useInlinePickers ? (
                    <TextInput
                      style={styles.compactInput}
                      value={sch.start_date}
                      onChangeText={v =>
                        updateScheduleField(schIdx, 'start_date', v)
                      }
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#94A3B8"
                    />
                  ) : (
                    <TouchableOpacity
                      style={styles.dateBox}
                      onPress={() =>
                        setDateTarget({type: 'schedule', index: schIdx})
                      }>
                      <Text style={styles.dateBoxText}>
                        {formatDDMMYYYY(sch.start_date)}
                      </Text>
                      <MaterialCommunityIcons
                        name="calendar-blank-outline"
                        size={14}
                        color="#475569"
                      />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* End Date & Total Qty (always visible matching Web Image 4) */}
              <View style={styles.phaseRow}>
                <View style={styles.phaseCol}>
                  <Text style={styles.fieldSubLabel}>End Date</Text>
                  <View style={styles.readOnlyBox}>
                    <Text style={styles.readOnlyText}>
                      {sch.end_date ? formatDDMMYYYY(sch.end_date) : '-'}
                    </Text>
                  </View>
                </View>
                <View style={styles.phaseCol}>
                  <Text style={styles.fieldSubLabel}>Total Qty</Text>
                  <View style={styles.readOnlyBox}>
                    <Text style={styles.readOnlyText}>
                      {sch.quantity || '0'}
                    </Text>
                  </View>
                </View>
              </View>

              {isLastPhase && (
                <TouchableOpacity
                  style={styles.addNextPhaseBtn}
                  onPress={addNextPhase}>
                  <Text style={styles.addNextPhaseText}>+ Add Next Phase</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}

        {/* Medication notes below Phases (matching Web Image 4) */}
        <Text style={[styles.fieldSubLabel, styles.mt14]}>Medication notes</Text>
        <TextInput
          style={[styles.compactInput, styles.notesArea]}
          value={formData.notes}
          onChangeText={v => setFormData(prev => ({...prev, notes: v}))}
          placeholder="Specific instructions for pharmacist or patient..."
          placeholderTextColor="#94A3B8"
          multiline
        />

        <View style={styles.addBtnRow}>
          {isEditing && (
            <TouchableOpacity
              style={styles.discardSmallBtn}
              onPress={handleCancelEdit}>
              <Text style={styles.discardSmallText}>× Discard changes</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[
              styles.addToRxBtn,
              isReadyToAdd && styles.addToRxBtnReady,
            ]}
            onPress={handleSaveMed}>
            <Text
              style={[
                styles.addToRxBtnText,
                isReadyToAdd && styles.addToRxBtnTextReady,
              ]}>
              {isEditing ? '✓ Update medication' : '+ Add to prescription'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {!hideFooter && onSubmit && (
        <TouchableOpacity
          style={[
            styles.savePrescriptionBtn,
            formData.medications.length > 0 && styles.savePrescriptionBtnActive,
            isSubmitting && styles.btnDisabled,
          ]}
          onPress={() => onSubmit(formData)}
          disabled={isSubmitting}>
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text
              style={[
                styles.savePrescriptionBtnText,
                formData.medications.length > 0 &&
                  styles.savePrescriptionBtnTextActive,
              ]}>
              {submitLabel}
            </Text>
          )}
        </TouchableOpacity>
      )}

      {/* Inline Loaders when inside modal */}
      {historyModalOpen && useInlinePickers && (
        <View style={styles.inlinePickerBox}>
          <View style={styles.composerHeader}>
            <Text style={styles.pickerModalTitle}>
              Load previous prescription
            </Text>
            <TouchableOpacity onPress={() => setHistoryModalOpen(false)}>
              <MaterialCommunityIcons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>
          {previousList.map(p => (
            <TouchableOpacity
              key={p._id}
              style={styles.pickerOption}
              onPress={() => {
                applyTemplateOrHistory(p);
                setHistoryModalOpen(false);
              }}>
              <Text style={styles.pickerOptionTitle}>
                {new Date(p.prescription_date || p.date || '').toLocaleDateString()}{' '}
                ({(p.medications || []).length} medications) -{' '}
                {p.status || 'Completed'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {templateModalOpen && useInlinePickers && (
        <View style={styles.inlinePickerBox}>
          <View style={styles.composerHeader}>
            <Text style={styles.pickerModalTitle}>Load from template</Text>
            <TouchableOpacity onPress={() => setTemplateModalOpen(false)}>
              <MaterialCommunityIcons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>
          {templates.map(t => (
            <TouchableOpacity
              key={t._id}
              style={styles.pickerOption}
              onPress={() => {
                applyTemplateOrHistory(t);
                setTemplateModalOpen(false);
              }}>
              <Text style={styles.pickerOptionTitle}>
                {t.template_name || 'Template'} (
                {(t.medications || t.medicines || []).length} meds)
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* External Modals when NOT inside another Modal */}
      {!useInlinePickers && (
        <>
          <CalendarPickerModal
            visible={dateTarget !== null}
            theme="light"
            title={
              dateTarget?.type === 'prescription'
                ? 'Prescription Date'
                : 'Phase Start Date'
            }
            initialDate={
              dateTarget?.type === 'prescription'
                ? formData.prescriptionDate
                : dateTarget?.type === 'schedule'
                ? currentMed.schedules?.[dateTarget.index]?.start_date
                : undefined
            }
            onSelectDate={date => {
              if (dateTarget?.type === 'prescription') {
                setFormData(prev => ({...prev, prescriptionDate: date}));
              } else if (dateTarget?.type === 'schedule') {
                updateScheduleField(dateTarget.index, 'start_date', date);
              }
              setDateTarget(null);
            }}
            onClose={() => setDateTarget(null)}
          />

          <Modal
            visible={historyModalOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setHistoryModalOpen(false)}>
            <Pressable
              style={styles.modalOverlay}
              onPress={() => setHistoryModalOpen(false)}>
              <Pressable style={styles.pickerModal} onPress={() => {}}>
                <Text style={styles.pickerModalTitle}>
                  Load previous prescription
                </Text>
                <ScrollView style={styles.pickerScroll}>
                  {previousList.map(p => (
                    <TouchableOpacity
                      key={p._id}
                      style={styles.pickerOption}
                      onPress={() => {
                        applyTemplateOrHistory(p);
                        setHistoryModalOpen(false);
                      }}>
                      <Text style={styles.pickerOptionTitle}>
                        {new Date(
                          p.prescription_date || p.date || '',
                        ).toLocaleDateString()}{' '}
                        ({(p.medications || []).length} medications) -{' '}
                        {p.status || 'Completed'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </Pressable>
            </Pressable>
          </Modal>

          <Modal
            visible={templateModalOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setTemplateModalOpen(false)}>
            <Pressable
              style={styles.modalOverlay}
              onPress={() => setTemplateModalOpen(false)}>
              <Pressable style={styles.pickerModal} onPress={() => {}}>
                <Text style={styles.pickerModalTitle}>Load from template</Text>
                <ScrollView style={styles.pickerScroll}>
                  {templates.map(t => (
                    <TouchableOpacity
                      key={t._id}
                      style={styles.pickerOption}
                      onPress={() => {
                        applyTemplateOrHistory(t);
                        setTemplateModalOpen(false);
                      }}>
                      <Text style={styles.pickerOptionTitle}>
                        {t.template_name || 'Template'} (
                        {(t.medications || t.medicines || []).length} meds)
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </Pressable>
            </Pressable>
          </Modal>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {gap: 14},
  quickLoadRow: {flexDirection: 'row', gap: 10, flexWrap: 'wrap'},
  quickLoadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDFA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  quickLoadBtnText: {fontSize: 12.5, fontWeight: '600', color: '#007B8E'},
  topSectionBlock: {gap: 12},
  dateFullRow: {width: '100%'},
  topVitalsRow: {flexDirection: 'row', gap: 12},
  topVitalCol: {flex: 1},
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 6,
  },
  fieldSubLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginTop: 14,
    marginBottom: 6,
  },
  mt14: {marginTop: 16},
  compactInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    minHeight: 42,
  },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 42,
  },
  dateBoxText: {fontSize: 13.5, color: '#0F172A', fontWeight: '500'},
  dateInlineInput: {
    flex: 1,
    padding: 0,
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '500',
  },
  divider: {height: 1, backgroundColor: '#E2E8F0', marginVertical: 2},
  medListSection: {gap: 10},
  medItemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  medItemCardEditing: {borderColor: '#007B8E', backgroundColor: '#F0FDFA'},
  medCheckBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E0F2F5',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  medItemInfo: {flex: 1, gap: 3},
  medItemTitle: {fontSize: 13.5, fontWeight: '700', color: '#0F172A'},
  medGeneric: {fontSize: 11.5, color: '#64748B'},
  phaseDisplayText: {fontSize: 12, color: '#334155'},
  medInstrText: {fontSize: 12, color: '#007B8E', fontWeight: '600'},
  medItemActions: {flexDirection: 'row', gap: 6},
  smallActionBtn: {padding: 5},
  addMedicationCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 15,
  },
  addMedicationCardEditing: {borderColor: '#007B8E'},
  composerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  cancelEditText: {fontSize: 12.5, fontWeight: '700', color: '#DC2626'},
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
  },
  drugDropdown: {
    marginTop: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    maxHeight: 170,
  },
  drugSearching: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
  },
  drugSearchingText: {fontSize: 12.5, color: '#64748B'},
  drugEmptyText: {
    fontSize: 12.5,
    color: '#64748B',
    padding: 12,
    fontStyle: 'italic',
  },
  drugOption: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  drugOptionTitle: {fontSize: 13.5, fontWeight: '700', color: '#0F172A'},
  drugOptionSub: {fontSize: 11.5, color: '#64748B', marginTop: 2},
  strengthContainer: {gap: 10},
  pillWrapGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  presetPillActive: {backgroundColor: '#007B8E', borderColor: '#007B8E'},
  presetPillText: {fontSize: 12.5, fontWeight: '600', color: '#334155'},
  presetPillTextActive: {color: '#FFFFFF'},
  otherStrengthInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    minHeight: 42,
  },
  phaseCard: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 14,
    marginTop: 8,
    gap: 6,
  },
  phaseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  phaseTitle: {fontSize: 13.5, fontWeight: '700', color: '#0F172A'},
  removePhaseText: {fontSize: 12.5, fontWeight: '600', color: '#EF4444'},
  maenRow: {flexDirection: 'row', gap: 8, marginBottom: 4},
  maenSlotWrap: {flex: 1, alignItems: 'center', gap: 5},
  maenTopLabel: {fontSize: 11.5, fontWeight: '700', color: '#334155'},
  maenBox: {
    width: '100%',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  maenBoxSet: {
    borderStyle: 'solid',
    borderColor: '#007B8E',
    backgroundColor: '#F0FDFA',
  },
  maenBoxFocused: {borderColor: '#007B8E', borderWidth: 1.5},
  maenBoxText: {fontSize: 13, color: '#94A3B8', fontWeight: '600'},
  maenBoxTextSet: {color: '#007B8E', fontWeight: '800'},
  dosePickerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    marginBottom: 4,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  dosePickerHint: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    marginRight: 2,
  },
  doseOptBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  doseOptBtnActive: {backgroundColor: '#007B8E'},
  doseOptText: {fontSize: 12.5, fontWeight: '600', color: '#334155'},
  doseOptTextActive: {color: '#FFFFFF'},
  phaseRow: {flexDirection: 'row', gap: 12},
  phaseCol: {flex: 1},
  readOnlyBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 42,
    justifyContent: 'center',
  },
  readOnlyText: {fontSize: 13.5, color: '#334155', fontWeight: '500'},
  addNextPhaseBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#007B8E',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  addNextPhaseText: {fontSize: 12.5, fontWeight: '700', color: '#007B8E'},
  notesArea: {minHeight: 74, textAlignVertical: 'top'},
  addBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  discardSmallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  discardSmallText: {fontSize: 12.5, fontWeight: '600', color: '#DC2626'},
  addToRxBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  addToRxBtnReady: {
    borderColor: '#007B8E',
    backgroundColor: '#007B8E',
  },
  addToRxBtnText: {fontSize: 13, fontWeight: '700', color: '#64748B'},
  addToRxBtnTextReady: {color: '#FFFFFF'},
  savePrescriptionBtn: {
    marginTop: 4,
    paddingVertical: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  savePrescriptionBtnActive: {
    borderColor: '#007B8E',
    backgroundColor: '#007B8E',
  },
  savePrescriptionBtnText: {fontSize: 14, fontWeight: '700', color: '#64748B'},
  savePrescriptionBtnTextActive: {color: '#FFFFFF'},
  btnDisabled: {opacity: 0.65},
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  pickerModal: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    maxHeight: '70%',
  },
  pickerModalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  pickerScroll: {maxHeight: 300},
  pickerOption: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  pickerOptionTitle: {fontSize: 13.5, fontWeight: '600', color: '#0F172A'},
  inlinePickerBox: {
    marginTop: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#007B8E',
    backgroundColor: '#FFFFFF',
    padding: 12,
  },
});
