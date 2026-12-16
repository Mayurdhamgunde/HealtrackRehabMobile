import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type {ActivePlanItem} from '@/features/plans/api/plansRepository';
import {
  formatPlanDateDdMmYyyy,
  getPlanPresentation,
} from '@/features/plans/utils/planListHelpers';
import {PlanAvatar} from '@/features/plans/components/PlanListItemCard';

interface PlanListTableViewProps {
  plans: ActivePlanItem[];
  mode: 'active' | 'completed';
  onPress: (plan: ActivePlanItem) => void;
}

/**
 * Horizontally scrollable 6-column table matching Web's Table View on both
 * Active Therapy Plans and Completed Therapy Plans.
 */
export default function PlanListTableView({
  plans,
  mode,
  onPress,
}: PlanListTableViewProps) {
  return (
    <View style={styles.tableCard}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator
        bounces={false}>
        <View>
          {/* Header Row */}
          <View style={styles.headRow}>
            <Text style={[styles.th, styles.colPatient]}>PATIENT NAME</Text>
            <Text style={[styles.th, styles.colPlan]}>THERAPY PLAN</Text>
            <Text style={[styles.th, styles.colCategory]}>CATEGORY</Text>
            <Text style={[styles.th, styles.colProgress]}>PROGRESS</Text>
            <Text style={[styles.th, styles.colDateOrDays]}>
              {mode === 'completed' ? 'CLOSED ON' : 'DAYS LEFT'}
            </Text>
            <Text style={[styles.th, styles.colStatus]}>STATUS</Text>
          </View>

          {/* Body Rows */}
          {plans.map((plan, index) => {
            const meta = getPlanPresentation(plan, mode);
            const isLast = index === plans.length - 1;
            const daysLeft =
              plan.days_remaining === undefined || plan.days_remaining < 0
                ? 0
                : plan.days_remaining;
            const badgeBg =
              mode === 'completed'
                ? `${meta.accentColor}20`
                : meta.isCompletedStatus
                ? '#DCFCE7'
                : '#E6F4F6';
            const badgeText =
              mode === 'completed'
                ? meta.label
                : meta.isCompletedStatus
                ? 'Completed'
                : 'Active';

            return (
              <TouchableOpacity
                key={plan._id}
                activeOpacity={0.7}
                style={[styles.dataRow, !isLast && styles.dataRowBorder]}
                onPress={() => onPress(plan)}>
                <View style={[styles.cell, styles.colPatient, styles.patientCell]}>
                  <PlanAvatar uri={plan.patient_image} mode={mode} size={32} />
                  <Text style={styles.patientNameText} numberOfLines={2}>
                    {plan.patient_name || 'Unknown Patient'}
                  </Text>
                </View>

                <View style={[styles.cell, styles.colPlan]}>
                  <Text style={styles.cellText} numberOfLines={2}>
                    {plan.therapy_name || '—'}
                  </Text>
                </View>

                <View style={[styles.cell, styles.colCategory]}>
                  <Text style={styles.cellText} numberOfLines={2}>
                    {plan.patient_therapy_category || plan.category || '—'}
                  </Text>
                </View>

                <View style={[styles.cell, styles.colProgress]}>
                  <View style={styles.progressHeader}>
                    {mode === 'completed' ? (
                      <Text
                        style={[
                          styles.progressOutcomeLabel,
                          {color: meta.accentColor},
                        ]}
                        numberOfLines={1}>
                        {meta.label}
                      </Text>
                    ) : null}
                    <Text style={styles.progressPctText}>{meta.progress}%</Text>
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
                </View>

                <View style={[styles.cell, styles.colDateOrDays]}>
                  <Text style={styles.cellText} numberOfLines={1}>
                    {mode === 'completed'
                      ? formatPlanDateDdMmYyyy(
                          plan.closure_date || plan.therapy_end,
                        )
                      : meta.isCompletedStatus
                      ? '-'
                      : String(daysLeft)}
                  </Text>
                </View>

                <View style={[styles.cell, styles.colStatus]}>
                  <View
                    style={[styles.statusPill, {backgroundColor: badgeBg}]}>
                    <Text
                      style={[styles.statusPillText, {color: meta.accentColor}]}
                      numberOfLines={1}>
                      {badgeText}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tableCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.03,
    shadowRadius: 5,
    elevation: 1,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1.5,
    borderBottomColor: '#F1F5F9',
    paddingVertical: 13,
  },
  th: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    paddingHorizontal: 12,
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
  },
  dataRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cell: {
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  colPatient: {
    width: 195,
  },
  colPlan: {
    width: 175,
  },
  colCategory: {
    width: 165,
  },
  colProgress: {
    width: 145,
  },
  colDateOrDays: {
    width: 124,
  },
  colStatus: {
    width: 124,
  },
  patientCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  patientNameText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  cellText: {
    fontSize: 13,
    color: '#1E293B',
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    gap: 6,
  },
  progressOutcomeLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressPctText: {
    fontSize: 11.5,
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
  statusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});

