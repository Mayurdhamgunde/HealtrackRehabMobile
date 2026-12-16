/**
 * AssessmentDetailsScreen
 *
 * Displays a completed clinical assessment record fetched from GET /assessment/:assessmentId,
 * matching Web's AssessmentDetails.tsx.
 */
import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import BackTopTab from '@/components/common/BackTopTab';
import {
  getAssessmentById,
  type AssessmentDetail,
  type AssessmentResponseItem,
} from '@/features/assessments/api/assessmentRepository';
import type {RootStackParamList} from '@/app/navigation/types';

/** Format assessment timestamp matching Web ("Nov 25, 2026, 03:59 PM"). */
function formatDateTime(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Render recorded answer value according to response question type. */
function RecordedAnswerView({item}: {item: AssessmentResponseItem}) {
  const {
    type,
    answer,
    answer_raw,
    columns,
    blanks,
    has_row_labels,
    show_total_score,
  } = item;

  // 1. Table format
  if (type === 'table' && Array.isArray(answer)) {
    if (answer.length === 0) {
      return <Text style={styles.emptyValueText}>No data recorded</Text>;
    }

    const dataColumns =
      has_row_labels && columns && columns.length > 0
        ? columns.slice(1)
        : columns || [];
    const rowHeaderLabel =
      has_row_labels && columns && columns.length > 0
        ? columns[0].label || columns[0].value || 'Item'
        : 'Item';

    const mappedRows = answer.map((row: any) => {
      const hasVal = dataColumns.some((col: any, colIdx: number) => {
        let cell = (row.cells || []).find((c: any) => c.col_id === col.id);
        if (!cell) {
          const targetIdx =
            has_row_labels && row.cells?.length === columns?.length
              ? colIdx + 1
              : colIdx;
          cell = (row.cells || [])[targetIdx] || {};
        }
        const val = cell.value;
        const isCb = cell.col_type === 'checkbox' || row.cell_type === 'checkbox';
        return isCb
          ? val !== undefined
          : val !== undefined && val !== null && val !== '';
      });
      return {...row, _hasVal: hasVal};
    });

    const answeredRows: any[] = [];
    for (let i = 0; i < mappedRows.length; i++) {
      const row = mappedRows[i];
      if (row._hasVal) {
        answeredRows.push(row);
      } else if (!row.is_sub_row) {
        let hasChild = false;
        for (let j = i + 1; j < mappedRows.length; j++) {
          if (!mappedRows[j].is_sub_row) break;
          if (mappedRows[j]._hasVal) {
            hasChild = true;
            break;
          }
        }
        if (hasChild) answeredRows.push(row);
      }
    }

    if (answeredRows.length === 0) {
      return <Text style={styles.emptyValueText}>No data recorded</Text>;
    }

    const showRowLabels =
      Boolean(has_row_labels) &&
      answeredRows.some(
        (r: any) =>
          (r.row_label && String(r.row_label).trim() !== '') ||
          (r.sr_no && String(r.sr_no).trim() !== ''),
      );
    const hasTotalScore =
      Boolean(show_total_score) && answer_raw?.savedTotalScore !== undefined;

    return (
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View style={styles.tableBox}>
          <View style={styles.tableHeadRow}>
            {showRowLabels && (
              <Text style={[styles.tableCellHead, styles.tableLabelCol]}>
                {rowHeaderLabel}
              </Text>
            )}
            {dataColumns.map((col: any, idx: number) => (
              <Text key={col.id || idx} style={styles.tableCellHead}>
                {col.label || col.value || 'Value'}
              </Text>
            ))}
          </View>

          {answeredRows.map((row: any, rIdx: number) => {
            const srNo = row.sr_no || row.srNo;
            return (
              <View key={row.row_id || rIdx} style={styles.tableBodyRow}>
                {showRowLabels && (
                  <View
                    style={[
                      styles.tableCellBody,
                      styles.tableLabelCol,
                      row.is_sub_row && styles.tableSubRowIndent,
                    ]}>
                    <Text style={styles.tableLabelText}>
                      {srNo ? `${srNo}. ` : ''}
                      {row.row_label}
                    </Text>
                  </View>
                )}

                {dataColumns.map((col: any, colIdx: number) => {
                  let cell = (row.cells || []).find((c: any) => c.col_id === col.id);
                  if (!cell) {
                    const targetIdx =
                      has_row_labels && row.cells?.length === columns?.length
                        ? colIdx + 1
                        : colIdx;
                    cell = (row.cells || [])[targetIdx] || {};
                  }
                  const isRef =
                    cell.col_type === 'reference_range' ||
                    col.colType === 'reference_range';
                  const isCb =
                    cell.col_type === 'checkbox' || row.cell_type === 'checkbox';
                  const val = cell.value;

                  return (
                    <View key={col.id || colIdx} style={styles.tableCellBody}>
                      {isRef ? (
                        <Text style={styles.tableRefText}>
                          {cell.reference_value || '—'}
                        </Text>
                      ) : isCb ? (
                        <MaterialCommunityIcons
                          name={
                            val === true || val === 'Yes'
                              ? 'checkbox-marked'
                              : 'checkbox-blank-outline'
                          }
                          size={18}
                          color={val === true || val === 'Yes' ? '#00685F' : '#94A3B8'}
                        />
                      ) : (
                        <Text style={styles.tableValText}>
                          {val === undefined || val === null || val === ''
                            ? '—'
                            : `${val}${row.unit ? ` ${row.unit}` : ''}`}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
            );
          })}

          {hasTotalScore && (
            <View style={styles.tableTotalRow}>
              <Text style={styles.tableTotalLabel}>Total Score:</Text>
              <View style={styles.tableTotalPill}>
                <Text style={styles.tableTotalVal}>
                  {String(answer_raw.savedTotalScore)}
                </Text>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    );
  }

  // 2. Inline blanks
  if (type === 'inline_blanks' && Array.isArray(blanks)) {
    if (blanks.length === 0) {
      return <Text style={styles.emptyValueText}>No inputs recorded</Text>;
    }
    return (
      <View style={styles.blanksWrap}>
        {blanks.map((b: any) => {
          const parts = String(b.blank_label || '').split('[blank]');
          const rendered = parts
            .map((part: string, idx: number) => {
              const isLast = idx === parts.length - 1;
              const val = answer?.[`${b.blank_id}_${idx}`] || b.value || '—';
              return isLast ? part : `${part} [${val}] `;
            })
            .join('');
          return (
            <Text key={b.blank_id} style={styles.answerValueText}>
              {rendered}
            </Text>
          );
        })}
      </View>
    );
  }

  if (answer === null || answer === undefined || answer === '') {
    return <Text style={styles.emptyValueText}>No answer provided</Text>;
  }

  // 3. Array (checkboxes)
  if (Array.isArray(answer)) {
    return (
      <View style={styles.chipsWrap}>
        {answer.map((val, idx) => (
          <View key={idx} style={styles.answerChip}>
            <Text style={styles.answerChipText}>{String(val)}</Text>
          </View>
        ))}
      </View>
    );
  }

  // 4. Object (nested_mcq or structured map)
  if (typeof answer === 'object') {
    return (
      <View style={styles.objGrid}>
        {Object.entries(answer).map(([key, val]) => (
          <View key={key} style={styles.objRow}>
            <Text style={styles.objKey}>{key}</Text>
            <Text style={styles.objVal}>
              {Array.isArray(val) ? val.join(', ') : String(val)}
            </Text>
          </View>
        ))}
      </View>
    );
  }

  // 5. Boolean or plain text
  const textVal =
    typeof answer === 'boolean' ? (answer ? 'Yes' : 'No') : String(answer);
  return <Text style={styles.answerValueText}>{textVal}</Text>;
}

/** Screen displaying full recorded clinical assessment responses and metadata. */
export default function AssessmentDetailsScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'AssessmentDetails'>>();
  const {assessmentId} = route.params;

  const [assessment, setAssessment] = useState<AssessmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAssessmentById(assessmentId);
      setAssessment(data);
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          'Failed to load assessment.',
      );
    } finally {
      setLoading(false);
    }
  }, [assessmentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Assessment Details" />

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading assessment record...</Text>
        </View>
      ) : error || !assessment ? (
        <View style={styles.centerBox}>
          <MaterialCommunityIcons name="alert-circle-outline" size={44} color="#EF4444" />
          <Text style={styles.errorText}>{error || 'Assessment not found.'}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadData}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          {/* Header Card */}
          <View style={styles.card}>
            <View style={styles.headerRow}>
              <View style={styles.headerIcon}>
                <MaterialCommunityIcons name="file-document" size={22} color="#007B8E" />
              </View>
              <View style={styles.flex}>
                <Text style={styles.title}>{assessment.assessment_name}</Text>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeText}>
                    {assessment.status || 'Completed'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Metadata */}
            <View style={styles.metaGrid}>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>CONDUCTED BY</Text>
                <Text style={styles.metaValue}>
                  {assessment.doctor_id
                    ? `${assessment.doctor_id.doctor_first_name || ''} ${assessment.doctor_id.doctor_last_name || ''}`.trim()
                    : 'N/A'}
                </Text>
              </View>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>DATE TAKEN</Text>
                <Text style={styles.metaValue}>
                  {formatDateTime(assessment.date_taken)}
                </Text>
              </View>
            </View>

            {assessment.patient_id && (
              <View style={styles.patientStrip}>
                {assessment.patient_id.patient_image ? (
                  <Image
                    source={{uri: assessment.patient_id.patient_image}}
                    style={styles.patientAvatar}
                  />
                ) : (
                  <MaterialCommunityIcons
                    name="account-circle"
                    size={28}
                    color="#007B8E"
                  />
                )}
                <View>
                  <Text style={styles.patientName}>
                    {assessment.patient_id.patient_first_name}{' '}
                    {assessment.patient_id.patient_last_name}
                  </Text>
                  <Text style={styles.patientUhid}>
                    UHID: {assessment.patient_id.UHID || 'Pending'}
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* General Notes */}
          {assessment.general_notes ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>General Notes</Text>
              <Text style={styles.notesBody}>{assessment.general_notes}</Text>
            </View>
          ) : null}

          {/* Detailed Responses */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Detailed Responses</Text>
            {assessment.responses && assessment.responses.length > 0 ? (
              assessment.responses.map((res, idx) => {
                const qLabel = res.question_title || res.question;
                if (
                  res.question_type === 'section_header' ||
                  res.type === 'section_header'
                ) {
                  return (
                    <View key={idx} style={styles.sectionDivider}>
                      <Text style={styles.sectionDividerText}>{qLabel}</Text>
                    </View>
                  );
                }

                return (
                  <View key={idx} style={styles.responseItem}>
                    {qLabel ? (
                      <Text style={styles.questionTitle}>
                        {idx + 1}. {qLabel}
                      </Text>
                    ) : null}

                    <View style={styles.answerBox}>
                      {qLabel ? (
                        <Text style={styles.answerLabel}>RECORDED ANSWER</Text>
                      ) : null}
                      <RecordedAnswerView item={res} />
                    </View>

                    {res.score !== undefined && (
                      <Text style={styles.extraMeta}>
                        Score Computed: {res.score}
                      </Text>
                    )}
                    {res.notes ? (
                      <Text style={styles.extraMeta}>
                        Clinical Notes: {res.notes}
                      </Text>
                    ) : null}
                  </View>
                );
              })
            ) : (
              <Text style={styles.emptyValueText}>
                No responses were recorded for this assessment.
              </Text>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F4F7F9'},
  flex: {flex: 1},
  scrollContent: {padding: 14, paddingBottom: 40},
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {fontSize: 13, color: '#64748B', marginTop: 10},
  errorText: {
    fontSize: 14,
    color: '#EF4444',
    fontWeight: '600',
    marginTop: 10,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 12,
    backgroundColor: '#007B8E',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: {color: '#FFFFFF', fontWeight: '700'},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  headerRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#E0F2F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {fontSize: 17, fontWeight: '800', color: '#0F172A'},
  statusBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusBadgeText: {fontSize: 10.5, fontWeight: '700', color: '#166534'},
  metaGrid: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 12,
  },
  metaCell: {flex: 1},
  metaLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 2,
  },
  metaValue: {fontSize: 13, fontWeight: '600', color: '#0F172A'},
  patientStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  patientAvatar: {width: 30, height: 30, borderRadius: 15},
  patientName: {fontSize: 13, fontWeight: '700', color: '#0F172A'},
  patientUhid: {fontSize: 11, color: '#64748B'},
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  notesBody: {fontSize: 13, lineHeight: 19, color: '#334155'},
  sectionDivider: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginVertical: 8,
  },
  sectionDividerText: {fontSize: 13, fontWeight: '700', color: '#007B8E'},
  responseItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  questionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 6,
  },
  answerBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  answerLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 4,
  },
  answerValueText: {fontSize: 13, fontWeight: '600', color: '#0F172A'},
  emptyValueText: {fontSize: 12.5, fontStyle: 'italic', color: '#64748B'},
  chipsWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  answerChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  answerChipText: {fontSize: 12, fontWeight: '600', color: '#0F172A'},
  objGrid: {gap: 6},
  objRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 4,
  },
  objKey: {fontSize: 12, color: '#64748B'},
  objVal: {fontSize: 12.5, fontWeight: '600', color: '#0F172A', flexShrink: 1},
  blanksWrap: {gap: 6},
  extraMeta: {fontSize: 12, color: '#475569', marginTop: 6},
  tableBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
    width: 105,
    padding: 8,
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
    textAlign: 'center',
  },
  tableBodyRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tableLabelCol: {width: 140, textAlign: 'left'},
  tableSubRowIndent: {paddingLeft: 18},
  tableCellBody: {
    width: 105,
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tableLabelText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    alignSelf: 'flex-start',
  },
  tableRefText: {fontSize: 12, color: '#64748B'},
  tableValText: {fontSize: 12, fontWeight: '600', color: '#0F172A'},
  tableTotalRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: 10,
    backgroundColor: '#F8FAFC',
    gap: 10,
  },
  tableTotalLabel: {fontSize: 11, fontWeight: '700', color: '#475569'},
  tableTotalPill: {
    backgroundColor: 'rgba(0, 104, 95, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tableTotalVal: {fontSize: 13, fontWeight: '800', color: '#00685F'},
});

