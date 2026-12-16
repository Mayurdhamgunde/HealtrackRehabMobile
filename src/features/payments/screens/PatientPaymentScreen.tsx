/**
 * PatientPaymentScreen (Web-synced Payments Register + Ledger + Modals)
 *
 * Mirrors Web DoctorHealtrackai/src/screens/PaymentScreen.tsx (`cdde1b5`):
 * - Centre-wide Stats (Collected, Refunded, Net Collection)
 * - Payment Register (`GET /payments`) with search by receipt, Mode/Purpose/Entry/Date filters, Show Voided, pagination
 * - 5 row actions matching Web: View Detail, Download Payment Slip PDF, Download Statement PDF, Edit, Void
 * - Modals: Create/Edit Payment (with live Patient Search & Package Balance preview), Detail, Patient Ledger, Refund, Void
 */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import BackTopTab from '@/components/common/BackTopTab';
import CalendarPickerModal from '@/components/common/CalendarPickerModal';
import {searchPatients} from '@/features/patients/api/patientRepository';
import {
  MODES,
  MODE_LABELS,
  PURPOSES,
  PURPOSE_LABELS,
  createPayment,
  formatINR,
  getPatientPaymentSummary,
  getPaymentDetail,
  isoFromDateYMD,
  listPayments,
  refundPayment,
  round2,
  toDateYMD,
  updatePayment,
  voidPayment,
  type PatientPaymentSummary,
  type PaymentDetailResponse,
  type PaymentRecord,
} from '@/features/payments/api/paymentsRepository';
import {
  printPatientStatementPdf,
  printPaymentReceiptPdf,
} from '@/features/plans/utils/printTemplates';
import type {RootStackParamList} from '@/app/navigation/types';

type PatientPaymentRouteProp = RouteProp<RootStackParamList, 'PatientPayment'>;

interface PickedPatient {
  _id: string;
  name: string;
  UHID?: string;
  phone?: string;
  email?: string;
}

interface PatientBillingSnapshot {
  package: {name: string} | null;
  total_due: number;
  net_paid: number;
  balance: number;
}

interface BreakdownDraftItem {
  name: string;
  amount: string;
}

const ENTRY_OPTIONS = [
  {value: '', label: 'Payments & refunds'},
  {value: 'PAYMENT', label: 'Payments only'},
  {value: 'REFUND', label: 'Refunds only'},
] as const;

const PAGE_SIZE = 10;

type ActiveModalState =
  | {kind: 'form'; editing: PaymentRecord | null}
  | {kind: 'detail'; loading: boolean; data: PaymentDetailResponse | null}
  | {kind: 'ledger'; loading: boolean; data: PatientPaymentSummary | null}
  | {kind: 'refund'; payment: PaymentRecord; refundable: number}
  | {kind: 'void'; payment: PaymentRecord}
  | {kind: 'filterSelect'; target: 'mode' | 'purpose' | 'entry'}
  | null;

type CalendarTarget = 'formDate' | 'filterFrom' | 'filterTo' | null;

const FIELD_LABELS: Record<string, string> = {
  amount: 'Amount',
  mode: 'Mode',
  purpose: 'Purpose',
  date: 'Date',
  line_items: 'Breakdown',
  transaction_ref: 'Reference No.',
  notes: 'Notes',
};

