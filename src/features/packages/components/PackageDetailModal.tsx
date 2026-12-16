/**
 * PackageDetailModal
 *
 * Displays full details of a patient package: status, patient metadata,
 * itemized charges, gross/discount/net/paid/balance breakdown, and revision history.
 */
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {formatINR} from '@/features/payments/api/paymentsRepository';
import {
  formatPackageDateTime,
  formatPackageDay,
  type PackageDetailResponse,
  type PatientPackage,
} from '../api/packagesRepository';

interface PackageDetailModalProps {
  visible: boolean;
  loading: boolean;
  data: PackageDetailResponse | null;
  onClose: () => void;
  onEdit: (pkg: PatientPackage) => void;
  onCancel: (pkg: PatientPackage) => void;
}

export default function PackageDetailModal({
  visible,
  loading,
  data,
  onClose,
  onEdit,
  onCancel,
}: PackageDetailModalProps) {
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;
  const pkg = data?.package ?? null;
  const patient = data?.patient ?? null;
  const summary = data?.summary ?? null;
  const isActive = pkg?.status === 'ACTIVE';

  const durationText = pkg?.duration_days
    ? `${pkg.duration_days} ${pkg.duration_days === 1 ? 'day' : 'days'}`
    : '-';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent={false}
      onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <MaterialCommunityIcons
                name="package-variant-closed"
                size={20}
                color="#0D6E7A"
              />
            </View>
            <View style={styles.headerCenter}>
              <Text style={styles.title} numberOfLines={2}>
                {pkg?.name || 'Package Details'}
              </Text>
              {pkg && (
                <View
                  style={[
                    styles.statusPill,
                    isActive ? styles.statusActive : styles.statusCancelled,
                  ]}>
                  <Text
                    style={[
                      styles.statusText,
                      isActive
                        ? styles.statusActiveText
                        : styles.statusCancelledText,
                    ]}>
                    {isActive ? 'ACTIVE' : 'CANCELLED'}
                  </Text>
                </View>
              )}
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          {loading || !pkg ? (
            <View style={styles.loaderBox}>
              <ActivityIndicator size="large" color="#0D6E7A" />
              <Text style={styles.loaderText}>Loading package...</Text>
            </View>
          ) : (
            <>
              <ScrollView
                style={styles.body}
                contentContainerStyle={styles.bodyContent}
                showsVerticalScrollIndicator={false}>
                {pkg.status === 'CANCELLED' && (
                  <View style={styles.noticeBox}>
                    <Text style={styles.noticeText}>
                      Cancelled
                      {pkg.cancelled_by_name
                        ? ` by ${pkg.cancelled_by_name}`
                        : ''}{' '}
                      on {formatPackageDateTime(pkg.cancelled_at)}. Reason:{' '}
                      {pkg.cancel_reason || '-'}
                    </Text>
                  </View>
                )}

                {/* Metadata Card */}
                <View style={styles.metaCard}>
                  <View style={styles.metaRowFull}>
                    <Text style={styles.metaLabel}>PATIENT</Text>
                    <Text style={styles.metaValue}>
                      {patient?.name || '-'}
                      {patient?.UHID ? ` · ${patient.UHID}` : ''}
                    </Text>
                  </View>

                  <View style={styles.metaSplitRow}>
                    <View style={styles.metaHalf}>
                      <Text style={styles.metaLabel}>START DATE</Text>
                      <Text style={styles.metaValue}>
                        {formatPackageDay(pkg.start_date)}
                      </Text>
                    </View>
                    <View style={styles.metaHalf}>
                      <Text style={styles.metaLabel}>DURATION</Text>
                      <Text style={styles.metaValue}>{durationText}</Text>
                    </View>
                  </View>

                  <View style={styles.metaRowFull}>
                    <Text style={styles.metaLabel}>CREATED BY</Text>
                    <Text style={styles.metaValue} numberOfLines={2}>
                      {pkg.created_by_name || '-'}
                    </Text>
                  </View>

                  {pkg.notes ? (
                    <View style={styles.metaRowFull}>
                      <Text style={styles.metaLabel}>NOTES</Text>
                      <Text style={styles.metaNote}>{pkg.notes}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Itemized Charges */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionTitle}>CHARGES</Text>
                  <View style={styles.itemsCard}>
                    {pkg.items.map((item, idx) => (
                      <View
                        key={`${item.name}-${idx}`}
                        style={[
                          styles.itemRow,
                          idx === pkg.items.length - 1 && styles.itemRowLast,
                        ]}>
                        <Text style={styles.itemName}>{item.name}</Text>
                        <Text style={styles.itemAmount}>
                          {formatINR(item.amount)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>

                {/* Payment Summary */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionTitle}>PAYMENT SUMMARY</Text>
                  <View style={styles.summaryBox}>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Package total</Text>
                      <Text style={styles.summaryValue}>
                        {formatINR(pkg.gross_amount)}
                      </Text>
                    </View>
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>
                        Discount
                        {pkg.discount_reason
                          ? ` (${pkg.discount_reason})`
                          : ''}
                      </Text>
                      <Text style={styles.summaryValue}>
                        - {formatINR(pkg.discount_amount)}
                      </Text>
                    </View>
                    <View style={[styles.summaryRow, styles.summaryDividerRow]}>
                      <Text style={styles.summaryBoldLabel}>Net payable</Text>
                      <Text style={styles.summaryBoldValue}>
                        {formatINR(pkg.net_amount)}
                      </Text>
                    </View>
                    {summary && (
                      <>
                        <View style={styles.summaryRow}>
                          <Text style={styles.summaryLabel}>
                            Paid so far (net of refunds)
                          </Text>
                          <Text style={styles.summaryValue}>
                            {formatINR(summary.paid)}
                          </Text>
                        </View>
                        <View
                          style={[styles.summaryRow, styles.summaryDividerRow]}>
                          <Text style={styles.summaryStrongLabel}>Balance</Text>
                          <Text
                            style={[
                              styles.summaryStrongValue,
                              summary.balance > 0
                                ? styles.balanceDue
                                : styles.balanceClear,
                            ]}>
                            {formatINR(summary.balance)}
                          </Text>
                        </View>
                      </>
                    )}
                  </View>
                  {summary && summary.balance < 0 && (
                    <Text style={styles.helperText}>
                      A negative balance means the patient has paid more than
                      the package.
                    </Text>
                  )}
                </View>

                {/* Change History */}
                {!!pkg.revision_history?.length && (
                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionTitle}>CHANGE HISTORY</Text>
                    <View style={styles.historyList}>
                      {[...pkg.revision_history].reverse().map((rev, idx) => (
                        <View key={idx} style={styles.historyCard}>
                          <View style={styles.historyTop}>
                            <Text style={styles.historyWhen}>
                              {formatPackageDateTime(rev.revised_at)}
                            </Text>
                            <Text style={styles.historyBy}>
                              {rev.by_name || '-'}
                            </Text>
                          </View>
                          <Text style={styles.historyFields}>
                            Changed: {rev.changes.map(c => c.field).join(', ')}
                          </Text>
                          {rev.note ? (
                            <Text style={styles.historyNote}>
                              Reason: {rev.note}
                            </Text>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </ScrollView>

              <View
                style={[styles.footer, {paddingBottom: bottomInset + 14}]}>
                <TouchableOpacity
                  style={styles.closeFooterBtn}
                  onPress={onClose}>
                  <Text style={styles.closeFooterText}>Close</Text>
                </TouchableOpacity>
                {isActive && (
                  <>
                    <TouchableOpacity
                      style={styles.cancelFooterBtn}
                      onPress={() => onCancel(pkg)}>
                      <MaterialCommunityIcons
                        name="cancel"
                        size={15}
                        color="#DC2626"
                      />
                      <Text style={styles.cancelFooterText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.editFooterBtn}
                      onPress={() => onEdit(pkg)}>
                      <MaterialCommunityIcons
                        name="pencil-outline"
                        size={15}
                        color="#FFFFFF"
                      />
                      <Text style={styles.editFooterText}>Edit</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '88%',
    flexShrink: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  headerIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 4,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusActive: {
    backgroundColor: '#F0FDFA',
  },
  statusCancelled: {
    backgroundColor: '#F1F5F9',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  statusActiveText: {
    color: '#0D6E7A',
  },
  statusCancelledText: {
    color: '#64748B',
  },
  loaderBox: {
    paddingVertical: 56,
    alignItems: 'center',
    gap: 12,
  },
  loaderText: {
    fontSize: 14,
    color: '#64748B',
  },
  body: {
    flexShrink: 1,
  },
  bodyContent: {
    padding: 18,
    gap: 16,
  },
  noticeBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#334155',
  },
  metaCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  metaRowFull: {
    gap: 2,
  },
  metaSplitRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  metaHalf: {
    flex: 1,
    gap: 2,
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  metaNote: {
    fontSize: 13,
    lineHeight: 18,
    color: '#334155',
  },
  sectionBlock: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  itemsCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    overflow: 'hidden',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  itemRowLast: {
    borderBottomWidth: 0,
  },
  itemName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: '#1E293B',
    paddingRight: 10,
  },
  itemAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  summaryBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  summaryLabel: {
    flex: 1,
    fontSize: 13,
    color: '#475569',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  summaryDividerRow: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
    marginTop: 2,
  },
  summaryStrongLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  summaryStrongValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  summaryBoldLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  summaryBoldValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  balanceDue: {
    color: '#DC2626',
  },
  balanceClear: {
    color: '#0D6E7A',
  },
  helperText: {
    fontSize: 12,
    color: '#64748B',
  },
  historyList: {
    gap: 8,
  },
  historyCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#FFFFFF',
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyWhen: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
  historyBy: {
    fontSize: 12,
    color: '#64748B',
  },
  historyFields: {
    fontSize: 12,
    color: '#475569',
  },
  historyNote: {
    fontSize: 12,
    color: '#0D6E7A',
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  closeFooterBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  closeFooterText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  cancelFooterBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelFooterText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },
  editFooterBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#0D6E7A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editFooterText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
