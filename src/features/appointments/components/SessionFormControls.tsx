import React, {useState} from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  APPEARANCE_OPTIONS,
  APPETITE_OPTIONS,
  COMPLIANCE_OPTIONS,
  CRAVING_OPTIONS,
  DOMAIN_LABELS,
  DOMAIN_OPTIONS,
  EMOTIONAL_OPTIONS,
  IMPRESSION_OPTIONS,
  SLEEP_OPTIONS,
  SYMPTOM_OPTIONS,
  formatEnumLabel,
  type EmojiOption,
  type RecoveryDomainKey,
  type RecoveryDomainScores,
} from '../utils/sessionConstants';
import type {
  ClinicalObservationsData,
  RehabIndicatorsData,
} from '../api/sessionsRepository';

/** Card header with the 4px Web teal accent bar (`| Title`). */
export function SessionCardTitle({
  title,
  rightBadge,
}: {
  title: string;
  rightBadge?: React.ReactNode;
}) {
  return (
    <View style={styles.cardHeader}>
      <View style={styles.titleAccentGroup}>
        <View style={styles.tealBar} />
        <Text style={styles.cardTitle}>{title}</Text>
      </View>
      {rightBadge}
    </View>
  );
}

/**
 * Web-matching `.pillSelector` segmented track bar (`#F3F4F6` container,
 * white `#FFFFFF` active tab with `#007B8E` teal text & elevation).
 */
