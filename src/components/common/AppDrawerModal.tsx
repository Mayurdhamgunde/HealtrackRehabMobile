import React, {useState} from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAppDispatch, useAppSelector} from '@/app/store/hooks';
import {signedOut} from '@/app/store/sessionSlice';
import {logout} from '@/features/auth/api/authRepository';

interface AppDrawerModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Shared slide-in sidebar drawer used by both `DashboardHeader` and `BackTopTab`.
 * Item ordering, labels, and expandable groups mirror Web `DoctorHealtrackai/src/components/sidebar.tsx`.
 */
export default function AppDrawerModal({visible, onClose}: AppDrawerModalProps) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const user = useAppSelector(state => state.session.user);
  const {width} = useWindowDimensions();

  const topInset = Math.max(insets.top, StatusBar.currentHeight || 0);
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 0;

  const [patientsExpanded, setPatientsExpanded] = useState(false);
  const [revenueExpanded, setRevenueExpanded] = useState(false);
  const [medicinesExpanded, setMedicinesExpanded] = useState(false);
  const [sessionsExpanded, setSessionsExpanded] = useState(false);
  const [groupsExpanded, setGroupsExpanded] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);

  const navigateScreen = (screenName: string, params?: any) => {
    onClose();
    navigation.navigate(screenName, params);
  };

  const navigateMainTab = (
    tabName: 'Home' | 'Sessions' | 'Patients',
    params?: any,
  ) => {
    onClose();
    navigation.navigate('Main', {screen: tabName, params});
  };

  const handleLogout = async () => {
    onClose();
    await logout();
    dispatch(signedOut());
  };

  const displayName = user?.name || 'Staff User';
  const roleName = user?.isAdmin ? 'Admin' : 'Staff';
  const photoUri = user?.doctorPhoto;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent>
      <View style={styles.modalOverlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />

        <View
          style={[
            styles.sidebar,
            {
              width: width * 0.76,
              marginTop: topInset,
              marginBottom: bottomInset,
            },
          ]}>
          {/* Header: Avatar, Name, Role, Close */}
          <View style={styles.sidebarHeader}>
            <View style={styles.userInfo}>
              {photoUri ? (
                <Image source={{uri: photoUri}} style={styles.sidebarAvatar} />
              ) : (
                <Image
                  source={require('@/assets/profile.png')}
                  style={styles.sidebarAvatar}
                />
              )}
              <View style={styles.userDetails}>
                <Text style={styles.userName} numberOfLines={1}>
                  {displayName}
                </Text>
                <Text style={styles.userRole}>{roleName}</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
              <Icon name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.menuScrollView}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.menuContainer}>
            {/* 1. Dashboard */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => navigateMainTab('Home')}>
              <Icon name="home-outline" size={22} color="#00A3B4" />
              <Text style={styles.drawerItemText}>Dashboard</Text>
            </TouchableOpacity>

            {/* 2. Patients (Expandable) */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => setPatientsExpanded(prev => !prev)}>
              <Icon name="account-multiple-outline" size={22} color="#00A3B4" />
              <Text style={[styles.drawerItemText, styles.flexOne]}>Patients</Text>
              <Icon
                name={patientsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#94A3B8"
              />
            </TouchableOpacity>

            {patientsExpanded && (
              <View style={styles.subMenuList}>
                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() => navigateScreen('AddPatient')}>
                  <Icon name="account-plus-outline" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>Register Patient</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() =>
                    navigateMainTab('Patients', {initialTab: 'my'})
                  }>
                  <Icon name="account-outline" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>My Patients</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() =>
                    navigateMainTab('Patients', {initialTab: 'all'})
                  }>
                  <Icon
                    name="account-multiple-check-outline"
                    size={18}
                    color="#00A3B4"
                  />
                  <Text style={styles.subMenuItemText}>Active Patients</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() =>
                    navigateMainTab('Patients', {initialTab: 'discharged'})
                  }>
                  <Icon
                    name="account-arrow-right-outline"
                    size={18}
                    color="#00A3B4"
                  />
                  <Text style={styles.subMenuItemText}>Discharged Patients</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 3. Active Plans */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => navigateScreen('ActivePlans')}>
              <Icon name="clipboard-text-outline" size={22} color="#00A3B4" />
              <Text style={styles.drawerItemText}>Active Plans</Text>
            </TouchableOpacity>

            {/* 4. Medication Round */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => navigateScreen('MedicationRound')}>
              <Icon name="clipboard-check-outline" size={22} color="#00A3B4" />
              <Text style={styles.drawerItemText}>Medication Round</Text>
            </TouchableOpacity>

            {/* 5. Follow-ups */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => navigateScreen('Followups')}>
              <Icon name="calendar-check-outline" size={22} color="#00A3B4" />
              <Text style={styles.drawerItemText}>Follow-ups</Text>
            </TouchableOpacity>

            {/* 6. Revenue (Admin Only, Expandable) */}
            {user?.isAdmin && (
              <>
                <TouchableOpacity
                  style={styles.drawerItem}
                  onPress={() => setRevenueExpanded(prev => !prev)}>
                  <Icon name="wallet-outline" size={22} color="#00A3B4" />
                  <Text style={[styles.drawerItemText, styles.flexOne]}>
                    Revenue
                  </Text>
                  <Icon
                    name={revenueExpanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color="#94A3B8"
                  />
                </TouchableOpacity>

                {revenueExpanded && (
                  <View style={styles.subMenuList}>
                    <TouchableOpacity
                      style={styles.subMenuItem}
                      onPress={() => navigateScreen('Packages')}>
                      <Icon
                        name="package-variant-closed"
                        size={18}
                        color="#00A3B4"
                      />
                      <Text style={styles.subMenuItemText}>Packages</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.subMenuItem}
                      onPress={() => navigateScreen('PatientPayment')}>
                      <Icon name="currency-inr" size={18} color="#00A3B4" />
                      <Text style={styles.subMenuItemText}>Payments</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}

            {/* 7. Medicines (Expandable) */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => setMedicinesExpanded(prev => !prev)}>
              <Icon name="pill" size={22} color="#00A3B4" />
              <Text style={[styles.drawerItemText, styles.flexOne]}>
                Medicines
              </Text>
              <Icon
                name={medicinesExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#94A3B8"
              />
            </TouchableOpacity>

            {medicinesExpanded && (
              <View style={styles.subMenuList}>
                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() =>
                    navigateScreen('MedicinesHub', {initialTab: 'drugs'})
                  }>
                  <Icon name="pill" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>List</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() =>
                    navigateScreen('MedicinesHub', {initialTab: 'templates'})
                  }>
                  <Icon name="file-document-outline" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>Templates</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 8. Sessions (Expandable) */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => setSessionsExpanded(prev => !prev)}>
              <Icon name="calendar-month-outline" size={22} color="#00A3B4" />
              <Text style={[styles.drawerItemText, styles.flexOne]}>
                Sessions
              </Text>
              <Icon
                name={sessionsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#94A3B8"
              />
            </TouchableOpacity>

            {sessionsExpanded && (
              <View style={styles.subMenuList}>
                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() =>
                    navigateMainTab('Sessions', {initialTab: 'all'})
                  }>
                  <Icon name="calendar-range" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>All Sessions</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() =>
                    navigateMainTab('Sessions', {initialTab: 'my'})
                  }>
                  <Icon name="calendar-today" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>My Sessions</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 9. Groups (Expandable) */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => setGroupsExpanded(prev => !prev)}>
              <Icon name="layers-outline" size={22} color="#00A3B4" />
              <Text style={[styles.drawerItemText, styles.flexOne]}>Groups</Text>
              <Icon
                name={groupsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#94A3B8"
              />
            </TouchableOpacity>

            {groupsExpanded && (
              <View style={styles.subMenuList}>
                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() => navigateScreen('CreateGroupSession')}>
                  <Icon name="account-group-outline" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>Group Session</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() => navigateScreen('GroupsHub')}>
                  <Icon name="presentation" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>Lecture Session</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 10. All Doctors */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => navigateScreen('AllDoctors')}>
              <Icon name="doctor" size={22} color="#00A3B4" />
              <Text style={styles.drawerItemText}>All Doctors</Text>
            </TouchableOpacity>

            {/* 11. Performance Report */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => navigateScreen('ClinicalAnalytics')}>
              <Icon name="chart-box-outline" size={22} color="#00A3B4" />
              <Text style={styles.drawerItemText}>Performance Report</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            {/* 11. Settings (Expandable, mirrors Web Settings group) */}
            <TouchableOpacity
              style={styles.drawerItem}
              onPress={() => setSettingsExpanded(prev => !prev)}>
              <Icon name="cog-outline" size={22} color="#00A3B4" />
              <Text style={[styles.drawerItemText, styles.flexOne]}>
                Settings
              </Text>
              <Icon
                name={settingsExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#94A3B8"
              />
            </TouchableOpacity>

            {settingsExpanded && (
              <View style={styles.subMenuList}>
                {user?.isAdmin && (
                  <TouchableOpacity
                    style={styles.subMenuItem}
                    onPress={() => navigateScreen('OrganizationSettings')}>
                    <Icon name="domain" size={18} color="#00A3B4" />
                    <Text style={styles.subMenuItemText}>Organization</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() => navigateScreen('Notifications')}>
                  <Icon name="bell-outline" size={18} color="#00A3B4" />
                  <Text style={styles.subMenuItemText}>Notifications</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.subMenuItem}
                  onPress={() => navigateScreen('AssessmentsList')}>
                  <Icon
                    name="clipboard-list-outline"
                    size={18}
                    color="#00A3B4"
                  />
                  <Text style={styles.subMenuItemText}>Assessment List</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 12. User Logs (Admin Only) */}
            {user?.isAdmin && (
              <TouchableOpacity
                style={styles.drawerItem}
                onPress={() => navigateScreen('UserLogs')}>
                <Icon
                  name="shield-account-outline"
                  size={22}
                  color="#00A3B4"
                />
                <Text style={styles.drawerItemText}>User Logs</Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          <View style={styles.bottomSection}>
            <TouchableOpacity style={styles.drawerItem} onPress={handleLogout}>
              <Icon name="logout" size={22} color="#EF4444" />
              <Text style={[styles.drawerItemText, styles.logoutText]}>
                Log Out
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  sidebar: {
    backgroundColor: '#1E1E1E',
    borderTopLeftRadius: 30,
    borderBottomLeftRadius: 30,
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
    overflow: 'hidden',
    elevation: 20,
    shadowColor: '#000000',
    shadowOffset: {width: -6, height: 0},
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  menuScrollView: {
    flex: 1,
  },
  sidebarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 18,
    marginBottom: 6,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  sidebarAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#38383A',
  },
  userDetails: {
    marginLeft: 12,
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  userRole: {
    fontSize: 13,
    color: '#9CA3AF',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  menuContainer: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  divider: {
    height: 1,
    backgroundColor: '#333333',
    marginVertical: 10,
    marginHorizontal: 12,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  drawerItemText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#FFFFFF',
    marginLeft: 14,
  },
  flexOne: {
    flex: 1,
  },
  subMenuList: {
    paddingLeft: 24,
    paddingBottom: 4,
  },
  subMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  subMenuItemText: {
    fontSize: 14,
    color: '#D1D5DB',
    marginLeft: 12,
    fontWeight: '500',
  },
  bottomSection: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: '#333333',
    marginTop: 'auto',
  },
  logoutText: {
    color: '#EF4444',
    fontWeight: '600',
  },
});

