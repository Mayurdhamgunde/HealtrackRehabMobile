import * as XLSX from 'xlsx';
import {
  isPatientArchived,
  type Patient,
} from '@/features/patients/api/patientRepository';
import {
  formatLocalDateIso,
  saveAndShareXlsxWorkbook,
} from '@/utils/xlsxFileExporter';

export type PatientExportMode = 'active' | 'discharged';

function formatExportDate(dateString?: string): string {
  if (!dateString) {
    return 'N/A';
  }
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return 'N/A';
    }
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Invalid Date';
  }
}

function resolveAddress(patient: Patient): string {
  if (patient.patient_address1 && patient.patient_address1.trim()) {
    return patient.patient_address1.trim();
  }
  if (patient.address) {
    const joined = `${patient.address.city || ''} ${patient.address.state || ''}`.trim();
    if (joined) {
      return joined;
    }
  }
  return 'N/A';
}

function mapPatientRow(
  patient: Patient,
  mode: PatientExportMode,
): Record<string, string | number> {
  const baseStart = {
    'UHID No.': patient.UHID || 'N/A',
    'Client First Name': patient.patient_first_name || 'N/A',
    'Client Middle Name': patient.patient_middle_name || 'N/A',
    'Client Last Name': patient.patient_last_name || 'N/A',
    'Identity Type': patient.identity_card?.type || 'N/A',
    'Identity Number': patient.identity_card?.number || 'N/A',
    'D.O.B.': patient.date_of_birth ? formatExportDate(patient.date_of_birth) : 'N/A',
    Age: patient.patient_age || 'N/A',
    Education: patient.education || 'N/A',
    'Employment/Occupation': patient.occupation || 'N/A',
    Religion: 'N/A',
    Caste: patient.caste || 'N/A',
    Gender: patient.gender || patient.patient_gender || 'N/A',
    'Marital Status': patient.marital_status || patient.patient_marital_status || 'N/A',
    'Date of Admission (DOA)': formatExportDate(patient.patient_registration_date),
  };

  const baseEnd = {
    'Relative/Witness Name':
      patient.witness_name ||
      patient.emergency_contact?.name ||
      patient.guardian_name ||
      'N/A',
    'Relative Relationship':
      patient.witness_relationship ||
      patient.emergency_contact?.relationship ||
      patient.guardian_relation ||
      'N/A',
    Address: resolveAddress(patient),
    'Mobile No.': patient.patient_phone || 'N/A',
    'Relative Mobile No.':
      patient.guardian_phone || patient.emergency_contact?.phone || 'N/A',
  };

  if (mode === 'discharged') {
    return {
      ...baseStart,
      'Discharged Date': formatExportDate(
        patient.archived_at || patient.archived_date || patient.discharge_date,
      ),
      'Follow-up Date': patient.follow_Up_Date
        ? formatExportDate(patient.follow_Up_Date)
        : 'Not Scheduled',
      ...baseEnd,
    };
  }

  return {
    ...baseStart,
    ...baseEnd,
    Status:
      patient.status ||
      (isPatientArchived(patient) ? 'Archived' : 'Active'),
  };
}

function buildColumnWidths(rows: Array<Record<string, string | number>>): XLSX.ColInfo[] {
  if (rows.length === 0) {
    return [];
  }
  const keys = Object.keys(rows[0]);
  return keys.map(key => {
    let maxLen = key.length;
    for (const row of rows) {
      const val = String(row[key] ?? '');
      if (val.length > maxLen) {
        maxLen = val.length;
      }
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 34) };
  });
}

export async function exportPatientsToExcel(
  patients: Patient[],
  mode: PatientExportMode,
): Promise<void> {
  const dateTag = formatLocalDateIso();
  const isDischarged = mode === 'discharged';
  const sheetName = isDischarged ? 'Discharged_Patients' : 'Patients_Ledger';
  const fileName = isDischarged
    ? `Discharged_Patients_Export_${dateTag}.xlsx`
    : `Patients_Ledger_Export_${dateTag}.xlsx`;

  const formattedRows = patients.map(p => mapPatientRow(p, mode));
  const worksheet = XLSX.utils.json_to_sheet(formattedRows);
  worksheet['!cols'] = buildColumnWidths(formattedRows);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  await saveAndShareXlsxWorkbook({
    workbook,
    fileName,
    successMessage: `Saved ${patients.length} patient record(s) to Downloads/${fileName}.`,
  });
}

