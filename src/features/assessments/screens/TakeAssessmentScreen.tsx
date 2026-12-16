/**
 * TakeAssessmentScreen
 *
 * Conduct Clinical Assessment screen matching Web's TakeAssessment.tsx:
 * - Filters assessment templates by logged-in doctor's department &
 *   `privileges.can_access_all_assessments`
 * - Groups templates by department, sorted by `sequence`
 * - Shows "No assessment templates are currently assigned to your department." when none match
 * - Multi-step section execution supporting all Form Builder question types
 *   (text, dropdown, radio, checkbox, nested_mcq, inline_blanks, table)
 * - Final Clinical Notes step with Assessment Date (backdated allowed) & Additional Clinical Notes
 * - Submits formatted responses array to POST /create/assessment
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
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
import {useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {
  getFormTemplateById,
  getFormTemplates,
  getLoggedInDoctor,
  submitAssessment,
  type AssessmentTemplate,
  type FormQuestion,
  type FormQuestionOption,
} from '@/features/assessments/api/assessmentRepository';
import {
  getDepartments,
  type Department,
} from '@/features/patients/api/patientRepository';
import type {RootStackParamList} from '@/app/navigation/types';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Seed responses map from each question's optional defaultValue (matches Web). */
function buildDefaultResponses(
  template: AssessmentTemplate | null,
): Record<string, any> {
  const defaults: Record<string, any> = {};
  (template?.questions || []).forEach(q => {
    if (q.type === 'text' || q.type === 'dropdown' || q.type === 'radio') {
      if (q.defaultValue) defaults[q.id] = q.defaultValue;
    } else if (q.type === 'checkbox') {
      if (Array.isArray(q.defaultValue) && q.defaultValue.length > 0) {
        defaults[q.id] = [...q.defaultValue];
      }
    } else if (q.type === 'nested_mcq') {
      if (q.defaultValue?.selectedParent) {
        defaults[q.id] = {
          selectedParent: q.defaultValue.selectedParent,
          subSelections: [...(q.defaultValue.subSelections || [])],
        };
      }
    } else if (q.type === 'inline_blanks') {
      const blankDefaults: Record<string, string> = {};
      (q.blankLines || []).forEach(line => {
        (line.defaultValues || []).forEach((val, idx) => {
          if (val) blankDefaults[`${line.id}_${idx}`] = val;
        });
      });
      if (Object.keys(blankDefaults).length > 0) {
        defaults[q.id] = blankDefaults;
      }
    } else if (q.type === 'table') {
      const rowDefaults: Record<string, any> = {};
      (q.rows || []).forEach(row => {
        const cellDefaults: Record<string, any> = {};
        Object.entries(row.defaultValues || {}).forEach(([colId, val]) => {
          if (val !== '' && val !== undefined && val !== null) {
            cellDefaults[colId] = val;
          }
        });
        if (Object.keys(cellDefaults).length > 0) {
          rowDefaults[row.id] = cellDefaults;
        }
      });
      if (Object.keys(rowDefaults).length > 0) {
        defaults[q.id] = rowDefaults;
      }
    }
  });
  return defaults;
}

/** Compute numeric total score for table questions with rubric/numeric cells (matches Web). */
function calculateTableTotalScore(
  q: FormQuestion,
  qResponses: Record<string, any> | undefined,
): number {
  if (!qResponses || !q.rows) return 0;
  let total = 0;

  q.rows.forEach(row => {
    const rowResp = qResponses[row.id];
    if (!rowResp) return;

    if (row.cellType === 'rubric') {
      const lastColId = q.columns?.[q.columns.length - 1]?.id;
      const cellVal = lastColId ? rowResp[lastColId] : undefined;
      if (cellVal !== undefined && cellVal !== '') {
        const num = Number(cellVal);
        if (!Number.isNaN(num)) total += num;
      }
    } else {
      Object.values(rowResp).forEach((cellVal: any) => {
        if (
          cellVal !== undefined &&
          cellVal !== '' &&
          typeof cellVal !== 'boolean'
        ) {
          const num = Number(cellVal);
          if (!Number.isNaN(num)) total += num;
        }
      });
    }
  });

  return total;
}

interface DropdownModalState {
  title: string;
  options: FormQuestionOption[];
  selectedValue: string;
  onSelect: (val: string) => void;
}

interface IndexedQuestion extends FormQuestion {
  globalIndex: number;
}

