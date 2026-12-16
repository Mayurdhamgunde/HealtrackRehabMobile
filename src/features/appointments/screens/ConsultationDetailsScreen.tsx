import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  Platform,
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
} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import type {RootStackParamList} from '@/app/navigation/types';
import {getConsultationDetails} from '../api/sessionsRepository';
import {formatLocalTime12h, formatShortDate} from '../utils/sessionConstants';

/**
 * Consultation Details screen (mirrors Web `ConsultationDetails.tsx` -> `GET /fetch/consultation/:id`).
 */
export default function ConsultationDetailsScreen() {
  const navigation = useNavigation<any>();
  const route =
    useRoute<RouteProp<RootStackParamList, 'ConsultationDetails'>>();
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;

  const {consultationId} = route.params;

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getConsultationDetails(consultationId);
      setData(res);
    } catch (err: any) {
      setError(
        err?.response?.data?.error || 'Failed to load consultation details.',
      );
    } finally {
      setLoading(false);
    }
  }, [consultationId]);

  useFocusEffect(
    useCallback(() => {
      loadDetails();
    }, [loadDetails]),
  );

  if (loading) {
    return (
      <View style={styles.screen}>
        <BackTopTab screenName="Consultation Details" />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#0D6E7A" />
          <Text style={styles.centerText}>Loading consultation details...</Text>
        </View>
      </View>
    );
  }

  if (error || !data?.consultation) {
    return (
      <View style={styles.screen}>
        <BackTopTab screenName="Consultation Details" />
        <View style={styles.centerBox}>
          <MaterialCommunityIcons
            name="alert-circle-outline"
            size={42}
            color="#EF4444"
          />
          <Text style={styles.errorText}>
            {error || 'Consultation record not found.'}
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadDetails}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const {consultation, patient, prescription} = data;
  const patientName = [patient?.patient_first_name, patient?.patient_last_name]
    .filter(Boolean)
    .join(' ');
  const meds = Array.isArray(prescription?.medications)
    ? prescription.medications
    : [];

  return (
    <View style={styles.screen}>
      <BackTopTab screenName="Consultation Details" />
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: bottomInset + 24},
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerCard}>
          <View style={styles.badgeRow}>
            <MaterialCommunityIcons
              name="calendar"
              size={14}
              color="#0D6E7A"
            />
            <Text style={styles.dateText}>
              {formatShortDate(consultation.consultationDate)} ·{' '}
              {formatLocalTime12h(consultation.consultationTime)}
            </Text>
          </View>
          <Text style={styles.title}>{patientName || 'Patient'}</Text>
          <Text style={styles.subtitle}>
            Attending Doctor: {consultation.doctorName || 'N/A'}
          </Text>
          {patient?._id ? (
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() =>
                  navigation.navigate('PatientPayment', {
                    patientId: patient._id,
                    patientName,
                  })
                }>
                <MaterialCommunityIcons
                  name="credit-card-outline"
                  size={15}
                  color="#0D6E7A"
                />
                <Text style={styles.actionBtnText}>Payment</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() =>
                  navigation.navigate('BookSession', {
                    patientId: patient._id,
                    patientName,
                  })
                }>
                <MaterialCommunityIcons
                  name="calendar-plus"
                  size={15}
                  color="#0D6E7A"
                />
                <Text style={styles.actionBtnText}>New Session</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Patient Info</Text>
          <Text style={styles.metaLine}>
            Phone: {patient?.patient_phone || 'N/A'}
          </Text>
          {prescription?.vitals ? (
            <View style={styles.vitalsRow}>
              <View style={styles.vitalBox}>
                <Text style={styles.infoLabel}>WEIGHT</Text>
                <Text style={styles.vitalValue}>
                  {prescription.vitals.weight || '--'} kg
                </Text>
              </View>
              <View style={styles.vitalBox}>
                <Text style={styles.infoLabel}>BP</Text>
                <Text style={styles.vitalValue}>
                  {prescription.vitals.bp || '--'}
                </Text>
              </View>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Clinical Notes</Text>
          <View style={styles.fieldBlock}>
            <Text style={styles.infoLabel}>SYMPTOMS</Text>
            <Text style={styles.detailText}>
              {consultation.patientSymptoms || 'N/A'}
            </Text>
          </View>
          <View style={styles.fieldBlock}>
            <Text style={styles.infoLabel}>DIAGNOSIS / CAUSES</Text>
            <Text style={styles.detailText}>
              {consultation.results || consultation.causes || 'N/A'}
            </Text>
          </View>
          <View style={styles.fieldBlock}>
            <Text style={styles.infoLabel}>ADDITIONAL NOTES</Text>
            <Text style={styles.detailText}>
              {consultation.notes || 'No additional notes added.'}
            </Text>
          </View>
        </View>

        {prescription ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Prescription ({meds.length})
            </Text>
            {meds.map((med: any, idx: number) => (
              <View key={idx} style={styles.medItem}>
                <Text style={styles.medName}>
                  {med.drug_name}{' '}
                  {med.strength ? `(${med.strength})` : ''}
                </Text>
                {(med.schedules || []).map((sch: any, sIdx: number) => (
                  <Text key={sIdx} style={styles.medSchedule}>
                    Phase {sIdx + 1}: {sch.frequency} · {sch.duration} Days
                    {sch.quantity ? ` · Qty ${sch.quantity}` : ''}
                  </Text>
                ))}
                {med.instructions ? (
                  <Text style={styles.medInstr}>Instr: {med.instructions}</Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#F1F5F9'},
  flex1: {flex: 1},
  scrollContent: {padding: 12, gap: 10},
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  centerText: {fontSize: 13.5, color: '#64748B'},
  errorText: {fontSize: 14, color: '#B91C1C', textAlign: 'center'},
  retryBtn: {
    backgroundColor: '#0D6E7A',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {color: '#FFFFFF', fontWeight: '700', fontSize: 13.5},
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  badgeRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  dateText: {fontSize: 12.5, fontWeight: '700', color: '#0D6E7A'},
  title: {fontSize: 18, fontWeight: '800', color: '#0F172A'},
  subtitle: {fontSize: 13, color: '#475569'},
  actionsRow: {flexDirection: 'row', gap: 8, marginTop: 6},
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  actionBtnText: {fontSize: 12.5, fontWeight: '600', color: '#0D6E7A'},
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  cardTitle: {fontSize: 15, fontWeight: '700', color: '#0F172A'},
  metaLine: {fontSize: 13.5, color: '#334155'},
  vitalsRow: {flexDirection: 'row', gap: 10},
  vitalBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 2,
  },
  infoLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  vitalValue: {fontSize: 14, fontWeight: '700', color: '#0F172A'},
  fieldBlock: {gap: 3},
  detailText: {fontSize: 13.5, color: '#0F172A', lineHeight: 19},
  medItem: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 3,
  },
  medName: {fontSize: 14, fontWeight: '700', color: '#0F172A'},
  medSchedule: {fontSize: 12.5, color: '#0D6E7A', fontWeight: '600'},
  medInstr: {fontSize: 12, color: '#64748B'},
});

