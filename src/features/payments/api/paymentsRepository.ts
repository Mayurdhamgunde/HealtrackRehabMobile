/**
 * paymentsRepository
 *
 * Patient billing ledger, payments, refunds, and audited voiding endpoints,
 * matching Web PaymentScreen.tsx and HealTrackApp controllers/paymentController.js.
 */
import apiClient from '@/services/api/apiClient';

export const MODES = [
  'CASH',
  'CARD',
  'UPI',
  'BANK_TRANSFER',
  'CHEQUE',
  'ONLINE',
  'OTHER',
] as const;

export const MODE_LABELS: Record<string, string> = {
  CASH: 'Cash',
  CARD: 'Card',
  UPI: 'UPI',
  BANK_TRANSFER: 'Bank Transfer',
  CHEQUE: 'Cheque',
  ONLINE: 'Online',
  OTHER: 'Other',
};

export const PURPOSES = [
  'ADMISSION',
  'DEPOSIT',
  'MONTHLY_FEE',
  'MEDICATION',
  'LAB',
  'OTHER',
] as const;

export const PURPOSE_LABELS: Record<string, string> = {
  ADMISSION: 'Admission',
  DEPOSIT: 'Deposit',
  MONTHLY_FEE: 'Monthly Fee',
  MEDICATION: 'Medication',
  LAB: 'Lab',
  OTHER: 'Other',
};

export interface PaymentLineItem {
  name: string;
  amount: number;
}

export interface PaymentListPatient {
  _id: string;
  name: string;
  UHID?: string;
  patient_id?: string;
}

export interface PaymentEditChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface PaymentRecord {
  _id: string;
  patient_id: string;
  patient?: PaymentListPatient | null;
  amount: number;
  entry_type?: 'PAYMENT' | 'REFUND';
  refund_of?: string;
  mode: string;
  purpose?: string;
  line_items?: PaymentLineItem[];
  date: string;
  receipt_number?: string;
  transaction_ref?: string;
  notes?: string;
  recorded_by_name?: string;
  location_name?: string;
  status?: 'ACTIVE' | 'VOIDED';
  voided_at?: string;
  voided_by_name?: string;
  void_reason?: string;
  edit_history?: {
    edited_at: string;
    edited_by_name?: string;
    changes: PaymentEditChange[];
  }[];
}

export interface PatientPaymentSummary {
  patient: {
    _id: string;
    name: string;
    UHID?: string;
  };
  package: {
    _id: string;
    name: string;
    duration_days?: number;
  } | null;
  summary: {
    package_amount: number;
    discount: number;
    total_due: number;
    total_collected: number;
    total_refunded: number;
    net_paid: number;
    balance: number;
  };
  by_purpose: {
    purpose: string;
    collected: number;
    refunded: number;
    net: number;
    payment_count: number;
  }[];
  payments: PaymentRecord[];
}

export interface PaymentDetailResponse {
  payment: PaymentRecord;
  patient?: {
    _id: string;
    patient_first_name?: string;
    patient_last_name?: string;
    UHID?: string;
    patient_phone?: string;
  } | null;
  refunds: PaymentRecord[];
  refundable_remaining: number;
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatINR(n?: number): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(n || 0);
  } catch {
    return `₹${round2(n || 0).toFixed(2)}`;
  }
}

export function toDateYMD(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isoFromDateYMD(ymd: string): string {
  return ymd === toDateYMD()
    ? new Date().toISOString()
    : new Date(`${ymd}T12:00:00`).toISOString();
}

export interface PaymentsListResponse {
  payments: PaymentRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  totals: {
    collected: number;
    refunded: number;
    net: number;
  };
}

export async function listPayments(params: {
  page?: number;
  limit?: number;
  receipt_number?: string;
  mode?: string;
  purpose?: string;
  entry_type?: string;
  from?: string;
  to?: string;
  include_voided?: boolean;
  patient_id?: string;
}): Promise<PaymentsListResponse> {
  const query: Record<string, string | number> = {
    page: params.page || 1,
    limit: params.limit || 10,
  };
  if (params.receipt_number?.trim()) {
    query.receipt_number = params.receipt_number.trim();
  }
  if (params.mode) query.mode = params.mode;
  if (params.purpose) query.purpose = params.purpose;
  if (params.entry_type) query.entry_type = params.entry_type;
  if (params.from) query.from = params.from;
  if (params.to) query.to = params.to;
  if (params.include_voided) query.include_voided = 'true';
  if (params.patient_id) query.patient_id = params.patient_id;

  const res = await apiClient.get('/payments', {params: query});
  return {
    payments: res.data?.payments || [],
    pagination: res.data?.pagination || {page: 1, limit: 10, total: 0, pages: 1},
    totals: res.data?.totals || {collected: 0, refunded: 0, net: 0},
  };
}

export async function getPaymentReceiptPrintData(paymentId: string): Promise<any> {
  const res = await apiClient.get(`/print/payment/receipt/${paymentId}`);
  return res.data;
}

export async function getPatientStatementPrintData(patientId: string): Promise<any> {
  const res = await apiClient.get(`/print/payment/package/${patientId}`);
  return res.data;
}

export async function getPatientPaymentSummary(
  patientId: string,
  limit = 50,
): Promise<PatientPaymentSummary> {
  const res = await apiClient.get(`/payments/patient/${patientId}/summary`, {
    params: {limit},
  });
  return res.data;
}

export async function getPaymentDetail(
  paymentId: string,
): Promise<PaymentDetailResponse> {
  const res = await apiClient.get(`/payments/${paymentId}`);
  return res.data;
}

export async function createPayment(payload: {
  patient_id: string;
  amount: number;
  mode: string;
  purpose: string;
  date: string;
  transaction_ref?: string;
  notes?: string;
  line_items?: PaymentLineItem[];
}): Promise<PaymentRecord> {
  const res = await apiClient.post('/payments', payload);
  return res.data?.payment;
}

export async function updatePayment(
  paymentId: string,
  changes: Record<string, unknown>,
): Promise<void> {
  await apiClient.patch(`/payments/${paymentId}`, changes);
}

export async function refundPayment(
  paymentId: string,
  payload: {
    amount: number;
    notes: string;
    mode?: string;
    transaction_ref?: string;
  },
): Promise<void> {
  await apiClient.post(`/payments/${paymentId}/refund`, payload);
}

export async function voidPayment(
  paymentId: string,
  reason: string,
): Promise<void> {
  await apiClient.post(`/payments/${paymentId}/void`, {reason});
}