interface FormStep {
  title: string;
  description?: string;
  questions: IndexedQuestion[];
  isNotesStep?: boolean;
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function TakeAssessmentScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'TakeAssessment'>>();
  const {patientId, templateId: initialTemplateId} = route.params;

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [allTemplates, setAllTemplates] = useState<AssessmentTemplate[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctorDeptId, setDoctorDeptId] = useState<string | null>(null);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplateId || '',
  );
  const [activeTemplate, setActiveTemplate] =
    useState<AssessmentTemplate | null>(null);

  const [responses, setResponses] = useState<Record<string, any>>({});
  const [generalNotes, setGeneralNotes] = useState('');
  const [dateTaken, setDateTaken] = useState<string>(
    new Date().toISOString().split('T')[0],
  );
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  const [dropdownState, setDropdownState] =
    useState<DropdownModalState | null>(null);

  const todayIso = new Date().toISOString().split('T')[0];

  // Fetch doctor profile, departments, and templates in parallel (matches Web)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [doctor, depts, tpls] = await Promise.all([
          getLoggedInDoctor(),
          getDepartments(),
          getFormTemplates(),
        ]);
        if (!active) return;
        setDoctorDeptId(doctor?.department_id || null);
        setDepartments(depts);
        setAllTemplates(tpls);
      } catch (err) {
        console.error('Failed to load initial assessment data:', err);
      } finally {
        if (active) setInitialLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Filter & group templates by department permissions (exact Web memo)
  const groupedTemplates = useMemo(() => {
    if (!doctorDeptId || departments.length === 0) return {};

    const doctorDept = departments.find(d => d._id === doctorDeptId);
    const canAccessAll =
      doctorDept?.privileges?.can_access_all_assessments === true;
    const visibleTemplates = canAccessAll
      ? allTemplates
      : allTemplates.filter(t => t.department_id === doctorDeptId);

    const grouped = visibleTemplates.reduce(
      (acc, template) => {
        const dept = departments.find(d => d._id === template.department_id);
        const deptName = dept ? dept.department_name : 'General / Unassigned';
        if (!acc[deptName]) acc[deptName] = [];
        acc[deptName].push(template);
        return acc;
      },
      {} as Record<string, AssessmentTemplate[]>,
    );

    Object.keys(grouped).forEach(key => {
      grouped[key].sort((a, b) => {
        if (typeof a.sequence === 'number' && typeof b.sequence === 'number') {
          return a.sequence - b.sequence;
        }
        if (typeof a.sequence === 'number') return -1;
        if (typeof b.sequence === 'number') return 1;
        const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tB - tA;
      });
    });

    return grouped;
  }, [allTemplates, departments, doctorDeptId]);

  const sortedDepartments = useMemo(() => {
    return Object.keys(groupedTemplates).sort((a, b) => {
      if (a === 'General / Unassigned') return 1;
      if (b === 'General / Unassigned') return -1;
      return a.localeCompare(b);
    });
  }, [groupedTemplates]);

  // Load selected template details
  useEffect(() => {
    if (!selectedTemplateId) {
      setActiveTemplate(null);
      setResponses({});
      setCurrentStep(0);
      return;
    }

    let active = true;
    setTemplateLoading(true);
    getFormTemplateById(selectedTemplateId)
      .then(tpl => {
        if (!active) return;
        setActiveTemplate(tpl);
        setResponses(buildDefaultResponses(tpl));
        setCurrentStep(0);
      })
      .catch(err => {
        console.error('Failed to load template details:', err);
        if (active) Alert.alert('Error', 'Failed to load assessment form.');
      })
      .finally(() => {
        if (active) setTemplateLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedTemplateId]);

  // Split questions by section_header into steps + final Clinical Notes step (matches Web)
  const formSteps: FormStep[] = useMemo(() => {
    if (!activeTemplate?.questions) return [];
    const steps: FormStep[] = [];
    let currentGroup: FormStep = {
      title: 'General Info',
      description: '',
      questions: [],
    };
    let globalIndex = 0;

    activeTemplate.questions.forEach(q => {
      if (q.type === 'section_header') {
        if (currentGroup.questions.length > 0) {
          steps.push({...currentGroup});
        }
        currentGroup = {
          title: q.title || 'Section',
          description: q.description,
          questions: [],
        };
      } else {
        globalIndex++;
        currentGroup.questions.push({...q, globalIndex});
      }
    });

    if (currentGroup.questions.length > 0) {
      steps.push(currentGroup);
    }

    steps.push({
      title: 'Clinical Notes',
      description: 'Final observations and assessment submission.',
      questions: [],
      isNotesStep: true,
    });

    return steps;
  }, [activeTemplate]);

  // ── Response handlers ──

  const handleResponseChange = useCallback((questionId: string, value: any) => {
    setResponses(prev => ({...prev, [questionId]: value}));
  }, []);

  const handleCheckboxToggle = useCallback(
    (questionId: string, optionValue: string) => {
      setResponses(prev => {
        const currentArr: string[] = Array.isArray(prev[questionId])
          ? prev[questionId]
          : [];
        const exists = currentArr.includes(optionValue);
        return {
          ...prev,
          [questionId]: exists
            ? currentArr.filter(v => v !== optionValue)
            : [...currentArr, optionValue],
        };
      });
    },
    [],
  );

  const handleTableCellChange = useCallback(
    (questionId: string, rowId: string, colId: string, value: any) => {
      setResponses(prev => {
        const qState = prev[questionId] || {};
        const rowState = qState[rowId] || {};
        return {
          ...prev,
          [questionId]: {...qState, [rowId]: {...rowState, [colId]: value}},
        };
      });
    },
    [],
  );

  const handleRowLabelChange = useCallback(
    (questionId: string, rowId: string, value: string) => {
      setResponses(prev => {
        const qState = prev[questionId] || {};
        const rowState = qState[rowId] || {};
        return {
          ...prev,
          [questionId]: {...qState, [rowId]: {...rowState, __rowLabel: value}},
        };
      });
    },
    [],
  );

  const handleInlineBlankChange = useCallback(
    (questionId: string, lineId: string, blankIdx: number, value: string) => {
      setResponses(prev => {
        const qState = prev[questionId] || {};
        return {
          ...prev,
          [questionId]: {...qState, [`${lineId}_${blankIdx}`]: value},
        };
      });
    },
    [],
  );

  const goStep = (delta: number) => {
    setCurrentStep(prev => {
      const next = Math.max(0, Math.min(formSteps.length - 1, prev + delta));
      scrollRef.current?.scrollTo({y: 0, animated: true});
      return next;
    });
  };

  /** Format responses matching Web's TakeAssessment handleSubmit and submit to POST /create/assessment. */
  const handleSubmit = async () => {
    if (!activeTemplate) return;
    setIsSubmitting(true);

    const formattedResponses = (activeTemplate.questions || []).map(q => {
      let finalAnswer = responses[q.id] ?? null;
      if (
        q.type === 'table' &&
        finalAnswer &&
        typeof finalAnswer === 'object' &&
        q.showTotalScore
      ) {
        finalAnswer = {
          ...finalAnswer,
          savedTotalScore: calculateTableTotalScore(q, responses[q.id]),
        };
      }
      return {
        question_id: q.id,
        question_title: q.title || '',
        question_type: q.type,
        answer: finalAnswer,
      };
    });

    try {
      const res = await submitAssessment({
        patient_id: patientId,
        template_id: activeTemplate._id,
        assessment_name: activeTemplate.assessmentName,
        responses: formattedResponses,
        general_notes: generalNotes,
        status: 'Completed',
        date_taken: new Date(dateTaken).toISOString(),
      });

      if (res.success) {
        Alert.alert('Success', 'Assessment saved successfully!', [
          {text: 'OK', onPress: () => navigation.goBack()},
        ]);
      } else {
        Alert.alert('Error', res.message || 'Failed to save assessment.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Question Renderer ──

  const renderQuestionInput = (q: IndexedQuestion) => {
    switch (q.type) {
      case 'text':
        return (
          <TextInput
            style={styles.textInput}
            value={responses[q.id] || ''}
            onChangeText={val => handleResponseChange(q.id, val)}
            placeholder="Enter patient response..."
            placeholderTextColor="#94A3B8"
            multiline
          />
        );

      case 'dropdown':
        return (
          <TouchableOpacity
            style={styles.dropdownTrigger}
            onPress={() =>
              setDropdownState({
                title: q.title || 'Select an option',
                options: q.options || [],
                selectedValue: responses[q.id] || '',
                onSelect: val => handleResponseChange(q.id, val),
              })
            }
            activeOpacity={0.75}>
            <Text
              style={[
                styles.dropdownTriggerText,
                !responses[q.id] && styles.placeholderText,
              ]}>
              {responses[q.id] || '-- Select an option --'}
            </Text>
            <MaterialCommunityIcons name="chevron-down" size={18} color="#64748B" />
          </TouchableOpacity>
        );

      case 'radio':
        return (
          <View style={styles.optionsList}>
            {(q.options || []).map((opt, idx) => {
              const selected = responses[q.id] === opt.value;
              return (
                <TouchableOpacity
                  key={opt.id || idx}
                  style={[styles.optionRow, selected && styles.optionRowActive]}
                  onPress={() => handleResponseChange(q.id, opt.value)}
                  activeOpacity={0.75}>
                  <MaterialCommunityIcons
                    name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                    size={18}
                    color={selected ? '#00685F' : '#64748B'}
                  />
                  <Text
                    style={[
                      styles.optionText,
                      selected && styles.optionTextActive,
                    ]}>
                    {opt.value}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        );

      case 'checkbox':
        return (
          <View style={styles.optionsList}>
            {(q.options || []).map((opt, idx) => {
              const arr: string[] = Array.isArray(responses[q.id])
                ? responses[q.id]
                : [];
              const selected = arr.includes(opt.value);
              return (
                <TouchableOpacity
                  key={opt.id || idx}
                  style={[styles.optionRow, selected && styles.optionRowActive]}
                  onPress={() => handleCheckboxToggle(q.id, opt.value)}
                  activeOpacity={0.75}>
                  <MaterialCommunityIcons
                    name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                    size={18}
                    color={selected ? '#00685F' : '#64748B'}
                  />
                  <Text
                    style={[
                      styles.optionText,
                      selected && styles.optionTextActive,
                    ]}>
                    {opt.value}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        );

      case 'nested_mcq':
        return (
          <View style={styles.optionsList}>
            {(q.options || []).map((opt, idx) => {
              const isSelected =
                responses[q.id]?.selectedParent === opt.value;
              return (
                <View key={opt.id || idx}>
                  <TouchableOpacity
                    style={[
                      styles.optionRow,
                      isSelected && styles.optionRowActive,
                    ]}
                    onPress={() =>
                      handleResponseChange(q.id, {
                        selectedParent: opt.value,
                        subSelections: [],
                      })
                    }
                    activeOpacity={0.75}>
                    <MaterialCommunityIcons
                      name={isSelected ? 'radiobox-marked' : 'radiobox-blank'}
                      size={18}
                      color={isSelected ? '#00685F' : '#64748B'}
                    />
                    <Text
                      style={[
                        styles.optionText,
                        styles.optionTextBold,
                        isSelected && styles.optionTextActive,
                      ]}>
                      {opt.value}
                    </Text>
                  </TouchableOpacity>

                  {isSelected && opt.subOptions && opt.subOptions.length > 0 && (
                    <View style={styles.nestedSubList}>
                      {opt.subOptions.map((sub, sIdx) => {
                        const subs: string[] =
                          responses[q.id]?.subSelections || [];
                        const subChecked = subs.includes(sub.value);
                        return (
                          <TouchableOpacity
                            key={sub.id || sIdx}
                            style={[
                              styles.optionRow,
                              subChecked && styles.optionRowActive,
                            ]}
                            onPress={() => {
                              const nextSubs = subChecked
                                ? subs.filter(v => v !== sub.value)
                                : [...subs, sub.value];
                              handleResponseChange(q.id, {
                                ...responses[q.id],
                                subSelections: nextSubs,
                              });
                            }}
                            activeOpacity={0.75}>
                            <MaterialCommunityIcons
                              name={
                                subChecked
                                  ? 'checkbox-marked'
                                  : 'checkbox-blank-outline'
                              }
                              size={17}
                              color={subChecked ? '#00685F' : '#64748B'}
                            />
                            <Text
                              style={[
                                styles.optionText,
                                subChecked && styles.optionTextActive,
                              ]}>
                              {sub.value}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        );

      case 'inline_blanks':
        return (
          <View style={styles.blanksGroup}>
            {(q.blankLines || []).map(line => {
              const parts = (line.text || '').split('[blank]');
              return (
                <View key={line.id} style={styles.blankLineCard}>
                  {parts.map((part, idx) => {
                    const isLast = idx === parts.length - 1;
                    const blankKey = `${line.id}_${idx}`;
                    const val = responses[q.id]?.[blankKey] || '';
                    return (
                      <View key={idx} style={styles.blankSegment}>
                        {part.trim() ? (
                          <Text style={styles.blankPrompt}>{part}</Text>
                        ) : null}
                        {!isLast &&
                          (q.blankType === 'dropdown' ? (
                            <TouchableOpacity
                              style={styles.dropdownTrigger}
                              onPress={() =>
                                setDropdownState({
                                  title: q.title || 'Select option',
                                  options: q.options || [],
                                  selectedValue: val,
                                  onSelect: selected =>
                                    handleInlineBlankChange(
                                      q.id,
                                      line.id,
                                      idx,
                                      selected,
                                    ),
                                })
                              }>
                              <Text
                                style={[
                                  styles.dropdownTriggerText,
                                  !val && styles.placeholderText,
                                ]}>
                                {val || '-- Select --'}
                              </Text>
                              <MaterialCommunityIcons
                                name="chevron-down"
                                size={16}
                                color="#64748B"
                              />
                            </TouchableOpacity>
                          ) : (
                            <TextInput
                              style={styles.inlineTextInput}
                              value={val}
                              onChangeText={txt =>
                                handleInlineBlankChange(q.id, line.id, idx, txt)
                              }
                              placeholder="Enter value..."
                              placeholderTextColor="#94A3B8"
                            />
                          ))}
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </View>
        );

      case 'table': {
        const cols = q.columns || [];
        const dataCols = q.hasRowLabels !== false ? cols.slice(1) : cols;
        return (
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View style={styles.tableBox}>
              {/* Table Header */}
              <View style={styles.tableHeadRow}>
                {q.hasRowLabels !== false && (
                  <Text style={[styles.tableCellHead, styles.tableLabelCol]}>
                    {cols[0]?.value || 'Details'}
                  </Text>
                )}
                {dataCols.map((col, colIdx) => (
                  <Text key={col.id || colIdx} style={styles.tableCellHead}>
                    {col.value || `Column ${colIdx + 1}`}
                  </Text>
                ))}
              </View>

              {/* Table Rows */}
              {(q.rows || []).map(row => (
                <View key={row.id} style={styles.tableBodyRow}>
                  {q.hasRowLabels !== false && (
                    <View
                      style={[
                        styles.tableCellBody,
                        styles.tableLabelCol,
                        row.isSubRow && styles.tableSubIndent,
                      ]}>
                      <View style={styles.rowLabelInner}>
                        {row.srNo ? (
                          <Text style={styles.srNoText}>{row.srNo}</Text>
                        ) : null}
                        {row.labelEditable ? (
                          <TextInput
                            style={styles.cellInput}
                            value={
                              responses[q.id]?.[row.id]?.__rowLabel ??
                              row.label ??
                              ''
                            }
                            onChangeText={txt =>
                              handleRowLabelChange(q.id, row.id, txt)
                            }
                            placeholder={row.label || 'Enter label...'}
                            placeholderTextColor="#94A3B8"
                          />
                        ) : (
                          <Text style={styles.rowLabelText}>{row.label}</Text>
                        )}
                      </View>
                    </View>
                  )}

                  {dataCols.map((col, colIdx) => {
                    const isLastColumn = colIdx === dataCols.length - 1;
                    const cellValue = responses[q.id]?.[row.id]?.[col.id] ?? '';
                    const isCheckboxCell =
                      (row.cellType === 'per_column' &&
                        col.colType === 'checkbox') ||
                      row.cellType === 'checkbox';
                    const isReferenceRange =
                      col.colType === 'reference_range';

                    return (
                      <View key={col.id} style={styles.tableCellBody}>
                        {isReferenceRange ? (
                          <Text style={styles.refRangeText}>
                            {row.referenceValues?.[col.id] || '—'}
                          </Text>
                        ) : row.cellType === 'rubric' ? (
                          isLastColumn ? (
                            <TextInput
                              style={[styles.cellInput, styles.scoreCellInput]}
                              value={String(cellValue)}
                              keyboardType="numeric"
                              onChangeText={val =>
                                handleTableCellChange(q.id, row.id, col.id, val)
                              }
                            />
                          ) : (
                            <Text style={styles.rubricText}>
                              {row.cellDescriptions?.[colIdx] || ''}
                            </Text>
                          )
                        ) : isCheckboxCell ? (
                          <TouchableOpacity
                            onPress={() =>
                              handleTableCellChange(
                                q.id,
                                row.id,
                                col.id,
                                !cellValue,
                              )
                            }
                            hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                            <MaterialCommunityIcons
                              name={
                                cellValue
                                  ? 'checkbox-marked'
                                  : 'checkbox-blank-outline'
                              }
                              size={22}
                              color={cellValue ? '#00685F' : '#64748B'}
                            />
                          </TouchableOpacity>
                        ) : (
                          <View style={styles.cellInputRow}>
                            <TextInput
                              style={[styles.cellInput, styles.flex1]}
                              value={String(cellValue)}
                              onChangeText={val =>
                                handleTableCellChange(q.id, row.id, col.id, val)
                              }
                            />
                            {row.unit ? (
                              <Text style={styles.cellUnitText}>{row.unit}</Text>
                            ) : null}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}

              {/* Auto-Calculated Total Score */}
              {q.showTotalScore && (
                <View style={styles.totalScoreRow}>
                  <Text style={styles.totalScoreLabel}>
                    Auto-Calculated Total Score:
                  </Text>
                  <View style={styles.totalScoreBox}>
                    <Text style={styles.totalScoreVal}>
                      {calculateTableTotalScore(q, responses[q.id])}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          </ScrollView>
        );
      }

      default:
        return (
          <TextInput
            style={styles.textInput}
            value={String(responses[q.id] || '')}
            onChangeText={val => handleResponseChange(q.id, val)}
            placeholder="Enter response..."
            placeholderTextColor="#94A3B8"
          />
        );
    }
  };

  // ── Main Render ──

  const activeStepData = formSteps[currentStep];

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <BackTopTab screenName="Assessments" />

      {initialLoading && allTemplates.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#00685F" />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            ref={scrollRef}
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Text style={styles.pageTitle}>Conduct Clinical Assessment</Text>
            <View style={styles.mainCard}>
              {/* ── 1. Template Selection (when no activeTemplate yet) ── */}
              {!activeTemplate && !templateLoading && (
                <View>
                  <Text style={styles.selectTitle}>Select an Assessment</Text>
                  <Text style={styles.selectSubtitle}>
                    Choose a clinical instrument to begin the evaluation.
                  </Text>

                  {sortedDepartments.length > 0 ? (
                    <View style={styles.templateList}>
                      {sortedDepartments.map(deptName => (
                        <View key={deptName} style={styles.deptSection}>
                          <View style={styles.deptHeaderRow}>
                            <MaterialCommunityIcons
                              name="folder-open"
                              size={15}
                              color="#00685F"
                            />
                            <Text style={styles.deptHeaderText}>
                              {deptName} Forms
                            </Text>
                          </View>

                          {groupedTemplates[deptName].map(t => (
                            <TouchableOpacity
                              key={t._id}
                              style={styles.templateItemBtn}
                              activeOpacity={0.75}
                              onPress={() => setSelectedTemplateId(t._id)}>
                              <View style={styles.templateItemLeft}>
                                <View
                                  style={
                                    t.sequence != null
                                      ? styles.seqBadge
                                      : styles.seqBadgeDash
                                  }>
                                  <Text
                                    style={
                                      t.sequence != null
                                        ? styles.seqBadgeText
                                        : styles.seqBadgeDashText
                                    }>
                                    {t.sequence != null ? `#${t.sequence}` : '-'}
                                  </Text>
                                </View>
                                <View style={styles.tplIconBox}>
                                  <MaterialCommunityIcons
                                    name="clipboard-check-outline"
                                    size={18}
                                    color="#00685F"
                                  />
                                </View>
                                <View style={styles.tplTextCol}>
                                  <Text style={styles.tplName}>
                                    {t.assessmentName}
                                  </Text>
                                  <Text style={styles.tplHint}>
                                    Click to start this evaluation
                                  </Text>
                                </View>
                              </View>
                              <MaterialCommunityIcons
                                name="chevron-right"
                                size={20}
                                color="#94A3B8"
                              />
                            </TouchableOpacity>
                          ))}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.emptyDeptBox}>
                      <MaterialCommunityIcons
                        name="clipboard-text-off-outline"
                        size={28}
                        color="#94A3B8"
                      />
                      <Text style={styles.emptyDeptText}>
                        {!doctorDeptId && initialLoading
                          ? 'Loading your department assignments...'
                          : 'No assessment templates are currently assigned to your department.'}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              {/* ── 2. Loading Selected Template ── */}
              {templateLoading && (
                <View style={styles.inlineSpinnerBox}>
                  <ActivityIndicator size="large" color="#00685F" />
                </View>
              )}

              {/* ── 3. Active Template Form Steps ── */}
              {activeTemplate && !templateLoading && formSteps.length > 0 && (
                <View>
                  {/* Active Template Banner */}
                  <View style={styles.activeTemplateBanner}>
                    <View style={styles.flex}>
                      <Text style={styles.currentBadge}>CURRENT ASSESSMENT</Text>
                      <Text style={styles.activeTplTitle}>
                        {activeTemplate.assessmentName}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.changeBtn}
                      onPress={() => setSelectedTemplateId('')}>
                      <MaterialCommunityIcons
                        name="swap-horizontal"
                        size={14}
                        color="#00685F"
                      />
                      <Text style={styles.changeBtnText}>Change</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Progress Bar */}
                  <View style={styles.progressSection}>
                    <Text style={styles.stepTitle}>{activeStepData.title}</Text>
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${((currentStep + 1) / formSteps.length) * 100}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Step Questions OR Final Clinical Notes */}
                  {!activeStepData.isNotesStep ? (
                    <View style={styles.questionsStack}>
                      {activeStepData.questions.map(q => (
                        <View key={q.id} style={styles.questionBlock}>
                          <Text style={styles.questionTitle}>
                            {q.globalIndex}. {q.title}
                          </Text>
                          {q.description ? (
                            <Text style={styles.questionDesc}>
                              {q.description}
                            </Text>
                          ) : null}
                          {renderQuestionInput(q)}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View style={styles.questionBlock}>
                      {/* Assessment Date */}
                      <View style={styles.dateRowHeader}>
                        <Text style={styles.notesFieldLabel}>
                          Assessment Date
                        </Text>
                        <Text style={styles.backdatedHint}>
                          Backdated entries allowed
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.dropdownTrigger}
                        onPress={() => setDatePickerOpen(true)}>
                        <Text style={styles.dropdownTriggerText}>
                          {dateTaken}
                        </Text>
                        <MaterialCommunityIcons
                          name="calendar"
                          size={18}
                          color="#00685F"
                        />
                      </TouchableOpacity>
                      {dateTaken < todayIso && (
                        <Text style={styles.backdatedBadge}>
                          ⚠ Backdated entry
                        </Text>
                      )}

                      {/* Additional Clinical Notes */}
                      <Text style={[styles.notesFieldLabel, styles.mt14]}>
                        Additional Clinical Notes
                      </Text>
                      <TextInput
                        style={styles.notesTextArea}
                        value={generalNotes}
                        onChangeText={setGeneralNotes}
                        placeholder="Enter any qualitative observations, practitioner notes, or summaries here..."
                        placeholderTextColor="#94A3B8"
                        multiline
                        numberOfLines={4}
                        textAlignVertical="top"
                      />
                    </View>
                  )}

                  {/* Footer Step Navigation */}
                  <View style={styles.stepFooter}>
                    <TouchableOpacity
                      style={[
                        styles.navBtnSecondary,
                        (currentStep === 0 || isSubmitting) &&
                          styles.navBtnDisabled,
                      ]}
                      disabled={currentStep === 0 || isSubmitting}
                      onPress={() => goStep(-1)}>
                      <MaterialCommunityIcons
                        name="chevron-left"
                        size={16}
                        color="#475569"
                      />
                      <Text style={styles.navBtnSecondaryText}>Previous</Text>
                    </TouchableOpacity>

                    <Text style={styles.stepCounter}>
                      Section {currentStep + 1} of {formSteps.length}
                    </Text>

                    {currentStep < formSteps.length - 1 ? (
                      <TouchableOpacity
                        style={styles.navBtnPrimary}
                        onPress={() => goStep(1)}>
                        <Text style={styles.navBtnPrimaryText}>Next Step</Text>
                        <MaterialCommunityIcons
                          name="chevron-right"
                          size={16}
                          color="#FFFFFF"
                        />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[
                          styles.navBtnPrimary,
                          isSubmitting && styles.navBtnDisabled,
                        ]}
                        disabled={isSubmitting}
                        onPress={handleSubmit}>
                        {isSubmitting ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <MaterialCommunityIcons
                            name="content-save-outline"
                            size={15}
                            color="#FFFFFF"
                          />
                        )}
                        <Text style={styles.navBtnPrimaryText}>
                          {isSubmitting ? 'Saving...' : 'Submit'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Dropdown Picker Modal */}
      <Modal
        visible={Boolean(dropdownState)}
        transparent
        animationType="fade"
        onRequestClose={() => setDropdownState(null)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setDropdownState(null)}>
          <View style={styles.dropdownModalCard}>
            <Text style={styles.dropdownModalTitle}>
              {dropdownState?.title}
            </Text>
            <ScrollView style={styles.dropdownModalScroll}>
              {(dropdownState?.options || []).map((opt, idx) => {
                const selected = dropdownState?.selectedValue === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.id || idx}
                    style={[
                      styles.dropdownOptionItem,
                      selected && styles.dropdownOptionItemActive,
                    ]}
                    onPress={() => {
                      dropdownState?.onSelect(opt.value);
                      setDropdownState(null);
                    }}>
                    <Text
                      style={[
                        styles.dropdownOptionText,
                        selected && styles.dropdownOptionTextActive,
                      ]}>
                      {opt.value}
                    </Text>
                    {selected && (
                      <MaterialCommunityIcons
                        name="check"
                        size={18}
                        color="#00685F"
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>

      {/* Assessment Date Picker */}
      <CalendarPickerModal
        visible={datePickerOpen}
        initialDate={dateTaken}
        maxDate={todayIso}
        title="Assessment Date"
        theme="light"
        onSelectDate={d => {
          setDateTaken(d);
          setDatePickerOpen(false);
        }}
        onClose={() => setDatePickerOpen(false)}
      />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F4F7F9'},
  flex: {flex: 1},
  flex1: {flex: 1},
  scrollContent: {padding: 16, paddingBottom: 40},
  pageTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 14,
  },
  centerBox: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  inlineSpinnerBox: {paddingVertical: 40, alignItems: 'center'},
  mainCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },

  // ── Template Selection ──
  selectTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  selectSubtitle: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 19,
    marginBottom: 16,
  },
  emptyDeptBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 26,
    paddingHorizontal: 18,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    gap: 10,
  },
  emptyDeptText: {
    fontSize: 13,
    color: '#64748B',
    fontStyle: 'italic',
    textAlign: 'center',
    lineHeight: 20,
  },
  templateList: {gap: 14},
  deptSection: {gap: 8},
  deptHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  deptHeaderText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#00685F',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  templateItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  templateItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  seqBadge: {
    backgroundColor: '#00685F',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  seqBadgeText: {fontSize: 11, fontWeight: '700', color: '#FFFFFF'},
  seqBadgeDash: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  seqBadgeDashText: {fontSize: 11, fontWeight: '700', color: '#64748B'},
  tplIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 104, 95, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tplTextCol: {flex: 1},
  tplName: {fontSize: 14, fontWeight: '700', color: '#0F172A'},
  tplHint: {fontSize: 11.5, color: '#64748B', marginTop: 1},

  // ── Active Form Header & Progress ──
  activeTemplateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  currentBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#00685F',
    letterSpacing: 0.5,
  },
  activeTplTitle: {fontSize: 16, fontWeight: '800', color: '#0F172A'},
  changeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  changeBtnText: {fontSize: 12, fontWeight: '600', color: '#00685F'},
  progressSection: {marginTop: 14, marginBottom: 16, gap: 8},
  stepTitle: {fontSize: 15, fontWeight: '700', color: '#0F172A'},
  progressTrack: {
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {height: '100%', backgroundColor: '#00685F'},

  // ── Questions ──
  questionsStack: {gap: 14},
  questionBlock: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  questionTitle: {fontSize: 14, fontWeight: '700', color: '#0F172A'},
  questionDesc: {fontSize: 12, color: '#64748B'},
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    minHeight: 44,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  dropdownTriggerText: {fontSize: 13.5, color: '#0F172A', fontWeight: '500'},
  placeholderText: {color: '#94A3B8', fontWeight: '400'},
  optionsList: {gap: 8},
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  optionRowActive: {
    borderColor: '#00685F',
    backgroundColor: '#F0FDFA',
  },
  optionText: {flex: 1, fontSize: 13.5, color: '#334155'},
  optionTextBold: {fontWeight: '600'},
  optionTextActive: {color: '#00685F', fontWeight: '600'},
  nestedSubList: {marginLeft: 24, marginTop: 6, gap: 6},

  // ── Inline Blanks ──
  blanksGroup: {gap: 10},
  blankLineCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  blankSegment: {gap: 6},
  blankPrompt: {fontSize: 13, color: '#334155', lineHeight: 19},
  inlineTextInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: '#0F172A',
  },

  // ── Table ──
  tableBox: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  tableHeadRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
  },
  tableCellHead: {
    width: 115,
    padding: 8,
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    textAlign: 'center',
  },
  tableBodyRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tableLabelCol: {width: 145, textAlign: 'left'},
  tableSubIndent: {paddingLeft: 18},
  tableCellBody: {
    width: 115,
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowLabelInner: {flexDirection: 'row', alignItems: 'center', gap: 4, width: '100%'},
  srNoText: {fontSize: 11.5, color: '#64748B', fontWeight: '600'},
  rowLabelText: {flex: 1, fontSize: 12.5, fontWeight: '600', color: '#0F172A'},
  refRangeText: {fontSize: 12, color: '#64748B', fontWeight: '500'},
  rubricText: {fontSize: 11.5, color: '#475569', textAlign: 'center'},
  cellInputRow: {flexDirection: 'row', alignItems: 'center', gap: 4, width: '100%'},
  cellInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 12.5,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    minWidth: 70,
  },
  scoreCellInput: {width: 70, textAlign: 'center'},
  cellUnitText: {fontSize: 11, color: '#64748B'},
  totalScoreRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: 10,
    backgroundColor: '#F8FAFC',
    gap: 10,
  },
  totalScoreLabel: {fontSize: 12, fontWeight: '700', color: '#0F172A'},
  totalScoreBox: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 6,
  },
  totalScoreVal: {fontSize: 13, fontWeight: '800', color: '#00685F'},

  // ── Clinical Notes Step ──
  dateRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  notesFieldLabel: {fontSize: 13, fontWeight: '700', color: '#0F172A'},
  backdatedHint: {fontSize: 11, color: '#64748B'},
  backdatedBadge: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#B45309',
    marginTop: 4,
  },
  mt14: {marginTop: 12},
  notesTextArea: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    padding: 12,
    fontSize: 13.5,
    color: '#0F172A',
    minHeight: 110,
  },

  // ── Footer Navigation ──
  stepFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  navBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  navBtnSecondaryText: {fontSize: 12.5, fontWeight: '600', color: '#475569'},
  navBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#00685F',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  navBtnPrimaryText: {fontSize: 12.5, fontWeight: '700', color: '#FFFFFF'},
  navBtnDisabled: {opacity: 0.45},
  stepCounter: {fontSize: 12, fontWeight: '600', color: '#64748B'},

  // ── Dropdown Modal ──
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dropdownModalCard: {
    width: '100%',
    maxHeight: '70%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
  },
  dropdownModalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  dropdownModalScroll: {maxHeight: 320},
  dropdownOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownOptionItemActive: {backgroundColor: '#F0FDFA', borderRadius: 8},
  dropdownOptionText: {fontSize: 14, color: '#334155', flex: 1},
  dropdownOptionTextActive: {color: '#00685F', fontWeight: '700'},
});
