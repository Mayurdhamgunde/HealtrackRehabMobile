import apiClient from '@/services/api/apiClient';

export interface TimeSeriesPoint {
  name: string;
  val: number;
}

export interface MetricTrend {
  value: string;
  isPositive: boolean;
  isUp: boolean;
  sparklineData: TimeSeriesPoint[];
}

export interface PlanMetrics {
  totalPlans: number;
  completedOnTime: number;
  incompleteDropout: number;
  exceedingPlans: number;
  onTimeCompletionRate: number;
  dropoutRate: number;
}

export interface DemographicItem {
  status: string;
  count: number;
  percentage?: number;
}

export interface AgeGroupItem {
  range: string;
  count: number;
}

export interface ReferralItem {
  source: string;
  count: number;
  percentage?: number;
}

export interface GeographicItem {
  city: string;
  state: string;
  count: number;
}

export type FollowUpScope = 'my' | 'all';

export interface FollowUpCareTeamMember {
  department_name?: string;
  doctor_name?: string;
  role?: 'Head Counselor' | 'Specialist' | string;
}

export interface FollowUpRelapseRisk {
  risk_level?:
    | 'Low'
    | 'Moderate'
    | 'High'
    | 'Critical'
    | 'Insufficient Data'
    | string;
  assessed_at?: string;
}

export interface FollowUpTherapyPlan {
  _id: string;
  therapy_name?: string;
  status?: string;
  closure_reason?: string;
  closure_date?: string;
  therapy_start?: string;
}

export interface FollowUpPatientRecord {
  _id: string;
  patient_first_name: string;
  patient_last_name: string;
  patient_phone?: string;
  patient_alternate_number?: string;
  guardian_phone?: string;
  guardian_relation?: string;
  guardian_phone_2?: string;
  guardian_relation_2?: string;
  patient_image?: string | null;
  follow_Up_Date: string;
  status?: string;
  doctor_name?: string;
  patient_age?: string | number;
  gender?: string;
  UHID?: string;
  patient_registration_date?: string;
  care_team?: FollowUpCareTeamMember[];
  relapse_risk_assessment?: FollowUpRelapseRisk;
  therapy_plans?: FollowUpTherapyPlan[];
  archived_at?: string;
}

export interface FollowUpsPagination {
  total_count: number;
  total_pages: number;
  current_page: number;
  limit: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface FollowUpsResponse {
  success: boolean;
  patients: FollowUpPatientRecord[];
  pagination: FollowUpsPagination;
}

export interface ExportFollowUpsResponse {
  success: boolean;
  scope: FollowUpScope;
  from: string;
  to: string;
  total_count: number;
  truncated?: boolean;
  patients: FollowUpPatientRecord[];
}

export interface FollowUpItem {
  _id: string;
  patient_name?: string;
  patient_phone?: string;
  doctor_name?: string;
  followup_date?: string;
  therepy_date?: string;
  therapy_name?: string;
  status?: string;
  notes?: string;
}

export interface AftercareItem {
  _id: string;
  patient_name?: string;
  session_date?: string;
  session_number?: number;
  medical_completed?: boolean;
  counselor_completed?: boolean;
  notes?: string;
}

export interface RehabDropoutMetrics {
  totalPlans: number;
  dropoutRate: number;
  onTimeCompletionRate: number;
  completedOnTime: number;
  incompleteDropout: number;
  exceedingPlans: number;
  totalFilteredPatients?: number;
}

export interface ClinicalDashboardData {
  filteredPatients: number;
  patientTimeSeries: TimeSeriesPoint[];
  patientTrend: MetricTrend | null;

  dropoutRate: number;
  dropoutTimeSeries: TimeSeriesPoint[];
  dropoutTrend: MetricTrend | null;

  onTimeRate: number;
  onTimeTimeSeries: TimeSeriesPoint[];
  onTimeTrend: MetricTrend | null;

