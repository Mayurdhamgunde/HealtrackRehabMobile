import React, {useCallback, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAppSelector} from '@/app/store/hooks';
import BackTopTab from '@/components/common/BackTopTab';
import {
  type Department,
  getDepartments,
} from '@/features/patients/api/patientRepository';
import {
  type DoctorListItem,
  getAllDoctors,
} from '../api/doctorsRepository';
import {
  formatDoctorPhoneDisplay,
  getDoctorFullName,
  getDoctorInitials,
  resolveDoctorDepartmentName,
  sortDoctorsAdminFirst,
} from '../utils/doctorHelpers';

type ViewMode = 'card' | 'compact';

export default function AllDoctorsScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const user = useAppSelector(state => state.session.user);

  const [doctors, setDoctors] = useState<DoctorListItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('card');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDoctors = useCallback(
    async (signal?: AbortSignal, silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const [deptRes, docsRes] = await Promise.allSettled([
          getDepartments(),
          getAllDoctors(signal),
        ]);

        if (signal?.aborted) {
          return;
        }

        if (deptRes.status === 'fulfilled') {
          setDepartments(deptRes.value);
        }
        if (docsRes.status === 'fulfilled') {
          setDoctors(sortDoctorsAdminFirst(docsRes.value));
        }
      } catch (err: any) {
        if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          console.warn('Error fetching doctors list:', err);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [],
  );

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      loadDoctors(controller.signal);
      return () => controller.abort();
    }, [loadDoctors]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    loadDoctors(undefined, true);
  }, [loadDoctors]);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return doctors;
    }
    return doctors.filter(doc =>
      getDoctorFullName(doc).toLowerCase().includes(q),
    );
  }, [doctors, searchQuery]);

  const adminCount = useMemo(
    () => doctors.filter(d => d.is_admin).length,
    [doctors],
  );
  const staffCount = Math.max(0, doctors.length - adminCount);

  const renderDoctorCard = useCallback(
    ({item}: {item: DoctorListItem}) => {
      const fullName = getDoctorFullName(item);
      const initials = getDoctorInitials(
        item.doctor_first_name,
        item.doctor_last_name,
      );
      const deptName = resolveDoctorDepartmentName(item, departments);
      const phoneLabel = formatDoctorPhoneDisplay(item.doctor_phone);

      if (viewMode === 'compact') {
        return (
          <TouchableOpacity
            style={styles.compactRow}
            activeOpacity={0.78}
            onPress={() =>
              navigation.navigate('DoctorDetail', {doctorId: item._id})
            }>
            {item.doctors_photo ? (
              <Image
                source={{uri: item.doctors_photo}}
                style={styles.compactAvatarImg}
              />
            ) : (
              <View style={styles.compactAvatarBox}>
                <Icon name="doctor" size={18} color="#FFFFFF" />
              </View>
            )}
            <View style={styles.compactInfo}>
              <Text style={styles.compactName} numberOfLines={1}>
                {fullName}
              </Text>
              <Text style={styles.compactSub} numberOfLines={1}>
                {deptName} • {phoneLabel}
              </Text>
            </View>
            <View
              style={
                item.is_admin ? styles.roleBadgeAdmin : styles.roleBadgeDoctor
              }>
              <Text
                style={
                  item.is_admin
                    ? styles.roleBadgeTextAdmin
                    : styles.roleBadgeTextDoctor
                }>
                {item.is_admin ? 'ADMIN' : 'DOCTOR'}
              </Text>
            </View>
          </TouchableOpacity>
        );
      }

      return (
        <TouchableOpacity
          style={styles.doctorCard}
          activeOpacity={0.82}
          onPress={() =>
            navigation.navigate('DoctorDetail', {doctorId: item._id})
          }>
          <View style={styles.cardHeaderRow}>
            {item.doctors_photo ? (
              <Image
                source={{uri: item.doctors_photo}}
                style={styles.avatarImage}
              />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            )}
            <View style={styles.cardTitleCol}>
              <Text style={styles.doctorName} numberOfLines={1}>
                {fullName}
              </Text>
              <Text style={styles.doctorDept} numberOfLines={1}>
                {deptName.toUpperCase()}
              </Text>
            </View>
            <View
              style={
                item.is_admin ? styles.roleBadgeAdmin : styles.roleBadgeDoctor
              }>
              <Text
                style={
                  item.is_admin
                    ? styles.roleBadgeTextAdmin
                    : styles.roleBadgeTextDoctor
                }>
                {item.is_admin ? 'ADMIN' : 'DOCTOR'}
              </Text>
            </View>
          </View>

          <View style={styles.metaList}>
            <View style={styles.metaRow}>
              <Icon name="phone-outline" size={14} color="#007B8E" />
              <Text style={styles.metaText} numberOfLines={1}>
                {phoneLabel}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Icon name="email-outline" size={14} color="#007B8E" />
              <Text style={styles.metaText} numberOfLines={1}>
                {item.doctor_email || '-'}
              </Text>
            </View>
            <View style={styles.metaRow}>
              <Icon name="office-building-outline" size={14} color="#007B8E" />
              <Text style={styles.metaText} numberOfLines={1}>
                {item.organization_name || '-'}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [departments, navigation, viewMode],
  );

  const listHeader = useMemo(
    () => (
      <View style={styles.headerStack}>
        {/* Hero Banner Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroLeft}>
            <View style={styles.heroTitleRow}>
              <Icon name="doctor" size={20} color="#007B8E" />
              <Text style={styles.heroTitle}>Our Doctors</Text>
            </View>
            <Text style={styles.heroSubtitle}>
              Browse care providers, departments, and contact details across your clinic.
            </Text>
          </View>
          {user?.isAdmin ? (
            <TouchableOpacity
              style={styles.registerBtn}
              onPress={() => navigation.navigate('DoctorRegister')}
              activeOpacity={0.85}>
              <Icon name="plus" size={16} color="#FFFFFF" />
              <Text style={styles.registerBtnText}>Register</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* 2x2 Minimal KPI Grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <View style={styles.statIconTeal}>
              <Icon name="doctor" size={18} color="#007B8E" />
            </View>
            <View style={styles.statTextCol}>
              <Text style={styles.statLabel}>TOTAL DOCTORS</Text>
              <Text style={styles.statValue}>{doctors.length}</Text>
            </View>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconPurple}>
              <Icon name="shield-account-outline" size={18} color="#7E22CE" />
            </View>
            <View style={styles.statTextCol}>
              <Text style={styles.statLabel}>ADMIN</Text>
              <Text style={styles.statValue}>{adminCount}</Text>
            </View>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconGreen}>
              <Icon name="account-group-outline" size={18} color="#15803D" />
            </View>
            <View style={styles.statTextCol}>
              <Text style={styles.statLabel}>CLINICAL STAFF</Text>
              <Text style={styles.statValue}>{staffCount}</Text>
            </View>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconAmber}>
              <Icon name="layers-outline" size={18} color="#B45309" />
            </View>
            <View style={styles.statTextCol}>
              <Text style={styles.statLabel}>DEPARTMENTS</Text>
              <Text style={styles.statValue}>{departments.length}</Text>
            </View>
          </View>
        </View>

        {/* Search & Layout Toggle Card */}
        <View style={styles.searchCard}>
          <View style={styles.searchBox}>
            <Icon name="magnify" size={18} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                <Icon name="close-circle" size={18} color="#94A3B8" />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            style={styles.viewToggleBtn}
            onPress={() =>
              setViewMode(prev => (prev === 'card' ? 'compact' : 'card'))
            }
            activeOpacity={0.75}>
            <Icon
              name={viewMode === 'card' ? 'format-list-bulleted' : 'view-grid-outline'}
              size={20}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>
      </View>
    ),
    [
      adminCount,
      departments.length,
      doctors.length,
      navigation,
      searchQuery,
      staffCount,
      user?.isAdmin,
      viewMode,
    ],
  );

  return (
    <View style={styles.container}>
      <BackTopTab screenName="All Doctors" />

      {loading && !refreshing ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading doctors...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredDoctors}
          keyExtractor={item => item._id}
          renderItem={renderDoctorCard}
          ListHeaderComponent={listHeader}
          contentContainerStyle={[
            styles.listContent,
            {paddingBottom: Math.max(insets.bottom + 20, 28)},
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={['#007B8E']}
              tintColor="#007B8E"
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Icon name="account-search-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>
                No doctors found matching your search.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 10,
  },
  headerStack: {
    gap: 10,
    marginBottom: 2,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  heroLeft: {
    flex: 1,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  heroSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 3,
    lineHeight: 17,
  },
  registerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007B8E',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 4,
  },
  registerBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statCard: {
    width: '48.8%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  statIconTeal: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statIconPurple: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statIconGreen: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statIconAmber: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statTextCol: {
    flex: 1,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 1,
  },
  searchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  viewToggleBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doctorCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  avatarImage: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  avatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cardTitleCol: {
    flex: 1,
  },
  doctorName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  doctorDept: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#007B8E',
    marginTop: 2,
    letterSpacing: 0.3,
  },
  roleBadgeAdmin: {
    backgroundColor: '#F3E8FF',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  roleBadgeTextAdmin: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#7E22CE',
  },
  roleBadgeDoctor: {
    backgroundColor: '#E6F4F6',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  roleBadgeTextDoctor: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#007B8E',
  },
  metaList: {
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    flex: 1,
    fontSize: 13,
    color: '#475569',
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  compactAvatarImg: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  compactAvatarBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactInfo: {
    flex: 1,
  },
  compactName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  compactSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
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
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 8,
    textAlign: 'center',
  },
});

