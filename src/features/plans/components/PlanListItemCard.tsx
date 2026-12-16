import React, {useEffect, useState} from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type {ActivePlanItem} from '@/features/plans/api/plansRepository';
import {
  formatPlanDateDdMmYyyy,
  getPlanPresentation,
} from '@/features/plans/utils/planListHelpers';

interface PlanAvatarProps {
  uri?: string | null;
  mode: 'active' | 'completed';
  size?: number;
}

/**
 * Circular patient photo with Web-matching tinted user fallback icon when absent
 * or when image loading fails.
 */
export function PlanAvatar({uri, mode, size = 44}: PlanAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [uri]);

  const isActiveMode = mode === 'active';
  const radius = size / 2;

  return (
    <View
      style={[
        styles.avatarWrap,
        isActiveMode ? styles.avatarBgActive : styles.avatarBgCompleted,
        {
          width: size,
          height: size,
          borderRadius: radius,
        },
      ]}>
      {uri && !imgFailed ? (
        <Image
          source={{uri}}
          style={[
            styles.avatarImg,
            {width: size, height: size, borderRadius: radius},
          ]}
          onError={() => setImgFailed(true)}
        />
      ) : (
        <MaterialCommunityIcons
          name="account-outline"
          size={Math.round(size * 0.52)}
          color={isActiveMode ? '#007B8E' : '#64748B'}
        />
      )}
    </View>
  );
}

interface PlanListItemCardProps {
  plan: ActivePlanItem;
  mode: 'active' | 'completed';
  onPress: (plan: ActivePlanItem) => void;
}

/**
 * Web-parity Therapy Plan card (`ActivePlansList.tsx` & `CompletedPlansList.tsx`).
 */
export default function PlanListItemCard({
  plan,
  mode,
  onPress,
}: PlanListItemCardProps) {
  const meta = getPlanPresentation(plan, mode);

  const startText = formatPlanDateDdMmYyyy(plan.therapy_start);
  const endText =
    mode === 'completed'
      ? formatPlanDateDdMmYyyy(plan.closure_date || plan.therapy_end)
      : formatPlanDateDdMmYyyy(plan.therapy_end);

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.78}
      onPress={() => onPress(plan)}>
      {/* Top Section: Patient & Days/Status Badge */}
      <View style={styles.cardHeader}>
        <View style={styles.patientInfo}>
          <PlanAvatar uri={plan.patient_image} mode={mode} size={44} />
          <Text style={styles.patientName} numberOfLines={2}>
            {plan.patient_name || 'Unknown Patient'}
          </Text>
        </View>

        <View
          style={[
            styles.badgeBox,
            mode === 'completed' && styles.badgeBoxCompleted,
            {backgroundColor: meta.accentColor},
          ]}>
          {meta.badgeSubText ? (
            <>
              <Text style={styles.daysNumber}>{meta.badgeText}</Text>
              <Text style={styles.daysSubText}>{meta.badgeSubText}</Text>
            </>
          ) : (
            <Text style={styles.statusPillText}>{meta.badgeText}</Text>
          )}
        </View>
      </View>

      {/* Middle Section: Therapy Plan */}
      <View style={styles.planInfo}>
        <Text style={styles.planLabel}>THERAPY PLAN</Text>
        <Text style={styles.planTitle} numberOfLines={2}>
          {plan.therapy_name || 'Therapy Plan'}
        </Text>
      </View>

      {/* Progress Section */}
      <View style={styles.progressSection}>
        <View style={styles.progressHeader}>
          <Text style={[styles.progressLabel, {color: meta.accentColor}]}>
            {meta.label}
          </Text>
          <Text style={styles.progressPercent}>{meta.progress}%</Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${meta.progress}%`,
                backgroundColor: meta.accentColor,
              },
            ]}
          />
        </View>

        <View style={styles.progressDates}>
          <Text style={styles.dateText}>
            {mode === 'completed' ? `Start: ${startText}` : startText}
          </Text>
          <Text style={styles.dateText}>
            {mode === 'completed' ? `Closed: ${endText}` : endText}
          </Text>
        </View>
      </View>

      {/* Card Footer */}
      <View style={styles.cardFooter}>
        <View style={styles.footerActionRow}>
          <Text style={[styles.footerActionText, {color: meta.accentColor}]}>
            View Plan Details
          </Text>
          <MaterialCommunityIcons
            name="pulse"
            size={14}
            color={meta.accentColor}
          />
        </View>
        <View style={styles.arrowCircle}>
          <MaterialCommunityIcons
            name="arrow-right"
            size={14}
            color={meta.accentColor}
          />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EDF2F7',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  patientInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  avatarWrap: {
    borderWidth: 1.5,
    borderColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  avatarBgActive: {
    backgroundColor: '#E6F4F6',
  },
  avatarBgCompleted: {
    backgroundColor: '#F1F5F9',
  },
  avatarImg: {
    resizeMode: 'cover',
  },
  patientName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  badgeBox: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    minWidth: 42,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  badgeBoxCompleted: {
    paddingHorizontal: 10,
    minHeight: 28,
  },
  daysNumber: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 16,
  },
  daysSubText: {
    fontSize: 7.5,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: 0.4,
    lineHeight: 9,
    marginTop: 2,
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  planInfo: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  planLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  planTitle: {
    marginTop: 3,
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 20,
  },
  progressSection: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: '#E2E8F0',
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressPercent: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  progressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 4,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressDates: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
  dateText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  cardFooter: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#F1F5F9',
  },
  footerActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  footerActionText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  arrowCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
});

