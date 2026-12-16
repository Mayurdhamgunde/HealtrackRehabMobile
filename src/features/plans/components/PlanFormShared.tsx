import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useNavigation} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import PrescriptionFormSection from '@/features/plans/components/PrescriptionFormSection';
import CareTeamPickerSection from '@/features/plans/components/CareTeamPickerSection';
import {useAppSelector} from '@/app/store/hooks';
import {
  assignCareTeam,
  getOrgLocations,
  getPatientById,
  type CareTeamMember,
  type OrgLocation,
} from '@/features/patients/api/patientRepository';
import {
  createTherapyPlan,
  getPlanDetailsById,
  updateTherapyPlan,
  type PrescriptionFormPayload,
} from '@/features/plans/api/plansRepository';

const EDIT_CATEGORIES = [
  'Addiction Management',
  'Cognitive Behavioral Therapy',
  'Physical Therapy',
] as const;

const CREATE_CATEGORIES = ['Addiction Management'] as const;

const PAYMENT_TYPES = [
  {id: 'recurring' as const, label: 'Recurring'},
  {id: 'one-time' as const, label: 'One-time'},
];

const DEFAULT_CREATE_ESTIMATED_SESSIONS = '19';

interface PlanFormSharedProps {
  mode: 'create' | 'edit';
  patientId?: string;
  patientName?: string;
  planId?: string;
}

interface SnapshotState {
  therapyName: string;
  category: string;
  diagnosis: string;
  icd11: string;
  marks: string;
  symptoms: string;
  startDate: string;
  endDate: string;
  estimatedSessions: string;
  durationText: string;
  paymentType: 'recurring' | 'one-time';
  totalAmount: string;
  perSessionAmount: string;
  receivedAmount: string;
  balance: string;
  locationId: string;
  includePrescription: boolean;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(baseIso);
  if (Number.isNaN(dt.getTime())) return getTodayIso();
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

function toIsoDate(d?: string): string {
  if (!d) return getTodayIso();
  return d.includes('T') ? d.split('T')[0] : d;
}

function formatDisplayDate(iso?: string): string {
  if (!iso) return 'DD-MM-YYYY';
  const clean = iso.includes('T') ? iso.split('T')[0] : iso;
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return clean;
  return `${d}-${m}-${y}`;
}

function calcWebPlanDuration(start: string, end: string): string {
  if (!start || !end) return '';
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) {
    return 'Invalid Range';
  }
  const diffDays = Math.ceil(Math.abs(e.getTime() - s.getTime()) / 86400000);
  return `${diffDays} days`;
}

/**
 * Shared Create / Edit Therapy Plan screen matching Web `createTherapyPlan.tsx`
 * and `EditTherapyPlan.tsx` sections, field names, industry checks, and APIs.
 */
