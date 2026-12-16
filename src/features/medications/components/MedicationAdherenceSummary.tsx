import React, {useEffect, useState} from 'react';
import {ActivityIndicator, StyleSheet, Text, View} from 'react-native';
import {
  getPrescriptionAdherence,
  type AdherenceRow,
} from '@/features/medications/api/medicationIntakeRepository';
import {
  getAdherenceLevel,
  type AdherenceLevel,
} from '@/features/medications/utils/medicationHelpers';

interface MedicationAdherenceSummaryProps {
  prescriptionId: string;
  /** Increment to force a re-fetch (e.g. after closing the intake modal). */
  refreshKey?: number;
}

const LEVEL_COLORS: Record<
  AdherenceLevel | 'none',
  {bg: string; text: string; bar: string}
> = {
  good: {bg: '#DCFCE7', text: '#15803D', bar: '#16A34A'},
  mid: {bg: '#FEF3C7', text: '#B45309', bar: '#D97706'},
  low: {bg: '#FEE2E2', text: '#B91C1C', bar: '#DC2626'},
  none: {bg: '#F1F5F9', text: '#94A3B8', bar: '#CBD5E1'},
};

/**
 * Compact prescription adherence summary widget rendered inside Plan Details'
 * Active Rx card, matching Web `MedicationAdherenceSummary.tsx`.
 */
export default function MedicationAdherenceSummary({
  prescriptionId,
  refreshKey = 0,
}: MedicationAdherenceSummaryProps) {
  const [rows, setRows] = useState<AdherenceRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setFailed(false);
      try {
        const meds = await getPrescriptionAdherence(prescriptionId);
        if (!cancelled) setRows(meds);
      } catch (err) {
        console.warn('Error fetching adherence summary:', err);
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [prescriptionId, refreshKey]);

  if (failed) return null;

  const expected = rows.reduce((n, r) => n + r.expected, 0);
  const taken = rows.reduce((n, r) => n + r.taken, 0);
  const missed = rows.reduce((n, r) => n + r.missed, 0);
  const overall = expected ? Math.round((taken / expected) * 100) : null;
  const overallStyle =
    overall !== null ? LEVEL_COLORS[getAdherenceLevel(overall)] : null;

  return (
    <View style={styles.summaryWrap}>
      <View style={styles.summaryHead}>
        <Text style={styles.summaryTitle}>MEDICATION ADHERENCE</Text>
        {loading ? (
          <ActivityIndicator size="small" color="#007B8E" />
        ) : overall !== null && overallStyle ? (
          <View
            style={[styles.adherenceChip, {backgroundColor: overallStyle.bg}]}>
            <Text style={[styles.adherenceChipText, {color: overallStyle.text}]}>
              {overall}%
            </Text>
          </View>
        ) : null}
      </View>

      {!loading && overall === null ? (
        <Text style={styles.mutedNote}>No doses due yet.</Text>
      ) : null}

      {!loading && overall !== null && overallStyle ? (
        <>
          <View style={styles.summaryBarBg}>
            <View
              style={[
                styles.summaryBarFill,
                {
                  width: `${Math.min(overall, 100)}%`,
                  backgroundColor: overallStyle.bar,
                },
              ]}
            />
          </View>
          <Text style={styles.summaryMeta}>
            {taken} of {expected} doses taken
            {missed > 0 ? ` · ${missed} missed` : ''}
          </Text>

          {rows.length > 1 ? (
            <View style={styles.summaryList}>
              {rows.map(r => {
                const rowLevel =
                  r.adherence_pct === null
                    ? 'none'
                    : getAdherenceLevel(r.adherence_pct);
                return (
                  <View
                    key={String(r.medication_id)}
                    style={styles.summaryRow}>
                    <Text style={styles.summaryDrug} numberOfLines={1}>
                      {r.drug_name}
                    </Text>
                    <Text
                      style={[
                        styles.summaryPct,
                        {color: LEVEL_COLORS[rowLevel].text},
                      ]}>
                      {r.adherence_pct === null ? '—' : `${r.adherence_pct}%`}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  summaryWrap: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 6,
  },
  summaryHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#64748B',
  },
  adherenceChip: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  adherenceChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  mutedNote: {
    fontSize: 12,
    color: '#94A3B8',
  },
  summaryBarBg: {
    width: '100%',
    height: 6,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  summaryBarFill: {
    height: '100%',
    borderRadius: 10,
  },
  summaryMeta: {
    fontSize: 11.5,
    color: '#64748B',
  },
  summaryList: {
    gap: 4,
    marginTop: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  summaryDrug: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: '#1E293B',
  },
  summaryPct: {
    fontSize: 12,
    fontWeight: '700',
  },
});