function formatDateTime(d?: string): string {
  if (!d) return '-';
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getApiErrorMsg(err: any, fallback: string): string {
  return (
    err?.response?.data?.error ||
    err?.response?.data?.msg ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export default function PatientPaymentScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;
  const route = useRoute<PatientPaymentRouteProp>();
  const initialPatientId = route.params?.patientId;
  const initialPatientName = route.params?.patientName;
  const initialPatientUhid = route.params?.patientUhid;

  // Register list state (exact Web PaymentScreen.tsx parity)
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totals, setTotals] = useState({collected: 0, refunded: 0, net: 0});

  // Register filters
  const [modeFilter, setModeFilter] = useState('');
  const [purposeFilter, setPurposeFilter] = useState('');
  const [entryFilter, setEntryFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [includeVoided, setIncludeVoided] = useState(false);

  // Unified dialog & calendar state (never concurrent native Modals)
  const [modal, setModal] = useState<ActiveModalState>(null);
  const [calendarTarget, setCalendarTarget] = useState<CalendarTarget>(null);
  const [submitting, setSubmitting] = useState(false);
  const [printingKey, setPrintingKey] = useState<string | null>(null);

  // Create / Edit Form State
  const [formPatient, setFormPatient] = useState<PickedPatient | null>(null);
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState<PickedPatient[]>([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [billing, setBilling] = useState<PatientBillingSnapshot | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);

  const [amountInput, setAmountInput] = useState('');
  const [mode, setMode] = useState<string>('CASH');
  const [purpose, setPurpose] = useState<string>('OTHER');
  const [dateYmd, setDateYmd] = useState<string>(toDateYMD());
  const [transactionRef, setTransactionRef] = useState('');
  const [notes, setNotes] = useState('');
  const [lineItems, setLineItems] = useState<BreakdownDraftItem[]>([]);

  // Refund Form State
  const [refundAmount, setRefundAmount] = useState('');
  const [refundMode, setRefundMode] = useState('');
  const [refundRef, setRefundRef] = useState('');
  const [refundNotes, setRefundNotes] = useState('');

  // Track whether Edit/Refund/Void was opened from Detail so Detail refreshes on save
  const detailReturnIdRef = useRef<string | null>(null);
  const didAutoOpenRef = useRef(false);

  // Void State
  const [voidReason, setVoidReason] = useState('');

  const fetchPayments = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await listPayments({
          page,
          limit: PAGE_SIZE,
          receipt_number: searchTerm.trim() || undefined,
          mode: modeFilter || undefined,
          purpose: purposeFilter || undefined,
          entry_type: entryFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          include_voided: includeVoided,
        });
        setPayments(res.payments);
        setTotalPages(Math.max(res.pagination.pages || 1, 1));
        setTotalCount(res.pagination.total || 0);
        setTotals(res.totals);
      } catch (err: any) {
        Alert.alert(
          'Load Error',
          getApiErrorMsg(err, 'Failed to fetch payments register.'),
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [
      page,
      searchTerm,
      modeFilter,
      purposeFilter,
      entryFilter,
      fromDate,
      toDate,
      includeVoided,
    ],
  );

  // Debounced fetch on filter/search/page change (matching Web)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      fetchPayments();
    }, 300);
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, [fetchPayments]);

  const hasActiveFilters = Boolean(
    modeFilter ||
      purposeFilter ||
      entryFilter ||
      fromDate ||
      toDate ||
      includeVoided ||
      searchTerm.trim(),
  );

  const clearFilters = () => {
    setModeFilter('');
    setPurposeFilter('');
    setEntryFilter('');
    setFromDate('');
    setToDate('');
    setIncludeVoided(false);
    setSearchTerm('');
    setPage(1);
  };

  // Patient search inside Create Form
  useEffect(() => {
    if (modal?.kind !== 'form' || modal.editing || formPatient) return;
    const q = patientQuery.trim();
    if (!q) {
      setPatientResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingPatients(true);
      try {
        const list = await searchPatients(q);
        setPatientResults(
          list.slice(0, 8).map(p => ({
            _id: p._id,
            name:
              [
                p.patient_first_name,
                p.patient_middle_name,
                p.patient_last_name,
              ]
                .filter(Boolean)
                .join(' ') || 'Unnamed patient',
            UHID: p.UHID,
            phone: p.patient_phone,
            email: p.patient_email,
          })),
        );
      } catch {
        setPatientResults([]);
      } finally {
        setSearchingPatients(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [patientQuery, modal, formPatient]);

  // Live Patient Billing Snapshot inside Form
  const billingPatientId = formPatient?._id;
  useEffect(() => {
    if (modal?.kind !== 'form' || !billingPatientId) {
      setBilling(null);
      return;
    }
    let cancelled = false;
    setBillingLoading(true);
    getPatientPaymentSummary(billingPatientId, 1)
      .then(res => {
        if (cancelled) return;
        setBilling({
          package: res.package ? {name: res.package.name} : null,
          total_due: res.summary?.total_due || 0,
          net_paid: res.summary?.net_paid || 0,
          balance: res.summary?.balance || 0,
        });
      })
      .catch(() => {
        if (!cancelled) setBilling(null);
      })
      .finally(() => {
        if (!cancelled) setBillingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [billingPatientId, modal]);

  const openRecordForm = (editing: PaymentRecord | null = null) => {
    setCalendarTarget(null);
    if (editing === null) {
      detailReturnIdRef.current = null;
    }
    setPatientQuery('');
    setPatientResults([]);
    if (editing) {
      setFormPatient(
        editing.patient
          ? {
              _id: editing.patient._id,
              name: editing.patient.name,
              UHID: editing.patient.UHID,
            }
          : {_id: editing.patient_id, name: 'Patient'},
      );
      setAmountInput(String(editing.amount));
      setMode(editing.mode || 'CASH');
      setPurpose(editing.purpose || 'OTHER');
      setDateYmd(toDateYMD(new Date(editing.date)));
      setTransactionRef(editing.transaction_ref || '');
      setNotes(editing.notes || '');
      setLineItems(
        (editing.line_items || []).map(i => ({
          name: i.name,
          amount: String(i.amount),
        })),
      );
    } else {
      setFormPatient(
        initialPatientId
          ? {
              _id: initialPatientId,
              name: initialPatientName || 'Patient',
              UHID: initialPatientUhid,
            }
          : null,
      );
      setAmountInput('');
      setMode('CASH');
      setPurpose('OTHER');
      setDateYmd(toDateYMD());
      setTransactionRef('');
      setNotes('');
      setLineItems([]);
    }
    setModal({kind: 'form', editing});
  };

  const openDetailModal = async (paymentId: string) => {
    setModal({kind: 'detail', loading: true, data: null});
    try {
      const detail = await getPaymentDetail(paymentId);
      setModal({kind: 'detail', loading: false, data: detail});
    } catch (err: any) {
      setModal(null);
      Alert.alert(
        'Error',
        getApiErrorMsg(err, 'Failed to load payment details.'),
      );
    }
  };

  const openLedgerModal = async (targetPatientId: string) => {
    setModal({kind: 'ledger', loading: true, data: null});
    try {
      const summary = await getPatientPaymentSummary(targetPatientId, 50);
      setModal({kind: 'ledger', loading: false, data: summary});
    } catch (err: any) {
      setModal(null);
      Alert.alert(
        'Error',
        getApiErrorMsg(err, "Failed to load patient's payment summary."),
      );
    }
  };

  const handleDownloadReceipt = async (p: PaymentRecord) => {
    if (printingKey) return;
    const key = `receipt:${p._id}`;
    setPrintingKey(key);
    try {
      await printPaymentReceiptPdf(p._id, p.receipt_number || 'Receipt');
    } catch (err: any) {
      Alert.alert(
        'Print Failed',
        getApiErrorMsg(err, 'Unable to generate payment receipt PDF.'),
      );
    } finally {
      setPrintingKey(null);
    }
  };

  const handleDownloadStatement = async (
    targetPatientId: string,
    targetPatientName?: string,
  ) => {
    if (printingKey) return;
    const key = `statement:${targetPatientId}`;
    setPrintingKey(key);
    try {
      await printPatientStatementPdf(
        targetPatientId,
        targetPatientName || 'Patient',
      );
    } catch (err: any) {
      Alert.alert(
        'Print Failed',
        getApiErrorMsg(err, 'Unable to generate billing statement PDF.'),
      );
    } finally {
      setPrintingKey(null);
    }
  };

  // Auto-open Record Payment pre-filled when navigated from PatientDetailScreen
  useEffect(() => {
    if (initialPatientId && !didAutoOpenRef.current) {
      didAutoOpenRef.current = true;
      setFormPatient({
        _id: initialPatientId,
        name: initialPatientName || 'Patient',
        UHID: initialPatientUhid,
      });
      setAmountInput('');
      setMode('CASH');
      setPurpose('OTHER');
      setDateYmd(toDateYMD());
      setTransactionRef('');
      setNotes('');
      setLineItems([]);
      setModal({kind: 'form', editing: null});
    }
  }, [initialPatientId, initialPatientName, initialPatientUhid]);

  const handleSavePayment = async () => {
    if (modal?.kind !== 'form') return;
    const editing = modal.editing;

    if (!formPatient) {
      Alert.alert('Validation Error', 'Please select a patient.');
      return;
    }

    const amt = Number(amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Validation Error', 'Amount must be greater than zero.');
      return;
    }

    const cleanedItems = lineItems
      .filter(i => i.name.trim() || i.amount.trim())
      .map(i => ({name: i.name.trim(), amount: Number(i.amount)}));

    if (
      cleanedItems.some(
        i => !i.name || !Number.isFinite(i.amount) || i.amount < 0,
      )
    ) {
      Alert.alert(
        'Validation Error',
        'Each breakdown row needs a name and a valid amount.',
      );
      return;
    }

    if (cleanedItems.reduce((s, i) => s + i.amount, 0) > amt + 0.001) {
      Alert.alert(
        'Validation Error',
        'Breakdown total cannot exceed the payment amount.',
      );
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        const effectiveRef = mode === 'CASH' ? '' : transactionRef.trim();
        const changes: Record<string, unknown> = {};
        if (amt !== editing.amount) changes.amount = amt;
        if (mode !== editing.mode) changes.mode = mode;
        if (purpose !== (editing.purpose || 'OTHER')) changes.purpose = purpose;
        if (effectiveRef !== (editing.transaction_ref || '')) {
          changes.transaction_ref = effectiveRef;
        }
        if (notes.trim() !== (editing.notes || '')) {
          changes.notes = notes.trim();
        }
        if (dateYmd !== toDateYMD(new Date(editing.date))) {
          changes.date = isoFromDateYMD(dateYmd);
        }
        if (
          JSON.stringify(cleanedItems) !==
          JSON.stringify(editing.line_items || [])
        ) {
          changes.line_items = cleanedItems;
        }

        if (Object.keys(changes).length === 0) {
          detailReturnIdRef.current = null;
          setModal(null);
          return;
        }
        await updatePayment(editing._id, changes);
      } else {
        await createPayment({
          patient_id: formPatient._id,
          amount: amt,
          mode,
          purpose,
          date: isoFromDateYMD(dateYmd),
          transaction_ref:
            mode !== 'CASH' ? transactionRef.trim() || undefined : undefined,
          notes: notes.trim() || undefined,
          line_items: cleanedItems,
        });
      }

      const returnDetailId = editing ? detailReturnIdRef.current : null;
      detailReturnIdRef.current = null;
      fetchPayments(true);
      if (returnDetailId) {
        openDetailModal(returnDetailId);
      } else {
        setModal(null);
      }
    } catch (err: any) {
      Alert.alert('Save Failed', getApiErrorMsg(err, 'Failed to save payment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRefund = async () => {
    if (modal?.kind !== 'refund') return;
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Validation Error', 'Refund amount must be greater than zero.');
      return;
    }
    if (amt > modal.refundable + 0.001) {
      Alert.alert(
        'Validation Error',
        `Refund cannot exceed ${formatINR(modal.refundable)}.`,
      );
      return;
    }
    if (!refundNotes.trim()) {
      Alert.alert('Validation Error', 'Please enter a reason for the refund.');
      return;
    }

    setSubmitting(true);
    try {
      const targetPaymentId = modal.payment._id;
      await refundPayment(targetPaymentId, {
        amount: amt,
        notes: refundNotes.trim(),
        mode: refundMode || undefined,
        transaction_ref: refundRef.trim() || undefined,
      });
      detailReturnIdRef.current = null;
      fetchPayments(true);
      openDetailModal(targetPaymentId);
    } catch (err: any) {
      Alert.alert(
        'Refund Failed',
        getApiErrorMsg(err, 'Failed to record refund.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmVoid = async () => {
    if (modal?.kind !== 'void') return;
    if (!voidReason.trim()) {
      Alert.alert(
        'Validation Error',
        'A reason is required to void a payment.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const voidedId = modal.payment._id;
      await voidPayment(voidedId, voidReason.trim());
      const returnDetailId = detailReturnIdRef.current;
      detailReturnIdRef.current = null;
      fetchPayments(true);
      if (returnDetailId === voidedId) {
        openDetailModal(voidedId);
      } else {
        setModal(null);
      }
    } catch (err: any) {
      Alert.alert('Void Failed', getApiErrorMsg(err, 'Failed to void payment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const editingPayment = modal?.kind === 'form' ? modal.editing : null;
  const editingAddBack =
    editingPayment && editingPayment.entry_type !== 'REFUND'
      ? editingPayment.amount
      : 0;
  const balanceBeforeThis = billing
    ? round2(billing.balance + editingAddBack)
    : 0;
  const enteredAmount = Number(amountInput) || 0;
  const balanceAfterThis = round2(balanceBeforeThis - enteredAmount);

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Payments" />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scrollContent,
          {paddingBottom: bottomInset + 24},
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchPayments(true);
            }}
            colors={['#0D6E7A']}
          />
        }>
        {/* Page Header matching Packages & Web PaymentScreen */}
        <View style={styles.pageHeaderCard}>
          <View style={styles.headerTopRow}>
            <View style={styles.headerIconBox}>
              <MaterialCommunityIcons
                name="currency-inr"
                size={20}
                color="#0D6E7A"
              />
            </View>
            <View style={styles.pageHeaderText}>
              <Text style={styles.pageTitle}>Payments</Text>
              <Text style={styles.pageSubtitle}>
                Record and track patient payments, refunds and balances across
                your centre.
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.recordBtn}
            activeOpacity={0.85}
            onPress={() => openRecordForm(null)}>
            <MaterialCommunityIcons name="plus" size={16} color="#FFFFFF" />
            <Text style={styles.recordBtnText}>Record Payment</Text>
          </TouchableOpacity>
        </View>

        {/* Stats Rows: Collected / Refunded / Net Collection */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={styles.statIconWrap}>
              <MaterialCommunityIcons
                name="currency-inr"
                size={20}
                color="#0D6E7A"
              />
            </View>
            <View style={styles.statBody}>
              <Text style={styles.statLabel}>COLLECTED</Text>
              <Text style={styles.statValue} numberOfLines={1}>
                {formatINR(totals.collected)}
              </Text>
            </View>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIconWrap, styles.statIconDanger]}>
              <MaterialCommunityIcons
                name="restore"
                size={20}
                color="#DC2626"
              />
            </View>
            <View style={styles.statBody}>
              <Text style={styles.statLabel}>REFUNDED</Text>
              <Text style={styles.statValue} numberOfLines={1}>
                {formatINR(totals.refunded)}
              </Text>
            </View>
          </View>
          <View style={styles.statCard}>
            <View style={styles.statIconWrap}>
              <MaterialCommunityIcons
                name="wallet-outline"
                size={20}
                color="#0D6E7A"
              />
            </View>
            <View style={styles.statBody}>
              <Text style={styles.statLabel}>NET COLLECTION</Text>
              <Text style={styles.statValue} numberOfLines={1}>
                {formatINR(totals.net)}
              </Text>
            </View>
          </View>
        </View>

        {/* Payment Register Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Payment Register</Text>
            {hasActiveFilters ? (
              <TouchableOpacity onPress={clearFilters}>
                <Text style={styles.clearFiltersLink}>Clear filters</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Search input */}
          <View style={styles.searchWrap}>
            <MaterialCommunityIcons name="magnify" size={18} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              value={searchTerm}
              onChangeText={val => {
                setSearchTerm(val);
                setPage(1);
              }}
              placeholder="Search by receipt number..."
              placeholderTextColor="#94A3B8"
            />
            {searchTerm ? (
              <TouchableOpacity
                onPress={() => {
                  setSearchTerm('');
                  setPage(1);
                }}>
                <MaterialCommunityIcons
                  name="close-circle"
                  size={16}
                  color="#94A3B8"
                />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersRow}>
            <TouchableOpacity
              style={[
                styles.filterPill,
                Boolean(modeFilter) && styles.filterPillActive,
              ]}
              onPress={() =>
                setModal({kind: 'filterSelect', target: 'mode'})
              }>
              <Text
                style={[
                  styles.filterPillText,
                  Boolean(modeFilter) && styles.filterPillTextActive,
                ]}>
                {modeFilter ? `Mode: ${MODE_LABELS[modeFilter]}` : 'All modes'}
              </Text>
              <MaterialCommunityIcons
                name="chevron-down"
                size={14}
                color={modeFilter ? '#007B8E' : '#64748B'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                Boolean(purposeFilter) && styles.filterPillActive,
              ]}
              onPress={() =>
                setModal({kind: 'filterSelect', target: 'purpose'})
              }>
              <Text
                style={[
                  styles.filterPillText,
                  Boolean(purposeFilter) && styles.filterPillTextActive,
                ]}>
                {purposeFilter
                  ? `Purpose: ${PURPOSE_LABELS[purposeFilter]}`
                  : 'All purposes'}
              </Text>
              <MaterialCommunityIcons
                name="chevron-down"
                size={14}
                color={purposeFilter ? '#007B8E' : '#64748B'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                Boolean(entryFilter) && styles.filterPillActive,
              ]}
              onPress={() =>
                setModal({kind: 'filterSelect', target: 'entry'})
              }>
              <Text
                style={[
                  styles.filterPillText,
                  Boolean(entryFilter) && styles.filterPillTextActive,
                ]}>
                {ENTRY_OPTIONS.find(o => o.value === entryFilter)?.label ||
                  'Payments & refunds'}
              </Text>
              <MaterialCommunityIcons
                name="chevron-down"
                size={14}
                color={entryFilter ? '#007B8E' : '#64748B'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                Boolean(fromDate) && styles.filterPillActive,
              ]}
              onPress={() => setCalendarTarget('filterFrom')}>
              <MaterialCommunityIcons
                name="calendar-outline"
                size={14}
                color={fromDate ? '#007B8E' : '#64748B'}
              />
              <Text
                style={[
                  styles.filterPillText,
                  Boolean(fromDate) && styles.filterPillTextActive,
                ]}>
                {fromDate ? `From ${fromDate}` : 'From date'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                Boolean(toDate) && styles.filterPillActive,
              ]}
              onPress={() => setCalendarTarget('filterTo')}>
              <MaterialCommunityIcons
                name="calendar-outline"
                size={14}
                color={toDate ? '#007B8E' : '#64748B'}
              />
              <Text
                style={[
                  styles.filterPillText,
                  Boolean(toDate) && styles.filterPillTextActive,
                ]}>
                {toDate ? `To ${toDate}` : 'To date'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterPill,
                includeVoided && styles.filterPillActive,
              ]}
              onPress={() => {
                setIncludeVoided(v => !v);
                setPage(1);
              }}>
              <MaterialCommunityIcons
                name={
                  includeVoided
                    ? 'checkbox-marked'
                    : 'checkbox-blank-outline'
                }
                size={15}
                color={includeVoided ? '#007B8E' : '#64748B'}
              />
              <Text
                style={[
                  styles.filterPillText,
                  includeVoided && styles.filterPillTextActive,
                ]}>
                Show voided
              </Text>
            </TouchableOpacity>
          </ScrollView>

          {/* List Body */}
          {loading ? (
            <View style={styles.loaderCenter}>
              <ActivityIndicator size="large" color="#007B8E" />
              <Text style={styles.loadingText}>Loading payments...</Text>
            </View>
          ) : payments.length === 0 ? (
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons
                name="receipt"
                size={34}
                color="#94A3B8"
              />
              <Text style={styles.emptyText}>
                {hasActiveFilters
                  ? 'No payments match your filters.'
                  : 'No payments recorded yet. Record one above!'}
              </Text>
            </View>
          ) : (
            <View style={styles.registerList}>
              {payments.map(p => {
                const isVoid = p.status === 'VOIDED';
                const isRef = p.entry_type === 'REFUND';
                const patientDisplay = p.patient?.name || 'Unknown patient';
                const receiptDisplay =
                  p.receipt_number || 'No receipt number';
                const purposeLabel =
                  PURPOSE_LABELS[p.purpose || 'OTHER'] || p.purpose || 'Other';
                const modeLabel = p.mode
                  ? MODE_LABELS[p.mode] || p.mode
                  : '-';

                return (
                  <View key={p._id} style={styles.registerCard}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => openDetailModal(p._id)}>
                      <View style={styles.regTopRow}>
                        <View style={styles.regPatientWrap}>
                          <View style={styles.regReceiptIcon}>
                            <MaterialCommunityIcons
                              name="receipt"
                              size={16}
                              color="#007B8E"
                            />
                          </View>
                          <View style={styles.regPatientText}>
                            <Text style={styles.regPatientName} numberOfLines={1}>
                              {patientDisplay}
                            </Text>
                            <Text
                              style={[
                                styles.regReceiptSub,
                                !p.receipt_number && styles.regReceiptMissing,
                              ]}
                              numberOfLines={1}>
                              {receiptDisplay}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.regAmountCol}>
                          <Text
                            style={[
                              styles.txAmount,
                              isRef && styles.txAmountRefund,
                              isVoid && styles.txAmountVoid,
                            ]}>
                            {isRef ? '-' : ''}
                            {formatINR(p.amount)}
                          </Text>
                          <View
                            style={[
                              styles.pill,
                              isVoid
                                ? styles.pillVoid
                                : isRef
                                ? styles.pillRefund
                                : styles.pillActive,
                            ]}>
                            <Text
                              style={[
                                styles.pillText,
                                isVoid
                                  ? styles.pillVoidText
                                  : isRef
                                  ? styles.pillRefundText
                                  : styles.pillActiveText,
                              ]}>
                              {isVoid
                                ? 'Voided'
                                : isRef
                                ? 'Refund'
                                : 'Received'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.regMetaRow}>
                        <View style={styles.regPillsWrap}>
                          <View style={styles.purposePill}>
                            <Text style={styles.purposePillText}>
                              {purposeLabel}
                            </Text>
                          </View>
                          <View style={styles.modePill}>
                            <Text style={styles.modePillText}>
                              {modeLabel}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.txDate}>
                          {formatDateTime(p.date)}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {/* Web-exact 5 Row Actions: View, Payment Slip, Download Ledger, Edit, Void */}
                    <View style={styles.regActionsBar}>
                      <TouchableOpacity
                        style={styles.regActionBtn}
                        onPress={() => openDetailModal(p._id)}>
                        <MaterialCommunityIcons
                          name="eye-outline"
                          size={16}
                          color="#475569"
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.regActionBtn}
                        disabled={Boolean(printingKey)}
                        onPress={() => handleDownloadReceipt(p)}>
                        {printingKey === `receipt:${p._id}` ? (
                          <ActivityIndicator size="small" color="#007B8E" />
                        ) : (
                          <MaterialCommunityIcons
                            name="download-outline"
                            size={16}
                            color="#007B8E"
                          />
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.regActionBtn}
                        disabled={Boolean(printingKey)}
                        onPress={() =>
                          handleDownloadStatement(
                            p.patient_id,
                            p.patient?.name,
                          )
                        }>
                        {printingKey === `statement:${p.patient_id}` ? (
                          <ActivityIndicator size="small" color="#007B8E" />
                        ) : (
                          <MaterialCommunityIcons
                            name="file-document-outline"
                            size={16}
                            color="#007B8E"
                          />
                        )}
                      </TouchableOpacity>
                      {!isRef && !isVoid ? (
                        <TouchableOpacity
                          style={styles.regActionBtn}
                          onPress={() => openRecordForm(p)}>
                          <MaterialCommunityIcons
                            name="pencil-outline"
                            size={16}
                            color="#475569"
                          />
                        </TouchableOpacity>
                      ) : null}
                      {!isVoid ? (
                        <TouchableOpacity
                          style={[styles.regActionBtn, styles.regVoidBtn]}
                          onPress={() => {
                            detailReturnIdRef.current = null;
                            setVoidReason('');
                            setModal({kind: 'void', payment: p});
                          }}>
                          <MaterialCommunityIcons
                            name="cancel"
                            size={16}
                            color="#DC2626"
                          />
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Pagination */}
          {totalCount > 0 ? (
            <View style={styles.paginationBar}>
              <Text style={styles.pageInfoText}>
                Showing page {page} of {totalPages} ({totalCount} total entries)
              </Text>
              <View style={styles.pageButtonsRow}>
                <TouchableOpacity
                  style={[styles.pageArrowBtn, page === 1 && styles.disabled]}
                  disabled={page === 1}
                  onPress={() => setPage(p => Math.max(1, p - 1))}>
                  <MaterialCommunityIcons
                    name="chevron-left"
                    size={18}
                    color="#334155"
                  />
                </TouchableOpacity>
                <View style={styles.pageNumBadge}>
                  <Text style={styles.pageNumText}>{page}</Text>
                </View>
                <TouchableOpacity
                  style={[
                    styles.pageArrowBtn,
                    page >= totalPages && styles.disabled,
                  ]}
                  disabled={page >= totalPages}
                  onPress={() => setPage(p => Math.min(totalPages, p + 1))}>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={18}
                    color="#334155"
                  />
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Unified Dialog Modal */}
      <Modal
        visible={modal !== null && calendarTarget === null}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent={false}
        onRequestClose={() => {
          if (!submitting) setModal(null);
        }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              if (!submitting) setModal(null);
            }}
          />
          <View style={styles.modalCard}>
              {/* 1. RECORD / EDIT PAYMENT FORM */}
              {modal?.kind === 'form' ? (
                <>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>
                      {editingPayment ? 'Edit Payment' : 'Record Payment'}
                    </Text>
                    <TouchableOpacity
                      disabled={submitting}
                      onPress={() => setModal(null)}>
                      <MaterialCommunityIcons
                        name="close"
                        size={20}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                  <ScrollView
                    style={styles.modalScroll}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.modalBody}>
                    {/* Patient Picker */}
                    <Text style={styles.fieldLabel}>
                      Patient <Text style={styles.reqStar}>*</Text>
                    </Text>
                    {formPatient ? (
                      <View style={styles.selectedPatientCard}>
                        <View style={styles.selectedPatientInfo}>
                          <Text style={styles.selectedPatientName}>
                            {formPatient.name}
                          </Text>
                          {formPatient.UHID ||
                          formPatient.phone ||
                          formPatient.email ? (
                            <Text style={styles.selectedPatientSub}>
                              {[
                                formPatient.phone,
                                formPatient.email,
                                formPatient.UHID,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          ) : null}
                        </View>
                        {!editingPayment ? (
                          <TouchableOpacity
                            onPress={() => {
                              setFormPatient(null);
                              setPatientQuery('');
                              setPatientResults([]);
                            }}>
                            <Text style={styles.changePatientLink}>Change</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ) : (
                      <View>
                        <View style={styles.searchWrap}>
                          <MaterialCommunityIcons
                            name="magnify"
                            size={18}
                            color="#94A3B8"
                          />
                          <TextInput
                            style={styles.searchInput}
                            value={patientQuery}
                            onChangeText={setPatientQuery}
                            placeholder="Search by Name, Phone number, Email"
                            placeholderTextColor="#94A3B8"
                            autoFocus
                          />
                        </View>
                        {searchingPatients ? (
                          <Text style={styles.hintText}>Searching...</Text>
                        ) : patientResults.length > 0 ? (
                          <View style={styles.pickerList}>
                            {patientResults.map(p => (
                              <TouchableOpacity
                                key={p._id}
                                style={styles.pickerItem}
                                onPress={() => {
                                  setFormPatient(p);
                                  setPatientResults([]);
                                }}>
                                <Text style={styles.pickerName}>{p.name}</Text>
                                <Text style={styles.pickerSub}>
                                  {[p.phone, p.email, p.UHID]
                                    .filter(Boolean)
                                    .join(' · ') || 'No details'}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        ) : patientQuery.trim().length >= 1 ? (
                          <Text style={styles.hintText}>
                            No patients found.
                          </Text>
                        ) : null}
                      </View>
                    )}

                    {/* Package + Remaining Balance preview */}
                    {formPatient ? (
                      billingLoading ? (
                        <Text style={styles.hintText}>
                          Loading package details...
                        </Text>
                      ) : billing?.package ? (
                        <View style={styles.billingBox}>
                          <Text style={styles.billingPkgName}>
                            {billing.package.name}
                          </Text>
                          <View style={styles.billingRow}>
                            <Text style={styles.billingRowLabel}>
                              Net payable
                            </Text>
                            <Text style={styles.billingRowVal}>
                              {formatINR(billing.total_due)}
                            </Text>
                          </View>
                          <View style={styles.billingRow}>
                            <Text style={styles.billingRowLabel}>
                              Paid so far
                              {editingPayment ? ' (without this payment)' : ''}
                            </Text>
                            <Text style={styles.billingRowVal}>
                              {formatINR(
                                round2(billing.net_paid - editingAddBack),
                              )}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.billingRow,
                              styles.billingRowBorder,
                            ]}>
                            <Text style={styles.billingTotalLabel}>
                              Remaining balance
                            </Text>
                            <Text
                              style={[
                                styles.billingTotalVal,
                                balanceBeforeThis > 0
                                  ? styles.balanceDueText
                                  : styles.balanceClearText,
                              ]}>
                              {formatINR(balanceBeforeThis)}
                            </Text>
                          </View>
                          {balanceBeforeThis > 0 ? (
                            <TouchableOpacity
                              onPress={() =>
                                setAmountInput(String(balanceBeforeThis))
                              }>
                              <Text style={styles.payFullLink}>
                                Pay full balance ({formatINR(balanceBeforeThis)}
                                )
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      ) : billing ? (
                        <View style={styles.noticeBox}>
                          <Text style={styles.noticeText}>
                            No package has been assigned to this patient yet, so
                            there is no balance to track. You can still record
                            the payment.
                          </Text>
                        </View>
                      ) : null
                    ) : null}

                    <Text style={styles.fieldLabel}>
                      Amount (₹) <Text style={styles.reqStar}>*</Text>
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={amountInput}
                      onChangeText={setAmountInput}
                      keyboardType="decimal-pad"
                      placeholder="e.g. 15000"
                      placeholderTextColor="#94A3B8"
                    />
                    {billing?.package && enteredAmount > 0 ? (
                      enteredAmount > balanceBeforeThis ? (
                        <Text style={styles.warnHint}>
                          This is{' '}
                          {formatINR(round2(enteredAmount - balanceBeforeThis))}{' '}
                          more than the remaining balance; the extra will show
                          as credit on the patient&apos;s account.
                        </Text>
                      ) : (
                        <Text style={styles.hintText}>
                          Balance after this payment:{' '}
                          <Text style={styles.boldText}>
                            {formatINR(balanceAfterThis)}
                          </Text>
                        </Text>
                      )
                    ) : (
                      <Text style={styles.hintText}>
                        Total amount received, including any breakdown below.
                      </Text>
                    )}

                    <Text style={styles.fieldLabel}>Payment Date</Text>
                    <TouchableOpacity
                      style={styles.datePickerBtn}
                      onPress={() => setCalendarTarget('formDate')}>
                      <MaterialCommunityIcons
                        name="calendar-outline"
                        size={17}
                        color="#007B8E"
                      />
                      <Text style={styles.datePickerText}>{dateYmd}</Text>
                      <MaterialCommunityIcons
                        name="chevron-down"
                        size={17}
                        color="#64748B"
                      />
                    </TouchableOpacity>

                    <Text style={styles.fieldLabel}>Payment Mode</Text>
                    <View style={styles.chipGrid}>
                      {MODES.map(m => {
                        const active = mode === m;
                        return (
                          <TouchableOpacity
                            key={m}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => setMode(m)}>
                            <Text
                              style={[
                                styles.chipText,
                                active && styles.chipTextActive,
                              ]}>
                              {MODE_LABELS[m]}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.fieldLabel}>Purpose</Text>
                    <View style={styles.chipGrid}>
                      {PURPOSES.map(p => {
                        const active = purpose === p;
                        return (
                          <TouchableOpacity
                            key={p}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => setPurpose(p)}>
                            <Text
                              style={[
                                styles.chipText,
                                active && styles.chipTextActive,
                              ]}>
                              {PURPOSE_LABELS[p]}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {mode !== 'CASH' ? (
                      <>
                        <Text style={styles.fieldLabel}>
                          Transaction / Reference No.
                        </Text>
                        <TextInput
                          style={styles.input}
                          value={transactionRef}
                          onChangeText={setTransactionRef}
                          placeholder="UPI ref, card slip no., cheque no. ..."
                          placeholderTextColor="#94A3B8"
                        />
                      </>
                    ) : null}

                    <Text style={styles.fieldLabel}>Breakdown (optional)</Text>
                    {lineItems.map((item, idx) => (
                      <View key={idx} style={styles.lineItemRow}>
                        <TextInput
                          style={[styles.input, styles.lineItemName]}
                          value={item.name}
                          onChangeText={val =>
                            setLineItems(prev =>
                              prev.map((it, i) =>
                                i === idx ? {...it, name: val} : it,
                              ),
                            )
                          }
                          placeholder="e.g. Registration fee"
                          placeholderTextColor="#94A3B8"
                        />
                        <TextInput
                          style={[styles.input, styles.lineItemAmt]}
                          value={item.amount}
                          onChangeText={val =>
                            setLineItems(prev =>
                              prev.map((it, i) =>
                                i === idx ? {...it, amount: val} : it,
                              ),
                            )
                          }
                          keyboardType="decimal-pad"
                          placeholder="Amount"
                          placeholderTextColor="#94A3B8"
                        />
                        <TouchableOpacity
                          style={styles.removeLineBtn}
                          onPress={() =>
                            setLineItems(prev =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }>
                          <MaterialCommunityIcons
                            name="trash-can-outline"
                            size={18}
                            color="#EF4444"
                          />
                        </TouchableOpacity>
                      </View>
                    ))}
                    <TouchableOpacity
                      style={styles.addBreakdownBtn}
                      onPress={() =>
                        setLineItems(prev => [...prev, {name: '', amount: ''}])
                      }>
                      <MaterialCommunityIcons
                        name="plus"
                        size={15}
                        color="#007B8E"
                      />
                      <Text style={styles.addBreakdownText}>
                        Add breakdown row
                      </Text>
                    </TouchableOpacity>

                    <Text style={styles.fieldLabel}>Notes</Text>
                    <TextInput
                      style={[styles.input, styles.textArea]}
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="Anything the accounts team should know"
                      placeholderTextColor="#94A3B8"
                      multiline
                      textAlignVertical="top"
                    />
                    {!editingPayment ? (
                      <Text style={styles.hintText}>
                        A receipt number is generated automatically when you
                        save.
                      </Text>
                    ) : null}
                  </ScrollView>
                  <View
                    style={[
                      styles.modalFooter,
                      {paddingBottom: bottomInset + 14},
                    ]}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      disabled={submitting}
                      onPress={() => setModal(null)}>
                      <Text style={styles.cancelBtnText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryBtn, submitting && styles.disabled]}
                      disabled={submitting}
                      onPress={handleSavePayment}>
                      {submitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Save Payment</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              ) : modal?.kind === 'detail' ? (
                /* 2. PAYMENT DETAIL VIEW */
                <>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>
                      {modal.data?.payment?.receipt_number || 'Payment Details'}
                    </Text>
                    <TouchableOpacity onPress={() => setModal(null)}>
                      <MaterialCommunityIcons
                        name="close"
                        size={20}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                  {modal.loading || !modal.data ? (
                    <View style={styles.modalLoading}>
                      <ActivityIndicator size="large" color="#007B8E" />
                    </View>
                  ) : (
                    <>
                      <ScrollView
                        style={styles.modalScroll}
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={styles.modalBody}>
                        <Text
                          style={[
                            styles.detailBigAmt,
                            modal.data.payment.entry_type === 'REFUND' &&
                              styles.txAmountRefund,
                            modal.data.payment.status === 'VOIDED' &&
                              styles.txAmountVoid,
                          ]}>
                          {modal.data.payment.entry_type === 'REFUND'
                            ? '-'
                            : ''}
                          {formatINR(modal.data.payment.amount)}
                        </Text>

                        {modal.data.payment.status === 'VOIDED' ? (
                          <View style={styles.voidNotice}>
                            <Text style={styles.voidNoticeText}>
                              Voided{' '}
                              {modal.data.payment.voided_by_name
                                ? `by ${modal.data.payment.voided_by_name} `
                                : ''}
                              on {formatDateTime(modal.data.payment.voided_at)}.
                              Reason: {modal.data.payment.void_reason || '-'}
                            </Text>
                          </View>
                        ) : null}

                        <DetailKV
                          label="Patient"
                          value={
                            modal.data.patient
                              ? [
                                  modal.data.patient.patient_first_name,
                                  modal.data.patient.patient_last_name,
                                ]
                                  .filter(Boolean)
                                  .join(' ') +
                                (modal.data.patient.UHID
                                  ? ` (${modal.data.patient.UHID})`
                                  : '')
                              : 'Unknown patient'
                          }
                        />
                        <DetailKV
                          label="Date"
                          value={formatDateTime(modal.data.payment.date)}
                        />
                        <DetailKV
                          label="Purpose"
                          value={
                            PURPOSE_LABELS[
                              modal.data.payment.purpose || 'OTHER'
                            ] ||
                            modal.data.payment.purpose ||
                            '-'
                          }
                        />
                        <DetailKV
                          label="Mode"
                          value={
                            modal.data.payment.mode
                              ? MODE_LABELS[modal.data.payment.mode] ||
                                modal.data.payment.mode
                              : '-'
                          }
                        />
                        <DetailKV
                          label="Reference No."
                          value={modal.data.payment.transaction_ref || '-'}
                        />
                        <DetailKV
                          label="Recorded By"
                          value={modal.data.payment.recorded_by_name || '-'}
                        />
                        {modal.data.payment.location_name ? (
                          <DetailKV
                            label="Location"
                            value={modal.data.payment.location_name}
                          />
                        ) : null}
                        {modal.data.payment.notes ? (
                          <DetailKV
                            label="Notes"
                            value={modal.data.payment.notes}
                          />
                        ) : null}

                        {modal.data.payment.line_items?.length ? (
                          <View style={styles.subSection}>
                            <Text style={styles.subSectionTitle}>Breakdown</Text>
                            {modal.data.payment.line_items.map((item, idx) => (
                              <View key={idx} style={styles.breakdownRow}>
                                <Text style={styles.breakdownName}>
                                  {item.name}
                                </Text>
                                <Text style={styles.breakdownAmt}>
                                  {formatINR(item.amount)}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}

                        {modal.data.payment.entry_type !== 'REFUND' &&
                        modal.data.refunds.length > 0 ? (
                          <View style={styles.subSection}>
                            <Text style={styles.subSectionTitle}>Refunds</Text>
                            {modal.data.refunds.map(r => {
                              const rVoid = r.status === 'VOIDED';
                              return (
                                <View key={r._id} style={styles.breakdownRow}>
                                  <View style={styles.breakdownLeftCol}>
                                    <Text style={styles.breakdownName}>
                                      {r.receipt_number || '-'} ·{' '}
                                      {formatDateTime(r.date)}
                                    </Text>
                                    {r.notes ? (
                                      <Text style={styles.breakdownSub}>
                                        {r.notes}
                                        {rVoid ? ' (Voided)' : ''}
                                      </Text>
                                    ) : null}
                                  </View>
                                  <Text
                                    style={[
                                      styles.txAmountRefund,
                                      rVoid && styles.txAmountVoid,
                                    ]}>
                                    -{formatINR(r.amount)}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        ) : null}

                        {modal.data.payment.entry_type !== 'REFUND' &&
                        modal.data.payment.status !== 'VOIDED' ? (
                          <Text style={styles.hintText}>
                            Refundable balance:{' '}
                            <Text style={styles.boldText}>
                              {formatINR(modal.data.refundable_remaining)}
                            </Text>
                          </Text>
                        ) : null}

                        {modal.data.payment.edit_history?.length ? (
                          <View style={styles.subSection}>
                            <Text style={styles.subSectionTitle}>
                              Edit History
                            </Text>
                            {[...modal.data.payment.edit_history]
                              .reverse()
                              .map((h, idx) => (
                                <View key={idx} style={styles.breakdownRow}>
                                  <Text style={styles.breakdownName}>
                                    {formatDateTime(h.edited_at)} ·{' '}
                                    {h.edited_by_name || '-'}
                                  </Text>
                                  <Text style={styles.breakdownAmt}>
                                    {h.changes
                                      .map(
                                        c =>
                                          FIELD_LABELS[c.field] || c.field,
                                      )
                                      .join(', ')}
                                  </Text>
                                </View>
                              ))}
                          </View>
                        ) : null}
                      </ScrollView>

                      <View
                        style={[
                          styles.detailFooterGrid,
                          {paddingBottom: bottomInset + 14},
                        ]}>
                        <TouchableOpacity
                          style={styles.secondaryActionBtn}
                          onPress={() =>
                            openLedgerModal(modal.data!.payment.patient_id)
                          }>
                          <MaterialCommunityIcons
                            name="book-open-variant"
                            size={15}
                            color="#0F172A"
                          />
                          <Text style={styles.secondaryActionText}>
                            Patient Ledger
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.secondaryActionBtn}
                          disabled={Boolean(printingKey)}
                          onPress={() =>
                            handleDownloadReceipt(modal.data!.payment)
                          }>
                          {printingKey === `receipt:${modal.data.payment._id}` ? (
                            <ActivityIndicator size="small" color="#0D6E7A" />
                          ) : (
                            <MaterialCommunityIcons
                              name="download-outline"
                              size={15}
                              color="#0D6E7A"
                            />
                          )}
                          <Text style={styles.secondaryActionText}>
                            Payment Slip
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.secondaryActionBtn}
                          disabled={Boolean(printingKey)}
                          onPress={() => {
                            const fullPName = modal.data!.patient
                              ? [
                                  modal.data!.patient.patient_first_name,
                                  modal.data!.patient.patient_last_name,
                                ]
                                  .filter(Boolean)
                                  .join(' ')
                              : 'Patient';
                            handleDownloadStatement(
                              modal.data!.payment.patient_id,
                              fullPName,
                            );
                          }}>
                          {printingKey ===
                          `statement:${modal.data.payment.patient_id}` ? (
                            <ActivityIndicator size="small" color="#0D6E7A" />
                          ) : (
                            <MaterialCommunityIcons
                              name="file-document-outline"
                              size={15}
                              color="#0D6E7A"
                            />
                          )}
                          <Text style={styles.secondaryActionText}>
                            Download Ledger
                          </Text>
                        </TouchableOpacity>

                        {modal.data.payment.status !== 'VOIDED' ? (
                          <>
                            <TouchableOpacity
                              style={styles.voidActionBtn}
                              onPress={() => {
                                detailReturnIdRef.current =
                                  modal.data!.payment._id;
                                setVoidReason('');
                                setModal({
                                  kind: 'void',
                                  payment: modal.data!.payment,
                                });
                              }}>
                              <Text style={styles.voidActionText}>Void</Text>
                            </TouchableOpacity>
                            {modal.data.payment.entry_type !== 'REFUND' &&
                            modal.data.refundable_remaining > 0 ? (
                              <TouchableOpacity
                                style={styles.secondaryActionBtn}
                                onPress={() => {
                                  detailReturnIdRef.current =
                                    modal.data!.payment._id;
                                  setRefundAmount(
                                    String(modal.data!.refundable_remaining),
                                  );
                                  setRefundMode('');
                                  setRefundRef('');
                                  setRefundNotes('');
                                  setModal({
                                    kind: 'refund',
                                    payment: modal.data!.payment,
                                    refundable:
                                      modal.data!.refundable_remaining,
                                  });
                                }}>
                                <Text style={styles.secondaryActionText}>
                                  Refund
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                            {modal.data.payment.entry_type !== 'REFUND' ? (
                              <TouchableOpacity
                                style={styles.editInlineBtn}
                                onPress={() => {
                                  detailReturnIdRef.current =
                                    modal.data!.payment._id;
                                  openRecordForm(modal.data!.payment);
                                }}>
                                <Text style={styles.primaryBtnText}>Edit</Text>
                              </TouchableOpacity>
                            ) : null}
                          </>
                        ) : null}
                      </View>
                    </>
                  )}
                </>
              ) : modal?.kind === 'ledger' ? (
                /* 3. PATIENT LEDGER MODAL */
                <>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle} numberOfLines={1}>
                      {modal.data
                        ? `${modal.data.patient.name} — Payment Ledger`
                        : 'Payment Ledger'}
                    </Text>
                    <TouchableOpacity onPress={() => setModal(null)}>
                      <MaterialCommunityIcons
                        name="close"
                        size={20}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                  {modal.loading || !modal.data ? (
                    <View style={styles.modalLoading}>
                      <ActivityIndicator size="large" color="#007B8E" />
                    </View>
                  ) : (
                    <>
                      <ScrollView
                        style={styles.modalScroll}
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={styles.modalBody}>
                        <View style={styles.ledgerStatsRow}>
                          <View style={styles.ledgerMiniCard}>
                            <Text style={styles.ledgerMiniLabel}>TOTAL DUE</Text>
                            <Text style={styles.ledgerMiniVal}>
                              {formatINR(modal.data.summary.total_due)}
                            </Text>
                          </View>
                          <View style={styles.ledgerMiniCard}>
                            <Text style={styles.ledgerMiniLabel}>NET PAID</Text>
                            <Text style={styles.ledgerMiniVal}>
                              {formatINR(modal.data.summary.net_paid)}
                            </Text>
                          </View>
                          <View style={styles.ledgerMiniCard}>
                            <Text style={styles.ledgerMiniLabel}>BALANCE</Text>
                            <Text
                              style={[
                                styles.ledgerMiniVal,
                                modal.data.summary.balance > 0
                                  ? styles.balanceDueText
                                  : styles.balanceClearText,
                              ]}>
                              {formatINR(modal.data.summary.balance)}
                            </Text>
                          </View>
                        </View>

                        {modal.data.package ? (
                          <Text style={styles.hintText}>
                            Package:{' '}
                            <Text style={styles.boldText}>
                              {modal.data.package.name}
                            </Text>
                          </Text>
                        ) : (
                          <Text style={styles.hintText}>
                            No package assigned to this patient yet — balance
                            reflects payments received.
                          </Text>
                        )}

                        {modal.data.by_purpose.length > 0 ? (
                          <View style={styles.subSection}>
                            <Text style={styles.subSectionTitle}>
                              By Purpose
                            </Text>
                            {modal.data.by_purpose.map(row => (
                              <View key={row.purpose} style={styles.breakdownRow}>
                                <View style={styles.breakdownLeftCol}>
                                  <Text style={styles.breakdownName}>
                                    {PURPOSE_LABELS[row.purpose] || row.purpose}
                                  </Text>
                                  <Text style={styles.breakdownSub}>
                                    Collected {formatINR(row.collected)}
                                    {row.refunded > 0
                                      ? ` · Refunded ${formatINR(row.refunded)}`
                                      : ''}
                                  </Text>
                                </View>
                                <Text style={styles.breakdownAmt}>
                                  {formatINR(row.net)}
                                </Text>
                              </View>
                            ))}
                          </View>
                        ) : null}

                        <View style={styles.subSection}>
                          <Text style={styles.subSectionTitle}>
                            Transactions
                          </Text>
                          {modal.data.payments.length === 0 ? (
                            <Text style={styles.hintText}>
                              No payments recorded for this patient.
                            </Text>
                          ) : (
                            modal.data.payments.map(lp => {
                              const lpVoid = lp.status === 'VOIDED';
                              const lpRef = lp.entry_type === 'REFUND';
                              return (
                                <View key={lp._id} style={styles.breakdownRow}>
                                  <View style={styles.breakdownLeftCol}>
                                    <Text style={styles.breakdownName}>
                                      {lp.receipt_number || 'No receipt'} ·{' '}
                                      {MODE_LABELS[lp.mode] || lp.mode}
                                    </Text>
                                    <Text style={styles.breakdownSub}>
                                      {formatDateTime(lp.date)} ·{' '}
                                      {lpVoid
                                        ? 'Voided'
                                        : lpRef
                                        ? 'Refund'
                                        : 'Received'}
                                    </Text>
                                  </View>
                                  <Text
                                    style={[
                                      styles.breakdownAmt,
                                      lpRef && styles.txAmountRefund,
                                      lpVoid && styles.txAmountVoid,
                                    ]}>
                                    {lpRef ? '-' : ''}
                                    {formatINR(lp.amount)}
                                  </Text>
                                </View>
                              );
                            })
                          )}
                        </View>
                      </ScrollView>
                      <View
                        style={[
                          styles.modalFooter,
                          {paddingBottom: bottomInset + 14},
                        ]}>
                        <TouchableOpacity
                          style={styles.cancelBtn}
                          onPress={() => setModal(null)}>
                          <Text style={styles.cancelBtnText}>Close</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.primaryBtn,
                            Boolean(printingKey) && styles.disabled,
                          ]}
                          disabled={Boolean(printingKey)}
                          onPress={() =>
                            handleDownloadStatement(
                              modal.data!.patient._id,
                              modal.data!.patient.name,
                            )
                          }>
                          {printingKey ===
                          `statement:${modal.data.patient._id}` ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Text style={styles.primaryBtnText}>
                              Download Statement
                            </Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    </>
                  )}
                </>
              ) : modal?.kind === 'refund' ? (
                /* 4. REFUND FORM */
                <>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Refund Payment</Text>
                    <TouchableOpacity
                      disabled={submitting}
                      onPress={() => setModal(null)}>
                      <MaterialCommunityIcons
                        name="close"
                        size={20}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                  <ScrollView
                    style={styles.modalScroll}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.modalBody}>
                    <Text style={styles.hintText}>
                      Refunding{' '}
                      <Text style={styles.boldText}>
                        {modal.payment.receipt_number || 'payment'}
                      </Text>
                      . Up to{' '}
                      <Text style={styles.boldText}>
                        {formatINR(modal.refundable)}
                      </Text>{' '}
                      can still be refunded.
                    </Text>

                    <Text style={styles.fieldLabel}>
                      Refund Amount (₹) <Text style={styles.reqStar}>*</Text>
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={refundAmount}
                      onChangeText={setRefundAmount}
                      keyboardType="decimal-pad"
                    />

                    <Text style={styles.fieldLabel}>Refund Mode</Text>
                    <View style={styles.chipGrid}>
                      <TouchableOpacity
                        style={[
                          styles.chip,
                          refundMode === '' && styles.chipActive,
                        ]}
                        onPress={() => setRefundMode('')}>
                        <Text
                          style={[
                            styles.chipText,
                            refundMode === '' && styles.chipTextActive,
                          ]}>
                          Original (
                          {MODE_LABELS[modal.payment.mode] || modal.payment.mode}
                          )
                        </Text>
                      </TouchableOpacity>
                      {MODES.map(m => {
                        const active = refundMode === m;
                        return (
                          <TouchableOpacity
                            key={m}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => setRefundMode(m)}>
                            <Text
                              style={[
                                styles.chipText,
                                active && styles.chipTextActive,
                              ]}>
                              {MODE_LABELS[m]}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    <Text style={styles.fieldLabel}>
                      Transaction / Reference No.
                    </Text>
                    <TextInput
                      style={styles.input}
                      value={refundRef}
                      onChangeText={setRefundRef}
                      placeholder="Optional"
                      placeholderTextColor="#94A3B8"
                    />

                    <Text style={styles.fieldLabel}>
                      Reason <Text style={styles.reqStar}>*</Text>
                    </Text>
                    <TextInput
                      style={[styles.input, styles.textArea]}
                      value={refundNotes}
                      onChangeText={setRefundNotes}
                      placeholder="Why is this being refunded?"
                      placeholderTextColor="#94A3B8"
                      multiline
                      textAlignVertical="top"
                    />
                  </ScrollView>
                  <View
                    style={[
                      styles.modalFooter,
                      {paddingBottom: bottomInset + 14},
                    ]}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      disabled={submitting}
                      onPress={() => setModal(null)}>
                      <Text style={styles.cancelBtnText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryBtn, submitting && styles.disabled]}
                      disabled={submitting}
                      onPress={handleConfirmRefund}>
                      {submitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Record Refund</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              ) : modal?.kind === 'void' ? (
                /* 5. VOID CONFIRMATION */
                <>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Void this payment?</Text>
                    <TouchableOpacity
                      disabled={submitting}
                      onPress={() => setModal(null)}>
                      <MaterialCommunityIcons
                        name="close"
                        size={20}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                  <ScrollView
                    style={styles.modalScroll}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.modalBody}>
                    <Text style={styles.hintText}>
                      You are about to void{' '}
                      <Text style={styles.boldText}>
                        &ldquo;
                        {modal.payment.receipt_number ||
                          formatINR(modal.payment.amount)}
                        &rdquo;
                      </Text>
                      . It stays in records for audit but will no longer count
                      towards totals or balances.
                    </Text>
                    <TextInput
                      style={[styles.input, styles.textArea]}
                      value={voidReason}
                      onChangeText={setVoidReason}
                      placeholder="Reason for voiding (required)"
                      placeholderTextColor="#94A3B8"
                      multiline
                      textAlignVertical="top"
                    />
                  </ScrollView>
                  <View
                    style={[
                      styles.modalFooter,
                      {paddingBottom: bottomInset + 14},
                    ]}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      disabled={submitting}
                      onPress={() => setModal(null)}>
                      <Text style={styles.cancelBtnText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.dangerBtn, submitting && styles.disabled]}
                      disabled={submitting}
                      onPress={handleConfirmVoid}>
                      {submitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>
                          Void this payment
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              ) : modal?.kind === 'filterSelect' ? (
                /* 6. FILTER SELECTOR SHEET */
                <>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>
                      {modal.target === 'mode'
                        ? 'Filter by Mode'
                        : modal.target === 'purpose'
                        ? 'Filter by Purpose'
                        : 'Filter by Entry Type'}
                    </Text>
                    <TouchableOpacity onPress={() => setModal(null)}>
                      <MaterialCommunityIcons
                        name="close"
                        size={20}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                  <ScrollView
                    contentContainerStyle={[
                      styles.filterOptionsBody,
                      {paddingBottom: bottomInset + 14},
                    ]}>
                    {(modal.target === 'mode'
                      ? [
                          {value: '', label: 'All modes'},
                          ...MODES.map(m => ({value: m, label: MODE_LABELS[m]})),
                        ]
                      : modal.target === 'purpose'
                      ? [
                          {value: '', label: 'All purposes'},
                          ...PURPOSES.map(p => ({
                            value: p,
                            label: PURPOSE_LABELS[p],
                          })),
                        ]
                      : ENTRY_OPTIONS
                    ).map(opt => {
                      const currentVal =
                        modal.target === 'mode'
                          ? modeFilter
                          : modal.target === 'purpose'
                          ? purposeFilter
                          : entryFilter;
                      const active = currentVal === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value || 'all'}
                          style={[
                            styles.filterOptRow,
                            active && styles.filterOptRowActive,
                          ]}
                          onPress={() => {
                            if (modal.target === 'mode') {
                              setModeFilter(opt.value);
                            } else if (modal.target === 'purpose') {
                              setPurposeFilter(opt.value);
                            } else {
                              setEntryFilter(opt.value);
                            }
                            setPage(1);
                            setModal(null);
                          }}>
                          <Text
                            style={[
                              styles.filterOptText,
                              active && styles.filterOptTextActive,
                            ]}>
                            {opt.label}
                          </Text>
                          {active ? (
                            <MaterialCommunityIcons
                              name="check"
                              size={18}
                              color="#007B8E"
                            />
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </>
              ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <CalendarPickerModal
        visible={calendarTarget !== null}
        theme="light"
        title={
          calendarTarget === 'filterFrom'
            ? 'From Date'
            : calendarTarget === 'filterTo'
            ? 'To Date'
            : 'Payment Date'
        }
        initialDate={
          calendarTarget === 'filterFrom'
            ? fromDate || toDateYMD()
            : calendarTarget === 'filterTo'
            ? toDate || toDateYMD()
            : dateYmd
        }
        maxDate={
          calendarTarget === 'filterFrom'
            ? toDate || toDateYMD()
            : toDateYMD()
        }
        onSelectDate={d => {
          if (calendarTarget === 'filterFrom') {
            setFromDate(d);
            if (toDate && d > toDate) {
              setToDate(d);
            }
            setPage(1);
          } else if (calendarTarget === 'filterTo') {
            setToDate(d);
            if (fromDate && d < fromDate) {
              setFromDate(d);
            }
            setPage(1);
          } else {
            setDateYmd(d);
          }
          setCalendarTarget(null);
        }}
        onClose={() => setCalendarTarget(null)}
      />
    </View>
  );
}

function DetailKV({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.kvRow}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={styles.kvVal}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 12,
    gap: 10,
  },
  pageHeaderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageHeaderText: {
    flex: 1,
    gap: 2,
  },
  pageTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  pageSubtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  recordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0D6E7A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  recordBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  statsRow: {
    gap: 10,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statIconDanger: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  statBody: {
    flex: 1,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  clearFiltersLink: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#007B8E',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    backgroundColor: '#F8FAFC',
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 13.5,
    color: '#0F172A',
  },
  filtersRow: {
    gap: 8,
    paddingBottom: 10,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#F8FAFC',
  },
  filterPillActive: {
    borderColor: '#007B8E',
    backgroundColor: '#E6F4F6',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#007B8E',
    fontWeight: '700',
  },
  loaderCenter: {
    paddingVertical: 32,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: '#64748B',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  registerList: {
    gap: 10,
  },
  registerCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#FAFCFE',
  },
  regTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  regPatientWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  regReceiptIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#E6F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  regPatientText: {
    flex: 1,
  },
  regPatientName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  regReceiptSub: {
    fontSize: 11.5,
    color: '#475569',
    marginTop: 1,
  },
  regReceiptMissing: {
    fontStyle: 'italic',
    color: '#94A3B8',
  },
  regAmountCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  txAmount: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  txAmountRefund: {
    color: '#DC2626',
  },
  txAmountVoid: {
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  pill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pillActive: {
    backgroundColor: '#F0FDFA',
  },
  pillActiveText: {
    color: '#0D6E7A',
  },
  pillRefund: {
    backgroundColor: '#FEF2F2',
  },
  pillRefundText: {
    color: '#DC2626',
  },
  pillVoid: {
    backgroundColor: '#FEF2F2',
  },
  pillVoidText: {
    color: '#DC2626',
  },
  pillText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  regMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },
  regPillsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  purposePill: {
    backgroundColor: '#F0FDFA',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  purposePillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0D6E7A',
    textTransform: 'uppercase',
  },
  modePill: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  modePillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
  },
  txDate: {
    fontSize: 11,
    color: '#64748B',
  },
  regActionsBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F6',
  },
  regActionBtn: {
    width: 34,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  regVoidBtn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  paginationBar: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pageInfoText: {
    fontSize: 11.5,
    color: '#64748B',
    flex: 1,
  },
  pageButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pageArrowBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  pageNumBadge: {
    minWidth: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#007B8E',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  pageNumText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  balanceDueText: {
    color: '#DC2626',
  },
  balanceClearText: {
    color: '#0D6E7A',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '88%',
    flexShrink: 1,
    overflow: 'hidden',
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
    marginRight: 8,
  },
  modalLoading: {
    padding: 40,
    alignItems: 'center',
  },
  modalBody: {
    padding: 16,
  },
  modalScroll: {
    flexShrink: 1,
  },
  selectedPatientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FAFB',
    borderWidth: 1,
    borderColor: '#BBE4EA',
    borderRadius: 10,
    padding: 11,
    marginBottom: 10,
  },
  selectedPatientInfo: {
    flex: 1,
  },
  selectedPatientName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  selectedPatientSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  changePatientLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#007B8E',
    marginLeft: 8,
  },
  pickerList: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    marginTop: -4,
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  pickerItem: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  pickerName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  pickerSub: {
    fontSize: 11.5,
    color: '#64748B',
  },
  billingBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    gap: 4,
  },
  billingPkgName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#007B8E',
    marginBottom: 4,
  },
  billingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  billingRowBorder: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 6,
    marginTop: 4,
  },
  billingRowLabel: {
    fontSize: 12.5,
    color: '#64748B',
  },
  billingRowVal: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  billingTotalLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  billingTotalVal: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  payFullLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#007B8E',
    marginTop: 6,
  },
  noticeBox: {
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 11,
    marginBottom: 10,
  },
  noticeText: {
    fontSize: 12,
    color: '#92400E',
    lineHeight: 17,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 5,
    marginTop: 8,
  },
  reqStar: {
    color: '#EF4444',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  textArea: {
    minHeight: 72,
  },
  hintText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 5,
    marginBottom: 4,
    lineHeight: 17,
  },
  warnHint: {
    fontSize: 12,
    color: '#B45309',
    marginTop: 5,
    marginBottom: 4,
    lineHeight: 17,
  },
  boldText: {
    fontWeight: '700',
    color: '#0F172A',
  },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
  },
  datePickerText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  chipActive: {
    borderColor: '#007B8E',
    backgroundColor: '#E6F4F6',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextActive: {
    color: '#007B8E',
    fontWeight: '700',
  },
  lineItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  lineItemName: {
    flex: 1.5,
  },
  lineItemAmt: {
    flex: 1,
  },
  removeLineBtn: {
    padding: 5,
  },
  addBreakdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  addBreakdownText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#007B8E',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  primaryBtn: {
    flex: 1.4,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#0D6E7A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dangerBtn: {
    flex: 1.4,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.55,
  },
  detailBigAmt: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  voidNotice: {
    backgroundColor: '#FEE2E2',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  voidNoticeText: {
    fontSize: 12,
    color: '#991B1B',
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  kvLabel: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '600',
  },
  kvVal: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
  },
  subSection: {
    marginTop: 12,
  },
  subSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    gap: 8,
  },
  breakdownLeftCol: {
    flex: 1,
    gap: 1,
  },
  breakdownName: {
    fontSize: 13,
    color: '#334155',
  },
  breakdownSub: {
    fontSize: 11.5,
    color: '#64748B',
  },
  breakdownAmt: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  detailFooterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  secondaryActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  voidActionBtn: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  voidActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#DC2626',
  },
  editInlineBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 9,
    backgroundColor: '#0D6E7A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ledgerStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  ledgerMiniLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  ledgerMiniCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  ledgerMiniVal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  filterOptionsBody: {
    paddingVertical: 6,
  },
  filterOptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  filterOptRowActive: {
    backgroundColor: '#F0FAFB',
  },
  filterOptText: {
    fontSize: 14,
    color: '#0F172A',
  },
  filterOptTextActive: {
    fontWeight: '700',
    color: '#007B8E',
  },
});
