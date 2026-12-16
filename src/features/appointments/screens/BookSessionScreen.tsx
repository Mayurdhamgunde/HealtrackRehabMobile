import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import BackTopTab from '@/components/common/BackTopTab';
import {useAppSelector} from '@/app/store/hooks';
import {
  createTherapySession,
  getAllDoctors,
  getClinicLocations,
  getPatientPlans,
  type DoctorItem,
} from '@/features/appointments/api/sessionsRepository';
import type {RootStackParamList} from '@/app/navigation/types';

const SESSION_TYPES = [
  {id: 'In Clinic', label: 'In Clinic', icon: 'hospital-building'},
  {id: 'Video Consultation', label: 'Video Call', icon: 'video'},
  {id: 'Home Visit', label: 'Home Visit', icon: 'home'},
];

const TIME_SLOTS = [
  {start: '09:00', end: '09:45', label: '09:00 AM'},
  {start: '10:00', end: '10:45', label: '10:00 AM'},
  {start: '11:00', end: '11:45', label: '11:00 AM'},
  {start: '12:00', end: '12:45', label: '12:00 PM'},
  {start: '13:30', end: '14:15', label: '01:30 PM'},
  {start: '14:30', end: '15:15', label: '02:30 PM'},
  {start: '15:30', end: '16:15', label: '03:30 PM'},
  {start: '16:30', end: '17:15', label: '04:30 PM'},
  {start: '17:30', end: '18:15', label: '05:30 PM'},
  {start: '18:30', end: '19:15', label: '06:30 PM'},
];

