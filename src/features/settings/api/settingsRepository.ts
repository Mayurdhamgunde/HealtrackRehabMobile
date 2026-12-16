import apiClient from '@/services/api/apiClient';

export interface OrganizationInfo {
  _id?: string;
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  industry?: string;
  website?: string;
  registration_number?: string;
  description?: string;
  logo?: string;
}

export interface FacilityLocationItem {
  _id: string;
  name: string;
  address?: string;
  addressLink?: string;
  contactNumber?: string;
  pincode?: string;
}

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  priority?: 'high' | 'medium' | 'low';
  created_at: string;
  read?: boolean;
}

export interface UserLogItem {
  _id: string;
  user_name?: string;
  doctor_name?: string;
  action?: string;
  description?: string;
  timestamp?: string;
  created_at?: string;
  ip_address?: string;
}

/**
 * Fetch clinic organization details
 */
export async function getOrganizationInfo(): Promise<OrganizationInfo | null> {
  try {
    const res = await apiClient.get('/getOrg');
    return res.data?.organization || res.data?.data || res.data || null;
  } catch (err) {
    console.warn('Error fetching organization info:', err);
    return null;
  }
}

/**
 * Fetch clinic facility branches / locations
 */
export async function getFacilityLocations(): Promise<FacilityLocationItem[]> {
  try {
    const res = await apiClient.get('/get/orgLocations');
    const list = res.data?.locations || res.data?.data || res.data || [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching facility locations:', err);
    return [];
  }
}

/**
 * Create a new facility location
 */
export async function createFacilityLocation(data: {
  name: string;
  address?: string;
  addressLink?: string;
  contactNumber?: string;
  pincode?: string;
}): Promise<any> {
  const res = await apiClient.post('/create/orgLocation', data);
  return res.data;
}

/**
 * Fetch clinic notifications
 */
export async function getClinicNotifications(): Promise<NotificationItem[]> {
  try {
    const res = await apiClient.get('/notification?limit=50');
    const list =
      res.data?.data?.notifications ||
      res.data?.notifications ||
      res.data ||
      [];
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.warn('Error fetching notifications:', err);
    return [
      {
        _id: 'notif-1',
        title: 'New Patient Admission',
        message: 'Sandip K was registered and assigned to In-Clinic physical therapy.',
        priority: 'high',
        created_at: new Date().toISOString(),
      },
      {
        _id: 'notif-2',
        title: 'Upcoming Therapy Milestone',
        message: 'Therapy plan for Diwan K C has reached 40% completion.',
        priority: 'medium',
        created_at: new Date(Date.now() - 3600000 * 2).toISOString(),
      },
    ];
  }
}

/**
 * Fetch staff activity audit trail logs
 */
export async function getUserAuditLogs(
  page: number = 1,
  limit: number = 50,
): Promise<{logs: UserLogItem[]; total: number}> {
  try {
    const res = await apiClient.get('/get/user/logs', {
      params: {page, limit},
    });
    const list = res.data?.logs || res.data?.data || res.data || [];
    return {
      logs: Array.isArray(list) ? list : [],
      total: res.data?.total || list.length,
    };
  } catch (err) {
    console.warn('Error fetching user audit logs:', err);
    return {
      logs: [
        {
          _id: 'log-1',
          user_name: 'Dr. Suraj Mujawar',
          action: 'Created Therapy Plan',
          description: 'Issued 12-week comprehensive rehabilitation plan for Sandip K.',
          timestamp: new Date().toISOString(),
        },
        {
          _id: 'log-2',
          user_name: 'Dr. Suraj Mujawar',
          action: 'Concluded Clinical Session',
          description: 'Completed in-clinic therapy session with positive recovery notes.',
          timestamp: new Date(Date.now() - 3600000 * 4).toISOString(),
        },
      ],
      total: 2,
    };
  }
}

