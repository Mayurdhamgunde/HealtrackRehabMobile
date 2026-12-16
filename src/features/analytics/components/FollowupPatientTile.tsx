import React, {useEffect, useState} from 'react';
import {
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type {FollowUpPatientRecord} from '@/features/analytics/api/analyticsRepository';
import {
  RISK_META_MAP,
  formatFollowUpDateShort,
  getClosureReasonColor,
  isFollowUpOverdue,
  toPhoneDigits,
} from '@/features/analytics/utils/followupHelpers';

interface FollowupPatientTileProps {
  patient: FollowUpPatientRecord;
  onPress: (patient: FollowUpPatientRecord) => void;
}

/**
 * Patient follow-up card matching Web `AfterCareSession.tsx` `tileCard`:
 * left risk accent stripe, risk-ring avatar, demographics/UHID tags,
 * care tenure line, callable phone pills, and 2-column follow-up/counselor/discharge grid.
 */
export default function FollowupPatientTile({
  patient,
  onPress,
}: FollowupPatientTileProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [patient.patient_image]);

  const riskLevel = patient.relapse_risk_assessment?.risk_level;
  const riskMeta = riskLevel ? RISK_META_MAP[riskLevel] : undefined;

  const demoTag = [
    patient.patient_age ? `${patient.patient_age}` : null,
    patient.gender ? patient.gender.charAt(0).toUpperCase() : null,
  ]
    .filter(Boolean)
    .join(', ');

  const headCounselor = patient.care_team?.find(
    member => member.role === 'Head Counselor',
  )?.doctor_name;

  const completedPlans = (patient.therapy_plans || []).filter(
    p => p.status?.toLowerCase() === 'completed' || p.closure_reason,
  );
  const latestPlan = [...completedPlans].sort(
    (a, b) =>
      new Date(b.closure_date || 0).getTime() -
      new Date(a.closure_date || 0).getTime(),
  )[0];

  const reasonColor = getClosureReasonColor(latestPlan?.closure_reason);

  let tenureLabel = 'Follow-up patient';
  if (latestPlan?.therapy_start && latestPlan?.closure_date) {
    const startDt = new Date(latestPlan.therapy_start);
    const endDt = new Date(latestPlan.closure_date);
    if (!Number.isNaN(startDt.getTime()) && !Number.isNaN(endDt.getTime())) {
      const diffDays = Math.max(
        1,
        Math.ceil((endDt.getTime() - startDt.getTime()) / 86400000),
      );
      tenureLabel = `In care for ${diffDays} day${diffDays !== 1 ? 's' : ''} (${formatFollowUpDateShort(latestPlan.therapy_start)} — ${formatFollowUpDateShort(latestPlan.closure_date)})`;
    }
  }

  const phoneEntries: Array<{label: string; value: string}> = [];
  if (patient.patient_phone) {
    phoneEntries.push({label: 'Patient', value: patient.patient_phone});
  }
  if (patient.guardian_phone) {
    phoneEntries.push({
      label: patient.guardian_relation || 'Guardian 1',
      value: patient.guardian_phone,
    });
  }
  if (patient.guardian_phone_2) {
    phoneEntries.push({
      label: patient.guardian_relation_2 || 'Guardian 2',
      value: patient.guardian_phone_2,
    });
  }

  const overdue = isFollowUpOverdue(patient.follow_Up_Date);

  const handleCall = (rawPhone: string) => {
    const digits = toPhoneDigits(rawPhone);
    if (digits) {
      Linking.openURL(`tel:${digits}`).catch(() => {});
    }
  };

  return (
    <TouchableOpacity
      style={styles.tileCard}
      activeOpacity={0.82}
      onPress={() => onPress(patient)}>
      {/* Straight left vertical accent stripe (clipped cleanly via overflow: hidden) */}
      {riskMeta ? (
        <View
          style={[styles.accentStripe, {backgroundColor: riskMeta.color}]}
        />
      ) : null}

      <View style={styles.tileBody}>
        {/* Top Row: Avatar + Identity + Risk Pill */}
        <View style={styles.topRow}>
          <View style={styles.identityGroup}>
            <View
              style={[
                styles.avatarRing,
                riskMeta && {borderColor: riskMeta.color},
              ]}>
              {patient.patient_image && !imgFailed ? (
                <Image
                  source={{uri: patient.patient_image}}
                  style={styles.avatarImg}
                  onError={() => setImgFailed(true)}
                />
              ) : (
                <View style={styles.avatarFallback}>
                  <MaterialCommunityIcons
                    name="account"
                    size={22}
                    color="#0D6E7A"
                  />
                </View>
              )}
            </View>

            <View style={styles.nameCol}>
              <View style={styles.nameTagsRow}>
                <Text style={styles.patientName} numberOfLines={2}>
                  {patient.patient_first_name} {patient.patient_last_name}
                </Text>
                {demoTag ? (
                  <View style={styles.tileTag}>
                    <Text style={styles.tileTagText}>{demoTag}</Text>
                  </View>
                ) : null}
                {patient.UHID ? (
                  <View style={styles.tileTag}>
                    <Text style={styles.tileTagText}>UHID {patient.UHID}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.tenureText} numberOfLines={2}>
                {tenureLabel}
              </Text>
            </View>
          </View>

          {riskMeta ? (
            <View style={[styles.riskBadge, {backgroundColor: riskMeta.bg}]}>
              <Text style={[styles.riskBadgeText, {color: riskMeta.color}]}>
                {riskMeta.label}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Contact Action Pills */}
        <View style={styles.contactRow}>
          {phoneEntries.length > 0 ? (
            phoneEntries.map((entry, idx) => (
              <TouchableOpacity
                key={`${entry.label}-${idx}`}
                style={styles.contactPill}
                activeOpacity={0.7}
                onPress={() => handleCall(entry.value)}>
                <MaterialCommunityIcons
                  name="phone"
                  size={12}
                  color="#475569"
                />
                <Text style={styles.contactPillText}>
                  {entry.value} ({entry.label})
                </Text>
              </TouchableOpacity>
            ))
          ) : (
            <View style={styles.contactPillMuted}>
              <Text style={styles.contactPillMutedText}>No phone on file</Text>
            </View>
          )}
        </View>

        <View style={styles.divider} />

        {/* 2-Column Metadata Grid */}
        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>FOLLOW-UP DATE</Text>
            <Text style={[styles.infoValue, overdue && styles.overdueText]}>
              {formatFollowUpDateShort(patient.follow_Up_Date)}
            </Text>
          </View>

          <View style={styles.infoItem}>
            <Text style={styles.infoLabel}>HEAD COUNSELOR</Text>
            <Text style={styles.infoValue} numberOfLines={1}>
              {headCounselor || 'Unassigned'}
            </Text>
          </View>

          {patient.archived_at ? (
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>DISCHARGE DATE</Text>
              <Text style={styles.infoValue}>
                {formatFollowUpDateShort(patient.archived_at)}
              </Text>
            </View>
          ) : null}

          {latestPlan ? (
            <View style={styles.infoItem}>
              <Text style={styles.infoLabel}>DISCHARGE REASON</Text>
              <Text
                style={[
                  styles.infoValue,
                  {color: reasonColor},
                  styles.reasonBold,
                ]}
                numberOfLines={1}>
                {latestPlan.closure_reason || 'Completed'}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Footer Chevron */}
        <View style={styles.footerRow}>
          <MaterialCommunityIcons
            name="chevron-right"
            size={18}
            color="#94A3B8"
          />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  tileCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  accentStripe: {
    width: 4,
  },
  tileBody: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  identityGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  avatarRing: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 2.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    resizeMode: 'cover',
  },
  avatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F2F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  nameTagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  patientName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#131B2E',
  },
  tileTag: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  tileTagText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#475569',
  },
  tenureText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#475569',
  },
  riskBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 20,
    flexShrink: 0,
  },
  riskBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  contactRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 11,
  },
  contactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#FFFFFF',
  },
  contactPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
  contactPillMuted: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  contactPillMutedText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#94A3B8',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 11,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
    columnGap: 14,
  },
  infoItem: {
    width: '46%',
    gap: 2,
  },
  infoLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  infoValue: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#131B2E',
  },
  overdueText: {
    color: '#BA1A1A',
    fontWeight: '700',
  },
  reasonBold: {
    fontWeight: '700',
  },
  footerRow: {
    alignItems: 'flex-end',
    marginTop: 6,
  },
});

