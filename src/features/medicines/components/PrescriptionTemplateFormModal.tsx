/**
 * PrescriptionTemplateFormModal
 *
 * Add or Edit an organization-wide prescription template
 * (`POST /prescription-templates` or `PUT /prescription-templates/:id`),
 * matching Web `PrescriptionTemplateMaster.tsx` + `PrescriptionFormComponent.tsx`.
 */
import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {
  DEFAULT_FREQUENCY_PATTERN,
  DOSE_VALUE_OPTIONS,
  MEAL_TIMINGS,
  STRENGTH_PRESETS,
  addDaysToIsoDate,
  createPrescriptionTemplate,
  extractJustDateStr,
  extractMedicineError,
  formatDateDDMMYYYY,
  getLocalTodayDateStr,
  recalculateTemplateSchedules,
  searchDrugs,
  updatePrescriptionTemplate,
  type DrugItem,
  type PrescriptionTemplate,
  type TemplateMedicationItem,
  type TemplateScheduleItem,
} from '../api/medicinesRepository';

interface PrescriptionTemplateFormModalProps {
  visible: boolean;
  editingTemplate: PrescriptionTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}

const DOSE_SLOT_META = [
  {code: 'M', label: 'Morning'},
  {code: 'A', label: 'Afternoon'},
  {code: 'E', label: 'Evening'},
  {code: 'N', label: 'Night'},
] as const;

function createEmptySchedule(
  startDate: string = getLocalTodayDateStr(),
): TemplateScheduleItem {
  return {
    frequency: DEFAULT_FREQUENCY_PATTERN,
    duration: '',
    start_date: startDate,
    end_date: '',
    quantity: '0',
  };
}

function createEmptyMedication(): TemplateMedicationItem {
  return {
    drug_id: '',
    drug_name: '',
    generic_name: '',
    drug_type: '',
    strength: '',
    route: 'Oral',
    instructions: 'After Lunch',
    schedules: [createEmptySchedule()],
  };
}

function normalizeIncomingMedication(
  med: TemplateMedicationItem,
): TemplateMedicationItem {
  const existingSchedules: TemplateScheduleItem[] =
    Array.isArray(med.schedules) && med.schedules.length > 0
      ? med.schedules.map(s => ({
          frequency: s.frequency || DEFAULT_FREQUENCY_PATTERN,
          duration: s.duration || '',
          start_date: extractJustDateStr(s.start_date),
          end_date: extractJustDateStr(s.end_date),
          quantity: s.quantity || '0',
        }))
      : [
          {
            frequency: med.frequency || DEFAULT_FREQUENCY_PATTERN,
            duration: (med.duration || '').replace(/\D+/g, ''),
            start_date: getLocalTodayDateStr(),
            end_date: getLocalTodayDateStr(),
            quantity: med.quantity || '0',
          },
        ];
  return {
    drug_id: med.drug_id || '',
    drug_name: med.drug_name || '',
    generic_name: med.generic_name || '',
    drug_type: med.drug_type || '',
    strength: med.strength || '',
    route: med.route || 'Oral',
    instructions: med.instructions || 'After Lunch',
    schedules: existingSchedules,
  };
}

