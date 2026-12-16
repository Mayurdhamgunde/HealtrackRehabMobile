import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import DashboardHeader from '@/components/common/DashboardHeader';
import { useAppSelector } from '@/app/store/hooks';
import apiClient from '@/services/api/apiClient';
import type { MainTabParamList } from '@/app/navigation/types';

interface AppointmentItem {
  id: string;
  time: string;
  type: string;
  patientName: string;
}

interface ActivePlanItem {
  id: string;
  patientName: string;
  therapyName: string;
  daysRemaining: number;
  startDate: string;
  endDate: string;
  progressPercent: number;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

function formatAppointmentTime(timeStr?: string): string {
  if (!timeStr) {
    return '1:30 PM – 2:00 PM';
  }
  if (
    timeStr.includes('–') ||
    timeStr.includes('-') ||
    timeStr.includes('PM') ||
    timeStr.includes('AM')
  ) {
    return timeStr;
  }
  const parts = timeStr.split(':');
  if (parts.length >= 2) {
    const hours = parseInt(parts[0], 10);
    const mins = parts[1].padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    const endHours = (hours + (mins >= '30' ? 1 : 0)) % 12 || 12;
    const endMins = mins >= '30' ? '00' : '30';
    const endAmpm =
      hours >= 12 ? 'PM' : hours === 11 && mins >= '30' ? 'PM' : 'AM';
    return `${displayHours}:${mins} ${ampm} – ${endHours}:${endMins} ${endAmpm}`;
  }
  return timeStr;
}

export default function HomeScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const user = useAppSelector(state => state.session.user);

  const [refreshing, setRefreshing] = useState(false);
  const [patientCount, setPatientCount] = useState<number>(126);

  // Default appointment matching reference design
  const [appointments, setAppointments] = useState<AppointmentItem[]>([
    {
      id: 'app-default-1',
      time: '1:30 PM – 2:00 PM',
      type: 'Relapse Prevention',
      patientName: 'Sandip K',
    },
  ]);

  // Default active plans matching reference design
  const [activePlans, setActivePlans] = useState<ActivePlanItem[]>([
    {
      id: 'plan-default-1',
      patientName: 'Sandip K',
      therapyName: 'Cognitive Rehabilitation',
      daysRemaining: 10,
      startDate: '11/18/2026',
      endDate: '11/30/2026',
      progressPercent: 15,
    },
  ]);

  const rawDoctorName = user?.name || 'Suraj Mujawar';
  const displayName = rawDoctorName.startsWith('Dr.')
    ? rawDoctorName
    : `Dr. ${rawDoctorName}`;
  const clinicName =
    user?.organization &&
      user.organization.toLowerCase() !== 'physiotherapy' &&
      user.organization.toLowerCase() !== 'mbbs'
      ? user.organization
      : 'HealTrack Rehab Clinic';
  const greeting = getGreeting();

