/**
 * RelapseRiskCard
 *
 * Mobile implementation matching web's Relapseriskcard.tsx:
 * - Displays stored patient.relapse_risk_assessment immediately on mount (no automatic AI call)
 * - Runs/re-runs prediction on demand via GET /patient/relapse/risk/:patientId
 * - Displays Risk Level pill, score/100, confidence tag, timestamp,
 *   Contributing Factors, Protective Factors, Recommended Actions, and rationale.
 */
import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  getPatientRelapseRisk,
  type RelapseRiskAssessment,
} from '@/features/patients/api/patientRepository';

interface RelapseRiskCardProps {
  patientId: string;
  initialAssessment?: RelapseRiskAssessment | null;
  onAssessed?: (assessment: RelapseRiskAssessment) => void;
}

interface RiskBadgeTheme {
  bg: string;
  fg: string;
}

export const RISK_COLOR_MAP: Record<string, RiskBadgeTheme> = {
  Low: {bg: 'rgba(0, 104, 95, 0.1)', fg: '#00685F'},
  Moderate: {bg: 'rgba(180, 131, 7, 0.14)', fg: '#8A5A05'},
  High: {bg: 'rgba(194, 65, 12, 0.12)', fg: '#C2410C'},
  Critical: {bg: 'rgba(186, 26, 26, 0.1)', fg: '#BA1A1A'},
  'Insufficient Data': {bg: '#F2F4F6', fg: '#3D4947'},
};

/** Format assessed_at timestamp matching web ("Assessed Nov 25, 2026 · 03:59 PM"). */
function formatAssessedAt(value?: string | null): string {
  if (!value) return 'Not yet assessed';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not yet assessed';
  const datePart = date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `Assessed ${datePart} · ${timePart}`;
}