export default function PlanFormShared({
  mode,
  patientId: initialPatientId,
  patientName: initialPatientName,
  planId,
}: PlanFormSharedProps) {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const currentUser = useAppSelector(state => state.session.user);

  const isPhysiotherapy =
    (currentUser?.organizationIndustry || '').toLowerCase().trim() ===
    'physiotherapy';

  const categoriesList =
    mode === 'edit' ? EDIT_CATEGORIES : CREATE_CATEGORIES;

  const [initializing, setInitializing] = useState(true);
  const [resolvedPatientId, setResolvedPatientId] = useState(
    initialPatientId || '',
  );
  const [resolvedPatientName, setResolvedPatientName] = useState(
    initialPatientName || '',
  );

  // Plan Details
  const [therapyName, setTherapyName] = useState(
    mode === 'create' ? 'Addiction Management' : '',
  );
  const [category, setCategory] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState('');
  const [icd11, setIcd11] = useState('');
  const [marks, setMarks] = useState('');
  const [symptoms, setSymptoms] = useState('');

  // Prescription (hidden for physiotherapy clinics, matching Web)
  const [includePrescription, setIncludePrescription] = useState(false);
  const [prescriptionData, setPrescriptionData] =
    useState<PrescriptionFormPayload | null>(null);
  const [initialPrescriptionData, setInitialPrescriptionData] =
    useState<PrescriptionFormPayload | null>(null);

  // Care Team
  const [showAddSpecialist, setShowAddSpecialist] = useState(false);
  const [draftCareTeam, setDraftCareTeam] = useState<CareTeamMember[]>([]);
  const [initialCareTeam, setInitialCareTeam] = useState<CareTeamMember[]>([]);

  // Schedule & Facility
  const [locations, setLocations] = useState<OrgLocation[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<OrgLocation | null>(
    null,
  );
  const [initialLocation, setInitialLocation] = useState<OrgLocation | null>(
    null,
  );
  const [preferredLocationId, setPreferredLocationId] = useState<string | null>(
    null,
  );
  const [pickerModal, setPickerModal] = useState<
    'category' | 'location' | null
  >(null);

  const [startDate, setStartDate] = useState<string>(getTodayIso);
  const [endDate, setEndDate] = useState<string>(() =>
    addDaysIso(getTodayIso(), 28),
  );
  const [estimatedSessions, setEstimatedSessions] = useState<string>(
    mode === 'create' ? DEFAULT_CREATE_ESTIMATED_SESSIONS : '0',
  );
  const [calendarField, setCalendarField] = useState<'start' | 'end' | null>(
    null,
  );

  // Payment Configuration (collapsed by default matching Web)
  const [showPaymentConfig, setShowPaymentConfig] = useState(false);
  const [paymentType, setPaymentType] = useState<'recurring' | 'one-time'>(
    'recurring',
  );
  const [totalAmount, setTotalAmount] = useState('0');
  const [perSessionAmount, setPerSessionAmount] = useState('0');
  const [receivedAmount, setReceivedAmount] = useState('0');
  const [balance, setBalance] = useState('0');

  const [initialSnapshot, setInitialSnapshot] = useState<SnapshotState | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem('preferred_location')
      .then(stored => {
        if (mounted && stored) setPreferredLocationId(stored);
      })
      .catch(() => {});

    const bootstrap = async () => {
      try {
        const locs = await getOrgLocations();
        if (!mounted) return;
        setLocations(locs);

        if (mode === 'edit' && planId) {
          const details = await getPlanDetailsById(planId);
          if (!mounted || !details) return;
          const tp = details.therapy_plan;
          const pid = details.patient_id || initialPatientId || '';
          setResolvedPatientId(pid);
          setResolvedPatientName(
            details.patient_name || initialPatientName || '',
          );

          const start = toIsoDate(tp.therapy_start);
          const end = toIsoDate(tp.therapy_end);
          const estStr = String(tp.estimated_sessions ?? '0');
          const totalStr = String(tp.total_amount ?? '0');
          const recStr = String(tp.received_amount ?? '0');
          const balStr = String(tp.balance ?? '0');
          const pType =
            tp.payment_type === 'one-time' ? 'one-time' : 'recurring';

          let perSessStr = String(tp.per_session_amount ?? '0');
          const estNum = parseFloat(estStr);
          const totNum = parseFloat(totalStr);
          if (pType === 'recurring' && estNum > 0 && !Number.isNaN(totNum)) {
            perSessStr = String(Math.round(totNum / estNum));
          }

          const cat =
            tp.patient_therapy_category || tp.therapy_category || '';
          const diag = tp.patient_diagnosis || '';
          const symp = Array.isArray(tp.patient_symptoms)
            ? (tp.patient_symptoms as string[]).join(', ')
            : tp.patient_symptoms || '';
          const tName = tp.therapy_name || '';

          setTherapyName(tName);
          setCategory(cat);
          setDiagnosis(diag);
          setSymptoms(symp);
          setStartDate(start);
          setEndDate(end);
          setEstimatedSessions(estStr);
          setPaymentType(pType);
          setTotalAmount(totalStr);
          setPerSessionAmount(perSessStr);
          setReceivedAmount(recStr);
          setBalance(balStr);

          let matchedLoc: OrgLocation | null = null;
          if (tp.location_id || tp.location_name) {
            matchedLoc =
              locs.find(
                l =>
                  l._id === tp.location_id ||
                  l.locationId === tp.location_id ||
                  l.name === tp.location_name,
              ) || {
                _id: tp.location_id || '',
                name: tp.location_name || 'Clinic Location',
                addressLink: tp.location_address || '',
              };
            setSelectedLocation(matchedLoc);
            setInitialLocation(matchedLoc);
          }

          let hasRx = false;
          if (details.prescription) {
            hasRx = true;
            const rxLoaded: PrescriptionFormPayload = {
              weight: details.prescription.vitals?.weight || '',
              bp: details.prescription.vitals?.bp || '',
              notes: details.prescription.notes || '',
              prescriptionDate: toIsoDate(
                details.prescription.prescription_date ||
                  details.prescription.date,
              ),
              medications: details.prescription.medications || [],
            };
            setIncludePrescription(true);
            setPrescriptionData(rxLoaded);
            setInitialPrescriptionData(rxLoaded);
          }

          setInitialSnapshot({
            therapyName: tName,
            category: cat,
            diagnosis: diag,
            icd11: '',
            marks: '',
            symptoms: symp,
            startDate: start,
            endDate: end,
            estimatedSessions: estStr,
            durationText: calcWebPlanDuration(start, end),
            paymentType: pType,
            totalAmount: totalStr,
            perSessionAmount: perSessStr,
            receivedAmount: recStr,
            balance: balStr,
            locationId: matchedLoc?._id || '',
            includePrescription: hasRx,
          });

          if (pid) {
            const pat = await getPatientById(pid);
            if (mounted && pat?.care_team) {
              setDraftCareTeam(pat.care_team);
              setInitialCareTeam(pat.care_team);
            }
          }
        } else {
          const prefId = await AsyncStorage.getItem('preferred_location').catch(
            () => null,
          );
          const prefLoc = prefId
            ? locs.find(l => l._id === prefId || l.locationId === prefId)
            : null;
          if (prefLoc) {
            setSelectedLocation(prefLoc);
          } else if (locs.length === 1) {
            setSelectedLocation(locs[0]);
          }
          if (initialPatientId) {
            const pat = await getPatientById(initialPatientId);
            if (mounted && pat?.care_team) {
              setDraftCareTeam(pat.care_team);
              setInitialCareTeam(pat.care_team);
            }
          }
        }
      } finally {
        if (mounted) setInitializing(false);
      }
    };

    bootstrap();
    return () => {
      mounted = false;
    };
  }, [mode, planId, initialPatientId, initialPatientName]);

  const durationText = useMemo(
    () => calcWebPlanDuration(startDate, endDate),
    [startDate, endDate],
  );

  const hasUnsavedChanges = useMemo(() => {
    if (mode !== 'edit' || !initialSnapshot) return true;
    const isPlanChanged =
      therapyName !== initialSnapshot.therapyName ||
      category !== initialSnapshot.category ||
      diagnosis !== initialSnapshot.diagnosis ||
      symptoms !== initialSnapshot.symptoms ||
      startDate !== initialSnapshot.startDate ||
      endDate !== initialSnapshot.endDate ||
      estimatedSessions !== initialSnapshot.estimatedSessions ||
      paymentType !== initialSnapshot.paymentType ||
      totalAmount !== initialSnapshot.totalAmount ||
      perSessionAmount !== initialSnapshot.perSessionAmount ||
      receivedAmount !== initialSnapshot.receivedAmount ||
      balance !== initialSnapshot.balance ||
      (selectedLocation?._id || '') !== initialSnapshot.locationId ||
      includePrescription !== initialSnapshot.includePrescription;
    const isRxChanged =
      includePrescription &&
      JSON.stringify(prescriptionData) !==
        JSON.stringify(initialPrescriptionData);
    const isTeamChanged =
      JSON.stringify(draftCareTeam) !== JSON.stringify(initialCareTeam);
    return isPlanChanged || isRxChanged || isTeamChanged;
  }, [
    mode,
    initialSnapshot,
    therapyName,
    category,
    diagnosis,
    symptoms,
    startDate,
    endDate,
    estimatedSessions,
    paymentType,
    totalAmount,
    perSessionAmount,
    receivedAmount,
    balance,
    selectedLocation,
    includePrescription,
    prescriptionData,
    initialPrescriptionData,
    draftCareTeam,
    initialCareTeam,
  ]);

  const handleTotalChange = (val: string) => {
    const clean = val.replace(/[^0-9.]/g, '');
    setTotalAmount(clean);
    const tot = parseFloat(clean) || 0;
    const rec = parseFloat(receivedAmount) || 0;
    setBalance((tot - rec).toFixed(2));
    const sessions = parseFloat(estimatedSessions) || 0;
    if (paymentType === 'recurring' && sessions > 0 && clean !== '') {
      setPerSessionAmount(String(Math.round(tot / sessions)));
    }
  };

  const handleReceivedChange = (val: string) => {
    const clean = val.replace(/[^0-9.]/g, '');
    const nextRec = clean === '' ? '0' : clean;
    setReceivedAmount(nextRec);
    const tot = parseFloat(totalAmount) || 0;
    const rec = parseFloat(nextRec) || 0;
    setBalance((tot - rec).toFixed(2));
  };

  const handleEstimatedSessionsChange = (val: string) => {
    const clean = val.replace(/[^0-9]/g, '');
    setEstimatedSessions(clean);
    const sessions = parseFloat(clean) || 0;
    const perSess = parseFloat(perSessionAmount) || 0;
    const newTotal = (sessions * perSess).toFixed(2);
    setTotalAmount(newTotal);
    const rec = parseFloat(receivedAmount) || 0;
    setBalance((parseFloat(newTotal) - rec).toFixed(2));
  };

  const handlePerSessionChange = (val: string) => {
    const clean = val.replace(/[^0-9]/g, '');
    setPerSessionAmount(clean);
    const sessions = parseFloat(estimatedSessions) || 0;
    const perSess = parseFloat(clean) || 0;
    const newTotal = (sessions * perSess).toFixed(2);
    setTotalAmount(newTotal);
    const rec = parseFloat(receivedAmount) || 0;
    setBalance((parseFloat(newTotal) - rec).toFixed(2));
  };

  const openMapLink = (url?: string) => {
    if (!url) {
      Alert.alert('No Map Link', 'No map link is configured for this facility.');
      return;
    }
    Linking.openURL(url).catch(() =>
      Alert.alert('Unable to Open Map', 'Could not open map link.'),
    );
  };

  const handleSetDefaultLocation = (loc: OrgLocation) => {
    Alert.alert(
      'Set Default Location',
      `Set "${loc.name}" as your default location for future appointments?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Set Default',
          onPress: async () => {
            await AsyncStorage.setItem('preferred_location', loc._id);
            setPreferredLocationId(loc._id);
          },
        },
      ],
    );
  };

  const handleDiscardChanges = () => {
    if (!initialSnapshot) {
      navigation.goBack();
      return;
    }
    Alert.alert(
      'Discard Changes',
      'Are you sure you want to discard all changes?',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            setTherapyName(initialSnapshot.therapyName);
            setCategory(initialSnapshot.category);
            setDiagnosis(initialSnapshot.diagnosis);
            setSymptoms(initialSnapshot.symptoms);
            setStartDate(initialSnapshot.startDate);
            setEndDate(initialSnapshot.endDate);
            setEstimatedSessions(initialSnapshot.estimatedSessions);
            setPaymentType(initialSnapshot.paymentType);
            setTotalAmount(initialSnapshot.totalAmount);
            setPerSessionAmount(initialSnapshot.perSessionAmount);
            setReceivedAmount(initialSnapshot.receivedAmount);
            setBalance(initialSnapshot.balance);
            setSelectedLocation(initialLocation);
            setIncludePrescription(initialSnapshot.includePrescription);
            setPrescriptionData(initialPrescriptionData);
            setDraftCareTeam(initialCareTeam);
          },
        },
      ],
    );
  };

  const handleSubmit = async () => {
    if (mode === 'edit' && !therapyName.trim()) {
      Alert.alert('Validation Error', 'Plan Name is required.');
      return;
    }
    if (!category.trim()) {
      Alert.alert('Validation Error', 'Please select a Category.');
      return;
    }
    if (!diagnosis.trim()) {
      Alert.alert('Validation Error', 'Diagnosis is required.');
      return;
    }
    if (!symptoms.trim()) {
      Alert.alert('Validation Error', 'Symptoms & Observation are required.');
      return;
    }
    if (!selectedLocation) {
      Alert.alert('Validation Error', 'Please select a Facility Location.');
      return;
    }
    const sDateObj = startDate ? new Date(startDate) : null;
    const eDateObj = endDate ? new Date(endDate) : null;
    const invalidDateRange =
      !sDateObj ||
      !eDateObj ||
      Number.isNaN(sDateObj.getTime()) ||
      Number.isNaN(eDateObj.getTime()) ||
      (mode === 'create' ? eDateObj <= sDateObj : eDateObj < sDateObj);
    if (invalidDateRange) {
      Alert.alert(
        'Validation Error',
        mode === 'create'
          ? 'End Date must be after the Start Date.'
          : 'End Date must be on or after the Start Date.',
      );
      return;
    }
    if (showPaymentConfig) {
      if (!totalAmount.toString().trim()) {
        Alert.alert('Validation Error', 'Total Amount is required.');
        return;
      }
      if (!receivedAmount.toString().trim()) {
        Alert.alert('Validation Error', 'Received Amount is required.');
        return;
      }
      if (
        paymentType === 'recurring' &&
        !perSessionAmount.toString().trim()
      ) {
        Alert.alert('Validation Error', 'Per Session Amount is required.');
        return;
      }
      if (
        paymentType === 'one-time' &&
        parseFloat(receivedAmount) !== parseFloat(totalAmount)
      ) {
        Alert.alert(
          'Validation Error',
          'One-time payment requires full received amount matching total amount.',
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const teamChanged =
        JSON.stringify(draftCareTeam) !== JSON.stringify(initialCareTeam);
      if (
        resolvedPatientId &&
        ((mode === 'edit' && teamChanged) ||
          (mode === 'create' &&
            (draftCareTeam.length > 0 || initialCareTeam.length > 0)))
      ) {
        await assignCareTeam(resolvedPatientId, draftCareTeam);
        setInitialCareTeam(draftCareTeam);
      }

      const effectiveTherapyName =
        mode === 'create'
          ? therapyName.trim() || 'Addiction Management'
          : therapyName.trim();

      const payload: any = {
        therapy_name: effectiveTherapyName,
        patient_diagnosis: diagnosis.trim(),
        patient_symptoms: symptoms.trim(),
        therapy_duration: durationText || '28 days',
        therapy_start: startDate,
        therapy_end: endDate,
        patient_therapy_category: category.trim(),
        total_amount: totalAmount.trim() || '0',
        received_amount: receivedAmount.trim() || '0',
        balance: balance.trim() || '0',
        payment_type: paymentType,
        estimated_sessions:
          parseInt(estimatedSessions, 10) ||
          parseInt(DEFAULT_CREATE_ESTIMATED_SESSIONS, 10),
        per_session_amount: parseFloat(perSessionAmount) || 0,
        location_id: selectedLocation._id || selectedLocation.locationId,
        location_name: selectedLocation.name,
        location_address: selectedLocation.addressLink || '',
      };

      if (mode === 'create') {
        if (icd11.trim()) payload.ICD_11_Codes = icd11.trim();
        if (marks.trim()) payload.MarksOfIdentification = marks.trim();
      }

      if (
        !isPhysiotherapy &&
        includePrescription &&
        prescriptionData &&
        prescriptionData.medications?.length > 0
      ) {
        payload.prescription = {
          vitals: {
            weight: prescriptionData.weight || '',
            bp: prescriptionData.bp || '',
          },
          medications: prescriptionData.medications,
          notes: prescriptionData.notes || '',
          diagnosis: diagnosis.trim() || 'Therapy Plan Prescription',
          prescriptionDate: prescriptionData.prescriptionDate,
        };
      }

      const res =
        mode === 'edit' && planId
          ? await updateTherapyPlan(planId, payload)
          : await createTherapyPlan(resolvedPatientId, payload);

      if (res.success) {
        Alert.alert(
          'Success',
          mode === 'edit'
            ? 'Therapy plan updated successfully.'
            : 'Therapy plan created successfully.',
          [{text: 'OK', onPress: () => navigation.goBack()}],
        );
      } else {
        Alert.alert(
          'Error',
          res.message || 'Unable to save therapy plan. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (initializing) {
    return (
      <View style={styles.container}>
        <BackTopTab
          screenName={
            mode === 'edit' ? 'Edit Therapy Plan' : 'New Therapy Plan'
          }
        />
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color="#007B8E" />
        </View>
      </View>
    );
  }

  const categoryMatchesList = (categoriesList as readonly string[]).includes(
    category,
  );
  const categoryDisplay =
    mode === 'edit'
      ? categoryMatchesList
        ? category
        : 'Select category'
      : category || 'Select category';

  return (
    <View style={styles.container}>
      <BackTopTab
        screenName={mode === 'edit' ? 'Edit Therapy Plan' : 'New Therapy Plan'}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            {paddingBottom: Math.max(insets.bottom + 48, 84)},
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Header Badges matching Web */}
          <View style={styles.topBadgesRow}>
            {mode === 'edit' && hasUnsavedChanges ? (
              <View style={styles.unsavedBadge}>
                <MaterialCommunityIcons
                  name="pencil"
                  size={13}
                  color="#B91C1C"
                />
                <Text style={styles.unsavedBadgeText}>Unsaved Changes</Text>
              </View>
            ) : null}
            {resolvedPatientName ? (
              <View style={styles.patientBanner}>
                <MaterialCommunityIcons
                  name="account"
                  size={16}
                  color="#007B8E"
                />
                <Text style={styles.patientBannerText}>
                  {resolvedPatientName}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Card 1: Plan Details */}
          <View style={styles.card}>
            <View style={styles.accentCardHeader}>
              <View style={styles.accentBar} />
              <Text style={styles.cardTitle}>Plan Details</Text>
            </View>

            {mode === 'edit' ? (
              <View style={styles.row}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>CATEGORY *</Text>
                  <TouchableOpacity
                    style={styles.selector}
                    onPress={() => setPickerModal('category')}>
                    <Text
                      style={
                        categoryDisplay !== 'Select category'
                          ? styles.selectorText
                          : styles.placeholderText
                      }
                      numberOfLines={1}>
                      {categoryDisplay}
                    </Text>
                    <MaterialCommunityIcons
                      name="chevron-down"
                      size={16}
                      color="#64748B"
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.colHalf}>
                  <Text style={styles.label}>PLAN NAME *</Text>
                  <TextInput
                    style={styles.input}
                    value={therapyName}
                    onChangeText={setTherapyName}
                    placeholder="e.g. Intensive Rehab"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              </View>
            ) : (
              <>
                <Text style={styles.label}>CATEGORY *</Text>
                <TouchableOpacity
                  style={styles.selector}
                  onPress={() => setPickerModal('category')}>
                  <Text
                    style={
                      categoryDisplay !== 'Select category'
                        ? styles.selectorText
                        : styles.placeholderText
                    }
                    numberOfLines={1}>
                    {categoryDisplay}
                  </Text>
                  <MaterialCommunityIcons
                    name="chevron-down"
                    size={16}
                    color="#64748B"
                  />
                </TouchableOpacity>
              </>
            )}

            <Text style={styles.label}>DIAGNOSIS *</Text>
            <TextInput
              style={styles.input}
              value={diagnosis}
              onChangeText={setDiagnosis}
              placeholder="e.g. Chronic Substance Dependency"
              placeholderTextColor="#94A3B8"
            />

            {mode === 'create' && (
              <View style={styles.row}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>ICD-11 CODES</Text>
                  <TextInput
                    style={styles.input}
                    value={icd11}
                    onChangeText={setIcd11}
                    placeholder="e.g. 6C40.2"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>MARKS OF IDENTIFICATION</Text>
                  <TextInput
                    style={styles.input}
                    value={marks}
                    onChangeText={setMarks}
                    placeholder="Any visible identification marks..."
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              </View>
            )}

            <Text style={styles.label}>SYMPTOMS &amp; OBSERVATION *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={symptoms}
              onChangeText={setSymptoms}
              placeholder="Describe clinical findings..."
              placeholderTextColor="#94A3B8"
              multiline
            />
          </View>

          {/* Card 2: Prescription Management (Hidden for Physiotherapy matching Web) */}
          {!isPhysiotherapy && (
            <View style={styles.card}>
              <View style={styles.switchRow}>
                <View style={styles.switchTitleWrap}>
                  <View style={styles.accentCardHeader}>
                    <View style={styles.accentBar} />
                    <Text style={styles.cardTitle}>Prescription Management</Text>
                  </View>
                  <Text style={styles.cardSub}>Include Prescription</Text>
                </View>
                <Switch
                  value={includePrescription}
                  onValueChange={setIncludePrescription}
                  trackColor={{false: '#CBD5E1', true: '#7DD3FC'}}
                  thumbColor={includePrescription ? '#007B8E' : '#F8FAFC'}
                />
              </View>

              {includePrescription && (
                <View style={styles.expandedSection}>
                  <PrescriptionFormSection
                    initialData={
                      initialPrescriptionData || prescriptionData || undefined
                    }
                    planId={planId}
                    patientId={resolvedPatientId}
                    hideFooter
                    onDataChange={data => setPrescriptionData(data)}
                  />
                </View>
              )}
            </View>
          )}

          {/* Card 3: Care Team */}
          <View style={styles.card}>
            <View style={styles.accentCardHeader}>
              <View style={styles.accentBar} />
              <Text style={styles.cardTitle}>Care Team</Text>
            </View>

            {draftCareTeam.length > 0 && (
              <View style={styles.teamList}>
                {draftCareTeam.map((member, idx) => (
                  <View
                    key={member.doctor_id || String(idx)}
                    style={styles.teamMemberCard}>
                    <View style={styles.teamAvatar}>
                      <Text style={styles.teamAvatarText}>
                        {(member.doctor_name || 'S').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.teamMemberInfo}>
                      <Text style={styles.teamMemberName}>
                        {member.doctor_name || 'Specialist'}
                      </Text>
                      <Text style={styles.teamMemberRole}>
                        {member.role} • {member.department_name || 'Clinical'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() =>
                        setDraftCareTeam(prev =>
                          prev.filter(m => m.doctor_id !== member.doctor_id),
                        )
                      }>
                      <MaterialCommunityIcons
                        name="trash-can-outline"
                        size={17}
                        color="#EF4444"
                      />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {!showAddSpecialist ? (
              <TouchableOpacity
                style={styles.dashedAddBtn}
                onPress={() => setShowAddSpecialist(true)}>
                <MaterialCommunityIcons
                  name="account-plus"
                  size={15}
                  color="#007B8E"
                />
                <Text style={styles.dashedAddBtnText}>Add Specialist</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.expandedSection}>
                <CareTeamPickerSection
                  draftTeam={draftCareTeam}
                  hideTeamList
                  onChange={setDraftCareTeam}
                  onMemberAdded={() => setShowAddSpecialist(false)}
                />
                <TouchableOpacity
                  style={styles.cancelInlineBtn}
                  onPress={() => setShowAddSpecialist(false)}>
                  <Text style={styles.cancelInlineText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Card 4: Schedule */}
          <View style={styles.card}>
            <View style={styles.accentCardHeader}>
              <View style={styles.accentBar} />
              <Text style={styles.cardTitle}>Schedule</Text>
            </View>

            <Text style={styles.label}>FACILITY LOCATION *</Text>
            <TouchableOpacity
              style={styles.selector}
              onPress={() => setPickerModal('location')}>
              <View style={styles.locFieldLeft}>
                <Text
                  style={
                    selectedLocation
                      ? styles.selectorText
                      : styles.placeholderText
                  }
                  numberOfLines={1}>
                  {selectedLocation
                    ? selectedLocation.name
                    : 'Select a facility location...'}
                </Text>
                {selectedLocation &&
                preferredLocationId === selectedLocation._id ? (
                  <View style={styles.defaultBadge}>
                    <MaterialCommunityIcons
                      name="star"
                      size={11}
                      color="#D97706"
                    />
                    <Text style={styles.defaultBadgeText}>Default</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.locFieldRight}>
                {selectedLocation?.addressLink ? (
                  <TouchableOpacity
                    hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                    onPress={() => openMapLink(selectedLocation.addressLink)}>
                    <MaterialCommunityIcons
                      name="map-outline"
                      size={18}
                      color="#007B8E"
                    />
                  </TouchableOpacity>
                ) : null}
                <MaterialCommunityIcons
                  name="chevron-down"
                  size={18}
                  color="#64748B"
                />
              </View>
            </TouchableOpacity>

            <View style={styles.row}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>START DATE *</Text>
                <TouchableOpacity
                  style={styles.selector}
                  onPress={() => setCalendarField('start')}>
                  <Text style={styles.selectorText}>
                    {formatDisplayDate(startDate)}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-blank-outline"
                    size={16}
                    color="#475569"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.colHalf}>
                <Text style={styles.label}>END DATE *</Text>
                <TouchableOpacity
                  style={styles.selector}
                  onPress={() => setCalendarField('end')}>
                  <Text style={styles.selectorText}>
                    {formatDisplayDate(endDate)}
                  </Text>
                  <MaterialCommunityIcons
                    name="calendar-blank-outline"
                    size={16}
                    color="#475569"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {mode === 'edit' && (
              <View style={styles.row}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>EST. SESSIONS *</Text>
                  <TextInput
                    style={styles.input}
                    value={estimatedSessions}
                    onChangeText={handleEstimatedSessionsChange}
                    keyboardType="number-pad"
                    placeholder="E.g., 12"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>PLAN DURATION</Text>
                  <View style={[styles.input, styles.readonlyInput]}>
                    <Text style={styles.readonlyText}>
                      {durationText || 'N/A'}
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* Card 5: Payment Configuration */}
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.cardHeaderRow}
              activeOpacity={0.75}
              onPress={() => setShowPaymentConfig(v => !v)}>
              <View style={styles.accentCardHeaderInline}>
                <View style={styles.accentBar} />
                <Text style={[styles.cardTitle, styles.mutedCardTitle]}>
                  Payment Configuration
                </Text>
              </View>
              <MaterialCommunityIcons
                name={showPaymentConfig ? 'chevron-up' : 'chevron-down'}
                size={20}
                color="#64748B"
              />
            </TouchableOpacity>

            {showPaymentConfig && (
              <View style={styles.expandedSection}>
                <Text style={styles.label}>PAYMENT TYPE</Text>
                <View style={styles.radioRow}>
                  {PAYMENT_TYPES.map(pt => {
                    const active = paymentType === pt.id;
                    return (
                      <TouchableOpacity
                        key={pt.id}
                        style={styles.radioOption}
                        onPress={() => {
                          setPaymentType(pt.id);
                          const sessNum = parseFloat(estimatedSessions) || 0;
                          const totNum = parseFloat(totalAmount) || 0;
                          if (pt.id === 'recurring' && sessNum > 0) {
                            setPerSessionAmount(
                              String(Math.round(totNum / sessNum)),
                            );
                          }
                        }}>
                        <MaterialCommunityIcons
                          name={active ? 'radiobox-marked' : 'radiobox-blank'}
                          size={18}
                          color={active ? '#007B8E' : '#94A3B8'}
                        />
                        <Text style={styles.radioLabel}>{pt.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.row}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>TOTAL AMOUNT *</Text>
                    <TextInput
                      style={styles.input}
                      value={totalAmount}
                      onChangeText={handleTotalChange}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>

                  {paymentType === 'recurring' && (
                    <View style={styles.colHalf}>
                      <Text style={styles.label}>PER SESSION AMOUNT *</Text>
                      <TextInput
                        style={styles.input}
                        value={perSessionAmount}
                        onChangeText={handlePerSessionChange}
                        keyboardType="number-pad"
                        placeholder="0"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                  )}
                </View>

                <View style={styles.row}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>RECEIVED AMOUNT *</Text>
                    <TextInput
                      style={styles.input}
                      value={receivedAmount === '0' ? '' : receivedAmount}
                      onChangeText={handleReceivedChange}
                      keyboardType="decimal-pad"
                      placeholder="0"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>BALANCE</Text>
                    <View style={[styles.input, styles.readonlyInput]}>
                      <Text style={styles.readonlyText}>{balance}</Text>
                    </View>
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* Footer Buttons */}
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={[
                styles.discardBtn,
                mode === 'edit' &&
                  (!hasUnsavedChanges || submitting) &&
                  styles.btnDisabled,
              ]}
              onPress={
                mode === 'edit'
                  ? handleDiscardChanges
                  : () => navigation.goBack()
              }
              disabled={
                submitting || (mode === 'edit' && !hasUnsavedChanges)
              }>
              <MaterialCommunityIcons
                name="close"
                size={15}
                color="#DC2626"
              />
              <Text style={styles.discardBtnText}>
                {mode === 'edit' ? 'Discard Changes' : 'Cancel'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.submitBtn,
                (submitting || (mode === 'edit' && !hasUnsavedChanges)) &&
                  styles.btnDisabled,
              ]}
              onPress={handleSubmit}
              disabled={
                submitting || (mode === 'edit' && !hasUnsavedChanges)
              }>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <MaterialCommunityIcons
                    name={mode === 'edit' ? 'content-save' : 'check-circle'}
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={styles.submitBtnText}>
                    {mode === 'edit' ? 'Save Changes' : 'Create Therapy Plan'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Unified Category / Facility Modal */}
      <Modal
        visible={pickerModal !== null && calendarField === null}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setPickerModal(null)}>
        <Pressable
          style={styles.overlay}
          onPress={() => setPickerModal(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            {pickerModal === 'category' ? (
              <>
                <Text style={styles.modalTitle}>Select Category</Text>
                {categoriesList.map(c => (
                  <TouchableOpacity
                    key={c}
                    style={styles.modalOption}
                    onPress={() => {
                      setCategory(c);
                      setPickerModal(null);
                    }}>
                    <Text
                      style={[
                        styles.modalOptionText,
                        category === c && styles.modalOptionActive,
                      ]}>
                      {c}
                    </Text>
                  </TouchableOpacity>
                ))}
              </>
            ) : pickerModal === 'location' ? (
              <>
                <View style={styles.locModalHeader}>
                  <Text style={styles.modalTitle}>Select Facility</Text>
                  <TouchableOpacity
                    hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                    onPress={() => setPickerModal(null)}>
                    <MaterialCommunityIcons
                      name="close"
                      size={20}
                      color="#64748B"
                    />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalScroll}>
                  {locations.length === 0 ? (
                    <Text style={styles.emptyLocText}>
                      No locations available.
                    </Text>
                  ) : (
                    locations.map(loc => {
                      const isSelected = selectedLocation?._id === loc._id;
                      const isDefault = preferredLocationId === loc._id;
                      return (
                        <TouchableOpacity
                          key={loc._id}
                          style={[
                            styles.locCardOption,
                            isSelected && styles.locCardOptionSelected,
                          ]}
                          onPress={() => {
                            setSelectedLocation(loc);
                            setPickerModal(null);
                          }}>
                          <View style={styles.locCardInfo}>
                            <View style={styles.locCardNameRow}>
                              <Text
                                style={[
                                  styles.modalOptionText,
                                  isSelected && styles.modalOptionActive,
                                ]}>
                                {loc.name}
                              </Text>
                              {isDefault ? (
                                <View style={styles.defaultBadge}>
                                  <MaterialCommunityIcons
                                    name="star"
                                    size={11}
                                    color="#D97706"
                                  />
                                  <Text style={styles.defaultBadgeText}>
                                    Default
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            <Text style={styles.locIdSub}>
                              ID: {loc.locationId || loc._id}
                            </Text>
                          </View>

                          <View style={styles.locCardActions}>
                            <TouchableOpacity
                              style={styles.locIconBtn}
                              onPress={() => openMapLink(loc.addressLink)}>
                              <MaterialCommunityIcons
                                name="map-outline"
                                size={17}
                                color="#007B8E"
                              />
                            </TouchableOpacity>
                            {!isDefault && (
                              <TouchableOpacity
                                style={styles.locIconBtn}
                                onPress={() => handleSetDefaultLocation(loc)}>
                                <MaterialCommunityIcons
                                  name="star-outline"
                                  size={17}
                                  color="#64748B"
                                />
                              </TouchableOpacity>
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Calendar Modal */}
      <CalendarPickerModal
        visible={calendarField !== null}
        theme="light"
        title={
          calendarField === 'start' ? 'Therapy Start Date' : 'Therapy End Date'
        }
        initialDate={calendarField === 'start' ? startDate : endDate}
        onSelectDate={date => {
          if (calendarField === 'start') setStartDate(date);
          else if (calendarField === 'end') setEndDate(date);
          setCalendarField(null);
        }}
        onClose={() => setCalendarField(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F8FAFC'},
  flex: {flex: 1},
  loaderWrap: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  scrollContent: {padding: 16, gap: 14},
  topBadgesRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
  },
  unsavedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  unsavedBadgeText: {fontSize: 12, fontWeight: '700', color: '#B91C1C'},
  patientBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E0F2F5',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  patientBannerText: {fontSize: 13, fontWeight: '700', color: '#007B8E'},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  accentCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  accentCardHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accentBar: {
    width: 3,
    height: 16,
    borderRadius: 2,
    backgroundColor: '#007B8E',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {fontSize: 15, fontWeight: '700', color: '#0F172A'},
  mutedCardTitle: {color: '#4B5563'},
  cardSub: {fontSize: 12.5, color: '#64748B', marginTop: 2},
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  switchTitleWrap: {flex: 1},
  expandedSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  row: {flexDirection: 'row', gap: 10},
  colHalf: {flex: 1},
  label: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 10,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 11,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
  },
  textArea: {minHeight: 80, textAlignVertical: 'top'},
  readonlyInput: {backgroundColor: '#E2E8F0', justifyContent: 'center'},
  readonlyText: {fontSize: 13.5, fontWeight: '600', color: '#475569'},
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  selectorText: {fontSize: 13.5, fontWeight: '600', color: '#0F172A', flex: 1},
  placeholderText: {fontSize: 13.5, color: '#94A3B8', flex: 1},
  teamList: {gap: 8, marginBottom: 10},
  teamMemberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  teamAvatar: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#E0F2F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  teamAvatarText: {fontSize: 14, fontWeight: '700', color: '#007B8E'},
  teamMemberInfo: {flex: 1},
  teamMemberName: {fontSize: 13, fontWeight: '700', color: '#0F172A'},
  teamMemberRole: {fontSize: 11.5, color: '#64748B'},
  dashedAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
  },
  dashedAddBtnText: {fontSize: 13, fontWeight: '700', color: '#007B8E'},
  cancelInlineBtn: {
    marginTop: 8,
    alignItems: 'center',
    paddingVertical: 8,
  },
  cancelInlineText: {fontSize: 13, fontWeight: '600', color: '#64748B'},
  radioRow: {flexDirection: 'row', gap: 20, marginTop: 4, marginBottom: 4},
  radioOption: {flexDirection: 'row', alignItems: 'center', gap: 6},
  radioLabel: {fontSize: 13.5, color: '#334155', fontWeight: '600'},
  footerRow: {flexDirection: 'row', gap: 10, marginTop: 6},
  discardBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discardBtnText: {fontSize: 13.5, fontWeight: '700', color: '#DC2626'},
  submitBtn: {
    flex: 1.3,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#007B8E',
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {opacity: 0.55},
  submitBtnText: {fontSize: 13.5, fontWeight: '700', color: '#FFFFFF'},
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16},
  modalTitle: {fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 8},
  modalScroll: {maxHeight: 280},
  modalOption: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalOptionText: {fontSize: 14, fontWeight: '600', color: '#0F172A'},
  modalOptionActive: {color: '#007B8E', fontWeight: '800'},
  modalOptionSub: {fontSize: 12, color: '#64748B', marginTop: 2},
  emptyLocText: {
    fontSize: 13,
    color: '#64748B',
    paddingVertical: 12,
    textAlign: 'center',
  },
  locFieldLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  locFieldRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  defaultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  defaultBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309',
  },
  locModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  locCardOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  locCardOptionSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#F0FDFA',
  },
  locCardInfo: {flex: 1, gap: 3},
  locCardNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  locIdSub: {fontSize: 12, color: '#64748B'},
  locCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 8,
  },
  locIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