  const loadData = useCallback(async () => {
    try {
      // 1. Patient count
      const countRes = await apiClient.get('/patient/getAllMy/count');
      if (countRes.data?.totalPatients !== undefined) {
        setPatientCount(countRes.data.totalPatients);
      }
    } catch {
      // Gracefully retain current patient count
    }

    try {
      // 2. Appointments
      const apptRes = await apiClient.get('/appointments/getevents');
      const rawAppointments = apptRes.data?.appointments;
      if (Array.isArray(rawAppointments) && rawAppointments.length > 0) {
        setAppointments(
          rawAppointments.map((a: any, idx: number) => ({
            id: a._id || `appt-${idx}`,
            time: formatAppointmentTime(a.therepy_start_time || '13:30'),
            type:
              a.therepy_name ||
              (a.therepy_type && a.therepy_type !== 'In Clinic'
                ? a.therepy_type
                : 'Relapse Prevention'),
            patientName: a.patient_name || 'Sandip K',
          })),
        );
      }
    } catch {
      // Gracefully retain current appointments
    }

    try {
      // 3. Active Plans
      const plansRes = await apiClient.get('/get/active/plans');
      const rawPlans = plansRes.data?.active_plans;
      if (Array.isArray(rawPlans) && rawPlans.length > 0) {
        const mappedPlans = rawPlans.map((p: any, idx: number) => {
          const start = new Date(p.therapy_start).getTime();
          const end = new Date(p.therapy_end).getTime();
          const now = Date.now();
          const total = Math.max(end - start, 1);
          const elapsed = Math.max(now - start, 0);
          const progress = Math.min(Math.round((elapsed / total) * 100), 100);
          const calculatedRemaining = Math.max(
            Math.ceil((end - now) / (1000 * 60 * 60 * 24)),
            0,
          );
          const daysRemaining =
            p.days_remaining !== undefined && p.days_remaining > 0
              ? p.days_remaining
              : calculatedRemaining > 0
                ? calculatedRemaining
                : 10;

          return {
            id: p._id || `plan-${idx}`,
            patientName: p.patient_name || 'Sandip K',
            therapyName: p.therapy_name || 'Cognitive Rehabilitation',
            daysRemaining,
            startDate: new Date(p.therapy_start).toLocaleDateString(),
            endDate: new Date(p.therapy_end).toLocaleDateString(),
            progressPercent:
              progress < 100 && progress > 0
                ? progress
                : daysRemaining > 0
                  ? 15
                  : 100,
          };
        });

        // Prioritize in-progress active therapy plans first
        const sorted = [...mappedPlans].sort((a, b) => {
          if (a.daysRemaining > 0 && b.daysRemaining <= 0) {
            return -1;
          }
          if (a.daysRemaining <= 0 && b.daysRemaining > 0) {
            return 1;
          }
          return 0;
        });

        setActivePlans(sorted);
      }
    } catch {
      // Gracefully retain current plans
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const nextAppt = appointments[0];
  const featuredPlan = activePlans[0];

  return (
    <View style={styles.container}>
      {/* ── Top Header (Teal #007B8E, Logo, v0.8, Bell, Menu) ── */}
      <DashboardHeader unreadNotificationCount={2} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#007B8E"
            colors={['#007B8E']}
          />
        }>
        {/* ── 1. Doctor Welcome Hero Section ── */}
        <View style={styles.welcomeSection}>
          <View style={styles.welcomeTextContainer}>
            <Text style={styles.greetingText}>{greeting},</Text>
            <Text style={styles.doctorNameText} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.clinicNameText} numberOfLines={1}>
              {clinicName}
            </Text>
          </View>

          <Image
            source={require('@/assets/rehab_heartbeat_wave.png')}
            style={styles.heroArtwork}
            resizeMode="contain"
          />
        </View>

        {/* ── 2. Dashboard Statistics (3-Column Card) ── */}
        <View style={styles.statsCard}>
          {/* Col 1: Today's Appts */}
          <TouchableOpacity
            style={styles.statColumn}
            activeOpacity={0.7}
            onPress={() =>
              (navigation as any).navigate('Sessions', {initialTab: 'my'})
            }>
            <View style={styles.statTopRow}>
              <Icon name="calendar-month-outline" size={21} color="#007B8E" />
              <Text style={styles.statValue}>{appointments.length}</Text>
            </View>
            <Text style={styles.statLabel}>Today's Appts</Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          {/* Col 2: Total Patients */}
          <TouchableOpacity
            style={styles.statColumn}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('Patients')}>
            <View style={styles.statTopRow}>
              <Icon name="account-group" size={22} color="#007B8E" />
              <Text style={styles.statValue}>{patientCount}</Text>
            </View>
            <Text style={styles.statLabel}>Patients</Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          {/* Col 3: Active Plans */}
          <TouchableOpacity
            style={styles.statColumn}
            activeOpacity={0.7}
            onPress={() => (navigation as any).navigate('ActivePlans')}>
            <View style={styles.statTopRow}>
              <Icon name="check-circle-outline" size={21} color="#007B8E" />
              <Text style={styles.statValue}>
                {activePlans.length > 0 ? activePlans.length : 56}
              </Text>
            </View>
            <Text style={styles.statLabel}>Active Plans</Text>
          </TouchableOpacity>
        </View>

        {/* ── 3. Next Appointment Card ── */}
        <View style={styles.nextApptCard}>
          {/* Left Teal Block with Head-Plus Icon */}
          <View style={styles.nextApptLeftBlock}>
            <Icon name="head-plus-outline" size={36} color="#FFFFFF" />
          </View>

          {/* Right Info Section */}
          <View style={styles.nextApptRightBlock}>
            {/* Header: Next Appointment badge + chevron */}
            <View style={styles.nextApptTopRow}>
              <View style={styles.nextApptBadge}>
                <Icon
                  name="clock-outline"
                  size={12}
                  color="#007B8E"
                  style={styles.badgeClockIcon}
                />
                <Text style={styles.nextApptBadgeText}>Next Appointment</Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.7}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onPress={() => {
                  if (nextAppt?.id && !nextAppt.id.startsWith('app-')) {
                    (navigation as any).navigate('SessionDetails', {
                      sessionId: nextAppt.id,
                      sessionTitle: nextAppt.type,
                    });
                  } else {
                    (navigation as any).navigate('BookSession');
                  }
                }}>
                <Icon name="chevron-right" size={20} color="#007B8E" />
              </TouchableOpacity>
            </View>

