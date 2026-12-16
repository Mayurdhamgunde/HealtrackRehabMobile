import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {
  getClinicalDashboardData,
  type ClinicalDashboardData,
  type MetricTrend,
} from '@/features/analytics/api/analyticsRepository';
import SparklineAreaChart from '../components/SparklineAreaChart';

const TIMELINE_ROW_1 = [
  {id: 'today', label: 'Today'},
  {id: 'this_week', label: 'This Week'},
  {id: 'this_month', label: 'This Month'},
];

const TIMELINE_ROW_2 = [
  {id: 'this_year', label: 'This Year'},
  {id: 'custom', label: 'Custom Range'},
];

const REFERRAL_COLORS = [
  '#00A3B4',
  '#10B981',
  '#38BDF8',
  '#F59E0B',
  '#EF4444',
  '#A855F7',
  '#EC4899',
  '#64748B',
];

interface TrendBadgeProps {
  trend: MetricTrend | null;
}

const TrendBadge: React.FC<TrendBadgeProps> = ({trend}) => {
  if (!trend) {
    return null;
  }
  const isPos = trend.isPositive;
  const iconName = trend.isUp ? 'arrow-up' : 'arrow-down';
  const color = isPos ? '#10B981' : '#EF4444';
  const bgColor = isPos
    ? 'rgba(16, 185, 129, 0.18)'
    : 'rgba(239, 68, 68, 0.18)';

  return (
    <View style={[styles.trendBadge, {backgroundColor: bgColor}]}>
      <MaterialCommunityIcons name={iconName} size={13} color={color} />
      <Text style={[styles.trendBadgeText, {color}]}>{trend.value}%</Text>
    </View>
  );
};