export default function PrescriptionTemplateFormModal({
  visible,
  editingTemplate,
  onClose,
  onSaved,
}: PrescriptionTemplateFormModalProps) {
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;

  const [templateName, setTemplateName] = useState('');
  const [prescriptionDate, setPrescriptionDate] = useState(getLocalTodayDateStr);
  const [weight, setWeight] = useState('');
  const [bp, setBp] = useState('');
  const [notes, setNotes] = useState('');
  const [medications, setMedications] = useState<TemplateMedicationItem[]>([]);

  // Draft medication builder state
  const [draftMed, setDraftMed] = useState<TemplateMedicationItem>(
    createEmptyMedication,
  );
  const [editingMedIdx, setEditingMedIdx] = useState<number | null>(null);
  const [activeDosePicker, setActiveDosePicker] = useState<{
    schIdx: number;
    timeIdx: number;
  } | null>(null);

  // Formulary search suggestions
  const [drugResults, setDrugResults] = useState<DrugItem[]>([]);
  const [searchingDrugs, setSearchingDrugs] = useState(false);
  const [showDrugSuggestions, setShowDrugSuggestions] = useState(false);

  const [calendarTarget, setCalendarTarget] = useState<
    {type: 'prescription'} | {type: 'schedule'; index: number} | null
  >(null);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) {
      setCalendarTarget(null);
      return;
    }
    if (editingTemplate) {
      setTemplateName(editingTemplate.template_name || '');
      setPrescriptionDate(getLocalTodayDateStr());
      setWeight(editingTemplate.vitals?.weight || '');
      setBp(editingTemplate.vitals?.bp || '');
      setNotes(editingTemplate.notes || '');
      const normalized = Array.isArray(editingTemplate.medications)
        ? editingTemplate.medications.map(normalizeIncomingMedication)
        : [];
      setMedications(normalized);
    } else {
      setTemplateName('');
      setPrescriptionDate(getLocalTodayDateStr());
      setWeight('');
      setBp('');
      setNotes('');
      setMedications([]);
    }
    setDraftMed(createEmptyMedication());
    setEditingMedIdx(null);
    setActiveDosePicker(null);
    setCalendarTarget(null);
    setDrugResults([]);
    setShowDrugSuggestions(false);
  }, [visible, editingTemplate]);

  useEffect(() => {
    if (!visible || !showDrugSuggestions) {
      return;
    }
    const query = draftMed.drug_name.trim();
    if (query.length < 2) {
      setDrugResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingDrugs(true);
      try {
        const res = await searchDrugs(query, 1, 10);
        if (!cancelled) {
          setDrugResults(res.drugs);
        }
      } catch {
        if (!cancelled) {
          setDrugResults([]);
        }
      } finally {
        if (!cancelled) {
          setSearchingDrugs(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, showDrugSuggestions, draftMed.drug_name]);

  const handleSelectDrug = (drug: DrugItem) => {
    setDraftMed(prev => ({
      ...prev,
      drug_id: drug._id,
      drug_name: drug.drug_name,
      generic_name: drug.generic_name || '',
      drug_type: drug.drug_type || '',
      strength: drug.strength || '',
      route: ['Tablet', 'Capsule', 'Syrup'].includes(drug.drug_type)
        ? 'Oral'
        : 'Other',
      instructions: drug.meal_timing || 'After Lunch',
    }));
    setShowDrugSuggestions(false);
  };

  const handleFrequencySlotSelect = (
    schIdx: number,
    timeIdx: number,
    val: string,
  ) => {
    setDraftMed(prev => {
      const nextSchedules = prev.schedules.map((sch, idx) => {
        if (idx !== schIdx) {
          return sch;
        }
        const parts = (sch.frequency || DEFAULT_FREQUENCY_PATTERN).split('-');
        while (parts.length < 4) {
          parts.push('0');
        }
        parts[timeIdx] = val;
        return {...sch, frequency: parts.slice(0, 4).join('-')};
      });
      return {
        ...prev,
        schedules: recalculateTemplateSchedules(nextSchedules),
      };
    });
    setActiveDosePicker(null);
  };

  const handleDurationChange = (schIdx: number, duration: string) => {
    const numericOnly = duration.replace(/[^0-9]/g, '');
    setDraftMed(prev => {
      const nextSchedules = prev.schedules.map((sch, idx) =>
        idx === schIdx ? {...sch, duration: numericOnly} : sch,
      );
      return {
        ...prev,
        schedules: recalculateTemplateSchedules(nextSchedules),
      };
    });
  };

  const handleStartDateChange = (schIdx: number, startDate: string) => {
    setDraftMed(prev => {
      const nextSchedules = prev.schedules.map((sch, idx) =>
        idx === schIdx ? {...sch, start_date: startDate} : sch,
      );
      return {
        ...prev,
        schedules: recalculateTemplateSchedules(nextSchedules),
      };
    });
  };

  const handleAddPhase = () => {
    setDraftMed(prev => {
      const lastSchedule = prev.schedules[prev.schedules.length - 1];
      const nextStartDate = lastSchedule?.end_date
        ? addDaysToIsoDate(lastSchedule.end_date, 1)
        : getLocalTodayDateStr();
      return {
        ...prev,
        schedules: [
          ...prev.schedules,
          createEmptySchedule(nextStartDate || getLocalTodayDateStr()),
        ],
      };
    });
  };

  const handleRemovePhase = (schIdx: number) => {
    setDraftMed(prev => {
      if (prev.schedules.length <= 1) {
        return prev;
      }
      const nextSchedules = prev.schedules.filter((_, idx) => idx !== schIdx);
      return {
        ...prev,
        schedules: recalculateTemplateSchedules(nextSchedules),
      };
    });
    setActiveDosePicker(null);
  };

  const handleCommitMedication = () => {
    if (!draftMed.drug_name.trim()) {
      Alert.alert('Validation', 'Please select a medicine.');
      return;
    }

    for (let i = 0; i < draftMed.schedules.length; i++) {
      const sch = draftMed.schedules[i];
      if (!sch.frequency || sch.frequency === DEFAULT_FREQUENCY_PATTERN) {
        Alert.alert(
          'Validation',
          `Phase ${i + 1}: Please select dosing amounts (M-A-E-N).`,
        );
        return;
      }
      const days = parseInt((sch.duration || '').trim(), 10);
      if (Number.isNaN(days) || days <= 0) {
        Alert.alert(
          'Validation',
          `Phase ${i + 1}: Please enter duration (Days).`,
        );
        return;
      }
      if (!sch.start_date || !/^\d{4}-\d{2}-\d{2}$/.test(sch.start_date.trim())) {
        Alert.alert(
          'Validation',
          `Phase ${i + 1}: Please enter a valid start date (YYYY-MM-DD).`,
        );
        return;
      }
    }

    const cleanMed: TemplateMedicationItem = {
      ...draftMed,
      drug_name: draftMed.drug_name.trim(),
      generic_name: draftMed.generic_name?.trim() || undefined,
      drug_type: draftMed.drug_type?.trim() || undefined,
      strength: draftMed.strength?.trim() || undefined,
      route: draftMed.route?.trim() || 'Oral',
      instructions: draftMed.instructions?.trim() || 'After Lunch',
      drug_id: draftMed.drug_id || undefined,
      schedules: recalculateTemplateSchedules(draftMed.schedules),
    };

    if (editingMedIdx !== null) {
      setMedications(prev =>
        prev.map((m, idx) => (idx === editingMedIdx ? cleanMed : m)),
      );
    } else {
      setMedications(prev => [...prev, cleanMed]);
    }

    setDraftMed(createEmptyMedication());
    setEditingMedIdx(null);
    setActiveDosePicker(null);
    setShowDrugSuggestions(false);
  };

  const handleEditMedication = (idx: number) => {
    const target = medications[idx];
    if (!target) {
      return;
    }
    const normalized = normalizeIncomingMedication(target);
    setDraftMed({
      ...normalized,
      schedules: recalculateTemplateSchedules(normalized.schedules),
    });
    setEditingMedIdx(idx);
    setActiveDosePicker(null);
    setShowDrugSuggestions(false);
  };

  const handleRemoveMedication = (idx: number) => {
    setMedications(prev => prev.filter((_, i) => i !== idx));
    if (editingMedIdx === idx) {
      setDraftMed(createEmptyMedication());
      setEditingMedIdx(null);
    } else if (editingMedIdx !== null && idx < editingMedIdx) {
      setEditingMedIdx(editingMedIdx - 1);
    }
  };

  const handleDiscardMedEdit = () => {
    setDraftMed(createEmptyMedication());
    setEditingMedIdx(null);
    setActiveDosePicker(null);
    setShowDrugSuggestions(false);
  };

  const handleSaveTemplate = async () => {
    if (!templateName.trim()) {
      Alert.alert('Validation', 'Please enter a Template Name.');
      return;
    }
    if (medications.length === 0) {
      Alert.alert(
        'Validation',
        draftMed.drug_name.trim()
          ? 'Tap "+ Add to prescription" first to include the entered medicine in this template.'
          : 'Please add at least one medication to the template.',
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        template_name: templateName.trim(),
        vitals: {
          weight: weight.trim(),
          bp: bp.trim(),
        },
        medications: medications.map(m => ({
          ...m,
          schedules: recalculateTemplateSchedules(m.schedules).map(s => ({
            frequency: s.frequency || DEFAULT_FREQUENCY_PATTERN,
            duration: s.duration || '1',
            start_date: s.start_date || prescriptionDate,
            end_date: s.end_date || undefined,
            quantity: s.quantity || undefined,
          })),
        })),
        notes: notes.trim() || undefined,
      };

      if (editingTemplate) {
        await updatePrescriptionTemplate(editingTemplate._id, payload);
      } else {
        await createPrescriptionTemplate(payload);
      }
      onSaved();
    } catch (err) {
      Alert.alert(
        'Error',
        extractMedicineError(err, 'Failed to save prescription template.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const isEditingMed = editingMedIdx !== null;
  const isDraftReady = Boolean(
    draftMed.drug_name.trim() &&
      draftMed.schedules[0]?.duration &&
      draftMed.schedules[0]?.frequency !== DEFAULT_FREQUENCY_PATTERN,
  );
  const customStrength = STRENGTH_PRESETS.includes(
    (draftMed.strength || '') as (typeof STRENGTH_PRESETS)[number],
  )
    ? ''
    : draftMed.strength || '';

  return (
    <>
      <Modal
        visible={visible && calendarTarget === null}
        animationType="slide"
        transparent
        statusBarTranslucent
        navigationBarTranslucent={false}
        onRequestClose={() => {
          if (!saving) {
            onClose();
          }
        }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={() => {
            if (!saving) {
              onClose();
            }
          }}
        />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>
              {editingTemplate ? 'Edit Prescription Template' : 'Add New Template'}
            </Text>
            <TouchableOpacity disabled={saving} onPress={onClose}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* Template Name */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                TEMPLATE NAME <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                value={templateName}
                onChangeText={setTemplateName}
                placeholder="e.g., Post-Op Recovery, Alcohol Detox"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {/* Date + Weight & BP (matching PrescriptionFormSection) */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>DATE</Text>
              <TouchableOpacity
                style={styles.dateBox}
                onPress={() => setCalendarTarget({type: 'prescription'})}>
                <Text style={styles.dateBoxText} numberOfLines={1}>
                  {formatDateDDMMYYYY(prescriptionDate)}
                </Text>
                <MaterialCommunityIcons
                  name="calendar-blank-outline"
                  size={17}
                  color="#475569"
                />
              </TouchableOpacity>
            </View>

            <View style={styles.rowTwo}>
              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>WEIGHT (KG)</Text>
                <TextInput
                  style={styles.input}
                  value={weight}
                  onChangeText={setWeight}
                  placeholder="Weight (kg)"
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.halfCol}>
                <Text style={styles.fieldLabel}>BP (120/80)</Text>
                <TextInput
                  style={styles.input}
                  value={bp}
                  onChangeText={setBp}
                  placeholder="BP (120/80)"
                  placeholderTextColor="#94A3B8"
                />
              </View>
            </View>

            {/* Added Medications List */}
            {medications.length > 0 && (
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>
                  Prescribed medicines ({medications.length})
                </Text>
                <View style={styles.addedList}>
                  {medications.map((med, idx) => {
                    const isBeingEdited = editingMedIdx === idx;
                    const editLocked = isEditingMed && !isBeingEdited;
                    return (
                      <View
                        key={`${med.drug_name}-${idx}`}
                        style={[
                          styles.addedCard,
                          isBeingEdited && styles.addedCardActive,
                        ]}>
                        <View style={styles.addedTopRow}>
                          <View
                            style={[
                              styles.medStatusBadge,
                              isBeingEdited && styles.medStatusBadgeEdit,
                            ]}>
                            <MaterialCommunityIcons
                              name={isBeingEdited ? 'pencil-outline' : 'check'}
                              size={14}
                              color={isBeingEdited ? '#0D6E7A' : '#15803D'}
                            />
                          </View>
                          <View style={styles.addedTitleCol}>
                            <Text style={styles.addedName}>
                              {med.drug_name}
                              {med.strength ? ` (${med.strength})` : ''}
                            </Text>
                            {med.generic_name ? (
                              <Text style={styles.addedGenericName}>
                                {med.generic_name}
                              </Text>
                            ) : null}
                          </View>
                          <View style={styles.addedActions}>
                            <TouchableOpacity
                              style={[
                                styles.smallIconBtn,
                                isBeingEdited && styles.smallIconBtnActive,
                                editLocked && styles.btnDisabled,
                              ]}
                              disabled={editLocked}
                              onPress={() => handleEditMedication(idx)}>
                              <MaterialCommunityIcons
                                name="pencil-outline"
                                size={15}
                                color={isBeingEdited ? '#0D6E7A' : '#475569'}
                              />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.smallIconBtn, styles.smallDanger]}
                              onPress={() => handleRemoveMedication(idx)}>
                              <MaterialCommunityIcons
                                name="trash-can-outline"
                                size={15}
                                color="#DC2626"
                              />
                            </TouchableOpacity>
                          </View>
                        </View>

                        <View style={styles.phasesDisplayCol}>
                          {(med.schedules || []).map((sch, schIdx) => (
                            <View key={schIdx} style={styles.phaseDisplayPill}>
                              <Text style={styles.phaseDisplayText}>
                                Phase {schIdx + 1}: Take{' '}
                                <Text style={styles.phaseDisplayBold}>
                                  {sch.frequency || DEFAULT_FREQUENCY_PATTERN}
                                </Text>{' '}
                                for{' '}
                                <Text style={styles.phaseDisplayBold}>
                                  {sch.duration || '0'} Days
                                </Text>{' '}
                                ({formatDateDDMMYYYY(sch.start_date)} to{' '}
                                {formatDateDDMMYYYY(
                                  sch.end_date || sch.start_date,
                                )}
                                ) • Qty: {sch.quantity || '0'}
                              </Text>
                            </View>
                          ))}
                        </View>

                        <Text style={styles.addedInstructions}>
                          Instr: {med.instructions || '-'}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Medication Builder Card */}
            <View
              style={[
                styles.builderCard,
                isEditingMed && styles.builderCardEditing,
              ]}>
              <View style={styles.builderHeader}>
                <Text style={styles.builderTitle}>
                  {isEditingMed
                    ? `Editing: ${medications[editingMedIdx!]?.drug_name}`
                    : 'Add new medication'}
                </Text>
                {isEditingMed && (
                  <TouchableOpacity onPress={handleDiscardMedEdit}>
                    <Text style={styles.discardText}>Cancel edit</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Drug Search / Name */}
              <View style={styles.fieldGroup}>
                <View style={styles.searchInputWrap}>
                  <MaterialCommunityIcons
                    name="magnify"
                    size={18}
                    color="#64748B"
                  />
                  <TextInput
                    style={styles.searchTextInput}
                    value={draftMed.drug_name}
                    onChangeText={val => {
                      setDraftMed(prev => ({
                        ...prev,
                        drug_id: '',
                        drug_name: val,
                      }));
                      setShowDrugSuggestions(val.trim().length >= 2);
                    }}
                    onFocus={() => {
                      if (draftMed.drug_name.trim().length >= 2) {
                        setShowDrugSuggestions(true);
                      }
                    }}
                    placeholder="Search master database (e.g. Paracetamol)"
                    placeholderTextColor="#94A3B8"
                  />
                  {draftMed.drug_name.length > 0 && (
                    <TouchableOpacity
                      onPress={() => {
                        setDraftMed(prev => ({
                          ...prev,
                          drug_id: '',
                          drug_name: '',
                        }));
                        setShowDrugSuggestions(false);
                        setDrugResults([]);
                      }}>
                      <MaterialCommunityIcons
                        name="close-circle"
                        size={18}
                        color="#94A3B8"
                      />
                    </TouchableOpacity>
                  )}
                </View>

                {showDrugSuggestions &&
                  draftMed.drug_name.trim().length >= 2 && (
                    <View style={styles.suggestionBox}>
                      {searchingDrugs ? (
                        <View style={styles.suggestionLoading}>
                          <ActivityIndicator size="small" color="#0D6E7A" />
                          <Text style={styles.suggestionEmptyText}>
                            Finding medicines...
                          </Text>
                        </View>
                      ) : drugResults.length === 0 ? (
                        <Text style={styles.suggestionEmptyText}>
                          No medicines found in database — will keep typed name.
                        </Text>
                      ) : (
                        drugResults.map(drug => (
                          <TouchableOpacity
                            key={drug._id}
                            style={styles.suggestionRow}
                            onPress={() => handleSelectDrug(drug)}>
                            <View style={styles.suggestionTextCol}>
                              <Text
                                style={styles.suggestionBrand}
                                numberOfLines={1}>
                                {drug.drug_name}
                                {drug.strength ? `  ${drug.strength}` : ''}
                              </Text>
                              <Text
                                style={styles.suggestionSub}
                                numberOfLines={1}>
                                {[
                                  drug.generic_name,
                                  drug.drug_type,
                                  drug.meal_timing,
                                ]
                                  .filter(Boolean)
                                  .join(' • ')}
                              </Text>
                            </View>
                            <MaterialCommunityIcons
                              name="plus-circle-outline"
                              size={18}
                              color="#0D6E7A"
                            />
                          </TouchableOpacity>
                        ))
                      )}
                    </View>
                  )}
              </View>

              {/* Strength Presets + Custom */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>STRENGTH / POWER</Text>
                <View style={styles.chipWrap}>
                  {STRENGTH_PRESETS.map(preset => {
                    const active = draftMed.strength === preset;
                    return (
                      <TouchableOpacity
                        key={preset}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() =>
                          setDraftMed(prev => ({
                            ...prev,
                            strength: prev.strength === preset ? '' : preset,
                          }))
                        }>
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}>
                          {preset}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={styles.compactInput}
                  value={customStrength}
                  onChangeText={val =>
                    setDraftMed(prev => ({...prev, strength: val}))
                  }
                  placeholder="Other..."
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* Meal Timing / Instructions */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>MEAL TIMING / INSTRUCTIONS</Text>
                <View style={styles.chipWrap}>
                  {MEAL_TIMINGS.map(timing => {
                    const active =
                      Boolean(draftMed.drug_name) &&
                      draftMed.instructions === timing;
                    return (
                      <TouchableOpacity
                        key={timing}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() =>
                          setDraftMed(prev => ({
                            ...prev,
                            instructions: timing,
                          }))
                        }>
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}>
                          {timing}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={styles.compactInput}
                  value={draftMed.drug_name ? draftMed.instructions || '' : ''}
                  onChangeText={val =>
                    setDraftMed(prev => ({...prev, instructions: val}))
                  }
                  placeholder="Awaiting selection..."
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* Phased Dosing Schedules */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>DOSING SCHEDULES (PHASES)</Text>
                {draftMed.schedules.map((sch, schIdx) => {
                  const parts = (
                    sch.frequency || DEFAULT_FREQUENCY_PATTERN
                  ).split('-');
                  const isLastPhase = schIdx === draftMed.schedules.length - 1;
                  return (
                    <View key={schIdx} style={styles.phaseBox}>
                      <View style={styles.phaseHeader}>
                        <Text style={styles.phaseTitle}>
                          Phase {schIdx + 1}
                        </Text>
                        {schIdx > 0 && (
                          <TouchableOpacity
                            onPress={() => handleRemovePhase(schIdx)}>
                            <Text style={styles.removePhaseText}>Remove</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      <View style={styles.doseSlotsRow}>
                        {DOSE_SLOT_META.map((slot, timeIdx) => {
                          const currentVal = parts[timeIdx] || '0';
                          const isOpen =
                            activeDosePicker?.schIdx === schIdx &&
                            activeDosePicker?.timeIdx === timeIdx;
                          const isSet = currentVal !== '0';

                          return (
                            <TouchableOpacity
                              key={slot.code}
                              style={[
                                styles.doseSlotBtn,
                                isSet && styles.doseSlotSet,
                                isOpen && styles.doseSlotOpen,
                              ]}
                              onPress={() =>
                                setActiveDosePicker(
                                  isOpen ? null : {schIdx, timeIdx},
                                )
                              }>
                              <Text style={styles.doseSlotLabel}>
                                {slot.code}
                              </Text>
                              <Text
                                style={[
                                  styles.doseSlotValue,
                                  isSet && styles.doseSlotValueSet,
                                ]}>
                                {isSet ? currentVal : slot.code}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      {activeDosePicker?.schIdx === schIdx && (
                        <View style={styles.dosePickerTray}>
                          <Text style={styles.dosePickerTitle}>
                            {
                              DOSE_SLOT_META[activeDosePicker.timeIdx]
                                .label
                            }{' '}
                            dose:
                          </Text>
                          <View style={styles.chipWrap}>
                            {DOSE_VALUE_OPTIONS.map(val => {
                              const currentVal =
                                parts[activeDosePicker.timeIdx] || '0';
                              const active = currentVal === val;
                              return (
                                <TouchableOpacity
                                  key={val}
                                  style={[
                                    styles.doseOptionBtn,
                                    active && styles.doseOptionActive,
                                  ]}
                                  onPress={() =>
                                    handleFrequencySlotSelect(
                                      schIdx,
                                      activeDosePicker.timeIdx,
                                      val,
                                    )
                                  }>
                                  <Text
                                    style={[
                                      styles.doseOptionText,
                                      active && styles.doseOptionTextActive,
                                    ]}>
                                    {val}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        </View>
                      )}

                      <View style={styles.rowTwo}>
                        <View style={styles.halfCol}>
                          <Text style={styles.miniLabel}>Duration (Days)</Text>
                          <TextInput
                            style={styles.compactInput}
                            value={sch.duration}
                            onChangeText={val =>
                              handleDurationChange(schIdx, val)
                            }
                            placeholder="Days"
                            placeholderTextColor="#94A3B8"
                            keyboardType="numeric"
                          />
                        </View>
                        <View style={styles.halfCol}>
                          <Text style={styles.miniLabel}>Start Date</Text>
                          <TouchableOpacity
                            style={styles.compactDateBox}
                            onPress={() =>
                              setCalendarTarget({
                                type: 'schedule',
                                index: schIdx,
                              })
                            }>
                            <Text
                              style={styles.compactDateText}
                              numberOfLines={1}>
                              {formatDateDDMMYYYY(sch.start_date)}
                            </Text>
                            <MaterialCommunityIcons
                              name="calendar-blank-outline"
                              size={15}
                              color="#475569"
                            />
                          </TouchableOpacity>
                        </View>
                      </View>

                      <View style={styles.rowTwo}>
                        <View style={styles.halfCol}>
                          <Text style={styles.miniLabel}>End Date</Text>
                          <View style={styles.qtyReadonlyBox}>
                            <Text style={styles.readonlyValueText}>
                              {sch.end_date
                                ? formatDateDDMMYYYY(sch.end_date)
                                : '-'}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.halfCol}>
                          <Text style={styles.miniLabel}>Total Qty</Text>
                          <View style={styles.qtyReadonlyBox}>
                            <Text style={styles.qtyReadonlyText}>
                              {sch.quantity || '0'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {isLastPhase && (
                        <TouchableOpacity
                          style={styles.addPhaseBtn}
                          onPress={handleAddPhase}>
                          <MaterialCommunityIcons
                            name="plus"
                            size={15}
                            color="#0D6E7A"
                          />
                          <Text style={styles.addPhaseText}>
                            Add Next Phase
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>

              {/* Notes (above Add to prescription inside builder card, matching Web) */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>MEDICATION NOTES</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Specific instructions for pharmacist or patient..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  textAlignVertical="top"
                />
              </View>

              <View style={styles.builderFooterRow}>
                {isEditingMed && (
                  <TouchableOpacity
                    style={styles.discardEditBtn}
                    onPress={handleDiscardMedEdit}>
                    <MaterialCommunityIcons
                      name="close"
                      size={15}
                      color="#DC2626"
                    />
                    <Text style={styles.discardEditBtnText}>
                      Discard changes
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[
                    styles.addMedBtn,
                    isDraftReady && styles.addMedBtnReady,
                  ]}
                  onPress={handleCommitMedication}>
                  <MaterialCommunityIcons
                    name={isEditingMed ? 'check' : 'plus'}
                    size={16}
                    color={isDraftReady ? '#FFFFFF' : '#0D6E7A'}
                  />
                  <Text
                    style={[
                      styles.addMedBtnText,
                      isDraftReady && styles.addMedBtnTextReady,
                    ]}>
                    {isEditingMed ? 'Update medication' : 'Add to prescription'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>

          <View style={[styles.footer, {paddingBottom: bottomInset + 14}]}>
            <TouchableOpacity
              style={styles.cancelBtn}
              disabled={saving}
              onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && styles.btnDisabled]}
              disabled={saving}
              onPress={handleSaveTemplate}>
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveText}>Save Template</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      <CalendarPickerModal
        visible={visible && calendarTarget !== null}
        theme="light"
        title={
          calendarTarget?.type === 'prescription'
            ? 'Prescription Date'
            : 'Phase Start Date'
        }
        initialDate={
          calendarTarget?.type === 'prescription'
            ? prescriptionDate
            : calendarTarget?.type === 'schedule'
            ? draftMed.schedules[calendarTarget.index]?.start_date
            : undefined
        }
        onSelectDate={dateStr => {
          if (calendarTarget?.type === 'prescription') {
            setPrescriptionDate(dateStr);
          } else if (calendarTarget?.type === 'schedule') {
            handleStartDateChange(calendarTarget.index, dateStr);
          }
          setCalendarTarget(null);
        }}
        onClose={() => setCalendarTarget(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '92%',
    flexShrink: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  scroll: {
    flexShrink: 1,
  },
  body: {
    padding: 18,
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.4,
  },
  miniLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  required: {
    color: '#EF4444',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  compactInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  textArea: {
    minHeight: 72,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
  },
  dateBoxText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  compactDateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: '#FFFFFF',
  },
  compactDateText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  halfCol: {
    flex: 1,
    gap: 5,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  addedList: {
    gap: 8,
  },
  addedCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 6,
  },
  addedCardActive: {
    borderColor: '#0D6E7A',
    backgroundColor: '#F0FDFA',
  },
  addedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  medStatusBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medStatusBadgeEdit: {
    backgroundColor: '#CCFBF1',
  },
  addedTitleCol: {
    flex: 1,
    gap: 1,
  },
  addedName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  addedGenericName: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#64748B',
  },
  phasesDisplayCol: {
    gap: 4,
  },
  phaseDisplayPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  phaseDisplayText: {
    fontSize: 11.5,
    lineHeight: 16,
    color: '#334155',
  },
  phaseDisplayBold: {
    fontWeight: '700',
    color: '#0F172A',
  },
  addedInstructions: {
    fontSize: 11.5,
    color: '#64748B',
  },
  addedActions: {
    flexDirection: 'row',
    gap: 6,
  },
  smallIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallIconBtnActive: {
    borderColor: '#0D6E7A',
    backgroundColor: '#F0FDFA',
  },
  smallDanger: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  builderCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 12,
  },
  builderCardEditing: {
    borderColor: '#0D6E7A',
    backgroundColor: '#F0FDFA',
  },
  builderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  builderTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  discardText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    backgroundColor: '#FFFFFF',
  },
  searchTextInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  suggestionBox: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  suggestionLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
  },
  suggestionEmptyText: {
    padding: 10,
    fontSize: 12,
    color: '#64748B',
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  suggestionTextCol: {
    flex: 1,
  },
  suggestionBrand: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  suggestionSub: {
    fontSize: 11.5,
    color: '#64748B',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  chipActive: {
    borderColor: '#0D6E7A',
    backgroundColor: '#F0FDFA',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextActive: {
    color: '#0D6E7A',
    fontWeight: '700',
  },
  phaseBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 10,
    marginTop: 4,
  },
  phaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  phaseTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  removePhaseText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  doseSlotsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  doseSlotBtn: {
    flex: 1,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    alignItems: 'center',
    gap: 2,
  },
  doseSlotSet: {
    borderStyle: 'solid',
    borderColor: '#0D6E7A',
    backgroundColor: '#F0FDFA',
  },
  doseSlotOpen: {
    borderStyle: 'solid',
    borderColor: '#0D6E7A',
    backgroundColor: '#CCFBF1',
  },
  doseSlotLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
  },
  doseSlotValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#94A3B8',
  },
  doseSlotValueSet: {
    color: '#0D6E7A',
  },
  dosePickerTray: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 8,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dosePickerTitle: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  doseOptionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  doseOptionActive: {
    borderColor: '#0D6E7A',
    backgroundColor: '#0D6E7A',
  },
  doseOptionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  doseOptionTextActive: {
    color: '#FFFFFF',
  },
  qtyReadonlyBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 9,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
  },
  qtyReadonlyText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  readonlyValueText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  addPhaseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingVertical: 4,
  },
  addPhaseText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  builderFooterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  discardEditBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  discardEditBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },
  addMedBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#0D6E7A',
    backgroundColor: '#F0FDFA',
  },
  addMedBtnReady: {
    backgroundColor: '#0D6E7A',
  },
  addMedBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  addMedBtnTextReady: {
    color: '#FFFFFF',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  saveBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#0D6E7A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.55,
  },
});