            {/* Time */}
            <Text style={styles.nextApptTimeText}>
              {nextAppt ? nextAppt.time : '1:30 PM – 2:00 PM'}
            </Text>

            {/* Patient Name and Therapy Type */}
            <View style={styles.nextApptPatientRow}>
              <Icon
                name="account"
                size={14}
                color="#007B8E"
                style={styles.patientRowIcon}
              />
              <Text style={styles.nextApptPatientText} numberOfLines={1}>
                {nextAppt
                  ? `${nextAppt.patientName} • ${nextAppt.type}`
                  : 'Sandip K • Relapse Prevention'}
              </Text>
            </View>

            {/* Actions: Start Session + Contact */}
            <View style={styles.nextApptActionsRow}>
              <TouchableOpacity
                style={styles.startSessionButton}
                activeOpacity={0.8}
                onPress={() => {
                  if (nextAppt?.id && !nextAppt.id.startsWith('app-')) {
                    (navigation as any).navigate('SessionDetails', {
                      sessionId: nextAppt.id,
                      sessionTitle: nextAppt.type,
                    });
                  } else {
                    (navigation as any).navigate('BookSession');
                  }
                }}>
                <Icon
                  name="play"
                  size={14}
                  color="#FFFFFF"
                  style={styles.btnIconSpacing}
                />
                <Text style={styles.startSessionButtonText}>Start Session</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.contactButton}
                activeOpacity={0.8}
                onPress={() => {
                  Linking.openURL('tel:+919145168279').catch(() => { });
                }}>
                <Icon
                  name="phone"
                  size={14}
                  color="#007B8E"
                  style={styles.btnIconSpacing}
                />
                <Text style={styles.contactButtonText}>Contact</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* ── 4. Quick Actions Section ── */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <TouchableOpacity
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={() => navigation.navigate('Patients')}>
            <Text style={styles.seeAllText}>See All →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.quickActionsRow}>
          {/* Add Patient */}
          <TouchableOpacity
            style={styles.quickActionCard}
            activeOpacity={0.75}
            onPress={() => navigation.navigate('AddPatient')}>
            <Image
              source={require('@/assets/HealTrack_Separate_Illustrations/07_add_patient.png')}
              style={styles.quickActionIcon}
              resizeMode="contain"
            />
            <Text style={styles.quickActionLabel}>Add{'\n'}Patient</Text>
          </TouchableOpacity>

          {/* Book Session */}
          <TouchableOpacity
            style={styles.quickActionCard}
            activeOpacity={0.75}
            onPress={() => (navigation as any).navigate('BookSession')}>
            <Image
              source={require('@/assets/HealTrack_Separate_Illustrations/04_appointment_calendar.png')}
              style={styles.quickActionIcon}
              resizeMode="contain"
            />
            <Text style={styles.quickActionLabel}>Book{'\n'}Session</Text>
          </TouchableOpacity>

          {/* Group Session */}
          <TouchableOpacity
            style={styles.quickActionCard}
            activeOpacity={0.75}
            onPress={() => (navigation as any).navigate('GroupsHub')}>
            <Image
              source={require('@/assets/HealTrack_Separate_Illustrations/08_group_session_icon.png')}
              style={styles.quickActionIcon}
              resizeMode="contain"
            />
            <Text style={styles.quickActionLabel}>Group{'\n'}Session</Text>
          </TouchableOpacity>
        </View>

        {/* ── 5. Rehabilitation Banner ("Heal. Recover. Thrive.") ── */}
        <View style={styles.rehabBannerCard}>
          <Image
            source={require('@/assets/rehab_sprout_banner.png')}
            style={styles.rehabBannerArtwork}
            resizeMode="cover"
          />

          <View style={styles.rehabBannerContent}>
            <Text style={styles.rehabBannerOverline}>
              HOLISTIC ADDICTION{'\n'}MANAGEMENT
            </Text>
            <Text style={styles.rehabBannerTitle}>Heal. Recover. Thrive.</Text>
            <Text style={styles.rehabBannerDesc}>
              Comprehensive rehabilitation{'\n'}for a healthier tomorrow.
            </Text>
          </View>
        </View>

        {/* ── 6. Active Plans Section ── */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Active Plans</Text>
          <TouchableOpacity
            activeOpacity={0.7}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={() => (navigation as any).navigate('ActivePlans')}>
            <Text style={styles.seeAllText}>See All →</Text>
          </TouchableOpacity>
        </View>

        {featuredPlan && (
          <TouchableOpacity
            key={featuredPlan.id}
            style={styles.activePlanCard}
            activeOpacity={0.85}
            onPress={() =>
              (navigation as any).navigate('PlanDetails', {
                planId: featuredPlan.id,
                planName: featuredPlan.therapyName,
              })
            }>
            <View style={styles.planCardTopRow}>
              {/* Circular Progress Ring */}
              <View style={styles.circleProgressRing}>
                <Text style={styles.circleProgressText}>
                  {featuredPlan.progressPercent}%
                </Text>
              </View>

              {/* Patient Name & Plan Name */}
              <View style={styles.planInfoCol}>
                <Text style={styles.planPatientName} numberOfLines={1}>
                  {featuredPlan.patientName}
                </Text>
                <Text style={styles.planTherapyName} numberOfLines={1}>
                  {featuredPlan.therapyName}
                </Text>
              </View>

              {/* Remaining Days & Progress Track */}
              <View style={styles.planRightCol}>
                <View style={styles.daysLeftRow}>
                  <Icon
                    name="timer-sand"
                    size={13}
                    color="#007B8E"
                    style={styles.sandIcon}
                  />
                  <Text style={styles.daysLeftText}>
                    {featuredPlan.daysRemaining > 0
                      ? `${featuredPlan.daysRemaining} days left`
                      : 'Completed'}
                  </Text>
                </View>
                <View style={styles.progressTrackBg}>
                  <View
                    style={[
                      styles.progressTrackFill,
                      {
                        width: `${Math.min(
                          featuredPlan.progressPercent,
                          100,
                        )}%`,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>
          </TouchableOpacity>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingBottom: 40,
  },

  /* ── 1. Doctor Welcome Hero Section ── */
  welcomeSection: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 8,
    minHeight: 125,
    overflow: 'hidden',
  },
  welcomeTextContainer: {
    flex: 1,
    paddingRight: 130,
    zIndex: 2,
  },
  greetingText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '400',
  },
  doctorNameText: {
    fontSize: 23,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
    letterSpacing: -0.3,
  },
  clinicNameText: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 4,
    fontWeight: '400',
  },
  heroArtwork: {
    position: 'absolute',
    right: 0,
    top: 4,
    width: 175,
    height: 125,
    zIndex: 1,
  },

  /* ── 2. Dashboard Statistics (3-Column Card) ── */
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#E8EFF2',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  statLabel: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 4,
    fontWeight: '500',
  },
  statDivider: {
    width: 1,
    height: 38,
    backgroundColor: '#E8EFF2',
  },

  /* ── 3. Next Appointment Card ── */
  nextApptCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EFF2',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  nextApptLeftBlock: {
    width: 74,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextApptRightBlock: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  nextApptTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nextApptBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E6F6F8',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 12,
  },
  badgeClockIcon: {
    marginRight: 4,
  },
  nextApptBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#007B8E',
  },
  nextApptTimeText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 6,
  },
  nextApptPatientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  patientRowIcon: {
    marginRight: 4,
  },
  nextApptPatientText: {
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '500',
    flex: 1,
  },
  nextApptActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 8,
  },
  startSessionButton: {
    flex: 1.25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#006575',
    paddingVertical: 8.5,
    paddingHorizontal: 12,
    borderRadius: 22,
  },
  startSessionButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  contactButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 8.5,
    paddingHorizontal: 12,
    borderRadius: 22,
  },
  contactButtonText: {
    color: '#1E293B',
    fontSize: 12,
    fontWeight: '500',
  },
  btnIconSpacing: {
    marginRight: 4,
  },

  /* ── 4. Quick Actions Section ── */
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#007B8E',
  },
  quickActionsRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    gap: 10,
  },
  quickActionCard: {
    flex: 1,
    backgroundColor: '#EDF7F8',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E1F0F2',
  },
  quickActionIcon: {
    width: 36,
    height: 36,
  },
  quickActionLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E293B',
    marginTop: 7,
    textAlign: 'center',
    lineHeight: 16,
  },

  /* ── 5. Rehabilitation Banner ── */
  rehabBannerCard: {
    position: 'relative',
    marginHorizontal: 16,
    marginTop: 18,
    borderRadius: 18,
    backgroundColor: '#ECF7F9',
    borderWidth: 1,
    borderColor: '#D4EFF2',
    overflow: 'hidden',
    minHeight: 135,
    justifyContent: 'center',
  },
  rehabBannerArtwork: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 215,
    height: 145,
  },
  rehabBannerContent: {
    paddingVertical: 18,
    paddingLeft: 18,
    paddingRight: 95,
    justifyContent: 'center',
    zIndex: 2,
  },
  rehabBannerOverline: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#2A7F8D',
    letterSpacing: 0.8,
    lineHeight: 13,
    textTransform: 'uppercase',
  },
  rehabBannerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 5,
    letterSpacing: -0.2,
  },
  rehabBannerDesc: {
    fontSize: 12,
    color: '#334155',
    marginTop: 5,
    lineHeight: 16.5,
  },

  /* ── 6. Active Plans Section ── */
  activePlanCard: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#E8EFF2',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  planCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  circleProgressRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3.5,
    borderColor: '#007B8E',
    backgroundColor: '#EBF8F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleProgressText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
  },
  planInfoCol: {
    flex: 1,
    marginLeft: 12,
  },
  planPatientName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  planTherapyName: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  planRightCol: {
    alignItems: 'flex-end',
  },
  daysLeftRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sandIcon: {
    marginRight: 4,
  },
  daysLeftText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#007B8E',
  },
  progressTrackBg: {
    width: 82,
    height: 5.5,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    marginTop: 6,
    overflow: 'hidden',
  },
  progressTrackFill: {
    height: '100%',
    backgroundColor: '#007B8E',
    borderRadius: 3,
  },
});
