import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import BackTopTab from '@/components/common/BackTopTab';
import {
  createFacilityLocation,
  getFacilityLocations,
  getOrganizationInfo,
  type FacilityLocationItem,
  type OrganizationInfo,
} from '@/features/settings/api/settingsRepository';

type ActiveTab = 'profile' | 'locations';

export default function OrganizationScreen() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('profile');

  const [orgInfo, setOrgInfo] = useState<OrganizationInfo | null>(null);
  const [locations, setLocations] = useState<FacilityLocationItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Add Location Modal
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [locName, setLocName] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locPhone, setLocPhone] = useState('');
  const [locPincode, setLocPincode] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [info, locs] = await Promise.all([
        getOrganizationInfo(),
        getFacilityLocations(),
      ]);
      setOrgInfo(info);
      setLocations(locs);
    } catch (err) {
      console.warn('Error loading organization details:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleCreateLocation = async () => {
    if (!locName.trim()) {
      Alert.alert('Required Field', 'Please enter a location or branch name.');
      return;
    }

    try {
      setSavingLocation(true);
      await createFacilityLocation({
        name: locName,
        address: locAddress,
        contactNumber: locPhone,
        pincode: locPincode,
      });
      Alert.alert('Success', `Location "${locName}" added.`);
      setAddModalVisible(false);
      setLocName('');
      setLocAddress('');
      setLocPhone('');
      setLocPincode('');
      loadData();
    } catch (err: any) {
      const msg = err?.response?.data?.msg || 'Failed to add location.';
      Alert.alert('Error', msg);
    } finally {
      setSavingLocation(false);
    }
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Organization Settings" />

      <View style={styles.body}>
        {/* Sub-tab switcher */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'profile' && styles.tabBtnActive,
            ]}
            onPress={() => setActiveTab('profile')}>
            <MaterialCommunityIcons
              name="domain"
              size={18}
              color={activeTab === 'profile' ? '#FFFFFF' : '#8E8E93'}
            />
            <Text
              style={[
                styles.tabBtnText,
                activeTab === 'profile' && styles.tabBtnTextActive,
              ]}>
              Clinic Profile
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabBtn,
              activeTab === 'locations' && styles.tabBtnActive,
            ]}
            onPress={() => setActiveTab('locations')}>
            <MaterialCommunityIcons
              name="map-marker-multiple-outline"
              size={18}
              color={activeTab === 'locations' ? '#FFFFFF' : '#8E8E93'}
            />
            <Text
              style={[
                styles.tabBtnText,
                activeTab === 'locations' && styles.tabBtnTextActive,
              ]}>
              Locations ({locations.length})
            </Text>
          </TouchableOpacity>
        </View>

        {loading && !refreshing ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.centerText}>Loading organization data...</Text>
          </View>
        ) : activeTab === 'profile' ? (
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
            {/* Header Hero Card */}
            <View style={styles.card}>
              <View style={styles.orgHeaderRow}>
                <View style={styles.orgAvatar}>
                  <MaterialCommunityIcons
                    name="hospital-building"
                    size={28}
                    color="#007B8E"
                  />
                </View>
                <View style={styles.orgMainInfo}>
                  <Text style={styles.orgName}>
                    {orgInfo?.name || 'HealTrack Rehab Clinic'}
                  </Text>
                  <Text style={styles.orgIndustry}>
                    {orgInfo?.industry || 'Addiction & Cognitive Rehabilitation'}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Registration / License:</Text>
                <Text style={styles.infoValue}>
                  {orgInfo?.registration_number || 'REG-HT-2026-904'}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Support Email:</Text>
                <Text style={styles.infoValue}>
                  {orgInfo?.email || 'contact@healtrack.ai'}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Contact Helpline:</Text>
                <Text style={styles.infoValue}>
                  {orgInfo?.phone || '+91 9145168279'}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Official Website:</Text>
                <Text style={styles.infoValue}>
                  {orgInfo?.website || 'https://rehab.healtrack.ai'}
                </Text>
              </View>

              {orgInfo?.address ? (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Headquarters:</Text>
                  <Text style={styles.infoValue}>{orgInfo.address}</Text>
                </View>
              ) : null}
            </View>

            {/* Accreditation Badge */}
            <View style={styles.card}>
              <View style={styles.accreditationRow}>
                <MaterialCommunityIcons
                  name="shield-check"
                  size={24}
                  color="#10B981"
                />
                <View style={styles.accreditationInfo}>
                  <Text style={styles.accreditationTitle}>
                    Verified Healthcare Provider
                  </Text>
                  <Text style={styles.accreditationSub}>
                    ISO & NABH compliant clinical documentation protocols enabled.
                  </Text>
                </View>
              </View>
            </View>
          </ScrollView>
        ) : (
          <>
            {/* Locations Tab */}
            <View style={styles.locationsHeaderRow}>
              <Text style={styles.locationsHeaderTitle}>
                Registered Campuses & Clinics
              </Text>
              <TouchableOpacity
                style={styles.addLocBtn}
                activeOpacity={0.8}
                onPress={() => setAddModalVisible(true)}>
                <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
                <Text style={styles.addLocBtnText}>Add Branch</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={locations}
              keyExtractor={(item, idx) => item._id || `loc-${idx}`}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor="#FFFFFF"
                />
              }
              renderItem={({item}) => (
                <View style={styles.card}>
                  <View style={styles.locCardHeader}>
                    <View style={styles.locIconBox}>
                      <MaterialCommunityIcons
                        name="map-marker-radius"
                        size={20}
                        color="#007B8E"
                      />
                    </View>
                    <View style={styles.locInfo}>
                      <Text style={styles.locName}>{item.name}</Text>
                      {item.address ? (
                        <Text style={styles.locAddress}>{item.address}</Text>
                      ) : null}
                    </View>
                  </View>

                  {item.contactNumber ? (
                    <View style={styles.locFooter}>
                      <MaterialCommunityIcons
                        name="phone-outline"
                        size={14}
                        color="#A0AEC0"
                      />
                      <Text style={styles.locFooterText}>
                        {item.contactNumber}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <MaterialCommunityIcons
                    name="map-marker-off"
                    size={52}
                    color="#1E1E1E"
                  />
                  <Text style={styles.emptyTitle}>No Locations Found</Text>
                  <Text style={styles.emptySubtitle}>
                    Add your clinic physical facilities and branches.
                  </Text>
                </View>
              }
            />
          </>
        )}
      </View>

      {/* ── Add Location Modal ── */}
      <Modal
        visible={addModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setAddModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Add Facility Location</Text>

            <Text style={styles.fieldLabel}>Branch / Campus Name *</Text>
            <TextInput
              style={styles.input}
              value={locName}
              onChangeText={setLocName}
              placeholder="e.g. South Rehabilitation Campus"
              placeholderTextColor="#777777"
            />

            <Text style={styles.fieldLabel}>Full Street Address</Text>
            <TextInput
              style={styles.input}
              value={locAddress}
              onChangeText={setLocAddress}
              placeholder="Building, street, landmark, city"
              placeholderTextColor="#777777"
            />

            <View style={styles.dualRow}>
              <View style={styles.dualBox}>
                <Text style={styles.fieldLabel}>Phone Number</Text>
                <TextInput
                  style={styles.input}
                  value={locPhone}
                  onChangeText={setLocPhone}
                  placeholder="+91..."
                  placeholderTextColor="#777777"
                />
              </View>

              <View style={styles.dualBox}>
                <Text style={styles.fieldLabel}>PIN Code</Text>
                <TextInput
                  style={styles.input}
                  value={locPincode}
                  onChangeText={setLocPincode}
                  placeholder="e.g. 411001"
                  placeholderTextColor="#777777"
                />
              </View>
            </View>

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setAddModalVisible(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalConfirmBtn}
                disabled={savingLocation}
                onPress={handleCreateLocation}>
                {savingLocation ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmText}>Save Location</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#007B8E',
  },
  body: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#1E1E1E',
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 8,
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: '#007B8E',
  },
  tabBtnText: {
    fontSize: 13,
    color: '#8E8E93',
    fontWeight: '600',
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 48,
  },
  card: {
    backgroundColor: '#1E1E1E',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  orgHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  orgAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#13353A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  orgMainInfo: {
    flex: 1,
  },
  orgName: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  orgIndustry: {
    fontSize: 12,
    color: '#A0AEC0',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#2A2A2A',
    marginVertical: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  infoLabel: {
    fontSize: 13,
    color: '#A0AEC0',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
    maxWidth: '60%',
    textAlign: 'right',
  },
  accreditationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  accreditationInfo: {
    flex: 1,
  },
  accreditationTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  accreditationSub: {
    fontSize: 12,
    color: '#A0AEC0',
    marginTop: 2,
  },
  locationsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  locationsHeaderTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  addLocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#007B8E',
  },
  addLocBtnText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  listContent: {
    paddingBottom: 48,
  },
  locCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  locIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#13353A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  locInfo: {
    flex: 1,
  },
  locName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  locAddress: {
    fontSize: 12,
    color: '#A0AEC0',
    marginTop: 2,
  },
  locFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
  },
  locFooterText: {
    fontSize: 12,
    color: '#A0AEC0',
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
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 60,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#E2E8F0',
    marginTop: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#1E1E1E',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#333333',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A0AEC0',
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#3D3D3D',
  },
  dualRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dualBox: {
    flex: 1,
  },
  modalButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  modalCancelBtn: {
    flex: 1,
    backgroundColor: '#2A2A2A',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    color: '#CCCCCC',
    fontWeight: '600',
  },
  modalConfirmBtn: {
    flex: 1,
    backgroundColor: '#007B8E',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalConfirmText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
});

