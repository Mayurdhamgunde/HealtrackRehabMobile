import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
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
import BackTopTab from '@/components/common/BackTopTab';
import type {RootStackParamList} from '@/app/navigation/types';
import {SessionCardTitle} from '@/features/appointments/components/SessionFormControls';
import {
  getLectureSessionById,
  type LectureSessionItem,
} from '../api/groupsRepository';
import {
  getAbsentPatientId,
  getLectureAttendanceStats,
} from '../utils/lectureSessionHelpers';

export default function LectureDetailScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, 'LectureDetail'>>();
  const {lectureId} = route.params;

  const [lecture, setLecture] = useState<LectureSessionItem | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchLecture = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getLectureSessionById(lectureId);
      setLecture(data);
    } catch (err) {
      console.warn('Error fetching lecture details:', err);
    } finally {
      setLoading(false);
    }
  }, [lectureId]);

  useFocusEffect(
    useCallback(() => {
      fetchLecture();
    }, [fetchLecture]),
  );

  if (loading) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="View Lecture Session" />
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading session details...</Text>
        </View>
      </View>
    );
  }

  if (!lecture) {
    return (
      <View style={styles.container}>
        <BackTopTab screenName="View Lecture Session" />
        <View style={styles.centerBox}>
          <Icon name="alert-circle-outline" size={42} color="#94A3B8" />
          <Text style={styles.emptyTitle}>Session not found.</Text>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const absentList = lecture.absent_patients || [];
  const {totalCount, absentCount, attendedCount} =
    getLectureAttendanceStats(lecture);
  const dateTimeValue = lecture.lecture_date
    ? lecture.lecture_start_time
      ? `${lecture.lecture_date} at ${lecture.lecture_start_time}`
      : lecture.lecture_date
    : 'N/A';

  return (
    <View style={styles.container}>
      <BackTopTab screenName="View Lecture Session" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: Math.max(insets.bottom + 24, 32)},
        ]}
        showsVerticalScrollIndicator={false}>
        {/* Page Header (matches Web ViewLectureSession) */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>
            View Lecture Session #{lecture.lecture_number}
          </Text>
          <Text style={styles.pageSubtitle}>
            Status: {lecture.status || 'Completed'}
          </Text>
        </View>

        {/* 1. Absentees Card */}
        <View style={styles.card}>
          <SessionCardTitle title={`Absentees (${absentCount})`} />
          {absentList.length > 0 ? (
            <View style={styles.absenteesList}>
              {absentList.map((p, idx) => (
                <View
                  key={getAbsentPatientId(p) || `abs-${idx}`}
                  style={styles.absentItemCard}>
                  <Text style={styles.absentPatientName}>
                    {p.patient_name || 'Patient'}
                  </Text>
                  <Text style={styles.absentReasonText}>
                    Reason: {p.reason || 'Not provided'}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.mutedNoteText}>No absentees recorded.</Text>
          )}
        </View>

        {/* 2. Lecture Info Card */}
        <View style={styles.card}>
          <SessionCardTitle title="Lecture Info" />

          <View style={styles.metaGridRow}>
            <View style={styles.metaGridCol}>
              <Text style={styles.fieldLabel}>DATE & TIME</Text>
              <Text style={styles.fieldValue}>{dateTimeValue}</Text>
            </View>
            <View style={styles.metaGridCol}>
              <Text style={styles.fieldLabel}>COUNSELOR</Text>
              <Text style={styles.fieldValue}>
                {lecture.counselor_name || 'N/A'}
              </Text>
            </View>
          </View>

          <View style={styles.metaBlock}>
            <Text style={styles.fieldLabel}>TOPIC NAME</Text>
            <Text style={styles.fieldValue}>{lecture.topic_name}</Text>
          </View>

          <View style={styles.metaBlockLast}>
            <Text style={styles.fieldLabel}>DESCRIPTION</Text>
            <Text style={styles.fieldValue}>
              {lecture.description?.trim() || 'N/A'}
            </Text>
          </View>
        </View>

        {/* 3. Counselor Notes Card */}
        <View style={styles.card}>
          <SessionCardTitle title="Counselor Notes" />
          <Text style={styles.fieldValue}>
            {lecture.counselor_notes?.trim() || 'No notes provided.'}
          </Text>
        </View>

        {/* 4. Compact Total Present Card (matches Web footerSummary bar) */}
        <View style={styles.actionCard}>
          <View style={styles.totalPresentBadge}>
            <Text style={styles.totalPresentBadgeText}>
              {attendedCount} / {totalCount}
            </Text>
          </View>
          <Text style={styles.totalPresentLabel}>Total Present</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7F9',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loadingText: {
    fontSize: 13.5,
    color: '#64748B',
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 10,
  },
  backBtn: {
    marginTop: 14,
    backgroundColor: '#007B8E',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  backBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  pageHeader: {
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F4C5C',
  },
  pageSubtitle: {
    fontSize: 13.5,
    color: '#6B7280',
    marginTop: 3,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  absenteesList: {
    gap: 8,
  },
  absentItemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  absentPatientName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  absentReasonText: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
  },
  mutedNoteText: {
    fontSize: 13.5,
    color: '#6B7280',
  },
  metaGridRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  metaGridCol: {
    flex: 1,
  },
  metaBlock: {
    marginBottom: 14,
  },
  metaBlockLast: {
    marginBottom: 0,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  fieldValue: {
    fontSize: 14,
    color: '#111827',
    lineHeight: 20,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  totalPresentBadge: {
    backgroundColor: '#007B8E',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  totalPresentBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  totalPresentLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
});
