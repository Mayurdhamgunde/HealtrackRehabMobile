/**
 * packagesRepository
 *
 * API client, types, and shared pure helpers for Patient Packages & Package
 * Templates, matching Web `DoctorHealtrackai/src/screens/package.tsx` and
 * Backend `HealTrackApp/controllers/packageController.js`.
 */
import apiClient from '@/services/api/apiClient';
import {round2} from '@/features/payments/api/paymentsRepository';

export type PackageStatus = 'ACTIVE' | 'CANCELLED';

export interface PkgItem {
  name: string;
  amount: number;
}

export interface ItemRow {
  name: string;
  amount: string;
}

export interface PackagePatient {
  _id: string;
  name: string;
  UHID?: string;
  phone?: string;
  email?: string;
}

export interface PackageRevision {
  revised_at: string;
  by_name?: string;
  note?: string;
  changes: {field: string; from: unknown; to: unknown}[];
}

export interface PatientPackage {
  _id: string;
  patient_id: string;
  patient?: PackagePatient | null;
  template_id?: string;
  name: string;
  items: PkgItem[];
  gross_amount: number;
  discount_amount: number;
  discount_reason?: string;
  net_amount: number;
  paid: number;
  balance: number;
  duration_days?: number;
  start_date?: string;
  notes?: string;
  status: PackageStatus;
  cancelled_at?: string;
  cancelled_by_name?: string;
  cancel_reason?: string;
  created_by_name?: string;
  revision_history?: PackageRevision[];
  createdAt?: string;
}

export interface PackageTemplate {
  _id: string;
  name: string;
  description?: string;
  duration_days?: number;
  items: PkgItem[];
  total_amount: number;
  is_active: boolean;
}

export interface PackagesListResponse {
  packages: PatientPackage[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
  totals: {
    billed: number;
    collected: number;
    outstanding: number;
  };
}

export interface PackageDetailResponse {
  package: PatientPackage;
  patient: PackagePatient | null;
  summary: {
    net_amount: number;
    collected: number;
    refunded: number;
    paid: number;
    balance: number;
  };
}

export interface TemplatesListResponse {
  templates: PackageTemplate[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface CreatePackagePayload {
  patient_id: string;
  template_id?: string;
  name: string;
  items: PkgItem[];
  discount_amount: number;
  discount_reason?: string;
  duration_days?: number;
  start_date: string;
  notes?: string;
  received_payment?: {
    amount: number;
    mode: string;
    purpose: string;
    transaction_ref?: string;
  };
}

export interface SaveTemplatePayload {
  name: string;
  description?: string;
  duration_days?: number | null;
  items: PkgItem[];
  is_active: boolean;
}

export function formatPackageDay(d?: string): string {
  if (!d) {
    return '-';
  }
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) {
    return '-';
  }
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatPackageDateTime(d?: string): string {
  if (!d) {
    return '-';
  }
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) {
    return '-';
  }
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function sumItemRows(rows: ItemRow[]): number {
  return round2(rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0));
}

export function toItemRows(items: PkgItem[]): ItemRow[] {
  return items.length
    ? items.map(i => ({name: i.name, amount: String(i.amount)}))
    : [{name: '', amount: ''}];
}

export function cleanItemRows(
  rows: ItemRow[],
): {items: PkgItem[]; error?: string} {
  const filled = rows.filter(r => r.name.trim() || r.amount !== '');
  if (!filled.length) {
    return {items: [], error: 'Add at least one charge item.'};
  }
  const items: PkgItem[] = [];
  for (const r of filled) {
    const amount = Number(r.amount);
    if (
      !r.name.trim() ||
      r.amount === '' ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      return {
        items: [],
        error: 'Each charge item needs a name and a valid amount.',
      };
    }
    items.push({name: r.name.trim(), amount: round2(amount)});
  }
  return {items};
}

export function extractPackageError(err: unknown, fallback: string): string {
  const e = err as {
    response?: {data?: {error?: string; msg?: string}};
    message?: string;
  };
  return (
    e?.response?.data?.error ||
    e?.response?.data?.msg ||
    e?.message ||
    fallback
  );
}

export async function listPackages(params: {
  page?: number;
  limit?: number;
  search?: string;
  status?: 'ACTIVE' | 'CANCELLED' | 'ALL';
  patient_id?: string;
}): Promise<PackagesListResponse> {
  const res = await apiClient.get('/packages', {
    params: {
      page: params.page ?? 1,
      limit: params.limit ?? 10,
      search: params.search?.trim() || undefined,
      status: params.status ?? 'ACTIVE',
      patient_id: params.patient_id || undefined,
    },
  });
  return {
    packages: res.data?.packages || [],
    pagination: res.data?.pagination || {page: 1, limit: 10, total: 0, pages: 1},
    totals: res.data?.totals || {billed: 0, collected: 0, outstanding: 0},
  };
}

export async function getPackageDetail(
  id: string,
): Promise<PackageDetailResponse> {
  const res = await apiClient.get(`/packages/${id}`);
  return {
    package: res.data.package,
    patient: res.data.patient || null,
    summary: res.data.summary,
  };
}

export async function createPackage(
  payload: CreatePackagePayload,
): Promise<PatientPackage> {
  const res = await apiClient.post('/packages', payload);
  return res.data.package;
}

export async function updatePackage(
  id: string,
  changes: Record<string, unknown>,
): Promise<PatientPackage> {
  const res = await apiClient.patch(`/packages/${id}`, changes);
  return res.data.package;
}

export async function cancelPackage(
  id: string,
  reason: string,
): Promise<PatientPackage> {
  const res = await apiClient.post(`/packages/${id}/cancel`, {reason});
  return res.data.package;
}

export async function listPackageTemplates(params: {
  page?: number;
  limit?: number;
  search?: string;
  active?: boolean;
}): Promise<TemplatesListResponse> {
  const res = await apiClient.get('/packages/templates', {
    params: {
      page: params.page ?? 1,
      limit: params.limit ?? 10,
      search: params.search?.trim() || undefined,
      active: params.active ? 'true' : undefined,
    },
  });
  return {
    templates: res.data?.templates || [],
    pagination: res.data?.pagination || {page: 1, limit: 10, total: 0, pages: 1},
  };
}

export async function createPackageTemplate(
  payload: SaveTemplatePayload,
): Promise<PackageTemplate> {
  const res = await apiClient.post('/packages/templates', payload);
  return res.data.template;
}

export async function updatePackageTemplate(
  id: string,
  payload: SaveTemplatePayload,
): Promise<PackageTemplate> {
  const res = await apiClient.patch(`/packages/templates/${id}`, payload);
  return res.data.template;
}

export async function deletePackageTemplate(id: string): Promise<void> {
  await apiClient.delete(`/packages/templates/${id}`);
}

