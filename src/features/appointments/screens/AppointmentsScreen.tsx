/**
 * AppointmentsScreen (Sessions -> All Sessions & My Sessions)
 *
 * Mirrors Web `Appointments.tsx` (`/get/appointments`) and `MyAppointments.tsx` (`/myAppointments`):
 * - All Sessions: Multi-day schedule (`POST /get/appointments/dates`), initial 8-day window
 *   (`today - 2` .. `today + 5`), Load Previous (-7 days), Load More Days (+7 days), Jump to Today,
 *   day cards with `Conslt` badge, Video/Clinic icons, Status badges, WhatsApp Reminder
 *   (`POST /send/whatsapp/reminder`), and contextual `Start` / `Resume` / `Finish?` actions.
 * - My Sessions: Logged-in doctor's today schedule (`GET /appointments/getevents`), Today's Total /
 *   Completed / Upcoming KPI strip, timeline cards, `Join` CTA, and quick switch to All Sessions.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import BackTopTab from '@/components/common/BackTopTab';
import type {MainTabParamList} from '@/app/navigation/types';
import {
  getAppointmentsByDateRange,
  getMySessions,
  sendSessionWhatsAppReminder,
  type TherapySessionItem,
} from '../api/sessionsRepository';
import {
  formatLocalTime12h,
  getLocalDateString,
  isSessionTerminated,
} from '../utils/sessionConstants';
import {
  buildDayBucketsFromMap,
  canSendWhatsAppReminder,
  computeMySessionStats,
  filterMyTodaySessions,
  formatSessionDayDateLabel,
  formatSessionDayHeading,
  formatWhatsAppReminderError,
  getAdjacentSessionsDateWindow,
  getInitialSessionsDateWindow,
  getPrimaryActionType,
  getSessionCardStatusStyle,
  getSessionNavigationTarget,
  getWhatsAppRecipientName,
  mergeDayGroups,
  type SessionDayGroup,
} from '../utils/sessionsHelpers';

type SessionsTab = 'all' | 'my';
type SessionsRouteProp = RouteProp<MainTabParamList, 'Sessions'>;

export default function AppointmentsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<SessionsRouteProp>();

  const initialTabParam = route.params?.initialTab;
  const [activeTab, setActiveTab] = useState<SessionsTab>(
    initialTabParam === 'my' ? 'my' : 'all',
  );

  useEffect(() => {
    if (initialTabParam === 'all' || initialTabParam === 'my') {
      setActiveTab(initialTabParam);
      navigation.setParams({initialTab: undefined});
    }
  }, [initialTabParam, navigation]);

  const todayStr = getLocalDateString();

  // All Sessions state
  const [dayGroups, setDayGroups] = useState<SessionDayGroup[]>([]);
  const [loadedRange, setLoadedRange] = useState<{
    startDate: string;
    endDate: string;
  }>(() => getInitialSessionsDateWindow(todayStr));
  const [loadingAll, setLoadingAll] = useState(true);
  const [loadingPast, setLoadingPast] = useState(false);
  const [loadingFuture, setLoadingFuture] = useState(false);
  const [allError, setAllError] = useState('');

  // My Sessions state
  const [mySessions, setMySessions] = useState<TherapySessionItem[]>([]);
  const [loadingMy, setLoadingMy] = useState(false);
  const [myError, setMyError] = useState('');

  // Shared UI / Reminder state
  const [refreshing, setRefreshing] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [reminderTarget, setReminderTarget] =
    useState<TherapySessionItem | null>(null);
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(
    null,
  );

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const todaySectionYRef = useRef<number | null>(null);
  const hasAutoScrolledRef = useRef(false);

  const fetchAllSessionsRange = useCallback(
    async (
      startDate: string,
      endDate: string,
      mode: 'replace' | 'past' | 'future' = 'replace',
      silent = false,
    ) => {
      if (mode === 'replace' && !silent) {
        setLoadingAll(true);
      } else if (mode === 'past') {
        setLoadingPast(true);
      } else if (mode === 'future') {
        setLoadingFuture(true);
      }
      if (mode === 'replace') {
        setAllError('');
      }

      try {
        const res = await getAppointmentsByDateRange(startDate, endDate);
        const buckets = buildDayBucketsFromMap(
          startDate,
          endDate,
          res.appointmentsByDate,
        );

        if (mode === 'replace') {
          setDayGroups(buckets);
          setLoadedRange({startDate, endDate});
        } else {
          setDayGroups(prev => mergeDayGroups(prev, buckets, mode));
          setLoadedRange(prev => ({
            startDate: mode === 'past' ? startDate : prev.startDate,
            endDate: mode === 'future' ? endDate : prev.endDate,
          }));
        }
      } catch (err: any) {
        const msg =
          err?.response?.data?.message ||
          err?.response?.data?.error ||
          'Failed to load schedule sessions.';
        if (mode === 'replace') {
          setAllError(msg);
        } else {
          Alert.alert('Load Error', msg);
        }
      } finally {
        setLoadingAll(false);
        setLoadingPast(false);
        setLoadingFuture(false);
        setRefreshing(false);
      }
    },
    [],
  );

  const fetchMyToday = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingMy(true);
    }
    setMyError('');
    try {
      const list = await getMySessions();
      setMySessions(filterMyTodaySessions(list));
    } catch (err: any) {
      setMyError(
        err?.response?.data?.error ||
          err?.message ||
          'Failed to load today appointments.',
      );
    } finally {
      setLoadingMy(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (activeTab === 'all') {
        fetchAllSessionsRange(
          loadedRange.startDate,
          loadedRange.endDate,
          'replace',
          dayGroups.length > 0,
        );
      } else {
        fetchMyToday(mySessions.length > 0);
      }
    }, [
      activeTab,
      fetchAllSessionsRange,
      fetchMyToday,
      loadedRange.startDate,
      loadedRange.endDate,
      dayGroups.length,
      mySessions.length,
    ]),
  );

  useEffect(() => {
    if (!successBanner) return;
    const timer = setTimeout(() => setSuccessBanner(null), 3200);
    return () => clearTimeout(timer);
  }, [successBanner]);

  const scrollToToday = useCallback(() => {
    if (
      todaySectionYRef.current !== null &&
      scrollViewRef.current
    ) {
      scrollViewRef.current.scrollTo({
        y: Math.max(todaySectionYRef.current - 8, 0),
        animated: true,
      });
    }
  }, []);

  useEffect(() => {
    if (
      activeTab === 'all' &&
      !loadingAll &&
      !hasAutoScrolledRef.current &&
      todaySectionYRef.current !== null
    ) {
      hasAutoScrolledRef.current = true;
      setTimeout(scrollToToday, 60);
    }
  }, [activeTab, loadingAll, dayGroups.length, scrollToToday]);

  const handleLoadMore = (direction: 'past' | 'future') => {
    if (loadingPast || loadingFuture || loadingAll) return;
    const boundary =
      direction === 'past' ? loadedRange.startDate : loadedRange.endDate;
    const nextWindow = getAdjacentSessionsDateWindow(boundary, direction, 7);
    fetchAllSessionsRange(nextWindow.startDate, nextWindow.endDate, direction);
  };

  const onRefresh = () => {
    setRefreshing(true);
    if (activeTab === 'all') {
      const initial = getInitialSessionsDateWindow(getLocalDateString());
      fetchAllSessionsRange(initial.startDate, initial.endDate, 'replace', true);
    } else {
      fetchMyToday(true);
    }
  };

  const handleNavigateSession = (
    appointment: TherapySessionItem,
    trigger: 'card' | 'action' | 'join',
  ) => {
    const target = getSessionNavigationTarget(appointment, trigger);
    navigation.navigate(target.route, target.params);
  };

  const handleWhatsAppButtonPress = (appointment: TherapySessionItem) => {
    const targetId = appointment._id || appointment.id || '';
    if (!targetId.trim()) {
      Alert.alert('Error', 'Session ID is required.');
      return;
    }
    if (sendingReminderId) return;
    setReminderTarget(appointment);
  };

  const handleConfirmWhatsAppReminder = async () => {
    const target = reminderTarget;
    const targetId = target?._id || target?.id || '';
    if (!targetId.trim()) {
      setReminderTarget(null);
      Alert.alert('Error', 'Session ID is required.');
      return;
    }

    const recipientName = getWhatsAppRecipientName(target);
    setReminderTarget(null);
    setSendingReminderId(targetId);
    try {
      await sendSessionWhatsAppReminder(targetId);
      setSuccessBanner('WhatsApp reminder sent successfully');
      Alert.alert(
        'WhatsApp Reminder Sent',
        `WhatsApp reminder sent successfully to ${recipientName}!`,
      );
    } catch (err: any) {
      Alert.alert('Reminder Failed', formatWhatsAppReminderError(err));
    } finally {
      setSendingReminderId(null);
    }
  };

  const myStats = useMemo(() => computeMySessionStats(mySessions), [mySessions]);

  return (
    <View style={styles.screen}>
      <BackTopTab screenName="Sessions" />

      {successBanner && (
        <View style={styles.successToast}>
          <MaterialCommunityIcons
            name="check-circle-outline"
            size={18}
            color="#15803D"
          />
          <Text style={styles.successToastText}>{successBanner}</Text>
          <TouchableOpacity onPress={() => setSuccessBanner(null)}>
            <MaterialCommunityIcons name="close" size={16} color="#15803D" />
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        ref={scrollViewRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#0D6E7A']}
          />
        }>

        {/* Hero Header Card (matches Web All Appointments / Today's Appointments) */}
        <View style={styles.headerBanner}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerIconBox}>
              <MaterialCommunityIcons
                name="calendar-month-outline"
                size={20}
                color="#0D6E7A"
              />
            </View>
            <View style={styles.headerTextCol}>
              <Text style={styles.headerTitle}>
                {activeTab === 'all'
                  ? 'All Appointments'
                  : "Today's Appointments"}
              </Text>
              <Text style={styles.headerSubtitle}>
                {activeTab === 'all'
                  ? 'Manage your schedule efficiently'
                  : 'View and manage your scheduled appointments for today'}
              </Text>
            </View>
            {activeTab === 'all' && (
              <TouchableOpacity
                style={[styles.loadPrevBtn, loadingPast && styles.btnDisabled]}
                disabled={loadingPast}
                onPress={() => handleLoadMore('past')}>
                {loadingPast ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <MaterialCommunityIcons
                      name="skip-previous"
                      size={14}
                      color="#FFFFFF"
                    />
                    <Text style={styles.loadPrevBtnText}>Load Previous</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Sub-Tab Switcher: All Sessions | My Sessions */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'all' && styles.tabBtnActive]}
            onPress={() => setActiveTab('all')}>
            <MaterialCommunityIcons
              name="calendar-range"
              size={15}
              color={activeTab === 'all' ? '#0D6E7A' : '#64748B'}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'all' && styles.tabTextActive,
              ]}>
              All Sessions
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'my' && styles.tabBtnActive]}
            onPress={() => setActiveTab('my')}>
            <MaterialCommunityIcons
              name="calendar-today"
              size={15}
              color={activeTab === 'my' ? '#0D6E7A' : '#64748B'}
            />
            <Text
              style={[
                styles.tabText,
                activeTab === 'my' && styles.tabTextActive,
              ]}>
              My Sessions
            </Text>
          </TouchableOpacity>
        </View>

        {/* ======================= ALL SESSIONS TAB ======================= */}
        {activeTab === 'all' && (
          <>
            {loadingAll ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color="#0D6E7A" />
                <Text style={styles.centerText}>Loading Sessions...</Text>
              </View>
            ) : allError ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="alert-circle-outline"
                  size={34}
                  color="#DC2626"
                />
                <Text style={styles.emptyText}>{allError}</Text>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() =>
                    fetchAllSessionsRange(
                      loadedRange.startDate,
                      loadedRange.endDate,
                      'replace',
                    )
                  }>
                  <Text style={styles.retryBtnText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : dayGroups.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="calendar-blank-outline"
                  size={34}
                  color="#94A3B8"
                />
                <Text style={styles.emptyText}>
                  No appointments found in the selected range.
                </Text>
              </View>
            ) : (
              <>
                {dayGroups.map(day => {
                  const isToday = day.dateStr === todayStr;
                  const count = day.appointments.length;
                  return (
                    <View
                      key={day.dateStr}
                      style={styles.daySection}
                      onLayout={e => {
                        if (isToday) {
                          const y = e.nativeEvent.layout.y;
                          todaySectionYRef.current = y;
                          if (!hasAutoScrolledRef.current && scrollViewRef.current) {
                            hasAutoScrolledRef.current = true;
                            setTimeout(() => {
                              scrollViewRef.current?.scrollTo({
                                y: Math.max(y - 8, 0),
                                animated: true,
                              });
                            }, 60);
                          }
                        }
                      }}>
                      <View style={styles.dayHeaderCard}>
                        <Text
                          style={[
                            styles.dayTitle,
                            isToday && styles.dayTitleToday,
                          ]}>
                          {formatSessionDayHeading(day.dateStr, todayStr)}
                        </Text>
                        <View style={styles.dayHeaderRight}>
                          <View style={styles.countBadgePill}>
                            <Text style={styles.countBadgeText}>
                              {count} appointments
                            </Text>
                          </View>
                          <Text style={styles.dayMetaText}>
                            {formatSessionDayDateLabel(day.dateStr)}
                          </Text>
                        </View>
                      </View>

                      {count === 0 ? (
                        <View style={styles.emptyDayCard}>
                          <Text style={styles.emptyDayText}>
                            No appointments scheduled for this day.
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.dayCardsList}>
                          {day.appointments.map(appt => {
                            const typeStr = appt.therepy_type || 'In Clinic';
                            const isVideo = typeStr
                              .toLowerCase()
                              .includes('video');
                            const statusStyle = getSessionCardStatusStyle(
                              appt.status,
                            );
                            const actionType = getPrimaryActionType(
                              appt.status,
                              day.dateStr,
                              todayStr,
                            );
                            const showWhatsapp = canSendWhatsAppReminder(
                              appt.status,
                              day.dateStr,
                              todayStr,
                            );

                            return (
                              <TouchableOpacity
                                key={appt._id || appt.id}
                                style={styles.sessionCard}
                                activeOpacity={0.85}
                                onPress={() =>
                                  handleNavigateSession(appt, 'card')
                                }>
                                <View style={styles.cardTopRow}>
                                  <View style={styles.typeIconBox}>
                                    <MaterialCommunityIcons
                                      name={
                                        isVideo
                                          ? 'video-outline'
                                          : 'account-outline'
                                      }
                                      size={18}
                                      color="#0D6E7A"
                                    />
                                  </View>

                                  <View style={styles.cardTitleCol}>
                                    <View style={styles.timeRow}>
                                      <Text style={styles.timeText}>
                                        {formatLocalTime12h(
                                          appt.therepy_start_time,
                                        )}
                                      </Text>
                                      {appt.is_consultation ? (
                                        <View style={styles.consltBadge}>
                                          <Text style={styles.consltText}>
                                            Conslt
                                          </Text>
                                        </View>
                                      ) : null}
                                    </View>
                                    <Text
                                      style={styles.typeSubText}
                                      numberOfLines={1}>
                                      {typeStr}
                                    </Text>
                                  </View>

                                  <View
                                    style={[
                                      styles.statusPill,
                                      {backgroundColor: statusStyle.bg},
                                    ]}>
                                    <Text
                                      style={[
                                        styles.statusPillText,
                                        {color: statusStyle.fg},
                                      ]}>
                                      {statusStyle.label}
                                    </Text>
                                  </View>
                                </View>

                                <View style={styles.metaStrip}>
                                  <View style={styles.metaCell}>
                                    <Text style={styles.metaLabel}>
                                      PATIENT
                                    </Text>
                                    <Text
                                      style={styles.metaValue}
                                      numberOfLines={1}>
                                      {appt.patient_name || 'N/A'}
                                    </Text>
                                  </View>
                                  <View style={styles.metaDivider} />
                                  <View style={styles.metaCell}>
                                    <Text style={styles.metaLabel}>DOCTOR</Text>
                                    <Text
                                      style={styles.metaValue}
                                      numberOfLines={1}>
                                      {appt.doctor_name || 'N/A'}
                                    </Text>
                                  </View>
                                </View>

                                <View style={styles.cardFooter}>
                                  <Text style={styles.tapHintText}>
                                    {isSessionTerminated(appt.status)
                                      ? 'Tap to view details'
                                      : appt.plan_id
                                      ? 'Tap card to open plan'
                                      : 'Tap for details'}
                                  </Text>

                                  <View style={styles.cardActionsRow}>
                                    {showWhatsapp && (
                                      <TouchableOpacity
                                        style={styles.whatsappBtn}
                                        disabled={Boolean(sendingReminderId)}
                                        onPress={() =>
                                          handleWhatsAppButtonPress(appt)
                                        }>
                                        {sendingReminderId ===
                                        (appt._id || appt.id) ? (
                                          <ActivityIndicator
                                            size="small"
                                            color="#15803D"
                                          />
                                        ) : (
                                          <>
                                            <MaterialCommunityIcons
                                              name="whatsapp"
                                              size={15}
                                              color="#15803D"
                                            />
                                            <Text style={styles.whatsappBtnText}>
                                              Remind
                                            </Text>
                                          </>
                                        )}
                                      </TouchableOpacity>
                                    )}

                                    {actionType && (
                                      <TouchableOpacity
                                        style={[
                                          styles.primaryActionBtn,
                                          actionType === 'resume' &&
                                            styles.resumeBtn,
                                          actionType === 'finish' &&
                                            styles.finishBtn,
                                        ]}
                                        onPress={() =>
                                          handleNavigateSession(appt, 'action')
                                        }>
                                        <MaterialCommunityIcons
                                          name={
                                            actionType === 'finish'
                                              ? 'check-circle-outline'
                                              : actionType === 'resume'
                                              ? 'fast-forward'
                                              : 'play'
                                          }
                                          size={14}
                                          color="#FFFFFF"
                                        />
                                        <Text
                                          style={styles.primaryActionBtnText}>
                                          {actionType === 'finish'
                                            ? 'Finish?'
                                            : actionType === 'resume'
                                            ? 'Resume'
                                            : 'Start'}
                                        </Text>
                                      </TouchableOpacity>
                                    )}
                                  </View>
                                </View>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}

                <TouchableOpacity
                  style={[
                    styles.loadMoreBtn,
                    loadingFuture && styles.btnDisabled,
                  ]}
                  disabled={loadingFuture}
                  onPress={() => handleLoadMore('future')}>
                  {loadingFuture ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons
                        name="play"
                        size={14}
                        color="#FFFFFF"
                      />
                      <Text style={styles.loadMoreBtnText}>Load More Days</Text>
                    </>
                  )}
                </TouchableOpacity>
              </>
            )}
          </>
        )}

        {/* ======================= MY SESSIONS TAB ======================= */}
        {activeTab === 'my' && (
          <>
            {/* Stats Summary Card */}
            <View style={styles.summaryCard}>
              {[
                {
                  key: 'total',
                  value: myStats.total,
                  label: "Today's Total",
                },
                {
                  key: 'completed',
                  value: myStats.completed,
                  label: 'Completed',
                },
                {
                  key: 'upcoming',
                  value: myStats.upcoming,
                  label: 'Upcoming',
                },
              ].map((kpi, idx) => (
                <React.Fragment key={kpi.key}>
                  {idx > 0 ? <View style={styles.summaryDivider} /> : null}
                  <View style={styles.summaryCol}>
                    <Text style={styles.statNumber}>{kpi.value}</Text>
                    <Text style={styles.statLabel} numberOfLines={1}>
                      {kpi.label}
                    </Text>
                  </View>
                </React.Fragment>
              ))}
            </View>

            {loadingMy ? (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color="#007B8E" />
                <Text style={styles.centerText}>
                  Loading today&apos;s appointments...
                </Text>
              </View>
            ) : myError ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="alert-circle-outline"
                  size={34}
                  color="#DC2626"
                />
                <Text style={styles.emptyText}>{myError}</Text>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => fetchMyToday()}>
                  <Text style={styles.retryBtnText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : mySessions.length === 0 ? (
              <View style={styles.myEmptyCard}>
                <MaterialCommunityIcons
                  name="calendar-month"
                  size={40}
                  color="#4DA3B0"
                />
                <Text style={styles.myEmptyTitle}>
                  No appointments scheduled for today
                </Text>
                <Text style={styles.myEmptyText}>
                  Your appointments for today will appear here
                </Text>
              </View>
            ) : (
              <View style={styles.dayCardsList}>
                {mySessions.map(item => {
                  const statusStyle = getSessionCardStatusStyle(item.status);
                  const terminated = isSessionTerminated(item.status);

                  return (
                    <TouchableOpacity
                      key={item._id || item.id}
                      style={styles.mySessionCard}
                      activeOpacity={0.85}
                      onPress={() => handleNavigateSession(item, 'card')}>
                      {/* Timeline Left Column */}
                      <View style={styles.timelineCol}>
                        <Text style={styles.timelineStart}>
                          {formatLocalTime12h(item.therepy_start_time)}
                        </Text>
                        {item.therepy_end_time ? (
                          <Text style={styles.timelineEnd}>
                            {formatLocalTime12h(item.therepy_end_time)}
                          </Text>
                        ) : null}
                        <View
                          style={[
                            styles.timelineDot,
                            {backgroundColor: statusStyle.dot},
                          ]}
                        />
                      </View>

                      {/* Main Content */}
                      <View style={styles.myContentCol}>
                        <View style={styles.myHeaderRow}>
                          <View style={styles.myTitleRow}>
                            <MaterialCommunityIcons
                              name="stethoscope"
                              size={15}
                              color="#007B8E"
                            />
                            <Text style={styles.myTypeText} numberOfLines={1}>
                              {item.therepy_type || 'Therapy Session'}
                            </Text>
                            {item.is_consultation ? (
                              <View style={styles.consltBadge}>
                                <Text style={styles.consltText}>Conslt</Text>
                              </View>
                            ) : null}
                          </View>
                          <View
                            style={[
                              styles.statusPill,
                              {backgroundColor: statusStyle.bg},
                            ]}>
                            <Text
                              style={[
                                styles.statusPillText,
                                {color: statusStyle.fg},
                              ]}>
                              {statusStyle.label}
                            </Text>
                          </View>
                        </View>

                        {item.patient_name ? (
                          <View style={styles.myDetailRow}>
                            <MaterialCommunityIcons
                              name="account-outline"
                              size={14}
                              color="#64748B"
                            />
                            <Text style={styles.myDetailText} numberOfLines={1}>
                              {item.patient_name}
                            </Text>
                          </View>
                        ) : null}

                        {item.doctor_name ? (
                          <View style={styles.myDetailRow}>
                            <MaterialCommunityIcons
                              name="stethoscope"
                              size={14}
                              color="#64748B"
                            />
                            <Text style={styles.myDetailText} numberOfLines={1}>
                              {item.doctor_name}
                            </Text>
                          </View>
                        ) : null}

                        {item.therapy_reason ? (
                          <View style={styles.myDetailRow}>
                            <MaterialCommunityIcons
                              name="information-outline"
                              size={14}
                              color="#64748B"
                            />
                            <Text style={styles.myReasonText} numberOfLines={2}>
                              {item.therapy_reason}
                            </Text>
                          </View>
                        ) : null}

                        {!terminated && (
                          <View style={styles.myActionsRow}>
                            <TouchableOpacity
                              style={styles.joinBtn}
                              onPress={() =>
                                handleNavigateSession(item, 'join')
                              }>
                              <MaterialCommunityIcons
                                name="play"
                                size={14}
                                color="#FFFFFF"
                              />
                              <Text style={styles.joinBtnText}>Join</Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Floating Bottom Control: [All Sessions | Aftercare] on All tab, Switch FAB on My tab */}
      {activeTab === 'all' ? (
        <View pointerEvents="box-none" style={styles.floatingWrap}>
          <View style={styles.floatingCapsule}>
            <TouchableOpacity
              style={[styles.floatingBtn, styles.floatingBtnActive]}
              activeOpacity={0.85}
              onPress={() => setActiveTab('all')}>
              <Text style={[styles.floatingBtnText, styles.floatingBtnTextActive]}>
                All Sessions
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.floatingBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Followups')}>
              <Text style={styles.floatingBtnText}>Aftercare</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity
          style={styles.mySwapFab}
          activeOpacity={0.85}
          onPress={() => setActiveTab('all')}>
          <MaterialCommunityIcons
            name="swap-horizontal"
            size={24}
            color="#FFFFFF"
          />
        </TouchableOpacity>
      )}

      {/* WhatsApp Reminder Confirmation Modal */}
      <Modal
        visible={reminderTarget !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent={false}
        onRequestClose={() => setReminderTarget(null)}>
        <View style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setReminderTarget(null)}
          />
          <View style={styles.modalCard}>
            <View style={styles.waIconCircle}>
              <MaterialCommunityIcons
                name="whatsapp"
                size={28}
                color="#16A34A"
              />
            </View>
            <Text style={styles.modalTitle}>Send WhatsApp Reminder</Text>
            <Text style={styles.modalSubtitle}>
              Are you sure you want to send a WhatsApp reminder to{' '}
              <Text style={styles.modalBold}>
                {getWhatsAppRecipientName(reminderTarget)}
              </Text>
              ?
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setReminderTarget(null)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleConfirmWhatsAppReminder}>
                <Text style={styles.modalConfirmText}>Send Reminder</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#F1F5F9'},
  scroll: {flex: 1},
  scrollContent: {padding: 12, paddingBottom: 88, gap: 10},
  successToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: 12,
    marginTop: 10,
  },
  successToastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#166534',
  },
  headerBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerTopRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {flex: 1, gap: 2},
  headerTitle: {fontSize: 16.5, fontWeight: '800', color: '#0F172A'},
  headerSubtitle: {fontSize: 11.5, lineHeight: 16, color: '#64748B'},
  loadPrevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#0D6E7A',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 8,
  },
  loadPrevBtnText: {fontSize: 12, fontWeight: '700', color: '#FFFFFF'},
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
  },
  tabText: {fontSize: 12.5, fontWeight: '600', color: '#64748B'},
  tabTextActive: {color: '#0D6E7A', fontWeight: '700'},
  daySection: {gap: 8},
  dayHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
    borderLeftColor: '#0D6E7A',
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 2,
  },
  dayHeaderRight: {alignItems: 'flex-end', gap: 3},
  countBadgePill: {
    backgroundColor: '#E6F4F6',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  countBadgeText: {fontSize: 11, fontWeight: '700', color: '#0D6E7A'},
  dayTitle: {fontSize: 15, fontWeight: '800', color: '#0F172A'},
  dayTitleToday: {color: '#0D6E7A'},
  dayMetaText: {fontSize: 11.5, color: '#64748B', fontWeight: '500'},
  emptyDayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  emptyDayText: {fontSize: 12.5, color: '#94A3B8'},
  dayCardsList: {gap: 8},
  sessionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  cardTopRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  typeIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleCol: {flex: 1, gap: 2},
  timeRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  timeText: {fontSize: 14.5, fontWeight: '800', color: '#0F172A'},
  consltBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  consltText: {fontSize: 10, fontWeight: '700', color: '#B45309'},
  typeSubText: {fontSize: 12, color: '#64748B', fontWeight: '500'},
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusPillText: {fontSize: 11, fontWeight: '700'},
  metaStrip: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  metaCell: {flex: 1, gap: 2},
  metaDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 10,
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  metaValue: {fontSize: 13, fontWeight: '600', color: '#0F172A'},
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tapHintText: {flex: 1, fontSize: 11.5, color: '#94A3B8'},
  cardActionsRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  whatsappBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  whatsappBtnText: {fontSize: 12, fontWeight: '700', color: '#15803D'},
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0D6E7A',
  },
  resumeBtn: {backgroundColor: '#D97706'},
  finishBtn: {backgroundColor: '#F59E0B'},
  primaryActionBtnText: {fontSize: 12, fontWeight: '700', color: '#FFFFFF'},
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0D6E7A',
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 4,
  },
  loadMoreBtnText: {fontSize: 13.5, fontWeight: '700', color: '#FFFFFF'},
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 14,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 3,
  },
  summaryDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#E2E8F0',
  },
  statNumber: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 25,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  mySessionCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  timelineCol: {
    width: 72,
    alignItems: 'center',
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
    gap: 4,
  },
  timelineStart: {fontSize: 12.5, fontWeight: '800', color: '#0F172A'},
  timelineEnd: {fontSize: 11, color: '#64748B'},
  timelineDot: {width: 9, height: 9, borderRadius: 5, marginTop: 4},
  myContentCol: {flex: 1, gap: 6},
  myHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  myTitleRow: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6},
  myTypeText: {fontSize: 14.5, fontWeight: '700', color: '#0F172A'},
  myDetailRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  myDetailText: {fontSize: 13, fontWeight: '600', color: '#334155', flex: 1},
  myReasonText: {fontSize: 12, color: '#64748B', flex: 1},
  myActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 2,
  },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0D6E7A',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  joinBtnText: {fontSize: 12.5, fontWeight: '700', color: '#FFFFFF'},
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  centerText: {fontSize: 13, color: '#64748B'},
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  myEmptyCard: {
    backgroundColor: '#F2F9FA',
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(0, 123, 142, 0.28)',
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  myEmptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#007B8E',
    textAlign: 'center',
  },
  myEmptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  emptyText: {fontSize: 13, color: '#64748B', textAlign: 'center'},
  retryBtn: {
    backgroundColor: '#0D6E7A',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
  },
  retryBtnText: {fontSize: 13, fontWeight: '700', color: '#FFFFFF'},
  btnDisabled: {opacity: 0.55},
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    elevation: 8,
  },
  waIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17.5,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 18,
  },
  modalBold: {fontWeight: '700', color: '#0F172A'},
  modalActions: {flexDirection: 'row', gap: 10},
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {fontSize: 14, fontWeight: '600', color: '#334155'},
  modalConfirmBtn: {
    flex: 1.3,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {fontSize: 14, fontWeight: '700', color: '#FFFFFF'},
  floatingWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 14,
    alignItems: 'center',
  },
  floatingCapsule: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(188, 201, 198, 0.5)',
    padding: 5,
    gap: 4,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
  floatingBtn: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 24,
  },
  floatingBtnActive: {
    backgroundColor: '#0D6E7A',
  },
  floatingBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3D4947',
  },
  floatingBtnTextActive: {
    color: '#FFFFFF',
  },
  mySwapFab: {
    position: 'absolute',
    right: 16,
    bottom: 14,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 7,
  },
});
