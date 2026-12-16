import React, {useEffect, useState} from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type {RoundPatient} from '@/features/medications/api/medicationIntakeRepository';
import {
  getPatientInitials,
  summarizePatientRound,
} from '@/features/medications/utils/medicationHelpers';

interface RoundPatientAvatarProps {
  name: string;
  image?: string | null;
}

/**
 * Shared square avatar with teal fallback initials when image is missing or fails to load.
 */
export function RoundPatientAvatar({name, image}: RoundPatientAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [image]);

  return (
    <View style={styles.avatar}>
      {image && !imgFailed ? (
        <Image
          source={{uri: image}}
          style={styles.avatarImg}
          onError={() => setImgFailed(true)}
        />
      ) : (
        <Text style={styles.avatarInitials}>{getPatientInitials(name)}</Text>
      )}
    </View>
  );
}

interface RoundPatientCardProps {
  patient: RoundPatient;
  onOpen: (patient: RoundPatient) => void;
}

/**
 * Compact patient card for Medication Round matching Web `RoundPatientCard.tsx`.
 */
export default function RoundPatientCard({
  patient,
  onOpen,
}: RoundPatientCardProps) {
  const sum = summarizePatientRound(patient);
  const done = sum.taken + sum.missed + sum.skipped;
  const pct = sum.total ? Math.round((done / sum.total) * 100) : 0;
  const allDone = sum.total > 0 && sum.pending === 0;
  const medCount = (patient.prescriptions || []).reduce(
    (n, rx) => n + (rx.medications?.length || 0),
    0,
  );
  const meta =
    [
      patient.uhid,
      patient.age ? `${patient.age} yrs` : null,
      patient.gender,
    ]
      .filter(Boolean)
      .join(' · ') || '—';

  const progressLabel =
    sum.total === 0
      ? 'No doses'
      : allDone
      ? 'All done'
      : `${done} of ${sum.total}`;

  return (
    <TouchableOpacity
      style={[styles.card, allDone && styles.cardDone]}
      activeOpacity={0.78}
      onPress={() => onOpen(patient)}>
      <View style={styles.cardHead}>
        <RoundPatientAvatar name={patient.name} image={patient.image} />

        <View style={styles.headInfo}>
          <Text style={styles.patientName} numberOfLines={1}>
            {patient.name}
          </Text>
          <Text style={styles.patientMeta} numberOfLines={1}>
            {meta}
          </Text>
        </View>

        <View style={styles.headProgress}>
          <Text
            style={[styles.progressText, allDone && styles.progressTextDone]}>
            {progressLabel}
          </Text>
          <View style={styles.progressBg}>
            <View
              style={[
                styles.progressFill,
                allDone && styles.progressFillDone,
                {width: `${pct}%`},
              ]}
            />
          </View>
        </View>
      </View>

      <View style={styles.statsRow}>
        {sum.total === 0 ? (
          <Text style={styles.mutedNote}>No doses scheduled today</Text>
        ) : (
          <>
            <View style={[styles.statChip, styles.chipPending]}>
              <Text style={[styles.statChipText, styles.chipPendingText]}>
                {sum.pending} pending
              </Text>
            </View>
            <View style={[styles.statChip, styles.chipTaken]}>
              <Text style={[styles.statChipText, styles.chipTakenText]}>
                {sum.taken} given
              </Text>
            </View>
            {sum.missed > 0 ? (
              <View style={[styles.statChip, styles.chipMissed]}>
                <Text style={[styles.statChipText, styles.chipMissedText]}>
                  {sum.missed} missed
                </Text>
              </View>
            ) : null}
            {sum.skipped > 0 ? (
              <View style={[styles.statChip, styles.chipSkipped]}>
                <Text style={[styles.statChipText, styles.chipSkippedText]}>
                  {sum.skipped} skipped
                </Text>
              </View>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.cardFoot}>
        <Text style={styles.footCount}>
          {medCount} {medCount === 1 ? 'medicine' : 'medicines'}
        </Text>
        <View style={styles.viewLink}>
          <Text style={styles.viewLinkText}>View medications</Text>
          <MaterialCommunityIcons
            name="chevron-right"
            size={16}
            color="#007B8E"
          />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 11,
  },
  cardDone: {
    borderColor: '#BBF7D0',
    backgroundColor: '#FBFFFC',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#E0F2F5',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  avatarInitials: {
    fontSize: 15,
    fontWeight: '700',
    color: '#007B8E',
  },
  headInfo: {
    flex: 1,
    minWidth: 0,
  },
  patientName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  patientMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  headProgress: {
    width: 88,
    alignItems: 'flex-end',
    gap: 5,
  },
  progressText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  progressTextDone: {
    color: '#15803D',
  },
  progressBg: {
    width: '100%',
    height: 5,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 10,
    backgroundColor: '#007B8E',
  },
  progressFillDone: {
    backgroundColor: '#16A34A',
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    minHeight: 24,
  },
  statChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipPending: {
    backgroundColor: '#F1F5F9',
  },
  chipPendingText: {
    color: '#475569',
  },
  chipTaken: {
    backgroundColor: '#DCFCE7',
  },
  chipTakenText: {
    color: '#15803D',
  },
  chipMissed: {
    backgroundColor: '#FEE2E2',
  },
  chipMissedText: {
    color: '#B91C1C',
  },
  chipSkipped: {
    backgroundColor: '#FEF3C7',
  },
  chipSkippedText: {
    color: '#B45309',
  },
  mutedNote: {
    fontSize: 12,
    color: '#94A3B8',
  },
  cardFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footCount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  viewLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
  },
});

