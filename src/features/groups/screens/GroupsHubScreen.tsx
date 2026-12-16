import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
import BackTopTab from '@/components/common/BackTopTab';
import {SessionCardTitle} from '@/features/appointments/components/SessionFormControls';
import {
  deleteLectureSession,
  getLectureSessions,
  type LectureSessionItem,
} from '../api/groupsRepository';
import {
  formatLectureDisplayDate,
  getLectureAttendanceStats,
} from '../utils/lectureSessionHelpers';

const PAGE_LIMIT = 10;

export default function GroupsHubScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [lectures, setLectures] = useState<LectureSessionItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 450);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchLectures = useCallback(
    async (
      query: string,
      targetPage: number,
      signal?: AbortSignal,
      silent = false,
    ) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const res = await getLectureSessions(
          query,
          targetPage,
          PAGE_LIMIT,
          signal,
        );
        if (signal?.aborted) {
          return;
        }
        setLectures(res.lectures);
        setTotalPages(Math.max(1, res.pages));
        setTotalCount(res.total);
      } catch (err: any) {
        if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
          console.warn('Failed to fetch lecture sessions:', err);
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
      fetchLectures(debouncedSearch, page, controller.signal);
      return () => controller.abort();
    }, [debouncedSearch, fetchLectures, page]),
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLectures(debouncedSearch, page, undefined, true);
  }, [debouncedSearch, fetchLectures, page]);

  const handleDeletePrompt = useCallback(
    (item: LectureSessionItem) => {
      Alert.alert(
        'Are you sure you want to delete?',
        `You are about to permanently delete "#${item.lecture_number} - ${item.topic_name}". This action cannot be undone.`,
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Delete session',
            style: 'destructive',
            onPress: async () => {
              setDeletingId(item._id);
              try {
                await deleteLectureSession(item._id);
                await fetchLectures(debouncedSearch, page, undefined, true);
              } catch (err: any) {
                const msg =
                  err?.response?.data?.msg || 'Failed to delete session.';
                Alert.alert('Error', msg);
              } finally {
                setDeletingId(null);
              }
            },
          },
        ],
      );
    },
    [debouncedSearch, fetchLectures, page],
  );

  const renderLectureCard = useCallback(
    ({item}: {item: LectureSessionItem}) => {
      const {totalCount: expectedCount, absentCount, attendedCount, isCancelled} =
        getLectureAttendanceStats(item);
      const displayDate = formatLectureDisplayDate(item);
      const counselorLabel = item.counselor_name?.trim() || 'Counselor';
      const isRowDeleting = deletingId === item._id;

      return (
        <TouchableOpacity
          style={[styles.card, isCancelled ? styles.cardCancelled : undefined]}
          activeOpacity={0.82}
          onPress={() =>
            navigation.navigate('LectureDetail', {
              lectureId: item._id,
              topicName: item.topic_name,
            })
          }>
          <View style={styles.cardTopRow}>
            <View style={styles.topicBlock}>
              <View style={styles.bookIconWrap}>
                <Icon name="book-open-variant" size={18} color="#007B8E" />
              </View>
              <View style={styles.topicTextCol}>
                <Text style={styles.topicTitle} numberOfLines={2}>
                  {item.lecture_number} - {item.topic_name}
                </Text>
                <Text style={styles.absentSubText}>{absentCount} Absent</Text>
              </View>
            </View>
            <Text style={styles.dateText}>{displayDate}</Text>
          </View>

          <View style={styles.pillsRow}>
            {isCancelled ? (
              <View style={styles.cancelledPill}>
                <Text style={styles.cancelledPillText}>Cancelled</Text>
              </View>
            ) : (
              <View style={styles.attendancePill}>
                <Text style={styles.attendancePillText}>
                  {attendedCount} / {expectedCount} Present
                </Text>
              </View>
            )}

            <View style={styles.counselorPill}>
              <Text style={styles.counselorPillText} numberOfLines={1}>
                {counselorLabel.toUpperCase()}
              </Text>
            </View>
          </View>

          <View style={styles.cardActionsRow}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() =>
                navigation.navigate('LectureDetail', {
                  lectureId: item._id,
                  topicName: item.topic_name,
                })
              }
              activeOpacity={0.7}>
              <Icon name="eye-outline" size={16} color="#475569" />
              <Text style={styles.actionBtnText}>View</Text>
            </TouchableOpacity>

            {!isCancelled ? (
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() =>
                  navigation.navigate('EditLectureSession', {
                    lectureId: item._id,
                  })
                }
                activeOpacity={0.7}>
                <Icon name="pencil-outline" size={16} color="#007B8E" />
                <Text style={[styles.actionBtnText, styles.editBtnText]}>
                  Edit
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={[styles.actionBtn, styles.deleteActionBtn]}
              onPress={() => handleDeletePrompt(item)}
              disabled={isRowDeleting}
              activeOpacity={0.7}>
              {isRowDeleting ? (
                <ActivityIndicator size="small" color="#DC2626" />
              ) : (
                <>
                  <Icon name="trash-can-outline" size={16} color="#DC2626" />
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      );
    },
    [deletingId, handleDeletePrompt, navigation],
  );

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Lecture Sessions" />

      <View style={styles.body}>
        {/* Header Card */}
        <View style={styles.headerCard}>
          <View style={styles.headerTextCol}>
            <Text style={styles.headerTitle}>Lecture Sessions</Text>
            <Text style={styles.headerSubtitle}>
              Manage and maintain clinic lecture records and attendance.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.addNewBtn}
            onPress={() => navigation.navigate('CreateLectureSession')}
            activeOpacity={0.85}>
            <Icon name="plus" size={17} color="#FFFFFF" />
            <Text style={styles.addNewBtnText}>Add New</Text>
          </TouchableOpacity>
        </View>

        {/* Directory & Search Card */}
        <View style={styles.directoryCard}>
          <SessionCardTitle
            title="Session Directory"
            rightBadge={
              totalCount > 0 ? (
                <Text style={styles.totalMetaText}>{totalCount} total</Text>
              ) : undefined
            }
          />
          <View style={styles.searchBox}>
            <Icon name="magnify" size={19} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search Topic or Counselor..."
              placeholderTextColor="#94A3B8"
              value={searchTerm}
              onChangeText={val => {
                setSearchTerm(val);
                setPage(1);
              }}
              autoCorrect={false}
              autoCapitalize="none"
            />
            {searchTerm.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setSearchTerm('');
                  setPage(1);
                }}
                hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                <Icon name="close-circle" size={18} color="#94A3B8" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {loading && !refreshing ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#007B8E" />
            <Text style={styles.centerText}>Loading sessions...</Text>
          </View>
        ) : (
          <FlatList
            data={lectures}
            keyExtractor={(item, idx) => item._id || `lec-${idx}`}
            renderItem={renderLectureCard}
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
                <Icon name="book-open-page-variant-outline" size={44} color="#94A3B8" />
                <Text style={styles.emptyTitle}>
                  {debouncedSearch
                    ? 'No matching sessions found.'
                    : 'No sessions found'}
                </Text>
                <Text style={styles.emptySub}>
                  {debouncedSearch
                    ? 'Try searching a different topic or counselor name.'
                    : 'Tap Add New above to record your first lecture session.'}
                </Text>
              </View>
            }
            ListFooterComponent={
              totalCount > 0 ? (
                <View style={styles.paginationCard}>
                  <Text style={styles.pageInfoText}>
                    Showing page {page} of {totalPages} ({totalCount} total items)
                  </Text>
                  <View style={styles.pageControls}>
                    <TouchableOpacity
                      style={[
                        styles.pageArrowBtn,
                        page <= 1 ? styles.pageArrowDisabled : undefined,
                      ]}
                      disabled={page <= 1}
                      onPress={() => setPage(prev => Math.max(1, prev - 1))}>
                      <Icon
                        name="chevron-left"
                        size={18}
                        color={page <= 1 ? '#CBD5E1' : '#334155'}
                      />
                    </TouchableOpacity>

                    <View style={styles.pageNumberBadge}>
                      <Text style={styles.pageNumberText}>{page}</Text>
                    </View>

                    <TouchableOpacity
                      style={[
                        styles.pageArrowBtn,
                        page >= totalPages
                          ? styles.pageArrowDisabled
                          : undefined,
                      ]}
                      disabled={page >= totalPages}
                      onPress={() =>
                        setPage(prev => Math.min(totalPages, prev + 1))
                      }>
                      <Icon
                        name="chevron-right"
                        size={18}
                        color={page >= totalPages ? '#CBD5E1' : '#334155'}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : undefined
            }
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  body: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  headerTextCol: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 17,
  },
  addNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007B8E',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 4,
  },
  addNewBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  directoryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  totalMetaText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 11,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  listContent: {
    gap: 10,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardCancelled: {
    opacity: 0.72,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  topicBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bookIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#E6F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  topicTextCol: {
    flex: 1,
  },
  topicTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 20,
  },
  absentSubText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#64748B',
    marginTop: 2,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
    marginTop: 2,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  attendancePill: {
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  attendancePillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B45309',
  },
  cancelledPill: {
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  cancelledPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B91C1C',
  },
  counselorPill: {
    backgroundColor: '#E6F4F6',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '65%',
  },
  counselorPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#007B8E',
    letterSpacing: 0.3,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  editBtnText: {
    color: '#007B8E',
  },
  deleteActionBtn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  deleteBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#DC2626',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  centerText: {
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
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  paginationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 4,
  },
  pageInfoText: {
    fontSize: 12,
    color: '#64748B',
    flex: 1,
    marginRight: 8,
  },
  pageControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pageArrowBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageArrowDisabled: {
    opacity: 0.5,
  },
  pageNumberBadge: {
    minWidth: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#007B8E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  pageNumberText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