export function PillSelector({
  options,
  value,
  onSelect,
}: {
  options: readonly string[];
  value?: string | null;
  onSelect: (val: string) => void;
}) {
  return (
    <View style={styles.segmentedTrack}>
      {options.map(opt => {
        const active = value === opt;
        return (
          <TouchableOpacity
            key={opt}
            style={[styles.togglePill, active && styles.togglePillActive]}
            activeOpacity={0.78}
            onPress={() => onSelect(opt)}>
            <Text
              style={[
                styles.togglePillText,
                active && styles.togglePillTextActive,
              ]}>
              {formatEnumLabel(opt)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/**
 * Web-matching `.emojiGroup` single-row mood/sleep/impression selector
 * (`#F9FAFB` box, 5 equal slots, `#E0F2FE` + `#38BDF8` sky active highlight).
 */
export function EmojiSelector({
  options,
  value,
  onSelect,
}: {
  options: EmojiOption[];
  value?: string | null;
  onSelect: (val: string) => void;
}) {
  return (
    <View style={styles.emojiBoxOuter}>
      <View style={styles.emojiGroup}>
        {options.map(opt => {
          const active = value === opt.value;
          return (
            <TouchableOpacity
              key={opt.value}
              style={[styles.emojiBtn, active && styles.emojiBtnActive]}
              activeOpacity={0.78}
              onPress={() => onSelect(opt.value)}>
              <Text
                style={[
                  styles.emojiIcon,
                  !active && styles.emojiIconMuted,
                ]}>
                {opt.emoji}
              </Text>
              <Text
                style={[styles.emojiLabel, active && styles.emojiLabelActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Shared Rehabilitation Indicators card (Craving Intensity, Behavioural Compliance,
 * Emotional Stability, Sleep Quality, Session Impression).
 */
export function RehabIndicatorsCard({
  value,
  onChange,
}: {
  value: RehabIndicatorsData;
  onChange: (field: keyof RehabIndicatorsData, nextVal: string) => void;
}) {
  return (
    <View style={styles.card}>
      <SessionCardTitle title="Rehabilitation Indicators" />

      <Text style={styles.fieldLabel}>Craving Intensity</Text>
      <PillSelector
        options={CRAVING_OPTIONS}
        value={value.craving_intensity}
        onSelect={v => onChange('craving_intensity', v)}
      />

      <Text style={[styles.fieldLabel, styles.mt14]}>Behavioural Compliance</Text>
      <PillSelector
        options={COMPLIANCE_OPTIONS}
        value={value.behavioural_compliance}
        onSelect={v => onChange('behavioural_compliance', v)}
      />

      <Text style={[styles.fieldLabel, styles.mt14]}>Emotional Stability</Text>
      <EmojiSelector
        options={EMOTIONAL_OPTIONS}
        value={value.emotional_stability}
        onSelect={v => onChange('emotional_stability', v)}
      />

      <Text style={[styles.fieldLabel, styles.mt14]}>Sleep Quality</Text>
      <EmojiSelector
        options={SLEEP_OPTIONS}
        value={value.sleep_quality}
        onSelect={v => onChange('sleep_quality', v)}
      />

      <Text style={[styles.fieldLabel, styles.mt14]}>Session Impression</Text>
      <EmojiSelector
        options={IMPRESSION_OPTIONS}
        value={value.session_impression}
        onSelect={v => onChange('session_impression', v)}
      />
    </View>
  );
}

/**
 * Shared Clinical Observations card (Withdrawal Symptoms multi-select, Appetite, Physical Appearance).
 */
export function ClinicalObservationsCard({
  value,
  onToggleSymptom,
  onChangeField,
}: {
  value: ClinicalObservationsData;
  onToggleSymptom: (symptom: string) => void;
  onChangeField: (field: 'appetite' | 'physical_appearance', val: string) => void;
}) {
  const symptoms = value.withdrawal_symptoms?.length
    ? value.withdrawal_symptoms
    : ['none'];

  return (
    <View style={styles.card}>
      <SessionCardTitle title="Clinical Observations" />

      <Text style={styles.fieldLabel}>
        Withdrawal Symptoms Observed (Multi-select)
      </Text>
      <View style={styles.chipGroup}>
        {SYMPTOM_OPTIONS.map(sym => {
          const active = symptoms.includes(sym);
          const isNone = sym === 'none' && active;
          return (
            <TouchableOpacity
              key={sym}
              style={[
                styles.chip,
                active && !isNone && styles.chipActive,
                isNone && styles.chipNoneActive,
              ]}
              activeOpacity={0.78}
              onPress={() => onToggleSymptom(sym)}>
              <Text
                style={[
                  styles.chipText,
                  active && !isNone && styles.chipTextActive,
                  isNone && styles.chipNoneTextActive,
                ]}>
                {formatEnumLabel(sym)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={[styles.fieldLabel, styles.mt14]}>Appetite</Text>
      <PillSelector
        options={APPETITE_OPTIONS}
        value={value.appetite}
        onSelect={v => onChangeField('appetite', v)}
      />

      <Text style={[styles.fieldLabel, styles.mt14]}>Physical Appearance</Text>
      <PillSelector
        options={APPEARANCE_OPTIONS}
        value={value.physical_appearance}
        onSelect={v => onChangeField('physical_appearance', v)}
      />
    </View>
  );
}

/**
 * Shared 6-domain Recovery Domain Scores card (0–5 per domain, Total out of 30).
 */
export function RecoveryDomainScoresCard({
  scores,
  totalScore,
  onChangeScore,
}: {
  scores: RecoveryDomainScores;
  totalScore: number;
  onChangeScore: (field: RecoveryDomainKey, value: number) => void;
}) {
  const [expandedDomain, setExpandedDomain] =
    useState<RecoveryDomainKey | null>(null);

  const keys = Object.keys(DOMAIN_OPTIONS) as RecoveryDomainKey[];

  return (
    <View style={styles.card}>
      <SessionCardTitle
        title="Recovery Domain Scores"
        rightBadge={
          <View style={styles.totalScorePill}>
            <Text style={styles.totalScoreText}>Total: {totalScore} / 30</Text>
          </View>
        }
      />

      <View style={styles.domainList}>
        {keys.map(key => {
          const selectedVal = scores[key] ?? 0;
          const opts = DOMAIN_OPTIONS[key];
          const selectedOption =
            opts.find(o => o.value === selectedVal) || opts[0];
          const isOpen = expandedDomain === key;

          return (
            <View key={key} style={styles.domainBox}>
              <Text style={styles.fieldLabel}>{DOMAIN_LABELS[key]}</Text>
              <TouchableOpacity
                style={styles.domainSelect}
                activeOpacity={0.75}
                onPress={() => setExpandedDomain(isOpen ? null : key)}>
                <Text style={styles.domainSelectText} numberOfLines={2}>
                  {selectedOption.label}
                </Text>
                <MaterialCommunityIcons
                  name={isOpen ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color="#64748B"
                />
              </TouchableOpacity>
              {isOpen ? (
                <View style={styles.domainOptionsMenu}>
                  {opts.map(opt => {
                    const active = opt.value === selectedVal;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[
                          styles.domainOptionRow,
                          active && styles.domainOptionRowActive,
                        ]}
                        onPress={() => {
                          onChangeScore(key, opt.value);
                          setExpandedDomain(null);
                        }}>
                        <Text
                          style={[
                            styles.domainOptionText,
                            active && styles.domainOptionTextActive,
                          ]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Toggle withdrawal symptom list matching Web logic ('none' clears others). */
export function toggleWithdrawalSymptom(
  current: string[] | undefined,
  symptom: string,
): string[] {
  let next = [...(current || [])];
  if (symptom === 'none') {
    return ['none'];
  }
  next = next.filter(s => s !== 'none');
  if (next.includes(symptom)) {
    next = next.filter(s => s !== symptom);
  } else {
    next.push(symptom);
  }
  return next.length === 0 ? ['none'] : next;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  titleAccentGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  tealBar: {
    width: 4,
    height: 16,
    borderRadius: 4,
    backgroundColor: '#007B8E',
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#111827',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 7,
  },
  mt14: {
    marginTop: 14,
  },

  // Web `.pillSelector` segmented bar
  segmentedTrack: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    padding: 4,
    gap: 3,
  },
  togglePill: {
    flexGrow: 1,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglePillActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  togglePillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'center',
  },
  togglePillTextActive: {
    color: '#007B8E',
    fontWeight: '700',
  },

  // Web `.chipGroup` multi-select
  chipGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  chipActive: {
    backgroundColor: '#007B8E',
    borderColor: '#007B8E',
  },
  chipNoneActive: {
    backgroundColor: '#F3F4F6',
    borderColor: '#9CA3AF',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  chipNoneTextActive: {
    color: '#374151',
    fontWeight: '700',
  },

  // Web `.emojiGroup` single-row container
  emojiBoxOuter: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 6,
  },
  emojiGroup: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 2,
  },
  emojiBtn: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 1,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
    gap: 3,
  },
  emojiBtnActive: {
    backgroundColor: '#E0F2FE',
    borderColor: '#38BDF8',
  },
  emojiIcon: {
    fontSize: 18,
  },
  emojiIconMuted: {
    opacity: 0.5,
  },
  emojiLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'center',
  },
  emojiLabelActive: {
    color: '#0369A1',
    fontWeight: '700',
  },

  totalScorePill: {
    backgroundColor: '#E0F2FE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  totalScoreText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0284C7',
  },
  domainList: {
    gap: 12,
  },
  domainBox: {
    gap: 2,
  },
  domainSelect: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F3F4F6',
    gap: 8,
  },
  domainSelectText: {
    flex: 1,
    fontSize: 12.5,
    color: '#111827',
    fontWeight: '500',
  },
  domainOptionsMenu: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    marginTop: 4,
  },
  domainOptionRow: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  domainOptionRowActive: {
    backgroundColor: '#E6F4F6',
  },
  domainOptionText: {
    fontSize: 12.5,
    color: '#334155',
  },
  domainOptionTextActive: {
    color: '#007B8E',
    fontWeight: '700',
  },
});