  planMetrics: PlanMetrics;
  demographics: DemographicItem[];
  ageGroups: AgeGroupItem[];
  referrals: ReferralItem[];
  topCities: GeographicItem[];
}

/**
 * Helper to calculate time series trend identical to the web dashboard
 */
export function calculateTimeSeriesTrend(
  timeSeriesData: TimeSeriesPoint[],
  lowerIsBetter: boolean = false,
): MetricTrend | null {
  if (!timeSeriesData || timeSeriesData.length < 2) {
    return null;
  }

  const firstPoint = timeSeriesData[0].val;
  const lastPoint = timeSeriesData[timeSeriesData.length - 1].val;

  const diff = lastPoint - firstPoint;
  const percentChange =
    firstPoint === 0 ? (diff > 0 ? 100 : 0) : (diff / firstPoint) * 100;

  const isPositiveTrend = lowerIsBetter ? diff <= 0 : diff >= 0;

  return {
    value: Math.abs(percentChange).toFixed(1),
    isPositive: isPositiveTrend,
    isUp: diff >= 0,
    sparklineData: timeSeriesData,
  };
}

/**
 * Fetch unified clinical dashboard data matching web rehab.healtrack.ai/dashboard
 */
export async function getClinicalDashboardData(
  timeline: string = 'this_month',
  startDate?: string,
  endDate?: string,
): Promise<ClinicalDashboardData> {
  const params = new URLSearchParams();
  params.append('timeline', timeline);
  if (timeline === 'custom') {
    if (startDate) {
      params.append('startDate', startDate);
    }
    if (endDate) {
      params.append('endDate', endDate);
    }
  }
  const query = `?${params.toString()}`;

  try {
    const [
      newPatientsRes,
      dropoutRes,
      demographicsRes,
      ageRes,
      referralRes,
      geographicRes,
    ] = await Promise.allSettled([
      apiClient.get(`/new/patients${query}`),
      apiClient.get(`/get/dropoutrate${query}`),
      apiClient.get(`/demographics/patients${query}`),
      apiClient.get(`/age/patients${query}`),
      apiClient.get(`/referral/patients${query}`),
      apiClient.get(`/geographic/patients${query}`),
    ]);

    // 1. Process Filtered Patients & Sparkline
    let filteredPatients = 0;
    let patientTimeSeries: TimeSeriesPoint[] = [];
    if (newPatientsRes.status === 'fulfilled' && newPatientsRes.value?.data) {
      const pData = newPatientsRes.value.data;
      filteredPatients = pData.count ?? 0;
      patientTimeSeries = Array.isArray(pData.timeSeries)
        ? pData.timeSeries
        : [];
    }

    // 2. Process Dropout Rate, On-Time Completion & Plan Metrics
    let planMetrics: PlanMetrics = {
      totalPlans: 0,
      completedOnTime: 0,
      incompleteDropout: 0,
      exceedingPlans: 0,
      onTimeCompletionRate: 0,
      dropoutRate: 0,
    };
    let planTimeSeries: Array<{
      name: string;
      on_time_percentage?: number;
      dropout_percentage?: number;
    }> = [];

    if (dropoutRes.status === 'fulfilled' && dropoutRes.value?.data) {
      const d = dropoutRes.value.data.data || dropoutRes.value.data || {};
      planMetrics = {
        totalPlans: d.total_plans ?? d.totalPlans ?? 0,
        completedOnTime: d.completed_on_time ?? d.completedOnTime ?? 0,
        incompleteDropout: d.completed_incomplete ?? d.incompleteDropout ?? 0,
        exceedingPlans: d.exceeding_plans ?? d.exceedingPlans ?? 0,
        onTimeCompletionRate:
          d.on_time_percentage ?? d.onTimeCompletionRate ?? 0,
        dropoutRate: d.dropout_percentage ?? d.dropoutRate ?? 0,
      };
      planTimeSeries = Array.isArray(dropoutRes.value.data.timeSeries)
        ? dropoutRes.value.data.timeSeries
        : [];
    }

    const dropoutTimeSeries: TimeSeriesPoint[] = planTimeSeries.map(d => ({
      name: d.name,
      val: d.dropout_percentage ?? 0,
    }));

    const onTimeTimeSeries: TimeSeriesPoint[] = planTimeSeries.map(d => ({
      name: d.name,
      val: d.on_time_percentage ?? 0,
    }));

    // Calculate trends
    const patientTrend = calculateTimeSeriesTrend(patientTimeSeries, false);
    const dropoutTrend = calculateTimeSeriesTrend(dropoutTimeSeries, true);
    const onTimeTrend = calculateTimeSeriesTrend(onTimeTimeSeries, false);

    // 3. Process Demographics (Marital Status)
    let demographics: DemographicItem[] = [];
    if (demographicsRes.status === 'fulfilled' && demographicsRes.value?.data) {
      const dData = demographicsRes.value.data;
      const rawList =
        dData.data?.maritalStatus ||
        dData.demographics ||
        dData.data ||
        dData ||
        [];
      demographics = Array.isArray(rawList)
        ? rawList.map((item: any) => ({
            status: item._id || item.status || 'Other',
            count: item.count ?? 0,
            percentage: item.percentage,
          }))
        : [];
    }

    // 4. Process Age Distribution
    let ageGroups: AgeGroupItem[] = [];
    if (ageRes.status === 'fulfilled' && ageRes.value?.data) {
      const aData = ageRes.value.data;
      const rawAge = aData.data || aData.ageDistribution || [];
      ageGroups = Array.isArray(rawAge)
        ? rawAge.map((item: any) => ({
            range:
              item._id === '56+'
                ? '56+'
                : `${item._id ?? item.range ?? ''}`.replace(' yrs', ''),
            count: item.count ?? 0,
          }))
        : [];
    }

    // 5. Process Referral Sources
    let referrals: ReferralItem[] = [];
    if (referralRes.status === 'fulfilled' && referralRes.value?.data) {
      const refList = referralRes.value.data.data || referralRes.value.data || [];
      referrals = Array.isArray(refList)
        ? refList.map((item: any) => ({
            source: item._id || item.source || 'Other',
            count: item.count ?? 0,
          }))
        : [];
    }

    // 6. Process Geographic Top Cities
    let topCities: GeographicItem[] = [];
    if (geographicRes.status === 'fulfilled' && geographicRes.value?.data) {
      const geoList =
        geographicRes.value.data.data || geographicRes.value.data || [];
      topCities = Array.isArray(geoList)
        ? geoList.slice(0, 10).map((item: any) => ({
            city: item.city || 'Unknown',
            state: item.state || '',
            count: item.count ?? 0,
          }))
        : [];
    }

    return {
      filteredPatients,
      patientTimeSeries,
      patientTrend,
      dropoutRate: planMetrics.dropoutRate,
      dropoutTimeSeries,
      dropoutTrend,
      onTimeRate: planMetrics.onTimeCompletionRate,
      onTimeTimeSeries,
      onTimeTrend,
      planMetrics,
      demographics,
      ageGroups,
      referrals,
      topCities,
    };
  } catch (err) {
    console.warn('Error fetching clinical dashboard data:', err);
    return {
      filteredPatients: 0,
      patientTimeSeries: [],
      patientTrend: null,
      dropoutRate: 0,
      dropoutTimeSeries: [],
      dropoutTrend: null,
      onTimeRate: 0,
      onTimeTimeSeries: [],
      onTimeTrend: null,
      planMetrics: {
        totalPlans: 0,
        completedOnTime: 0,
        incompleteDropout: 0,
        exceedingPlans: 0,
        onTimeCompletionRate: 0,
        dropoutRate: 0,
      },
      demographics: [],
      ageGroups: [],
      referrals: [],
      topCities: [],
    };
  }
}

/**
 * Legacy wrappers for backwards compatibility
 */
export async function getPlanDropoutMetrics(
  timeline: string = 'this_month',
): Promise<RehabDropoutMetrics> {
  const dash = await getClinicalDashboardData(timeline);
  return {
    totalPlans: dash.planMetrics.totalPlans,
    dropoutRate: dash.dropoutRate,
    onTimeCompletionRate: dash.onTimeRate,
    completedOnTime: dash.planMetrics.completedOnTime,
    incompleteDropout: dash.planMetrics.incompleteDropout,
    exceedingPlans: dash.planMetrics.exceedingPlans,
    totalFilteredPatients: dash.filteredPatients,
  };
}

export async function getDemographicBreakdown(
  timeline: string = 'this_month',
): Promise<DemographicItem[]> {
  const dash = await getClinicalDashboardData(timeline);
  return dash.demographics;
}

export async function getAgeDistribution(
  timeline: string = 'this_month',
): Promise<AgeGroupItem[]> {
  const dash = await getClinicalDashboardData(timeline);
  return dash.ageGroups;
}

/**
 * Fetch paginated follow-up patients by scope (`my` -> `/get/my/followups`
 * or `all` -> `/get/followups`) matching Web `AfterCareSession.tsx`.
 */
export async function getFollowUpsByScope(params: {
  scope: FollowUpScope;
  page?: number;
  limit?: number;
  from?: string;
  to?: string;
}): Promise<FollowUpsResponse> {
  const endpoint =
    params.scope === 'my' ? '/get/my/followups' : '/get/followups';
  const res = await apiClient.get(endpoint, {
    params: {
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      from: params.from || undefined,
      to: params.to || undefined,
    },
  });

  const patients = Array.isArray(res.data?.patients)
    ? res.data.patients
    : [];
  const rawPag = res.data?.pagination || {};
  return {
    success: Boolean(res.data?.success ?? true),
    patients,
    pagination: {
      total_count: Number(rawPag.total_count) || patients.length,
      total_pages: Number(rawPag.total_pages) || 0,
      current_page: Number(rawPag.current_page) || (params.page ?? 1),
      limit: Number(rawPag.limit) || (params.limit ?? 20),
      has_next: Boolean(rawPag.has_next),
      has_prev: Boolean(rawPag.has_prev),
    },
  };
}

/**
 * Fetch full follow-up export rows (`GET /export/followups`) for Week/Month Excel export.
 */
export async function exportFollowUpsReport(params: {
  from: string;
  to: string;
  scope: FollowUpScope;
}): Promise<ExportFollowUpsResponse> {
  const res = await apiClient.get('/export/followups', {
    params: {
      from: params.from,
      to: params.to,
      scope: params.scope,
    },
  });
  if (!res.data?.success) {
    throw new Error(res.data?.message || 'Export failed');
  }
  return {
    success: true,
    scope: res.data.scope || params.scope,
    from: res.data.from || params.from,
    to: res.data.to || params.to,
    total_count: Number(res.data.total_count) || 0,
    truncated: Boolean(res.data.truncated),
    patients: Array.isArray(res.data.patients) ? res.data.patients : [],
  };
}

/**
 * Fetch Upcoming Patient Follow-up appointments
 */
export async function getUpcomingFollowups(): Promise<FollowUpItem[]> {
  try {
    const res = await apiClient.get('/get/followups');
    const list =
      res.data?.patients || res.data?.followups || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching follow-ups:', err);
    return [];
  }
}

/**
 * Fetch Global Conducted Aftercare Sessions Report
 */
export async function getGlobalAftercareReport(): Promise<AftercareItem[]> {
  try {
    const res = await apiClient.get('/conducted/aftercares');
    const list = res.data?.aftercares || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching aftercare report:', err);
    return [];
  }
}
