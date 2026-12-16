import React, {useCallback, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import type {RootStackParamList} from '@/app/navigation/types';
import {useAppSelector} from '@/app/store/hooks';
import BackTopTab from '@/components/common/BackTopTab';
import {formatShortDate} from '@/features/appointments/utils/sessionConstants';
import {
  type Department,
  getDepartments,
} from '@/features/patients/api/patientRepository';
import {
  type DoctorAssignedLocation,
  type DoctorAssignedPatient,
  type DoctorWebProfile,
  getDoctorAssignedPatients,
  getDoctorWebProfile,
} from '../api/doctorsRepository';
import {
  DAYS_OF_WEEK,
  formatDoctorPhoneDisplay,
  getDoctorFullName,
  getDoctorInitials,
  resolveDoctorDepartmentName,
} from '../utils/doctorHelpers';

type DetailTab = 'quickActions' | 'patients' | 'appointments';

function LocationScheduleCard({location}: {location: DoctorAssignedLocation}) {
  const [expanded, setExpanded] = useState(false);

  const activeDays = useMemo(
    () => DAYS_OF_WEEK.filter(day => location.working_hours?.[day]?.enabled),
    [location.working_hours],
  );

  return (
    <View style={styles.locCard}>
      <TouchableOpacity
        style={styles.locHeader}
        onPress={() => setExpanded(prev => !prev)}
        activeOpacity={0.75}>
        <View style={styles.locTitleGroup}>
          <Icon name="map-marker-outline" size={16} color="#007B8E" />
          <Text style={styles.locTitle} numberOfLines={1}>
            {location.location_name}
          </Text>
        </View>
        <View style={styles.locRightGroup}>
          <View
            style={
              location.is_active
                ? styles.locStatusActive
                : styles.locStatusInactive
            }>
            <Text
              style={
                location.is_active
                  ? styles.locStatusTextActive
                  : styles.locStatusTextInactive
              }>
              {location.is_active ? 'Active' : 'Inactive'}
            </Text>
          </View>
          <Icon
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color="#64748B"
          />
        </View>
      </TouchableOpacity>

      {expanded ? (
        <View style={styles.locBody}>
          {activeDays.length > 0 ? (
            activeDays.map(day => {
              const schedule = location.working_hours[day];
              return (
                <View key={day} style={styles.dayRow}>
                  <Text style={styles.dayText}>
                    {day.charAt(0).toUpperCase() + day.slice(1, 3)}
                  </Text>
                  <View style={styles.slotsWrap}>
                    {(schedule?.slots || []).map((slot, idx) => (
                      <View key={`${day}-${idx}`} style={styles.slotPill}>
                        <Text style={styles.slotPillText}>
                          {slot.start} - {slot.end}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={styles.locEmptyText}>No active schedule</Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

export default function DoctorDetailScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const user = useAppSelector(state => state.session.user);
  const route = useRoute<RouteProp<RootStackParamList, 'DoctorDetail'>>();
  const {doctorId} = route.params;

  const [doctor, setDoctor] = useState<DoctorWebProfile | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState<DetailTab>(
    user?.isAdmin ? 'quickActions' : 'patients',
  );

  const [patients, setPatients] = useState<DoctorAssignedPatient[]>([]);
  const [patientsLoading, setPatientsLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalPatientsCount, setTotalPatientsCount] = useState(0);

  const fetchAll = useCallback(
    async (page: number, signal?: AbortSignal, silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setPatientsLoading(true);

      const [deptRes, docRes, patRes] = await Promise.allSettled([
        getDepartments(),
        getDoctorWebProfile(doctorId, signal),
        getDoctorAssignedPatients(doctorId, page, 12, signal),
      ]);

      if (signal?.aborted) {
        return;
      }

      if (deptRes.status === 'fulfilled') {
        setDepartments(deptRes.value);
      }
      if (docRes.status === 'fulfilled') {
        setDoctor(docRes.value);
      }
      if (patRes.status === 'fulfilled') {
        setPatients(patRes.value.patients);
        setCurrentPage(patRes.value.currentPage);
        setTotalPages(patRes.value.totalPages);
        setTotalPatientsCount(patRes.value.totalCount);
      }

      setLoading(false);
      setPatientsLoading(false);
      setRefreshing(false);
    },
    [doctorId],
  );

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      fetchAll(currentPage, controller.signal);
      return () => controller.abort();
    }, [currentPage, fetchAll]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchAll(currentPage, undefined, true);
  }, [currentPage, fetchAll]);

  const handlePageChange = useCallback(
    (nextPage: number) => {
      setCurrentPage(nextPage);
      setPatientsLoading(true);
      getDoctorAssignedPatients(doctorId, nextPage, 12)
        .then(res => {
          setPatients(res.patients);
          setCurrentPage(res.currentPage);
          setTotalPages(res.totalPages);
          setTotalPatientsCount(res.totalCount);
        })
        .finally(() => setPatientsLoading(false));
    },
    [doctorId],
  );

  if (loading && !doctor) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Doctor Profile" />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading doctor details...</Text>
        </View>
      </View>
    );
  }

  if (!doctor) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="Doctor Profile" />
        <View style={styles.centerBox}>
          <Icon name="alert-circle-outline" size={40} color="#94A3B8" />
          <Text style={styles.emptyTitle}>Doctor profile not found.</Text>
        </View>
      </View>
    );
  }

  const fullName = getDoctorFullName(doctor);
  const initials = getDoctorInitials(
    doctor.doctor_first_name,
    doctor.doctor_last_name,
  );
  const departmentDisplay = resolveDoctorDepartmentName(doctor, departments);
  const activeLocations = (doctor.assigned_locations || []).filter(
    loc => loc.is_active,
  );
  const todayAppointments = doctor.todayAppointments || [];

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Doctor Profile" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: Math.max(insets.bottom + 24, 32)},
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={['#007B8E']}
            tintColor="#007B8E"
          />
        }>
        {/* Hero Profile Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            {doctor.doctors_photo ? (
              <Image
                source={{uri: doctor.doctors_photo}}
                style={styles.avatarImage}
              />
            ) : (
              <View style={styles.avatarBox}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            )}
            <View style={styles.heroMainCol}>
              <View style={styles.nameBadgeRow}>
                <Text style={styles.doctorName}>{fullName}</Text>
                {doctor.is_admin ? (
                  <View style={styles.adminPill}>
                    <Text style={styles.adminPillText}>ADMIN</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.contactRow}>
                <Icon name="email-outline" size={14} color="#64748B" />
                <Text style={styles.contactText} numberOfLines={1}>
                  {doctor.doctor_email}
                </Text>
              </View>

              <View style={styles.contactRow}>
                <Icon name="phone-outline" size={14} color="#64748B" />
                <Text style={styles.contactText}>
                  {formatDoctorPhoneDisplay(doctor.doctor_phone)}
                </Text>
              </View>
            </View>
          </View>

          {activeLocations.length > 0 ? (
            <View style={styles.locationsWrap}>
              <Text style={styles.locationsHeading}>PRACTICE LOCATIONS</Text>
              {activeLocations.map(loc => (
                <LocationScheduleCard key={loc.location_id} location={loc} />
              ))}
            </View>
          ) : null}
        </View>

        {/* 3-Card KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <View style={styles.kpiIconTeal}>
              <Icon name="account-group-outline" size={17} color="#007B8E" />
            </View>
            <Text style={styles.kpiLabel}>TOTAL PATIENTS</Text>
            <Text style={styles.kpiValue}>{totalPatientsCount}</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiIconGreen}>
              <Icon name="pulse" size={17} color="#15803D" />
            </View>
            <Text style={styles.kpiLabel}>STATUS</Text>
            <Text style={styles.kpiValue} numberOfLines={1}>
              {doctor.status
                ? doctor.status.charAt(0).toUpperCase() + doctor.status.slice(1)
                : 'N/A'}
            </Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiIconPurple}>
              <Icon name="briefcase-outline" size={17} color="#7E22CE" />
            </View>
            <Text style={styles.kpiLabel}>DEPARTMENT</Text>
            <Text style={styles.kpiValueSmall} numberOfLines={2}>
              {departmentDisplay !== 'Not Specified'
                ? departmentDisplay
                : doctor.organization_name || 'N/A'}
            </Text>
          </View>
        </View>

        {/* Tabs Track */}
        <View style={styles.tabsTrack}>
          {user?.isAdmin ? (
            <TouchableOpacity
              style={[
                styles.tabBtn,
                activeTab === 'quickActions' ? styles.tabBtnActive : undefined,
              ]}
              onPress={() => setActiveTab('quickActions')}>
              <Text
                style={[
                  styles.tabBtnText,
                  activeTab === 'quickActions'
                    ? styles.tabBtnTextActive
                    : undefined,
                ]}>
                Quick Actions
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'patients' ? styles.tabBtnActive : undefined,
            ]}
            onPress={() => setActiveTab('patients')}>
            <Text
              style={[
                styles.tabBtnText,
                activeTab === 'patients' ? styles.tabBtnTextActive : undefined,
              ]}>
              Assigned Patients
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'appointments' ? styles.tabBtnActive : undefined,
            ]}
            onPress={() => setActiveTab('appointments')}>
            <Text
              style={[
                styles.tabBtnText,
                activeTab === 'appointments'
                  ? styles.tabBtnTextActive
                  : undefined,
              ]}
              numberOfLines={1}>
              Today&apos;s Appts
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab Content */}
        {activeTab === 'quickActions' && user?.isAdmin ? (
          <View style={styles.tabCard}>
            <TouchableOpacity
              style={styles.updateProfileBtn}
              onPress={() =>
                navigation.navigate('EditDoctor', {doctorId: doctor._id})
              }
              activeOpacity={0.85}>
              <Icon name="account-edit-outline" size={19} color="#FFFFFF" />
              <Text style={styles.updateProfileBtnText}>Update Profile</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {activeTab === 'patients' ? (
          <View style={styles.tabCard}>
            {patientsLoading ? (
              <View style={styles.tabEmptyBox}>
                <ActivityIndicator size="small" color="#007B8E" />
                <Text style={styles.tabEmptyText}>Loading patients...</Text>
              </View>
            ) : patients.length > 0 ? (
              <View style={styles.itemsStack}>
                {patients.map(pat => (
                  <TouchableOpacity
                    key={pat._id}
                    style={styles.itemRowCard}
                    onPress={() =>
                      navigation.navigate('PatientDetail', {
                        patientId: pat._id,
                      })
                    }
                    activeOpacity={0.78}>
                    <View style={styles.itemIconTeal}>
                      <Icon name="account-outline" size={19} color="#007B8E" />
                    </View>
                    <View style={styles.itemMain}>
                      <Text style={styles.itemTitle} numberOfLines={1}>
                        {pat.full_name ||
                          `${pat.patient_first_name} ${pat.patient_last_name}`}
                      </Text>
                      <Text style={styles.itemSub} numberOfLines={1}>
                        {formatDoctorPhoneDisplay(pat.patient_phone)}
                        {pat.patient_email ? ` • ${pat.patient_email}` : ''}
                      </Text>
                      {pat.patient_registration_date ? (
                        <Text style={styles.itemDate}>
                          Registered:{' '}
                          {formatShortDate(pat.patient_registration_date)}
                        </Text>
                      ) : null}
                    </View>
                    <Icon name="chevron-right" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                ))}

                {totalPages > 1 ? (
                  <View style={styles.paginationRow}>
                    <Text style={styles.pageText}>
                      Page {currentPage} of {totalPages}
                    </Text>
                    <View style={styles.pageBtns}>
                      <TouchableOpacity
                        style={[
                          styles.pageArrow,
                          currentPage <= 1 ? styles.pageArrowDisabled : undefined,
                        ]}
                        disabled={currentPage <= 1}
                        onPress={() => handlePageChange(currentPage - 1)}>
                        <Icon
                          name="chevron-left"
                          size={18}
                          color={currentPage <= 1 ? '#CBD5E1' : '#334155'}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.pageArrow,
                          currentPage >= totalPages
                            ? styles.pageArrowDisabled
                            : undefined,
                        ]}
                        disabled={currentPage >= totalPages}
                        onPress={() => handlePageChange(currentPage + 1)}>
                        <Icon
                          name="chevron-right"
                          size={18}
                          color={
                            currentPage >= totalPages ? '#CBD5E1' : '#334155'
                          }
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={styles.tabEmptyBox}>
                <Icon name="account-group-outline" size={32} color="#94A3B8" />
                <Text style={styles.tabEmptyText}>
                  No patients assigned to this doctor yet.
                </Text>
              </View>
            )}
          </View>
        ) : null}

        {activeTab === 'appointments' ? (
          <View style={styles.tabCard}>
            {todayAppointments.length > 0 ? (
              <View style={styles.itemsStack}>
                {todayAppointments.map(appt => (
                  <View key={appt._id} style={styles.itemRowCard}>
                    <View style={styles.itemIconTeal}>
                      <Icon name="clock-outline" size={19} color="#007B8E" />
                    </View>
                    <View style={styles.itemMain}>
                      <Text style={styles.itemTitle}>{appt.patient_name}</Text>
                      <Text style={styles.itemSub}>{appt.therepy_type}</Text>
                    </View>
                    <Text style={styles.apptTime}>
                      {appt.therepy_start_time}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.tabEmptyBox}>
                <Icon name="calendar-blank-outline" size={32} color="#94A3B8" />
                <Text style={styles.tabEmptyText}>
                  No appointments scheduled for today.
                </Text>
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 12,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#475569',
    marginTop: 10,
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarImage: {
    width: 64,
    height: 64,
    borderRadius: 16,
  },
  avatarBox: {
    width: 64,
    height: 64,
    borderRadius: 16,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 22,
    fontWeight: '700',
    color: '#007B8E',
  },
  heroMainCol: {
    flex: 1,
    gap: 4,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  doctorName: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  adminPill: {
    backgroundColor: '#007B8E',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  adminPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactText: {
    flex: 1,
    fontSize: 13,
    color: '#475569',
  },
  locationsWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  locationsHeading: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  locCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  locHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  locTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  locRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  locStatusActive: {
    backgroundColor: '#DCFCE7',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  locStatusTextActive: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#15803D',
  },
  locStatusInactive: {
    backgroundColor: '#FEE2E2',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  locStatusTextInactive: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  locBody: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 6,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    width: 34,
  },
  slotsWrap: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 4,
  },
  slotPill: {
    backgroundColor: '#E6F4F6',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  slotPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#007B8E',
  },
  locEmptyText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kpiIconTeal: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  kpiIconGreen: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  kpiIconPurple: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  kpiLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.3,
  },
  kpiValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  kpiValueSmall: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  tabsTrack: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  tabBtnTextActive: {
    color: '#007B8E',
    fontWeight: '700',
  },
  tabCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  updateProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 12,
  },
  updateProfileBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  itemsStack: {
    gap: 8,
  },
  itemRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  itemIconTeal: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemMain: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  itemSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  itemDate: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  apptTime: {
    fontSize: 13,
    fontWeight: '700',
    color: '#007B8E',
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  pageText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
  pageBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  pageArrow: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageArrowDisabled: {
    opacity: 0.5,
  },
  tabEmptyBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  tabEmptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
});