export default function BookSessionScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'BookSession'>>();
  const params = route.params || {};

  const currentUser = useAppSelector(state => state.session.user);

  // Form states
  const [patientId, setPatientId] = useState(params.patientId || '');
  const [patientName, setPatientName] = useState(params.patientName || '');
  const [sessionType, setSessionType] = useState('In Clinic');

  // Available data lists
  const [plans, setPlans] = useState<any[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState(params.planId || '');
  const [doctors, setDoctors] = useState<DoctorItem[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState(
    currentUser?.id || '',
  );
  const [locations, setLocations] = useState<any[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');

  // Date selection (quick pills for Today, Tomorrow, +2d, +3d)
  const todayStr = new Date().toISOString().split('T')[0];
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const dayAfterStr = new Date(Date.now() + 86400000 * 2)
    .toISOString()
    .split('T')[0];

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(4); // Default 13:30
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Fetch doctors and locations on mount
  useEffect(() => {
    async function loadMasterData() {
      setLoading(true);
      try {
        const [docs, locs] = await Promise.all([
          getAllDoctors(),
          getClinicLocations(),
        ]);
        setDoctors(docs);
        if (docs.length > 0 && !selectedDoctorId) {
          setSelectedDoctorId(docs[0]._id);
        }
        setLocations(locs);
        if (locs.length > 0) {
          setSelectedLocationId(locs[0]._id);
        }
      } catch (err) {
        console.warn('Error loading master data for booking:', err);
      } finally {
        setLoading(false);
      }
    }
    loadMasterData();
  }, [selectedDoctorId]);

  // Fetch plans if patientId is present
  const fetchPatientPlans = useCallback(async (pId: string) => {
    if (!pId) return;
    try {
      const patientPlans = await getPatientPlans(pId);
      setPlans(patientPlans);
      if (patientPlans.length > 0 && !selectedPlanId) {
        setSelectedPlanId(patientPlans[0]._id);
      }
    } catch (err) {
      console.warn('Error fetching patient plans:', err);
    }
  }, [selectedPlanId]);

  useEffect(() => {
    if (patientId) {
      fetchPatientPlans(patientId);
    }
  }, [patientId, fetchPatientPlans]);

  const handleSubmit = async () => {
    if (!patientId.trim()) {
      Alert.alert('Required Field', 'Please enter or select a Patient ID.');
      return;
    }
    if (!selectedPlanId) {
      Alert.alert('Required Field', 'Please select or link an active Therapy Plan.');
      return;
    }

    const selectedDoc = doctors.find(d => d._id === selectedDoctorId);
    const selectedLoc = locations.find(l => l._id === selectedLocationId);
    const slot = TIME_SLOTS[selectedSlotIdx];

    const payload = {
      contactId: patientId,
      therepy_type: sessionType,
      therepy_date: selectedDate,
      therepy_start_time: slot.start,
      therepy_end_time: slot.end,
      doctor_id: selectedDoctorId || currentUser?.id || '',
      doctor_name: selectedDoc
        ? `Dr. ${selectedDoc.doctor_first_name} ${selectedDoc.doctor_last_name}`
        : currentUser?.name || 'Dr. Attending',
      doctor_email: selectedDoc?.doctor_email || currentUser?.email || '',
      plan_id: selectedPlanId,
      location_id: selectedLocationId,
      location_name: selectedLoc?.name || 'Main Rehabilitation Facility',
      notes,
    };

    try {
      setSubmitting(true);
      await createTherapySession(payload);
      Alert.alert(
        'Session Scheduled',
        `Successfully scheduled ${sessionType} session on ${selectedDate} at ${slot.start}.`,
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ],
      );
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.msg ||
        err?.response?.data?.error ||
        'Failed to schedule session. Please verify details.';
      Alert.alert('Booking Error', errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Schedule Session" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Patient Header Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Patient Details</Text>
          {params.patientName ? (
            <View style={styles.readOnlyBox}>
              <MaterialCommunityIcons name="account" size={20} color="#007B8E" />
              <View style={styles.readOnlyTextGroup}>
                <Text style={styles.readOnlyTitle}>{patientName}</Text>
                <Text style={styles.readOnlySubtitle}>ID: {patientId}</Text>
              </View>
            </View>
          ) : (
            <View>
              <Text style={styles.fieldLabel}>Patient ID *</Text>
              <TextInput
                style={styles.input}
                value={patientId}
                onChangeText={t => {
                  setPatientId(t);
                  fetchPatientPlans(t);
                }}
                placeholder="Enter Patient ID"
                placeholderTextColor="#666666"
              />
              <Text style={styles.fieldLabel}>Patient Name</Text>
              <TextInput
                style={styles.input}
                value={patientName}
                onChangeText={setPatientName}
                placeholder="Patient Full Name"
                placeholderTextColor="#666666"
              />
            </View>
          )}
        </View>

        {/* Therapy Plan Link Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Associated Therapy Plan *</Text>
          {plans.length > 0 ? (
            <View style={styles.optionsWrap}>
              {plans.map(p => {
                const isSelected = selectedPlanId === p._id;
                return (
                  <TouchableOpacity
                    key={p._id}
                    style={[
                      styles.planOptionCard,
                      isSelected && styles.planOptionCardSelected,
                    ]}
                    activeOpacity={0.8}
                    onPress={() => setSelectedPlanId(p._id)}>
                    <MaterialCommunityIcons
                      name="clipboard-pulse-outline"
                      size={20}
                      color={isSelected ? '#007B8E' : '#888888'}
                    />
                    <View style={styles.planOptionTextGroup}>
                      <Text
                        style={[
                          styles.planOptionTitle,
                          isSelected && styles.planOptionTitleSelected,
                        ]}>
                        {p.therapy_name || 'Standard Rehab Plan'}
                      </Text>
                      <Text style={styles.planOptionSub}>
                        {p.therapy_category || 'Clinical Protocol'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <View>
              <Text style={styles.fieldLabel}>Plan ID (MongoDB ObjectId) *</Text>
              <TextInput
                style={styles.input}
                value={selectedPlanId}
                onChangeText={setSelectedPlanId}
                placeholder="e.g. 64abc123..."
                placeholderTextColor="#666666"
              />
            </View>
          )}
        </View>

        {/* Session Type Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Session Delivery Mode</Text>
          <View style={styles.typeRow}>
            {SESSION_TYPES.map(st => {
              const isSelected = sessionType === st.id;
              return (
                <TouchableOpacity
                  key={st.id}
                  style={[
                    styles.typeBtn,
                    isSelected && styles.typeBtnSelected,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setSessionType(st.id)}>
                  <MaterialCommunityIcons
                    name={st.icon}
                    size={22}
                    color={isSelected ? '#007B8E' : '#888888'}
                  />
                  <Text
                    style={[
                      styles.typeBtnText,
                      isSelected && styles.typeBtnTextSelected,
                    ]}>
                    {st.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Assigned Doctor Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Attending Doctor / Specialist</Text>
          {loading ? (
            <ActivityIndicator size="small" color="#007B8E" />
          ) : doctors.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.horizontalChipsRow}>
                {doctors.map(doc => {
                  const isSelected = selectedDoctorId === doc._id;
                  return (
                    <TouchableOpacity
                      key={doc._id}
                      style={[
                        styles.chipBtn,
                        isSelected && styles.chipBtnSelected,
                      ]}
                      onPress={() => setSelectedDoctorId(doc._id)}>
                      <MaterialCommunityIcons
                        name="doctor"
                        size={16}
                        color={isSelected ? '#007B8E' : '#888888'}
                      />
                      <Text
                        style={[
                          styles.chipBtnText,
                          isSelected && styles.chipBtnTextSelected,
                        ]}>
                        Dr. {doc.doctor_first_name} {doc.doctor_last_name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          ) : (
            <Text style={styles.emptyNotice}>Defaulting to current logged in doctor</Text>
          )}
        </View>

        {/* Date Selection Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Session Date</Text>
          <View style={styles.datePillsRow}>
            <TouchableOpacity
              style={[
                styles.datePill,
                selectedDate === todayStr && styles.datePillSelected,
              ]}
              onPress={() => setSelectedDate(todayStr)}>
              <Text
                style={[
                  styles.datePillText,
                  selectedDate === todayStr && styles.datePillTextSelected,
                ]}>
                Today
              </Text>
              <Text style={styles.datePillSub}>{todayStr}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.datePill,
                selectedDate === tomorrowStr && styles.datePillSelected,
              ]}
              onPress={() => setSelectedDate(tomorrowStr)}>
              <Text
                style={[
                  styles.datePillText,
                  selectedDate === tomorrowStr && styles.datePillTextSelected,
                ]}>
                Tomorrow
              </Text>
              <Text style={styles.datePillSub}>{tomorrowStr}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.datePill,
                selectedDate === dayAfterStr && styles.datePillSelected,
              ]}
              onPress={() => setSelectedDate(dayAfterStr)}>
              <Text
                style={[
                  styles.datePillText,
                  selectedDate === dayAfterStr && styles.datePillTextSelected,
                ]}>
                In 2 Days
              </Text>
              <Text style={styles.datePillSub}>{dayAfterStr}</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.fieldLabel}>Custom Date (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={selectedDate}
            onChangeText={setSelectedDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor="#666666"
          />
        </View>

        {/* Time Slots Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Time Slot (45 Minutes)</Text>
          <View style={styles.slotsGrid}>
            {TIME_SLOTS.map((slot, idx) => {
              const isSelected = selectedSlotIdx === idx;
              return (
                <TouchableOpacity
                  key={slot.start}
                  style={[
                    styles.slotBtn,
                    isSelected && styles.slotBtnSelected,
                  ]}
                  activeOpacity={0.8}
                  onPress={() => setSelectedSlotIdx(idx)}>
                  <MaterialCommunityIcons
                    name="clock-outline"
                    size={16}
                    color={isSelected ? '#007B8E' : '#777777'}
                  />
                  <Text
                    style={[
                      styles.slotBtnText,
                      isSelected && styles.slotBtnTextSelected,
                    ]}>
                    {slot.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Clinical Notes Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Clinical Notes & Session Focus</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Target goals, therapy focus, equipment needed..."
            placeholderTextColor="#666666"
            multiline
            numberOfLines={4}
          />
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={styles.submitBtn}
          activeOpacity={0.8}
          disabled={submitting}
          onPress={handleSubmit}>
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <View style={styles.submitBtnContent}>
              <MaterialCommunityIcons
                name="calendar-check"
                size={22}
                color="#FFFFFF"
              />
              <Text style={styles.submitBtnText}>Confirm & Book Session</Text>
            </View>
          )}
        </TouchableOpacity>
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
  card: {
    backgroundColor: '#1E1E1E',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A0AEC0',
    marginBottom: 6,
    marginTop: 8,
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
  textArea: {
    height: 90,
    textAlignVertical: 'top',
  },
  readOnlyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    padding: 12,
    borderRadius: 8,
  },
  readOnlyTextGroup: {
    marginLeft: 12,
    flex: 1,
  },
  readOnlyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  readOnlySubtitle: {
    fontSize: 12,
    color: '#007B8E',
    marginTop: 2,
  },
  optionsWrap: {
    gap: 8,
  },
  planOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
    marginBottom: 8,
  },
  planOptionCardSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#13353A',
  },
  planOptionTextGroup: {
    marginLeft: 10,
    flex: 1,
  },
  planOptionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  planOptionTitleSelected: {
    color: '#007B8E',
  },
  planOptionSub: {
    fontSize: 12,
    color: '#A0AEC0',
    marginTop: 2,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2A2A2A',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  typeBtnSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#13353A',
  },
  typeBtnText: {
    fontSize: 12,
    color: '#A0AEC0',
    marginTop: 6,
    fontWeight: '500',
  },
  typeBtnTextSelected: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  horizontalChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#3D3D3D',
    gap: 6,
  },
  chipBtnSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#13353A',
  },
  chipBtnText: {
    fontSize: 13,
    color: '#A0AEC0',
  },
  chipBtnTextSelected: {
    color: '#007B8E',
    fontWeight: '600',
  },
  emptyNotice: {
    fontSize: 13,
    color: '#888888',
    fontStyle: 'italic',
  },
  datePillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  datePill: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3D3D3D',
  },
  datePillSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#13353A',
  },
  datePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A0AEC0',
  },
  datePillTextSelected: {
    color: '#007B8E',
  },
  datePillSub: {
    fontSize: 10,
    color: '#666666',
    marginTop: 2,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotBtn: {
    width: '31%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2A2A2A',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3D3D3D',
    gap: 4,
  },
  slotBtnSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#13353A',
  },
  slotBtnText: {
    fontSize: 12,
    color: '#CCCCCC',
    fontWeight: '500',
  },
  slotBtnTextSelected: {
    color: '#007B8E',
    fontWeight: '700',
  },
  submitBtn: {
    backgroundColor: '#007B8E',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#00A3BC',
  },
  submitBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});