export default function ClinicalAnalyticsScreen() {
  const [selectedTimeline, setSelectedTimeline] = useState('this_year');
  const [startDate, setStartDate] = useState('2026-01-01');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [calendarTarget, setCalendarTarget] = useState<'start' | 'end' | null>(
    null,
  );

  const [data, setData] = useState<ClinicalDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getClinicalDashboardData(
        selectedTimeline,
        startDate,
        endDate,
      );
      setData(res);
    } catch (err) {
      console.warn('Error fetching analytics data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedTimeline, startDate, endDate]);

  useEffect(() => {
    if (selectedTimeline !== 'custom') {
      fetchAnalytics();
    }
  }, [selectedTimeline, fetchAnalytics]);

  // Initial load
  useEffect(() => {
    fetchAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAnalytics();
  };

  const handleApplyCustom = () => {
    fetchAnalytics();
  };

  const totalPatients = data?.filteredPatients ?? 0;
  const planMetrics = data?.planMetrics;
  const demographics = data?.demographics ?? [];
  const ageGroups = data?.ageGroups ?? [];
  const referrals = data?.referrals ?? [];
  const topCities = data?.topCities ?? [];

  const maxAgeCount = Math.max(...ageGroups.map(a => a.count), 1);
  const totalDemoCount = Math.max(
    demographics.reduce((acc, curr) => acc + curr.count, 0),
    1,
  );
  const totalReferralCount = Math.max(
    referrals.reduce((acc, curr) => acc + curr.count, 0),
    1,
  );
  const maxCityCount = Math.max(...topCities.map(c => c.count), 1);

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Performance Analytics" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#FFFFFF"
          />
        }>
        {/* 2-Row Visible Timeline Filter Ribbon */}
        <View style={styles.timelineWrapper}>
          <View style={styles.timelineRow}>
            {TIMELINE_ROW_1.map(t => {
              const isSelected = selectedTimeline === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[
                    styles.timelineBtn,
                    isSelected && styles.timelineBtnActive,
                  ]}
                  onPress={() => setSelectedTimeline(t.id)}>
                  <Text
                    style={[
                      styles.timelineBtnText,
                      isSelected && styles.timelineBtnTextActive,
                    ]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.timelineRow}>
            {TIMELINE_ROW_2.map(t => {
              const isSelected = selectedTimeline === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[
                    styles.timelineBtn,
                    isSelected && styles.timelineBtnActive,
                  ]}
                  onPress={() => setSelectedTimeline(t.id)}>
                  {t.id === 'custom' && (
                    <MaterialCommunityIcons
                      name="calendar-range"
                      size={14}
                      color={isSelected ? '#FFFFFF' : '#8E8E93'}
                      style={styles.btnIcon}
                    />
                  )}
                  <Text
                    style={[
                      styles.timelineBtnText,
                      isSelected && styles.timelineBtnTextActive,
                    ]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Custom Date Range Card */}
        {selectedTimeline === 'custom' && (
          <View style={styles.customRangeCard}>
            <View style={styles.customDateRow}>
              <View style={styles.dateInputContainer}>
                <Text style={styles.dateInputLabel}>From</Text>
                <TouchableOpacity
                  style={styles.datePickerBtn}
                  onPress={() => setCalendarTarget('start')}>
                  <MaterialCommunityIcons
                    name="calendar-month-outline"
                    size={17}
                    color="#00A3B4"
                  />
                  <Text style={styles.datePickerBtnText}>{startDate}</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.dateToText}>to</Text>

              <View style={styles.dateInputContainer}>
                <Text style={styles.dateInputLabel}>To</Text>
                <TouchableOpacity
                  style={styles.datePickerBtn}
                  onPress={() => setCalendarTarget('end')}>
                  <MaterialCommunityIcons
                    name="calendar-month-outline"
                    size={17}
                    color="#00A3B4"
                  />
                  <Text style={styles.datePickerBtnText}>{endDate}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={styles.applyBtn}
              onPress={handleApplyCustom}>
              <MaterialCommunityIcons
                name="calendar-check"
                size={18}
                color="#FFFFFF"
              />
              <Text style={styles.applyBtnText}>Apply Custom Range</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Reusable Calendar Picker Modal */}
        <CalendarPickerModal
          visible={calendarTarget !== null}
          initialDate={calendarTarget === 'start' ? startDate : endDate}
          title={
            calendarTarget === 'start'
              ? 'Select Start Date'
              : 'Select End Date'
          }
          onSelectDate={selected => {
            if (calendarTarget === 'start') {
              setStartDate(selected);
            } else if (calendarTarget === 'end') {
              setEndDate(selected);
            }
          }}
          onClose={() => setCalendarTarget(null)}
        />

        {loading && !refreshing ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.centerText}>Aggregating clinic metrics...</Text>
          </View>
        ) : (
          <>
            {/* 1. PATIENTS (FILTERED) */}
            <View style={styles.metricCard}>
              <View style={styles.metricHeaderRow}>
                <MaterialCommunityIcons
                  name="account-group"
                  size={20}
                  color="#00A3B4"
                />
                <Text style={styles.metricTitle}>PATIENTS (FILTERED)</Text>
              </View>

              <View style={styles.metricValueRow}>
                <Text style={styles.metricBigNumber}>{totalPatients}</Text>
                <TrendBadge trend={data?.patientTrend ?? null} />
              </View>

              <SparklineAreaChart
                data={data?.patientTimeSeries ?? []}
                strokeColor={
                  data?.patientTrend?.isPositive ? '#10B981' : '#EF4444'
                }
                gradientId="grad-patients"
              />
            </View>

            {/* 2. PLAN DROPOUT RATE */}
            <View style={styles.metricCard}>
              <View style={styles.metricHeaderRow}>
                <MaterialCommunityIcons
                  name="alert-triangle-outline"
                  size={20}
                  color="#F59E0B"
                />
                <Text style={styles.metricTitle}>PLAN DROPOUT RATE</Text>
              </View>

              <View style={styles.metricValueRow}>
                <Text style={[styles.metricBigNumber, styles.textAmber]}>
                  {data?.dropoutRate ?? 0}%
                </Text>
                <TrendBadge trend={data?.dropoutTrend ?? null} />
              </View>

              <SparklineAreaChart
                data={data?.dropoutTimeSeries ?? []}
                strokeColor={
                  data?.dropoutTrend?.isPositive ? '#10B981' : '#EF4444'
                }
                gradientId="grad-dropout"
              />
            </View>

            {/* 3. ON-TIME COMPLETION */}
            <View style={styles.metricCard}>
              <View style={styles.metricHeaderRow}>
                <MaterialCommunityIcons
                  name="check-circle-outline"
                  size={20}
                  color="#10B981"
                />
                <Text style={styles.metricTitle}>ON-TIME COMPLETION</Text>
              </View>

              <View style={styles.metricValueRow}>
                <Text style={[styles.metricBigNumber, styles.textGreen]}>
                  {data?.onTimeRate ?? 0}%
                </Text>
                <TrendBadge trend={data?.onTimeTrend ?? null} />
              </View>

              <SparklineAreaChart
                data={data?.onTimeTimeSeries ?? []}
                strokeColor={
                  data?.onTimeTrend?.isPositive ? '#10B981' : '#EF4444'
                }
                gradientId="grad-ontime"
              />
            </View>

            {/* 4. Therapy Plan Metrics Breakdown Card */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <MaterialCommunityIcons
                  name="clipboard-text-outline"
                  size={20}
                  color="#00A3B4"
                />
                <Text style={styles.cardTitle}>Therapy Plan Metrics</Text>
              </View>

              <View style={styles.planMetricRow}>
                <Text style={styles.planMetricLabel}>Total Plans</Text>
                <View style={styles.planMetricValueBadge}>
                  <Text style={styles.planMetricValueText}>
                    {planMetrics?.totalPlans ?? 0}
                  </Text>
                </View>
              </View>

              <View style={styles.planMetricRow}>
                <Text style={styles.planMetricLabel}>Completed On Time</Text>
                <View style={[styles.planMetricValueBadge, styles.badgeGreen]}>
                  <Text style={[styles.planMetricValueText, styles.textGreen]}>
                    {planMetrics?.completedOnTime ?? 0}
                  </Text>
                </View>
              </View>

              <View style={styles.planMetricRow}>
                <Text style={styles.planMetricLabel}>Incomplete / Dropout</Text>
                <View style={[styles.planMetricValueBadge, styles.badgeAmber]}>
                  <Text style={[styles.planMetricValueText, styles.textAmber]}>
                    {planMetrics?.incompleteDropout ?? 0}
                  </Text>
                </View>
              </View>

              <View style={styles.planMetricRow}>
                <Text style={styles.planMetricLabel}>Exceeding Plans</Text>
                <View style={styles.planMetricValueBadge}>
                  <Text style={styles.planMetricValueText}>
                    {planMetrics?.exceedingPlans ?? 0}
                  </Text>
                </View>
              </View>
            </View>

            {/* 5. Marital Status Breakdown */}
            {demographics.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <MaterialCommunityIcons
                    name="chart-pie"
                    size={20}
                    color="#00A3B4"
                  />
                  <Text style={styles.cardTitle}>Marital Status Breakdown</Text>
                </View>

                {demographics.map((item, idx) => {
                  const percent = Math.round(
                    (item.count / totalDemoCount) * 100,
                  );
                  return (
                    <View key={idx} style={styles.barItem}>
                      <View style={styles.barHeader}>
                        <Text style={styles.barLabel}>{item.status}</Text>
                        <Text style={styles.barVal}>
                          {item.count} ({percent}%)
                        </Text>
                      </View>
                      <View style={styles.barBackground}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              width: `${percent}%`,
                              backgroundColor:
                                REFERRAL_COLORS[idx % REFERRAL_COLORS.length],
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* 6. Referral Sources Breakdown Card */}
            <View style={styles.card}>
              <View style={styles.cardTitleRow}>
                <MaterialCommunityIcons
                  name="share-variant"
                  size={20}
                  color="#00A3B4"
                />
                <Text style={styles.cardTitle}>Referral Sources</Text>
              </View>

              {referrals.length === 0 ? (
                <Text style={styles.emptyText}>
                  No referral source data recorded for this timeline.
                </Text>
              ) : (
                referrals.map((item, idx) => {
                  const percent = Math.round(
                    (item.count / totalReferralCount) * 100,
                  );
                  const color = REFERRAL_COLORS[idx % REFERRAL_COLORS.length];
                  return (
                    <View key={idx} style={styles.barItem}>
                      <View style={styles.barHeader}>
                        <View style={styles.referralLabelRow}>
                          <View
                            style={[
                              styles.legendDot,
                              {backgroundColor: color},
                            ]}
                          />
                          <Text style={styles.barLabel}>{item.source}</Text>
                        </View>
                        <Text style={styles.barVal}>
                          {item.count} ({percent}%)
                        </Text>
                      </View>
                      <View style={styles.barBackground}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              width: `${percent}%`,
                              backgroundColor: color,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            {/* 7. Age Distribution Breakdown */}
            {ageGroups.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <MaterialCommunityIcons
                    name="chart-bar"
                    size={20}
                    color="#00A3B4"
                  />
                  <Text style={styles.cardTitle}>Age Distribution</Text>
                </View>

                {ageGroups.map((item, idx) => {
                  const percent = Math.round((item.count / maxAgeCount) * 100);
                  return (
                    <View key={idx} style={styles.barItem}>
                      <View style={styles.barHeader}>
                        <Text style={styles.barLabel}>{item.range} years</Text>
                        <Text style={styles.barVal}>{item.count} patients</Text>
                      </View>
                      <View style={styles.barBackground}>
                        <View
                          style={[
                            styles.barFill,
                            styles.bgGreen,
                            {width: `${Math.max(percent, 8)}%`},
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* 8. Top Home Cities (Catchment Area) */}
            {topCities.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <MaterialCommunityIcons
                    name="map-marker-radius"
                    size={20}
                    color="#00A3B4"
                  />
                  <Text style={styles.cardTitle}>
                    Top Home Cities (Catchment Area)
                  </Text>
                </View>

                {topCities.map((item, idx) => {
                  const percent = Math.round(
                    (item.count / maxCityCount) * 100,
                  );
                  return (
                    <View key={idx} style={styles.barItem}>
                      <View style={styles.barHeader}>
                        <Text style={styles.barLabel}>
                          {item.city}
                          {item.state ? `, ${item.state}` : ''}
                        </Text>
                        <Text style={styles.barVal}>{item.count} patients</Text>
                      </View>
                      <View style={styles.barBackground}>
                        <View
                          style={[
                            styles.barFill,
                            styles.bgTeal,
                            {width: `${Math.max(percent, 8)}%`},
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#007B8E',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  timelineWrapper: {
    backgroundColor: '#1E1E1E',
    borderRadius: 12,
    padding: 6,
    marginBottom: 14,
    gap: 6,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 6,
  },
  timelineBtn: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  btnIcon: {
    marginRight: 2,
  },
  timelineBtnActive: {
    backgroundColor: '#007B8E',
  },
  timelineBtnText: {
    fontSize: 12,
    color: '#8E8E93',
    fontWeight: '600',
  },
  timelineBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  customRangeCard: {
    backgroundColor: '#1E1E1E',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  customDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  dateInputContainer: {
    flex: 1,
  },
  dateInputLabel: {
    fontSize: 11,
    color: '#94A3B8',
    marginBottom: 4,
    fontWeight: '500',
  },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#3E4C59',
    gap: 8,
  },
  datePickerBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  dateToText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 8,
    marginTop: 16,
  },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007B8E',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 8,
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  centerContainer: {
    paddingTop: 60,
    alignItems: 'center',
  },
  centerText: {
    color: '#FFFFFF',
    marginTop: 12,
    fontSize: 14,
  },
  metricCard: {
    backgroundColor: '#1E1E1E',
    borderRadius: 14,
    padding: 18,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  metricHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  metricTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#A0AEC0',
    letterSpacing: 0.5,
  },
  metricValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  metricBigNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  trendBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  textGreen: {
    color: '#10B981',
  },
  textAmber: {
    color: '#F59E0B',
  },
  card: {
    backgroundColor: '#1E1E1E',
    borderRadius: 14,
    padding: 18,
    marginBottom: 14,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  planMetricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  planMetricLabel: {
    fontSize: 14,
    color: '#E2E8F0',
    fontWeight: '500',
  },
  planMetricValueBadge: {
    backgroundColor: '#1E1E1E',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeGreen: {
    backgroundColor: '#0F3E2E',
  },
  badgeAmber: {
    backgroundColor: '#3E2A0F',
  },
  planMetricValueText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  barItem: {
    marginBottom: 14,
  },
  barHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  referralLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  barLabel: {
    fontSize: 13,
    color: '#E2E8F0',
  },
  barVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A0AEC0',
  },
  barBackground: {
    height: 8,
    backgroundColor: '#2A2A2A',
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: '#007B8E',
    borderRadius: 4,
  },
  bgGreen: {
    backgroundColor: '#10B981',
  },
  bgTeal: {
    backgroundColor: '#00A3B4',
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
});
