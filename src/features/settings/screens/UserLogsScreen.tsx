import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import BackTopTab from '@/components/common/BackTopTab';
import {
  getUserAuditLogs,
  type UserLogItem,
} from '@/features/settings/api/settingsRepository';

export default function UserLogsScreen() {
  const [logs, setLogs] = useState<UserLogItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getUserAuditLogs();
      setLogs(res.logs);
      setTotalCount(res.total);
    } catch (err) {
      console.warn('Error fetching audit logs:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchLogs();
  };

  const renderLogCard = ({item}: {item: UserLogItem}) => {
    const timeDisplay = item.timestamp || item.created_at
      ? new Date(item.timestamp || item.created_at || '').toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Recent';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.actionBadge}>
            <MaterialCommunityIcons
              name="history"
              size={14}
              color="#007B8E"
            />
            <Text style={styles.actionBadgeText}>
              {item.action || 'Audit Record'}
            </Text>
          </View>
          <Text style={styles.dateText}>{timeDisplay}</Text>
        </View>

        <Text style={styles.userNameText}>
          {item.user_name || item.doctor_name || 'Staff User'}
        </Text>

        {item.description ? (
          <Text style={styles.descriptionText}>{item.description}</Text>
        ) : null}

        {item.ip_address ? (
          <View style={styles.cardFooter}>
            <MaterialCommunityIcons name="ip-network" size={13} color="#888888" />
            <Text style={styles.footerText}>IP: {item.ip_address}</Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="User Activity Logs" />

      <View style={styles.body}>
        <View style={styles.summaryBar}>
          <Text style={styles.summaryText}>
            Showing {logs.length} of {totalCount} Recorded Events
          </Text>
        </View>

        {loading && !refreshing ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.centerText}>Loading audit logs...</Text>
          </View>
        ) : (
          <FlatList
            data={logs}
            keyExtractor={(item, idx) => item._id || `log-${idx}`}
            renderItem={renderLogCard}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor="#FFFFFF"
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <MaterialCommunityIcons
                  name="shield-outline"
                  size={52}
                  color="#1E1E1E"
                />
                <Text style={styles.emptyTitle}>No Activity Logs</Text>
                <Text style={styles.emptySubtitle}>
                  Recorded user actions will appear here for security and compliance.
                </Text>
              </View>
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
    backgroundColor: '#007B8E',
  },
  body: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  summaryBar: {
    marginBottom: 10,
  },
  summaryText: {
    fontSize: 12,
    color: '#E2E8F0',
    fontWeight: '500',
  },
  listContent: {
    paddingBottom: 48,
  },
  card: {
    backgroundColor: '#1E1E1E',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  actionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#13353A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  actionBadgeText: {
    fontSize: 11,
    color: '#007B8E',
    fontWeight: 'bold',
  },
  dateText: {
    fontSize: 12,
    color: '#888888',
  },
  userNameText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginTop: 2,
    marginBottom: 4,
  },
  descriptionText: {
    fontSize: 13,
    color: '#CBD5E1',
    lineHeight: 18,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
  },
  footerText: {
    fontSize: 11,
    color: '#888888',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 60,
  },
  centerText: {
    color: '#FFFFFF',
    marginTop: 12,
    fontSize: 14,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginTop: 14,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#E2E8F0',
    marginTop: 6,
    textAlign: 'center',
  },
});

