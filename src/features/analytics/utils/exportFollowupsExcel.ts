import * as XLSX from 'xlsx';
import type {
  FollowUpPatientRecord,
  FollowUpScope,
} from '@/features/analytics/api/analyticsRepository';
import {formatFollowUpDateShort} from '@/features/analytics/utils/followupHelpers';
import {saveAndShareXlsxWorkbook} from '@/utils/xlsxFileExporter';

/**
 * Generate and export an Excel `.xlsx` sheet matching Web `AfterCareSession.tsx`
 * `handleExport` (identical 16 columns, sheet name `Follow_Ups`, and filename).
 */
export async function exportFollowUpsToExcel(
  patients: FollowUpPatientRecord[],
  options: {
    scope: FollowUpScope;
    range: 'week' | 'month';
    from: string;
    to: string;
  },
): Promise<void> {
  const {scope, range, from, to} = options;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const formattedData = patients.map((patient, index) => {
    const followUp = new Date(patient.follow_Up_Date);
    const validFollowUp = !Number.isNaN(followUp.getTime());
    if (validFollowUp) followUp.setHours(0, 0, 0, 0);

    const clientName =
      `${patient.patient_first_name || ''} ${patient.patient_last_name || ''}`.trim() ||
      'N/A';

    const headCounselor =
      (patient.care_team || [])
        .filter(c => c.role === 'Head Counselor')
        .map(c => c.doctor_name || 'N/A')
        .join(', ') || 'Unassigned';

    const careTeam =
      (patient.care_team || [])
        .map(c => `${c.doctor_name || 'N/A'}${c.role ? ` (${c.role})` : ''}`)
        .join(', ') || 'N/A';

    const therapyPlans =
      (patient.therapy_plans || [])
        .map(t => `${t.therapy_name || 'Plan'} (${t.status || 'N/A'})`)
        .join(', ') || 'N/A';

    return {
      'S.No': index + 1,
      'Follow-up Date': formatFollowUpDateShort(patient.follow_Up_Date),
      Day: validFollowUp
        ? followUp.toLocaleDateString('en-US', {weekday: 'long'})
        : 'N/A',
      'Follow-up Status':
        validFollowUp && followUp < today ? 'Overdue' : 'Upcoming',
      'UHID No.': patient.UHID || 'N/A',
      'Client Name': clientName,
      Age: patient.patient_age || 'N/A',
      Gender: patient.gender || 'N/A',
      'Mobile No.': patient.patient_phone || 'N/A',
      'Alternate Mobile No.': patient.patient_alternate_number || 'N/A',
      'Relative 1': patient.guardian_phone
        ? `${patient.guardian_phone}${patient.guardian_relation ? ` (${patient.guardian_relation})` : ''}`
        : 'N/A',
      'Relative 2': patient.guardian_phone_2
        ? `${patient.guardian_phone_2}${patient.guardian_relation_2 ? ` (${patient.guardian_relation_2})` : ''}`
        : 'N/A',
      'Head Counselor': headCounselor,
      'Care Team': careTeam,
      'Therapy Plans': therapyPlans,
      'Relapse Risk': patient.relapse_risk_assessment?.risk_level || 'N/A',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(formattedData);
  worksheet['!cols'] = [
    {wch: 6},
    {wch: 14},
    {wch: 12},
    {wch: 16},
    {wch: 14},
    {wch: 24},
    {wch: 6},
    {wch: 9},
    {wch: 15},
    {wch: 18},
    {wch: 24},
    {wch: 24},
    {wch: 20},
    {wch: 22},
    {wch: 30},
    {wch: 34},
    {wch: 14},
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Follow_Ups');

  const scopeLabel = scope === 'my' ? 'My' : 'All';
  const fileName = `FollowUps_${scopeLabel}_${range}_${from}_to_${to}.xlsx`;

  await saveAndShareXlsxWorkbook({
    workbook,
    fileName,
    successMessage: `Saved ${patients.length} follow-up record(s) to Downloads/${fileName}.`,
  });
}

