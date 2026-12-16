import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import BackTopTab from '@/components/common/BackTopTab';
import {
  getFormTemplates,
  getPatientAssessments,
  type AssessmentTemplate,
  type CompletedAssessment,
} from '@/features/assessments/api/assessmentRepository';
import type {RootStackParamList} from '@/app/navigation/types';

export default function AssessmentsListScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'AssessmentsList'>>();
  const patientId = route.params?.patientId;
  const patientName = route.params?.patientName;

  const [activeTab, setActiveTab] = useState<'templates' | 'completed'>(
    patientId ? 'completed' : 'templates',
  );
  const [templates, setTemplates] = useState<AssessmentTemplate[]>([]);
  const [completed, setCompleted] = useState<CompletedAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const tpls = await getFormTemplates();
      setTemplates(tpls);

      if (patientId) {
        const past = await getPatientAssessments(patientId);
        setCompleted(past);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [patientId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const renderTemplateCard = ({item}: {item: AssessmentTemplate}) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.iconBadge}>
          <MaterialCommunityIcons name="clipboard-text-outline" size={22} color="#007B8E" />
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.cardTitle}>{item.assessmentName}</Text>
          <Text style={styles.cardSubtitle}>
            {item.description || 'Clinical evaluation protocol'}
          </Text>
          <View style={styles.metaRow}>
            <MaterialCommunityIcons name="format-list-numbered" size={13} color="#64748B" />
            <Text style={styles.metaText}>{item.questions?.length || 0} Questions</Text>
          </View>
        </View>
      </View>

      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => {
          if (patientId) {
            navigation.navigate('TakeAssessment', {
              patientId,
              patientName,
              templateId: item._id,
            });
          } else {
            // General template view or prompt to pick patient
            navigation.navigate('Main');
          }
        }}
        activeOpacity={0.8}>
        <MaterialCommunityIcons name="pencil-box-outline" size={16} color="#FFFFFF" />
        <Text style={styles.actionBtnText}>
          {patientId ? 'Administer Assessment' : 'View Protocol'}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const renderCompletedCard = ({item}: {item: CompletedAssessment}) => {
    const dateStr = item.date_taken || item.createdAt;
    const formattedDate = dateStr
      ? new Date(dateStr).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : null;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconBadge, styles.iconBadgeCompleted]}>
            <MaterialCommunityIcons name="check-decagram" size={22} color="#16A34A" />
          </View>
          <View style={styles.cardInfo}>
            <Text style={styles.cardTitle}>{item.assessment_name}</Text>
            {formattedDate ? (
              <View style={styles.metaRow}>
                <MaterialCommunityIcons name="calendar-check" size={13} color="#64748B" />
                <Text style={styles.metaText}>Completed on: {formattedDate}</Text>
              </View>
            ) : null}
            {item.general_notes ? (
              <Text style={styles.notesText} numberOfLines={2}>
                Notes: {item.general_notes}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName={patientId ? `Assessments: ${patientName || ''}` : 'Clinical Assessments'} />

      {patientId && (
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'completed' && styles.tabBtnActive]}
            onPress={() => setActiveTab('completed')}
            activeOpacity={0.7}>
            <Text style={[styles.tabBtnText, activeTab === 'completed' && styles.tabBtnTextActive]}>
              Completed ({completed.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'templates' && styles.tabBtnActive]}
            onPress={() => setActiveTab('templates')}
            activeOpacity={0.7}>
            <Text style={[styles.tabBtnText, activeTab === 'templates' && styles.tabBtnTextActive]}>
              Available Templates ({templates.length})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {loading && !refreshing ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.loadingText}>Loading assessments...</Text>
        </View>
      ) : activeTab === 'completed' ? (
        completed.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="clipboard-check-outline" size={54} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No Completed Assessments</Text>
            <Text style={styles.emptySubtitle}>
              No clinical assessments recorded for this patient yet.
            </Text>
            <TouchableOpacity
              style={styles.newAssessmentBtn}
              onPress={() => setActiveTab('templates')}>
              <Text style={styles.newAssessmentBtnText}>Choose a Template</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={completed}
            keyExtractor={item => item._id}
            renderItem={renderCompletedCard}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#007B8E']} />
            }
          />
        )
      ) : templates.length === 0 ? (
        <View style={styles.emptyContainer}>
          <MaterialCommunityIcons name="clipboard-alert-outline" size={54} color="#CBD5E1" />
          <Text style={styles.emptyTitle}>No Assessment Templates</Text>
          <Text style={styles.emptySubtitle}>
            Configure assessment templates in the web Form Builder.
          </Text>
        </View>
      ) : (
        <FlatList
          data={templates}
          keyExtractor={item => item._id}
          renderItem={renderTemplateCard}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#007B8E']} />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7F9',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabBtnActive: {
    backgroundColor: '#007B8E',
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 10,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E0F2F5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  iconBadgeCompleted: {
    backgroundColor: '#DCFCE7',
  },
  cardInfo: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  metaText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  notesText: {
    fontSize: 12,
    color: '#334155',
    marginTop: 6,
    fontStyle: 'italic',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007B8E',
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 12,
    gap: 6,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#334155',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  newAssessmentBtn: {
    marginTop: 16,
    backgroundColor: '#007B8E',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  newAssessmentBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
});