interface FactorListBlockProps {
  title: string;
  items: string[];
  icon: string;
  iconColor: string;
}
/** Renders a factor list section (Contributing Factors or Protective Factors). */
function FactorListBlock({title, items, icon, iconColor}: FactorListBlockProps) {
  return (
    <View style={styles.sectionDividerBlock}>
      <Text style={styles.sectionSubLabel}>{title}</Text>
      {items.length > 0 ? (
        <View style={styles.factorList}>
          {items.map((text, idx) => (
            <View key={idx} style={styles.factorItemRow}>
              <View style={styles.bulletGutter}>
                <MaterialCommunityIcons
                  name={icon}
                  size={15}
                  color={iconColor}
                />
              </View>
              <Text style={styles.factorItemText}>{text}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.factorEmpty}>None identified</Text>
      )}
    </View>
  );
}

/** Displays stored relapse risk prediction and runs/re-runs AI assessment on demand. */
export default function RelapseRiskCard({
  patientId,
  initialAssessment = null,
  onAssessed,
}: RelapseRiskCardProps) {
  const [assessment, setAssessment] = useState<RelapseRiskAssessment | null>(
    initialAssessment,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAssessment(initialAssessment ?? null);
  }, [initialAssessment]);

  const hasRun = assessment !== null;

  /** Trigger on-demand AI relapse risk assessment via GET /patient/relapse/risk/:patientId. */
  const runAssessment = async () => {
    if (!patientId || loading) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getPatientRelapseRisk(patientId);
      setAssessment(data);
      onAssessed?.(data);
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          "Couldn't generate a risk assessment. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const riskTheme = assessment
    ? RISK_COLOR_MAP[assessment.risk_level] || RISK_COLOR_MAP['Insufficient Data']
    : RISK_COLOR_MAP['Insufficient Data'];

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.titleGroup}>
          <MaterialCommunityIcons name="shield" size={17} color="#00685F" />
          <Text
            style={styles.title}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}>
            Relapse Risk Assessment
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.refreshBtn, loading && styles.refreshBtnDisabled]}
          onPress={runAssessment}
          disabled={loading}
          activeOpacity={0.75}>
          {loading ? (
            <>
              <ActivityIndicator size={12} color="#00685F" />
              <Text style={styles.refreshBtnText}>Analyzing</Text>
            </>
          ) : hasRun ? (
            <>
              <MaterialCommunityIcons name="refresh" size={14} color="#00685F" />
              <Text style={styles.refreshBtnText}>Re-assess</Text>
            </>
          ) : (
            <Text style={styles.refreshBtnText}>Run Assessment</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Error banner */}
      {error ? (
        <View style={styles.errorBanner}>
          <MaterialCommunityIcons name="alert-outline" size={16} color="#BA1A1A" />
          <Text style={styles.errorBannerText}>{error}</Text>
        </View>
      ) : null}

      {/* Empty state */}
      {!hasRun && !loading && (
        <View style={styles.dashedStateBox}>
          <MaterialCommunityIcons name="shield-outline" size={28} color="#CBD5E1" />
          <Text style={styles.dashedStateText}>
            No relapse risk assessment has been run for this patient yet. Run one
            to get an AI-weighted read on current risk signals.
          </Text>
        </View>
      )}

      {/* Initial loading state */}
      {loading && !hasRun && (
        <View style={styles.dashedStateBox}>
          <ActivityIndicator size="small" color="#00685F" />
          <Text style={styles.dashedStateText}>
            Weighing sessions, assessments, and relapse history…
          </Text>
        </View>
      )}

      {/* Result */}
      {hasRun && assessment && (
        <View>
          {/* Summary strip */}
          <View style={styles.summaryBox}>
            <View style={styles.summaryTopRow}>
              <View style={styles.summaryLeft}>
                <View style={[styles.riskPill, {backgroundColor: riskTheme.bg}]}>
                  <Text style={[styles.riskPillText, {color: riskTheme.fg}]}>
                    {assessment.risk_level}
                  </Text>
                </View>

                {assessment.risk_score !== null &&
                  assessment.risk_score !== undefined && (
                    <View style={styles.scoreBlock}>
                      <Text style={styles.scoreValue}>{assessment.risk_score}</Text>
                      <Text style={styles.scoreMax}>/100</Text>
                    </View>
                  )}
              </View>

              {assessment.confidence ? (
                <View style={styles.confidenceTag}>
                  <Text style={styles.confidenceTagText}>
                    {assessment.confidence} confidence
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.timestampRow}>
              <MaterialCommunityIcons
                name="clock-outline"
                size={13}
                color="#64748B"
              />
              <Text style={styles.timestampText}>
                {formatAssessedAt(assessment.assessed_at)}
              </Text>
            </View>
          </View>

          {/* Contributing & Protective Factors */}
          {((assessment.contributing_factors?.length ?? 0) > 0 ||
            (assessment.protective_factors?.length ?? 0) > 0) && (
            <>
              <FactorListBlock
                title="Contributing Factors"
                items={assessment.contributing_factors || []}
                icon="alert"
                iconColor="#C2410C"
              />
              <FactorListBlock
                title="Protective Factors"
                items={assessment.protective_factors || []}
                icon="check-circle"
                iconColor="#00685F"
              />
            </>
          )}

          {/* Recommended Actions */}
          {(assessment.recommended_actions?.length ?? 0) > 0 && (
            <View style={styles.sectionDividerBlock}>
              <Text style={styles.sectionSubLabel}>Recommended Actions</Text>
              <View style={styles.factorList}>
                {assessment.recommended_actions.map((action, idx) => (
                  <View key={idx} style={styles.factorItemRow}>
                    <View style={styles.bulletGutter}>
                      <Text style={styles.actionBullet}>•</Text>
                    </View>
                    <Text style={styles.factorItemText}>{action}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Rationale */}
          {assessment.rationale ? (
            <View style={styles.rationaleBox}>
              <Text style={styles.rationaleText}>{assessment.rationale}</Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#131B2E',
    flexShrink: 1,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 104, 95, 0.08)',
    flexShrink: 0,
  },
  refreshBtnDisabled: {
    opacity: 0.7,
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#00685F',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(186, 26, 26, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    marginBottom: 12,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    color: '#BA1A1A',
    fontWeight: '500',
  },
  dashedStateBox: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(242, 244, 246, 0.55)',
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(188, 201, 198, 0.7)',
    gap: 8,
  },
  dashedStateText: {
    fontSize: 12.5,
    color: '#3D4947',
    textAlign: 'center',
    lineHeight: 18,
  },
  summaryBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    gap: 10,
    marginBottom: 4,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  summaryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  riskPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  riskPillText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  scoreBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  scoreValue: {
    fontSize: 21,
    fontWeight: '800',
    color: '#131B2E',
    lineHeight: 24,
  },
  scoreMax: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginLeft: 2,
  },
  confidenceTag: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  confidenceTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  timestampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
  },
  timestampText: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  sectionDividerBlock: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
    marginTop: 12,
    gap: 7,
  },
  sectionSubLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: '#475569',
    marginBottom: 2,
  },
  factorList: {
    gap: 7,
  },
  factorItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletGutter: {
    width: 16,
    alignItems: 'center',
    paddingTop: 2,
    flexShrink: 0,
  },
  factorItemText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#191C1E',
  },
  factorEmpty: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#64748B',
  },
  actionBullet: {
    fontSize: 14,
    lineHeight: 16,
    color: '#191C1E',
    fontWeight: '700',
  },
  rationaleBox: {
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderTopColor: '#CBD5E1',
    paddingTop: 12,
    marginTop: 14,
  },
  rationaleText: {
    fontSize: 12,
    fontStyle: 'italic',
    lineHeight: 18,
    color: '#3D4947',
  },
});

