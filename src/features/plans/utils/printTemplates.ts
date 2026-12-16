import {Platform} from 'react-native';
import {generatePDF} from 'react-native-html-to-pdf';
import Share from 'react-native-share';
import {
  getPatientPrintData,
  getPlanSummaryPrintData,
  getPrescriptionPrintData,
  type PrintLang,
} from '@/features/plans/api/plansRepository';
import {
  getAftercareReportData,
  getFollowupPrintData,
} from '@/features/appointments/api/sessionsRepository';
import {
  getConsentPrintData,
} from '@/features/patients/api/patientRepository';
import {
  getSingleAssessmentPrintData,
  translatePrintData,
} from '@/features/assessments/api/assessmentRepository';
import {
  MODE_LABELS as PAYMENT_MODE_LABELS,
  PURPOSE_LABELS as PAYMENT_PURPOSE_LABELS,
  getPatientStatementPrintData,
  getPaymentReceiptPrintData,
} from '@/features/payments/api/paymentsRepository';
import type {
  IndexFooterSummary,
  IndexPageRow,
} from '@/features/patients/components/IndexPageEditModal';

function escapeHtml(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateLong(d?: string): string {
  if (!d) return 'N/A';
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateDDMMYYYY(d?: string): string {
  if (!d) return 'N/A';
  const parsed = new Date(d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function translateInstruction(instruction?: string): string {
  if (!instruction) return '—';
  return instruction
    .replace(/after lunch/gi, 'जेवणानंतर')
    .replace(/before lunch/gi, 'जेवणापूर्वी')
    .replace(/after meal/gi, 'जेवणानंतर')
    .replace(/before meal/gi, 'जेवणापूर्वी')
    .replace(/after food/gi, 'जेवणानंतर')
    .replace(/before food/gi, 'जेवणापूर्वी')
    .replace(/after dinner/gi, 'रात्रीच्या जेवणानंतर')
    .replace(/before dinner/gi, 'रात्रीच्या जेवणापूर्वी');
}

function buildOrgBannerHtml(
  organization: any,
  bannerColor: string = '#007b8e',
  options?: {
    logoWidth?: number;
    logoMaxHeight?: number;
    titleSize?: number;
    bannerPadding?: string;
  },
): string {
  const logoWidth = options?.logoWidth ?? 130;
  const logoMaxHeight = options?.logoMaxHeight ?? 90;
  const titleSize = options?.titleSize ?? 24;
  const bannerPadding = options?.bannerPadding ?? '14px 18px';
  const orgName = escapeHtml(organization?.name || 'Clinical Organization');
  const logoHtml = organization?.logo
    ? `<img src="${escapeHtml(organization.logo)}" style="width:100%;max-width:${logoWidth - 20}px;max-height:${logoMaxHeight}px;object-fit:contain;" />`
    : `<div style="width:76px;height:76px;background:#000000;color:#ffffff;display:flex;align-items:center;justify-content:center;border-radius:4px;font-size:34px;font-weight:900;">${escapeHtml(
        (organization?.name || 'C').charAt(0).toUpperCase(),
      )}</div>`;

  return `
    <div style="display:flex;align-items:stretch;border:1px solid #000000;margin-bottom:12px;">
      <div style="width:${logoWidth}px;padding:10px;display:flex;align-items:center;justify-content:center;background:#ffffff;">
        ${logoHtml}
      </div>
      <div style="flex:1;background:${bannerColor};color:#ffffff;display:flex;align-items:center;padding:${bannerPadding};">
        <div style="font-size:${titleSize}px;font-weight:900;text-transform:uppercase;letter-spacing:1px;">
          ${orgName}
        </div>
      </div>
    </div>
  `;
}

function renderMedicationsRows(meds: any[]): string {
  return meds
    .map((med, idx) => {
      const hasPhases = Array.isArray(med.schedules) && med.schedules.length > 0;
      const freqHtml = hasPhases
        ? med.schedules
            .map(
              (s: any, sIdx: number) =>
                `<div style="margin-bottom:3px;">${
                  med.schedules.length > 1
                    ? `<span style="font-size:10px;color:#64748b;">P${sIdx + 1}: </span>`
                    : ''
                }${escapeHtml(s.frequency || '—')}</div>`,
            )
            .join('')
        : escapeHtml(med.frequency || '—');

      const durHtml = hasPhases
        ? med.schedules
            .map(
              (s: any) =>
                `<div style="margin-bottom:3px;">${escapeHtml(s.duration || '—')} days</div>`,
            )
            .join('')
        : med.duration
        ? `${escapeHtml(med.duration)} days`
        : '—';

      return `
        <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
          <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;vertical-align:top;">${idx + 1}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;vertical-align:top;">
            <strong>${escapeHtml(med.drug_name)}</strong>
            ${
              med.generic_name
                ? `<div style="font-size:11px;color:#64748b;">${escapeHtml(med.generic_name)}</div>`
                : ''
            }
          </td>
          <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;vertical-align:top;">
            ${escapeHtml(med.drug_type || 'Tablet')}${
        med.strength ? ` / ${escapeHtml(med.strength)}` : ''
      }
          </td>
          <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:500;vertical-align:top;">${freqHtml}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:500;vertical-align:top;">${durHtml}</td>
        </tr>
      `;
    })
    .join('');
}

function renderPrescriptionsHtml(prescriptions: any[]): string {
  if (!Array.isArray(prescriptions) || prescriptions.length === 0) return '';
  return `
    <div style="margin-bottom:32px;">
      <h4 style="margin:0 0 16px 0;font-size:14px;color:#007b8e;">
        Prescriptions &amp; Medications (History)
      </h4>
      ${prescriptions
        .map(
          (rx: any) => `
          <div style="margin-bottom:24px;page-break-inside:avoid;">
            ${
              rx.diagnosis
                ? `<div style="font-size:12px;margin-bottom:8px;"><strong style="color:#64748b;">Diagnosis: </strong><span style="color:#0f172a;">${escapeHtml(rx.diagnosis)}</span></div>`
                : ''
            }
            <div style="margin-bottom:8px;">
              ${
                !rx?.medications || rx.medications.length === 0
                  ? `<div style="font-style:italic;font-size:13px;color:#64748b;">No active medications prescribed.</div>`
                  : `<table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #cbd5e1;">
                      <thead>
                        <tr>
                          <th style="background:#e6f4f6;color:#64748b;padding:8px 12px;text-align:left;font-weight:700;font-size:11px;width:5%;">Sr.</th>
                          <th style="background:#e6f4f6;color:#64748b;padding:8px 12px;text-align:left;font-weight:700;font-size:11px;width:30%;">Drug Name</th>
                          <th style="background:#e6f4f6;color:#64748b;padding:8px 12px;text-align:left;font-weight:700;font-size:11px;">Type / Strength</th>
                          <th style="background:#e6f4f6;color:#64748b;padding:8px 12px;text-align:left;font-weight:700;font-size:11px;">Frequency</th>
                          <th style="background:#e6f4f6;color:#64748b;padding:8px 12px;text-align:left;font-weight:700;font-size:11px;">Duration</th>
                        </tr>
                      </thead>
                      <tbody>${renderMedicationsRows(rx.medications)}</tbody>
                    </table>`
              }
            </div>
            ${
              rx.notes
                ? `<div style="margin-top:16px;padding:10px 12px;background:#fdfdfd;border-left:2px solid #cbd5e1;page-break-inside:avoid;">
                    <strong style="color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;">Notes: </strong>
                    <span style="font-size:14px;color:#0f172a;font-style:italic;white-space:pre-wrap;">${escapeHtml(rx.notes)}</span>
                  </div>`
                : ''
            }
          </div>
        `,
        )
        .join('')}
    </div>
  `;
}

function buildTherapyPlanBlockHtml(plan: any): string {
  if (!plan) return '';
  const hasMedicalIdentifiers = Boolean(
    plan.ICD_11_Codes || plan.MarksOfIdentification,
  );
  return `
    <div style="margin-bottom:40px;break-inside:auto;">
      <div style="margin-bottom:20px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <h3 style="margin:0;font-size:18px;color:#007b8e;font-weight:700;">
            ${escapeHtml(plan.therapy_name || 'Unnamed Therapy Plan')}
          </h3>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;font-size:12px;color:#64748b;margin-top:6px;">
          <div>Status: <strong style="color:#0f172a;">${escapeHtml(plan.status || 'N/A')}</strong></div>
          ${
            hasMedicalIdentifiers
              ? `<div style="display:flex;gap:16px;text-align:right;">
                  ${
                    plan.ICD_11_Codes
                      ? `<div><strong style="text-transform:uppercase;font-size:10px;">ICD-11: </strong><span style="color:#0f172a;">${escapeHtml(plan.ICD_11_Codes)}</span></div>`
                      : ''
                  }
                  ${
                    plan.MarksOfIdentification
                      ? `<div><strong style="text-transform:uppercase;font-size:10px;">Marks: </strong><span style="color:#0f172a;">${escapeHtml(plan.MarksOfIdentification)}</span></div>`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>
      </div>
      ${renderPrescriptionsHtml(plan.prescriptions)}
    </div>
  `;
}

function buildSinglePlanHtml(data: any, planId: string, _lang: PrintLang): string {
  const {organization, patient, user} = data || {};
  const plansList: any[] = Array.isArray(data?.therapy_plans)
    ? data.therapy_plans
    : [];
  const plan =
    plansList.find(p => p.plan_id === planId || p._id === planId) || plansList[0];

  const contentHtml = plan
    ? buildTherapyPlanBlockHtml(plan)
    : `<div style="text-align:center;color:#64748b;font-style:italic;padding:32px;">No treatment plan found for this patient.</div>`;

  return buildClinicalPageShell({
    organization,
    patient,
    sectionTitle: 'Treatment plan (IPD)',
    contentHtml,
    user,
  });
}

function buildPlanSummaryHtml(data: any): string {
  const {organization, patient, plan, prescription, closure_summary, followup} =
    data || {};

  const meds: any[] = Array.isArray(prescription?.medications)
    ? prescription.medications
    : [];

  const medRows = meds
    .map(med => {
      let morning = '0';
      let afternoon = '0';
      let evening = '0';
      let night = '0';
      if (med.frequency) {
        const freq = med.frequency.toString().trim().toUpperCase();
        const parts = freq.split(/[\s,-]+/);
        let hasLetterFlags = false;
        parts.forEach((p: string) => {
          if (p === 'M' || p === 'MORNING') { morning = '1'; hasLetterFlags = true; }
          if (p === 'A' || p === 'AFTERNOON') { afternoon = '1'; hasLetterFlags = true; }
          if (p === 'E' || p === 'EVENING') { evening = '1'; hasLetterFlags = true; }
          if (p === 'N' || p === 'NIGHT') { night = '1'; hasLetterFlags = true; }
        });
        if (!hasLetterFlags) {
          const fp = freq.split('-');
          morning = fp[0] ?? '0';
          afternoon = fp[1] ?? '0';
          if (fp.length === 4) {
            evening = fp[2] ?? '0';
            night = fp[3] ?? '0';
          } else {
            evening = '0';
            night = fp[2] ?? '0';
          }
        }
      }
      if (med.morning && med.morning !== '0') morning = med.morning;
      if (med.afternoon && med.afternoon !== '0') afternoon = med.afternoon;
      if (med.night && med.night !== '0') night = med.night;

      return `
        <tr>
          <td style="text-align:left;font-weight:600;border:1px solid #000;padding:4px 8px;">
            ${med.drug_type ? `${escapeHtml(String(med.drug_type).charAt(0))}. ` : ''}${escapeHtml(med.drug_name)}${med.strength ? ` (${escapeHtml(med.strength)})` : ''}
          </td>
          <td style="text-align:center;border:1px solid #000;padding:4px 6px;">${escapeHtml(morning)}</td>
          <td style="text-align:center;border:1px solid #000;padding:4px 6px;">${escapeHtml(afternoon)}</td>
          <td style="text-align:center;border:1px solid #000;padding:4px 6px;">${escapeHtml(evening)}</td>
          <td style="text-align:center;border:1px solid #000;padding:4px 6px;">${escapeHtml(night)}</td>
          <td style="text-align:center;border:1px solid #000;padding:4px 6px;">${med.duration ? `${escapeHtml(med.duration)} दिवस` : '—'}</td>
          <td style="text-align:center;border:1px solid #000;padding:4px 6px;">${escapeHtml(translateInstruction(med.instructions))}</td>
        </tr>
      `;
    })
    .join('');

  const headsHtml = (organization?.organization_heads || [])
    .map(
      (head: any) => `
      <div style="text-align:center;min-width:140px;flex:1;margin:8px;">
        <div style="height:22px;"></div>
        <div style="border-top:1px solid #000;padding-top:4px;font-size:11.5px;font-weight:700;">${escapeHtml(head.name || '—')}</div>
        ${head.degree ? `<div style="font-size:10.5px;">${escapeHtml(head.degree)}</div>` : ''}
        ${head.reg_no ? `<div style="font-size:10px;">Reg. No: ${escapeHtml(head.reg_no)}</div>` : ''}
      </div>
    `,
    )
    .join('');

  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="font-family:Georgia,serif;color:#000;background:#fff;font-size:12px;line-height:1.45;margin:18px;">
        ${buildOrgBannerHtml(organization, '#007b8e')}
        <div style="text-align:center;font-size:15px;font-weight:700;text-decoration:underline;text-transform:uppercase;letter-spacing:2px;margin-bottom:14px;">
          ${followup ? 'Follow-up Summary' : 'Discharge Summary'}
        </div>
        <table style="width:100%;border-collapse:collapse;border:1px solid #000;margin-bottom:14px;font-size:11.5px;">
          <tr>
            <td style="width:50%;border-right:1px solid #000;padding:8px 12px;vertical-align:top;">
              <div><strong>Name:</strong> ${escapeHtml(patient?.name || 'N/A')}</div>
              <div><strong>Age:</strong> ${patient?.age ? `${escapeHtml(patient.age)} Year` : 'N/A'}</div>
              <div><strong>Gender:</strong> ${escapeHtml(patient?.gender || 'N/A')}</div>
              <div><strong>Patient Contact:</strong> ${escapeHtml(patient?.phone || 'N/A')}</div>
            </td>
            <td style="width:50%;padding:8px 12px;vertical-align:top;">
              <div><strong>UHID No:</strong> ${escapeHtml(patient?.UHID || patient?.uhid || 'N/A')}</div>
              <div><strong>Adm. Date:</strong> ${formatDateDDMMYYYY(patient?.registration_date)}</div>
              ${
                followup
                  ? `<div><strong>Follow-up No:</strong> ${escapeHtml(followup.followup_number)}</div>`
                  : `<div><strong>Dis. Date:</strong> ${formatDateDDMMYYYY(closure_summary?.closure_date || plan?.discharge_date || plan?.therapy_end)}</div>`
              }
              <div><strong>Category:</strong> ${escapeHtml(closure_summary?.closure_reason || 'N/A')}</div>
            </td>
          </tr>
        </table>
        <div style="margin-bottom:12px;">
          <div style="font-weight:700;margin-bottom:4px;">History of illness :</div>
          <div style="padding-left:4px;font-size:12px;">
            ${
              closure_summary?.closure_details
                ? escapeHtml(closure_summary.closure_details)
                : `${
                    patient?.name
                      ? `${escapeHtml(patient.name)}${patient.age ? `, Age ${escapeHtml(patient.age)} Yrs` : ''}${patient.gender ? `/${escapeHtml(patient.gender)}` : ''} patient admitted in our hospital with C/O `
                      : ''
                  }${escapeHtml(plan?.patient_symptoms || '—')}.`
            }
          </div>
          <div style="margin-top:6px;font-size:12px;">
            <strong>Investigation:</strong> All investigations are attached to file.
          </div>
        </div>
        <div style="margin-bottom:12px;">
          <div style="font-weight:700;margin-bottom:2px;">Final Diagnosis ICD – 11 Code(s):</div>
          <div style="padding-left:4px;font-size:12px;">
            ${escapeHtml(plan?.ICD_11_Codes || '')} ${escapeHtml(plan?.patient_diagnosis || 'N/A')}.
          </div>
        </div>
        ${
          meds.length > 0
            ? `
          <div style="margin-bottom:16px;">
            <div style="font-weight:700;margin-bottom:6px;">Medication:</div>
            <table style="width:100%;border-collapse:collapse;font-size:11px;">
              <thead>
                <tr>
                  <th style="border:1px solid #000;padding:4px 6px;text-align:left;width:28%;">औषधांची नावे</th>
                  <th style="border:1px solid #000;padding:4px 6px;">सकाळ</th>
                  <th style="border:1px solid #000;padding:4px 6px;">दुपार</th>
                  <th style="border:1px solid #000;padding:4px 6px;">संध्याकाळ</th>
                  <th style="border:1px solid #000;padding:4px 6px;">रात्र</th>
                  <th style="border:1px solid #000;padding:4px 6px;">कालावधी</th>
                  <th style="border:1px solid #000;padding:4px 6px;">सूचना</th>
                </tr>
              </thead>
              <tbody>${medRows}</tbody>
            </table>
          </div>
        `
            : ''
        }
        <div style="margin-bottom:10px;font-size:12px;">
          <strong>Special Instruction:</strong> 1. औषधे वेळेवर घेणे &nbsp;&nbsp; 2. नियमितपणे तपासणी करणे &nbsp;&nbsp; 3. पोषक आहार व योगासने करणे
        </div>
        ${
          closure_summary?.next_visit_date
            ? `<div style="margin-bottom:10px;"><strong>Next Visit Date:</strong> <span style="border:1px solid #000;padding:2px 10px;font-weight:700;">${formatDateDDMMYYYY(closure_summary.next_visit_date)}</span></div>`
            : ''
        }
        ${
          closure_summary?.treatment_outcome
            ? `<div style="margin-bottom:10px;"><strong>Treatment Outcome:</strong> ${escapeHtml(closure_summary.treatment_outcome)}${closure_summary.final_remarks ? ` — ${escapeHtml(closure_summary.final_remarks)}` : ''}</div>`
            : ''
        }
        <div style="border:1px solid #000;padding:8px 12px;margin-bottom:14px;font-size:11.5px;">
          Contact immediately to the hospital in case of following warning symptoms.<br />
          <strong>Intense Craving &amp; Relapse</strong>${organization?.phone ? ` ${escapeHtml(organization.phone)}` : ''}
        </div>
        ${headsHtml ? `<div style="display:flex;justify-content:space-around;flex-wrap:wrap;margin-bottom:14px;">${headsHtml}</div>` : ''}
        <div style="text-align:center;font-size:10.5px;border-top:1px solid #000;padding-top:6px;font-style:italic;">
          Please carry this card | Confidential — For Authorized Use Only
        </div>
      </body>
    </html>
  `;
}

function buildPrescriptionHtml(data: any): string {
  const {prescription, patient, organization} = data || {};
  const meds: any[] = Array.isArray(prescription?.medications)
    ? prescription.medications
    : [];
  const vitalsStr = [
    prescription?.vitals?.weight ? `Wt: ${escapeHtml(prescription.vitals.weight)}` : '',
    prescription?.vitals?.bp ? `BP: ${escapeHtml(prescription.vitals.bp)}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="font-family:Georgia,serif;color:#1e293b;background:#fff;font-size:12.5px;line-height:1.45;margin:20px;">
        ${buildOrgBannerHtml(organization, '#007b8e')}
        <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:16px;">
          <div style="font-size:12px;"><strong>UHID:</strong> ${escapeHtml(patient?.uhid || patient?.UHID || 'N/A')}</div>
          <div style="font-size:15px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Medical Prescription</div>
          <div style="font-size:12px;"><strong>Date:</strong> ${formatDateLong(prescription?.date)}</div>
        </div>
        <div style="display:flex;flex-wrap:wrap;border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:14px;">
          <div style="width:25%;"><div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;">Name</div><div style="font-size:14px;font-weight:700;">${escapeHtml(patient?.name || 'N/A')}</div></div>
          <div style="width:25%;"><div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;">Age / Gender</div><div>${patient?.age ? `${escapeHtml(patient.age)} Y` : 'N/A'} / ${escapeHtml(patient?.gender || 'N/A')}</div></div>
          <div style="width:25%;"><div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;">Contact</div><div>${escapeHtml(patient?.mobile || patient?.phone || 'N/A')}</div></div>
          <div style="width:25%;"><div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;">Vitals</div><div>${vitalsStr || 'N/A'}</div></div>
        </div>
        ${
          meds.length === 0
            ? `<p style="font-style:italic;color:#64748b;">No active medications prescribed.</p>`
            : `<table style="width:100%;border-collapse:collapse;font-size:12.5px;border:1px solid #e2e8f0;">
                <thead>
                  <tr style="background:#e6f4f6;color:#475569;font-size:11px;text-align:left;">
                    <th style="padding:8px 10px;width:6%;">Sr.</th>
                    <th style="padding:8px 10px;width:30%;">Drug Name</th>
                    <th style="padding:8px 10px;">Type / Strength</th>
                    <th style="padding:8px 10px;">Frequency</th>
                    <th style="padding:8px 10px;">Duration</th>
                  </tr>
                </thead>
                <tbody>${renderMedicationsRows(meds)}</tbody>
              </table>`
        }
        ${
          prescription?.notes
            ? `<div style="margin-top:16px;padding:10px 12px;background:#f8fafc;border-left:3px solid #007b8e;"><strong>Notes:</strong> ${escapeHtml(prescription.notes)}</div>`
            : ''
        }
      </body>
    </html>
  `;
}

async function generateAndSharePdf(
  html: string,
  fileName: string,
  title: string,
): Promise<void> {
  const safeName = fileName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const pdf = await generatePDF({
    html,
    fileName: safeName,
    width: 595,
    height: 842,
    base64: false,
    shouldPrintBackgrounds: true,
  });

  if (!pdf?.filePath) {
    throw new Error('PDF generation did not produce a file.');
  }

  const fileUrl =
    Platform.OS === 'android' && !pdf.filePath.startsWith('file://')
      ? `file://${pdf.filePath}`
      : pdf.filePath;

  await Share.open({
    url: fileUrl,
    type: 'application/pdf',
    title,
    failOnCancel: false,
  });
}

/**
 * Fetches `/print/patient/:patientId?lang=en|mr` filtered to `planId` and opens PDF share/print.
 */
export async function printSinglePlanPdf(
  patientId: string,
  planId: string,
  lang: PrintLang = 'en',
): Promise<void> {
  const data = await getPatientPrintData(patientId, lang);
  const html = buildSinglePlanHtml(data, planId, lang);
  await generateAndSharePdf(html, `Treatment_Plan_${planId}_${lang}`, 'Treatment Plan PDF');
}

/**
 * Fetches `/plan/summery/print/:planId` and opens Discharge/Summary PDF share/print.
 */
export async function printPlanSummaryPdf(planId: string): Promise<void> {
  const data = await getPlanSummaryPrintData(planId);
  const html = buildPlanSummaryHtml(data);
  await generateAndSharePdf(html, `Plan_Summary_${planId}`, 'Treatment Plan Summary PDF');
}

/**
 * Fetches `/get/prescription/print/:prescriptionId` and opens Prescription PDF share/print.
 */
export async function printPrescriptionPdf(prescriptionId: string): Promise<void> {
  const data = await getPrescriptionPrintData(prescriptionId);
  const html = buildPrescriptionHtml(data);
  await generateAndSharePdf(html, `Prescription_${prescriptionId}`, 'Prescription PDF');
}

function buildGuardianContactsHtml(patient: any): string {
  const lines: string[] = [];
  if (patient?.guardian_phone) {
    lines.push(
      `<div><span style="font-weight:700;color:#64748b;">${escapeHtml(patient?.guardian_relation || 'Guardian')}:</span> ${escapeHtml(patient.guardian_phone)}</div>`,
    );
  }
  if (patient?.guardian_phone_2) {
    lines.push(
      `<div><span style="font-weight:700;color:#64748b;">${escapeHtml(patient?.guardian_relation_2 || 'Guardian 2')}:</span> ${escapeHtml(patient.guardian_phone_2)}</div>`,
    );
  }
  if (lines.length === 0) {
    lines.push('<span style="font-size:15px;">N/A</span>');
  }
  return lines.join('');
}

function buildSectionBannerHtml(title: string): string {
  return `
    <div style="background:#f1f5f9;padding:8px 16px;margin-bottom:24px;border-left:4px solid #007b8e;">
      <h2 style="margin:0;font-size:20px;color:#0f172a;text-transform:uppercase;letter-spacing:1px;">${escapeHtml(title)}</h2>
    </div>`;
}

function buildClinicalPageShell(params: {
  organization: any;
  patient: any;
  sectionTitle?: string;
  headerBottomHtml?: string;
  contentHtml: string;
  user?: any;
  clinicianName?: string;
  clinicianLabel?: string;
  showFooter?: boolean;
}): string {
  const {
    organization,
    patient,
    sectionTitle,
    headerBottomHtml,
    contentHtml,
    user,
    clinicianName,
    clinicianLabel = 'Clinician Signature',
    showFooter = true,
  } = params;

  const signatureImg =
    typeof user?.signature === 'string' &&
    /^(https?:\/\/|data:image\/)/i.test(user.signature)
      ? user.signature
      : null;
  const resolvedClinicianName = user?.name || clinicianName || '';

  const footerHtml = showFooter
    ? `
        <footer style="margin-top:24px;padding-top:12px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;align-items:flex-start;page-break-inside:avoid;break-inside:avoid;">
          <div style="font-size:10px;color:#64748b;padding-top:14px;">
            Electronically generated by ${escapeHtml(organization?.name || 'System')}
          </div>
          <div style="display:flex;gap:36px;">
            <div style="width:170px;text-align:center;display:flex;flex-direction:column;justify-content:flex-start;">
              <div style="border-bottom:1px solid #64748b;height:32px;margin-bottom:4px;"></div>
              <span style="font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;">Patient/Guardian Signature</span>
            </div>
            <div style="width:170px;text-align:center;display:flex;flex-direction:column;justify-content:flex-start;">
              ${
                signatureImg
                  ? `<img src="${escapeHtml(signatureImg)}" style="max-height:30px;margin-bottom:2px;object-fit:contain;" />`
                  : `<div style="height:32px;"></div>`
              }
              <div style="border-bottom:1px solid #64748b;width:100%;margin-bottom:4px;"></div>
              <span style="font-size:10px;color:#0f172a;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">${escapeHtml(clinicianLabel)}</span>
              ${
                resolvedClinicianName && clinicianLabel === 'Clinician Signature'
                  ? `<span style="font-size:10px;color:#475569;font-weight:600;margin-top:2px;">${escapeHtml(resolvedClinicianName)}</span>`
                  : ''
              }
            </div>
          </div>
        </footer>`
    : '';

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 12mm 14mm; }
          body {
            font-family: Georgia, Cambria, "Times New Roman", Times, "Noto Sans Devanagari", serif;
            color: #0f172a;
            background: #ffffff;
            font-size: 12px;
            line-height: 1.4;
            margin: 0;
          }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid; break-inside: avoid; }
        </style>
      </head>
      <body>
        <div style="padding-bottom:12px;margin-bottom:16px;">
          ${buildOrgBannerHtml(organization, '#007b8e', {
            logoWidth: 150,
            logoMaxHeight: 115,
            titleSize: 30,
            bannerPadding: '16px 20px',
          })}
          <div style="background:#f1f5f9;padding:12px 16px;border-radius:6px;margin-bottom:16px;">
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1.5fr;gap:16px;">
              <div>
                <div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;margin-bottom:2px;">Name</div>
                <div style="font-size:15px;color:#0f172a;font-weight:700;">${escapeHtml(patient?.name || 'N/A')}</div>
              </div>
              <div>
                <div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;margin-bottom:2px;">UHID</div>
                <div style="font-size:15px;color:#0f172a;font-weight:500;">${escapeHtml(patient?.UHID || patient?.uhid || 'N/A')}</div>
              </div>
              <div>
                <div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;margin-bottom:2px;">Age / Gender</div>
                <div style="font-size:15px;color:#0f172a;font-weight:500;">${patient?.age ? `${escapeHtml(patient.age)} Y` : 'N/A'} / ${escapeHtml(patient?.gender || 'N/A')}</div>
              </div>
              <div>
                <div style="font-size:10px;color:#64748b;text-transform:uppercase;font-weight:700;margin-bottom:2px;">Guardian Contact(s)</div>
                <div style="font-size:13px;color:#0f172a;font-weight:500;line-height:1.4;">${buildGuardianContactsHtml(patient)}</div>
              </div>
            </div>
          </div>
          ${
            headerBottomHtml ||
            '<div style="border-bottom:2px solid #0f172a;padding-bottom:10px;"></div>'
          }
        </div>

        ${sectionTitle ? buildSectionBannerHtml(sectionTitle) : ''}

        ${contentHtml}
        ${footerHtml}
      </body>
    </html>
  `;
}

function renderSessionsSectionsHtml(sessions: any[]): string {
  const list: any[] = Array.isArray(sessions) ? sessions : [];
  const grouped = list.reduce((acc: Record<string, any[]>, s: any) => {
    const rawType = s?.type || s?.therepy_type || 'Other';
    const key = rawType.charAt(0).toUpperCase() + rawType.slice(1);
    if (!acc[key]) acc[key] = [];
    acc[key].push(s);
    return acc;
  }, {});

  const preferredOrder = ['Individual', 'Group', 'Family'];
  const sortedTypes = Object.keys(grouped).sort((a, b) => {
    const idxA = preferredOrder.indexOf(a);
    const idxB = preferredOrder.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });

  if (sortedTypes.length === 0) {
    return `<p style="font-style:italic;font-size:13px;color:#64748b;margin:16px 0;">No sessions recorded for this patient.</p>`;
  }

  return sortedTypes
    .map(type => {
      const groupList = grouped[type] || [];
      const counselor =
        groupList.find((item: any) => item?.doctor_name)?.doctor_name || '';
      const rows = groupList
        .map(
          (s: any, idx: number) => `
          <tr>
            <td style="border-bottom:1px solid #cbd5e1;padding:9px 8px;vertical-align:top;color:#0f172a;">${idx + 1}</td>
            <td style="border-bottom:1px solid #cbd5e1;padding:9px 8px;vertical-align:top;white-space:nowrap;color:#0f172a;">
              <div>${formatDateLong(s.date || s.therepy_date)}</div>
              ${s.start_time ? `<div style="font-size:9.5px;color:#64748b;margin-top:2px;">${escapeHtml(s.start_time)}</div>` : ''}
            </td>
            <td style="border-bottom:1px solid #cbd5e1;padding:9px 8px;vertical-align:top;color:#0f172a;white-space:pre-wrap;">${escapeHtml(s.issue_dealt_with || '—')}</td>
            <td style="border-bottom:1px solid #cbd5e1;padding:9px 8px;vertical-align:top;color:#0f172a;white-space:pre-wrap;">${escapeHtml(s.counselor_impression || '—')}</td>
          </tr>`,
        )
        .join('');

      return `
        <div style="margin-bottom:32px;page-break-inside:avoid;">
          <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #cbd5e1;padding-bottom:4px;margin-bottom:12px;page-break-after:avoid;">
            <h3 style="margin:0;font-size:14px;color:#007b8e;font-weight:700;">${escapeHtml(type)} Sessions</h3>
            ${
              counselor
                ? `<span style="font-size:11px;color:#64748b;font-weight:600;">Counsellor. <span style="color:#0f172a;">${escapeHtml(counselor)}</span></span>`
                : ''
            }
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
            <thead>
              <tr style="color:#64748b;text-transform:uppercase;font-size:10px;text-align:left;font-weight:700;">
                <th style="border-bottom:2px solid #cbd5e1;padding:8px;width:7%;">No.</th>
                <th style="border-bottom:2px solid #cbd5e1;padding:8px;width:21%;">Date</th>
                <th style="border-bottom:2px solid #cbd5e1;padding:8px;width:36%;">Issue Dealt With</th>
                <th style="border-bottom:2px solid #cbd5e1;padding:8px;width:36%;">Impression</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    })
    .join('');
}

function buildAllSessionsHtml(data: any, clinicianName?: string): string {
  const {patient, organization, sessions = [], user} = data || {};
  return buildClinicalPageShell({
    organization,
    patient,
    sectionTitle: 'Counsellor Sessions',
    contentHtml: renderSessionsSectionsHtml(sessions),
    user,
    clinicianName,
  });
}

function buildAftercareReportHtml(
  data: any,
  patientDetails: {
    name: string;
    UHID?: string;
    age?: string | number;
    gender?: string;
    phone?: string;
  },
): string {
  const sessions: any[] = Array.isArray(data?.sessions) ? data.sessions : [];
  const phoneCalls = sessions
    .filter(s => (s.meet_type || s.Typeofmeet) === 'Phone Call')
    .map(s => ({
      date: s.date || s.therepy_date,
      response: s.issue_dealt_with || s.response,
      recovery_status: s.counselor_impression || s.session_impression,
    }));
  const homeVisits = sessions
    .filter(s => (s.meet_type || s.Typeofmeet) === 'Home Visit')
    .map(s => ({
      date_time: s.start_time
        ? `${formatDateLong(s.date || s.therepy_date)} ${s.start_time}`
        : formatDateLong(s.date || s.therepy_date),
      contact_person: s.doctor_name,
      issue_discussed: s.issue_dealt_with,
      conclusion: s.counselor_impression || s.session_impression,
    }));

  const patientName = data?.patient_details?.patient_name || patientDetails.name;
  const organization = {
    name: data?.organization?.name || 'Clinical Organization',
    logo: data?.organization?.logo,
  };

  const phoneRows =
    phoneCalls.length === 0
      ? `<tr><td colspan="3" style="text-align:center;color:#64748b;font-style:italic;padding:14px;">No phone call follow-ups recorded.</td></tr>`
      : phoneCalls
          .map(
            (r, idx) => `
            <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
              <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:center;">${formatDateLong(r.date)}</td>
              <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(r.response || '—')}</td>
              <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(r.recovery_status || '—')}</td>
            </tr>`,
          )
          .join('');

  const homeRows =
    homeVisits.length === 0
      ? `<tr><td colspan="4" style="text-align:center;color:#64748b;font-style:italic;padding:14px;">No home visit follow-ups recorded.</td></tr>`
      : homeVisits
          .map(
            (r, idx) => `
            <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
              <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(r.date_time || '—')}</td>
              <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;text-align:center;">${escapeHtml(r.contact_person || '—')}</td>
              <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(r.issue_discussed || '—')}</td>
              <td style="padding:9px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(r.conclusion || '—')}</td>
            </tr>`,
          )
          .join('');

  return `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="font-family:Helvetica,Arial,sans-serif;color:#1e293b;background:#fff;font-size:12.5px;line-height:1.5;margin:18px;">
        ${buildOrgBannerHtml(organization, '#007b8e')}
        <div style="text-align:center;border-bottom:2px solid #007b8e;padding-bottom:8px;margin-bottom:18px;font-size:16px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;">
          Aftercare Follow-Up &amp; Recovery Report
        </div>
        <div style="background:#f8fafc;border-radius:8px;padding:12px 16px;margin-bottom:20px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div><div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;">Patient Name</div><div style="font-size:14px;font-weight:700;">${escapeHtml(patientName || 'N/A')}</div></div>
          <div><div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;">UHID</div><div>${escapeHtml(patientDetails.UHID || 'N/A')}</div></div>
          <div><div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;">Age / Gender</div><div>${patientDetails.age ? `${escapeHtml(patientDetails.age)} Y` : 'N/A'} / ${escapeHtml(patientDetails.gender || 'N/A')}</div></div>
          <div><div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;">Contact</div><div>${escapeHtml(patientDetails.phone || 'N/A')}</div></div>
        </div>
        <h3 style="border-left:4px solid #007b8e;padding-left:8px;text-transform:uppercase;font-size:13px;margin:0 0 8px;">Phone Call Follow-Up</h3>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:22px;">
          <thead>
            <tr>
              <th style="border-bottom:2px solid #007b8e;padding:8px;color:#007b8e;text-transform:uppercase;font-size:10.5px;">Date</th>
              <th style="border-bottom:2px solid #007b8e;padding:8px;color:#007b8e;text-transform:uppercase;font-size:10.5px;">Follow-Up</th>
              <th style="border-bottom:2px solid #007b8e;padding:8px;color:#007b8e;text-transform:uppercase;font-size:10.5px;text-align:left;">Recovery Status</th>
            </tr>
          </thead>
          <tbody>${phoneRows}</tbody>
        </table>
        <h3 style="border-left:4px solid #007b8e;padding-left:8px;text-transform:uppercase;font-size:13px;margin:0 0 8px;">Home Visit Follow-Up</h3>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:22px;">
          <thead>
            <tr>
              <th style="border-bottom:2px solid #007b8e;padding:8px;color:#007b8e;text-transform:uppercase;font-size:10.5px;">Date &amp; Time</th>
              <th style="border-bottom:2px solid #007b8e;padding:8px;color:#007b8e;text-transform:uppercase;font-size:10.5px;">Contact Person</th>
              <th style="border-bottom:2px solid #007b8e;padding:8px;color:#007b8e;text-transform:uppercase;font-size:10.5px;text-align:left;">Issue Discussed</th>
              <th style="border-bottom:2px solid #007b8e;padding:8px;color:#007b8e;text-transform:uppercase;font-size:10.5px;text-align:left;">Conclusion</th>
            </tr>
          </thead>
          <tbody>${homeRows}</tbody>
        </table>
        <div style="margin-top:26px;padding-top:10px;border-top:1px solid #e2e8f0;font-size:10px;color:#64748b;text-align:center;">
          This is a system-generated aftercare follow-up report from ${escapeHtml(organization.name)}.
        </div>
      </body>
    </html>
  `;
}

/**
 * Fetches `/print/patient/:patientId?lang=en|mr` and generates the "Print All Sessions" PDF.
 */
export async function printAllSessionsPdf(
  patientId: string,
  lang: PrintLang = 'en',
  clinicianName?: string,
): Promise<void> {
  const data = await getPatientPrintData(patientId, lang);
  const html = buildAllSessionsHtml(data, clinicianName);
  await generateAndSharePdf(
    html,
    `Therapy_Sessions_${patientId}_${lang}`,
    'All Sessions PDF',
  );
}

/**
 * Fetches `/session/report/:patientId` and opens the Aftercare Follow-Up & Recovery Report PDF.
 */
export async function printAftercareReportPdf(
  patientId: string,
  patientDetails: {
    name: string;
    UHID?: string;
    age?: string | number;
    gender?: string;
    phone?: string;
  },
): Promise<void> {
  const data = await getAftercareReportData(patientId);
  const html = buildAftercareReportHtml(data, patientDetails);
  const safeName = (patientDetails.name || 'Patient').replace(/\s+/g, '_');
  await generateAndSharePdf(
    html,
    `Aftercare_Report_${safeName}`,
    'Aftercare Follow-Up Report PDF',
  );
}

function formatConsentDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

function buildConsentFormHtml(rawData: any): string {
  const actualData = rawData?.data ? rawData.data : rawData || {};
  const {patient, organization, consent} = actualData;

  const orgName = organization?.name || 'The Institute';
  const regNo: string = consent?.reg_no || '';
  const slashIdx = regNo.indexOf('/');
  const uhidStr = slashIdx === -1 ? regNo : regNo.slice(0, slashIdx).trim();
  const ipdStr = slashIdx === -1 ? '' : regNo.slice(slashIdx + 1).trim();

  const apStr =
    patient?.address_breakdown?.ap ||
    patient?.address_breakdown?.address ||
    patient?.address_full ||
    patient?.address ||
    '';
  const tqStr = patient?.address_breakdown?.tq || '';
  const distStr = patient?.address_breakdown?.dist || '';

  const formattedDate = formatConsentDate(consent?.date);
  const displayDate = formattedDate || '____ / ____ / 20____';

  const witnessPhotoHtml = consent?.photos?.witness_photo
    ? `<img src="${escapeHtml(consent.photos.witness_photo)}" style="width:100%;height:100%;object-fit:cover;" />`
    : '<span style="font-size:11px;color:#333;">Photo</span>';

  const patientPhotoHtml = consent?.photos?.patient_photo
    ? `<img src="${escapeHtml(consent.photos.patient_photo)}" style="width:100%;height:100%;object-fit:cover;" />`
    : '<span style="font-size:11px;color:#333;">Photo</span>';

  const moNameText = organization?.head?.name
    ? `<u>${escapeHtml(organization.head.name)}${
        organization.head.degree ? `, ${escapeHtml(organization.head.degree)}` : ''
      }</u>`
    : '_______________________';

  const moRegText = organization?.head?.reg_no
    ? `<u>${escapeHtml(organization.head.reg_no)}</u>`
    : '_______________________';

  const bilingualBlocks: Array<{mr: string; en: string}> = [
    {
      mr: 'मी, खाली सही करणारा/करणारी, माझ्या स्वेच्छेने खालील बाबींना संमती देत आहे.',
      en: 'I, the undersigned, voluntarily give my consent to the following:',
    },
    {
      mr: 'मला माझ्या व्यसनासंबंधी आजाराची, उपचाराची आवश्यकता, उपचारपद्धती, संभाव्य लाभ, जोखीम व उपचाराचा कालावधी याबाबत समजेल अशा भाषेत माहिती देण्यात आली आहे.',
      en: 'I have been informed, in a language I understand, about my substance use disorder, the need for treatment, the proposed treatment plan, expected benefits, possible risks, and the expected duration of treatment.',
    },
    {
      mr: 'मी आयुष व्यसनमुक्ती उपचार व संशोधन केंद्रात स्वेच्छेने दाखल होत असून माझ्यावर आवश्यकतेनुसार आयुर्वेद, योग, समुपदेशन, मानसोपचार, औषधोपचार तसेच इतर आवश्यक उपचार करण्यास माझी संमती आहे.',
      en: 'I am voluntarily seeking admission to Ayush De-Addiction Treatment & Research Centre and consent to receive Ayurveda, Yoga, counselling, psychotherapy, medications, and any other treatment considered necessary for my care.',
    },
    {
      mr: 'उपचारादरम्यान केंद्राचे नियम, शिस्त, सुरक्षा व उपचाराशी संबंधित सूचना पाळण्याची मी जबाबदारी स्वीकारतो/स्वीकारते.',
      en: 'I agree to follow the rules, discipline, safety measures, and treatment-related instructions of the Centre during my stay.',
    },
    {
      mr: 'माझी वैद्यकीय माहिती गोपनीय ठेवली जाईल. कायद्याने आवश्यक असल्यास किंवा माझ्या उपचाराच्या हितासाठी अधिकृत व्यक्तींनाच ती उपलब्ध करून दिली जाईल.',
      en: 'My medical information will remain confidential and will only be disclosed to authorized persons when required by law or for my treatment.',
    },
    {
      mr: 'मला उपचाराबाबत प्रश्न विचारण्याची संधी देण्यात आली असून माझ्या सर्व शंकांचे समाधानकारक निरसन करण्यात आले आहे.',
      en: 'I have been given the opportunity to ask questions regarding my treatment, and all my queries have been answered satisfactorily.',
    },
    {
      mr: 'मी कोणत्याही दबाव, धमकी किंवा फसवणुकीशिवाय ही संमती स्वेच्छेने देत आहे.',
      en: 'I am giving this consent voluntarily without any force, coercion, threat, or misrepresentation.',
    },
    {
      mr: 'Mental Healthcare Act, 2017 अंतर्गत माझ्या हक्कांविषयी मला माहिती देण्यात आली आहे.',
      en: 'I have been informed about my rights under the Mental Healthcare Act, 2017.',
    },
  ];

  const blocksHtml = bilingualBlocks
    .map(
      (b, idx) => `
      <div style="margin-bottom:${idx === bilingualBlocks.length - 1 ? 0 : 4}px;">
        <div class="mr">${escapeHtml(b.mr)}</div>
        <div class="en">${escapeHtml(b.en)}</div>
      </div>`,
    )
    .join('');

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { size: A4 portrait; margin: 10mm 12mm; }
          * { box-sizing: border-box; }
          body {
            font-family: Georgia, Cambria, "Times New Roman", "Noto Sans Devanagari", serif;
            color: #000000;
            background: #ffffff;
            font-size: 13px;
            line-height: 1.4;
            margin: 0;
          }
          .consent-table {
            border-collapse: collapse;
            width: 100%;
            table-layout: fixed;
          }
          .consent-table td {
            border: 1px solid #000000;
            padding: 6px 9px;
            font-size: 11.5px;
            line-height: 1.3;
            vertical-align: middle;
            white-space: normal;
            word-break: break-word;
          }
          .mr {
            font-family: "Noto Sans Devanagari", "Kohinoor Devanagari", Georgia, serif;
            font-size: 12px;
            font-weight: 700;
            line-height: 1.25;
            margin-bottom: 1px;
          }
          .en {
            font-size: 11px;
            font-style: italic;
            color: #333333;
            line-height: 1.18;
          }
          .page-break {
            page-break-before: always;
            break-before: page;
          }
        </style>
      </head>
      <body>
        <!-- PAGE 1 -->
        <div>
          ${buildOrgBannerHtml(organization, '#007b8e', {
            logoWidth: 150,
            logoMaxHeight: 115,
            titleSize: 30,
            bannerPadding: '16px 20px',
          })}

          <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #000000;padding-bottom:7px;margin-bottom:14px;">
            <div style="font-size:12px;">
              <strong>UHID:</strong> ${escapeHtml(uhidStr || '—')} &nbsp;|&nbsp; <strong>IPD:</strong> ${escapeHtml(ipdStr || '—')}
            </div>
            <div style="font-size:17px;font-weight:800;text-transform:uppercase;letter-spacing:0.8px;text-align:center;">
              Consent / <span style="text-transform:none;">संमतीपत्र</span>
            </div>
            <div style="font-size:12px;text-align:right;">
              <strong>Date:</strong> ${escapeHtml(formattedDate || '—')}
            </div>
          </div>

          <div style="margin-bottom:14px;">
            <div style="font-size:13px;line-height:1.45;text-align:justify;margin-bottom:10px;">
              I/We have been informed by the authorities that the undersigned person in a photograph who is under treatment at
              <strong>${escapeHtml(orgName)}</strong> is a high-risk patient. This could result in a serious casualty or even a sudden death. We have also been made aware that
              <strong>${escapeHtml(orgName)}</strong> does not have any emergency medical facilities to cater to these kinds of incidents. We hereby agree in the event of any such untoward incident including death, we would not hold
              <strong>${escapeHtml(orgName)}</strong> or any of its staff responsible for the same.
            </div>
            <div style="font-family:'Noto Sans Devanagari','Kohinoor Devanagari',Georgia,serif;font-size:13px;line-height:1.55;text-align:justify;font-weight:700;">
              आयुष व्यसनमुक्ती उपचार व संशोधन केंद्र के अधिकारीओ / कर्मचारीयो ने हमे, हमारा मरीज, जिसने नीचे दस्तखत किया है, और जो केंद्र से उपचार लेने वाला है, उसके चिंताजनक प्रकृती के बारे मे जानकारी दी है। मरीज कि यह स्थिती मरीज को गंभीर पहुंचा सकती है या इस मे उसकी जान जा सकती है। इस परिस्थिती को निपटने के लिये आयुष व्यसनमुक्ती उपचार व संशोधन केंद्र के पास कोई आपत्कालीन सुविधा नही है। इस बारे मे हमे बताया गया है। इस तरह की कोई अघटीत घटना घट जाती है, जिस मे मरीज की मौत भी शामील होगी तो यह हमे मंजूर होगी। इस के लिये हम आयुष व्यसनमुक्ती उपचार व संशोधन केंद्र, या उसके कर्मचारी या उसका व्यवस्थापन को जिम्मेदार नही ठहराएंगे।
            </div>
          </div>

          <div style="display:flex;justify-content:space-around;gap:20px;margin-bottom:16px;">
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:8px;">
              <div style="width:102px;height:116px;border:1px solid #000000;display:flex;align-items:center;justify-content:center;overflow:hidden;">
                ${witnessPhotoHtml}
              </div>
              <div style="width:190px;text-align:center;">
                <div style="height:26px;"></div>
                <div style="border-top:1px solid #000000;padding-top:4px;font-size:11.5px;font-weight:600;">
                  ${escapeHtml(consent?.witness_name || 'Witness Signature')}
                </div>
                <div style="font-size:11px;color:#333333;">
                  Relation: ${escapeHtml(consent?.witness_relationship || '—')}
                </div>
              </div>
            </div>

            <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:8px;">
              <div style="width:102px;height:116px;border:1px solid #000000;display:flex;align-items:center;justify-content:center;overflow:hidden;">
                ${patientPhotoHtml}
              </div>
              <div style="width:190px;text-align:center;">
                <div style="height:26px;"></div>
                <div style="border-top:1px solid #000000;padding-top:4px;font-size:11.5px;font-weight:600;">
                  ${escapeHtml(patient?.name || 'Patient Signature')}
                </div>
                <div style="font-size:12px;color:#333333;font-weight:700;">
                  मरीज कि स्वाक्षरी
                </div>
              </div>
            </div>
          </div>

          <div style="font-weight:800;margin-bottom:5px;text-transform:uppercase;font-size:12px;">
            TREATMENT DAYS: ${escapeHtml(patient?.treatment_days || '—')}
          </div>

          <table class="consent-table">
            <tbody>
              <tr>
                <td colspan="2"><strong>Full Name:</strong> ${escapeHtml(patient?.name || '—')}</td>
                <td><strong>Age/Sex:</strong> ${patient?.age ? `${escapeHtml(patient.age)} Yrs` : '—'} / ${escapeHtml(patient?.gender ? String(patient.gender).toUpperCase() : '—')}</td>
                <td><strong>DOB:</strong> ${escapeHtml(formatConsentDate(patient?.dob) || '—')}</td>
              </tr>
              <tr>
                <td colspan="2"><strong>Address (A/P):</strong> ${escapeHtml(apStr || '—')}</td>
                <td><strong>City:</strong> ${escapeHtml(tqStr || '—')}</td>
                <td><strong>State:</strong> ${escapeHtml(distStr || '—')}</td>
              </tr>
              <tr>
                <td colspan="2"><strong>Education:</strong> ${escapeHtml(patient?.education || '—')}</td>
                <td><strong>Occupation:</strong> ${escapeHtml(patient?.occupation || '—')}</td>
                <td><strong>Marital Status:</strong> ${escapeHtml(patient?.marital_status || '—')}</td>
              </tr>
              <tr>
                <td><strong>Caste:</strong> ${escapeHtml(patient?.caste || '—')}</td>
                <td style="white-space:nowrap;"><strong>Mobile No:</strong> ${escapeHtml(patient?.mobile || '—')}</td>
                <td colspan="2"><strong>I-Card (${escapeHtml(patient?.identity_card?.type || 'AADHAR')}):</strong> ${escapeHtml(patient?.identity_card?.number || '—')}</td>
              </tr>
              <tr>
                <td colspan="2" style="white-space:nowrap;"><strong>${escapeHtml(patient?.guardian_relation ? `${patient.guardian_relation}'s No:` : 'Guardian Ph 1:')}</strong> ${escapeHtml(patient?.guardian_phone || '—')}</td>
                <td colspan="2" style="white-space:nowrap;"><strong>${escapeHtml(patient?.guardian_relation_2 ? `${patient.guardian_relation_2}'s No:` : 'Guardian Ph 2:')}</strong> ${escapeHtml(patient?.guardian_phone_2 || '—')}</td>
              </tr>
              <tr>
                <td colspan="2"><strong>Annual Income:</strong> ${escapeHtml(patient?.annual_income || '—')}</td>
                <td colspan="2"><strong>E-Mail:</strong> ${escapeHtml(patient?.email || '—')}</td>
              </tr>
              <tr>
                <td colspan="2"><strong>Prior Treatment:</strong> ${escapeHtml(patient?.prior_treatment || '—')}</td>
                <td colspan="2"><strong>Referred By:</strong> ${escapeHtml(patient?.referred_by || '—')}</td>
              </tr>
            </tbody>
          </table>

          <div style="text-align:center;font-size:10px;color:#333333;border-top:1px solid #000000;padding-top:7px;margin-top:14px;font-style:italic;">
            Confidential — For Ayush Institute's Use Only
          </div>
        </div>

        <!-- PAGE 2 -->
        <div class="page-break">
          <div style="text-align:center;border-bottom:2px solid #000000;padding-bottom:4px;margin-bottom:8px;">
            <div class="mr" style="font-size:14.5px;">माहितीपूर्वक संमतीपत्र</div>
            <div style="font-size:12.5px;font-weight:700;margin-top:2px;">Informed Consent for Admission &amp; Treatment</div>
          </div>

          <div style="margin-bottom:8px;">
            <h4 style="margin:0 0 4px 0;text-decoration:underline;font-size:13px;">
              माहितीपूर्वक संमती / Informed Consent
            </h4>
            ${blocksHtml}
          </div>

          <div style="border:1px solid #000000;padding:6px 8px;margin-bottom:6px;page-break-inside:avoid;">
            <h4 style="margin:0 0 2px 0;font-size:12px;">घोषणा / Declaration</h4>
            <div class="mr">मी वरील सर्व माहिती वाचली आहे किंवा मला वाचून दाखविण्यात आली आहे. ती मला समजली असून मी स्वेच्छेने उपचारासाठी संमती देत आहे.</div>
            <div class="en">I have read the above information or it has been read out to me in a language I understand. I have understood it and voluntarily consent to receive treatment.</div>
            <div style="display:flex;justify-content:space-between;margin-top:26px;font-weight:700;font-size:11.5px;">
              <div>रुग्णाची स्वाक्षरी/अंगठा / Patient's Signature/Thumb Impression: _____________________</div>
              <div>दिनांक / Date: ${escapeHtml(displayDate)}</div>
            </div>
          </div>

          <div style="border:1px solid #000000;padding:6px 8px;margin-bottom:6px;page-break-inside:avoid;">
            <h4 style="margin:0 0 2px 0;font-size:12px;">नामनिर्देशित प्रतिनिधीची संमती (लागू असल्यास) / Consent of Nominated Representative (If Applicable)</h4>
            <div class="mr">मी रुग्णाचा नामनिर्देशित प्रतिनिधी/जवळचा नातेवाईक असून वरील माहिती समजून घेतली आहे व उपचारास माझी संमती आहे.</div>
            <div class="en">I am the patient's Nominated Representative/nearest relative. I have understood the above information and hereby provide my consent for the patient's treatment.</div>
            <div style="margin-top:8px;font-weight:700;font-size:11.5px;">
              <div style="display:flex;justify-content:space-between;margin-bottom:24px;">
                <div style="flex:1;">नाव / Name: ${consent?.witness_name ? `<u>${escapeHtml(consent.witness_name)}</u>` : '_______________________'}</div>
                <div style="flex:1;">नाते / Relationship: ${consent?.witness_relationship ? `<u>${escapeHtml(consent.witness_relationship)}</u>` : '___________________'}</div>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <div style="flex:1;">स्वाक्षरी / Signature: ____________________</div>
                <div style="flex:1;">दिनांक / Date: ${escapeHtml(displayDate)}</div>
              </div>
            </div>
          </div>

          <div style="border:1px solid #000000;padding:6px 8px;page-break-inside:avoid;">
            <h4 style="margin:0 0 2px 0;font-size:12px;">वैद्यकीय अधिकाऱ्याचे प्रमाणपत्र / Medical Officer's Certificate</h4>
            <div class="mr">मी रुग्ण/नामनिर्देशित प्रतिनिधी यांना उपचार, संभाव्य लाभ, जोखीम, पर्यायी उपचार व रुग्णांचे अधिकार समजेल अशा भाषेत समजावून सांगितले आहेत. त्यांनी ती माहिती समजून स्वेच्छेने संमती दिली आहे.</div>
            <div class="en">I certify that I have explained the nature of the illness, proposed treatment, expected benefits, possible risks, alternative treatment options, and the patient's rights in a language understood by the patient/Nominated Representative. They have voluntarily provided informed consent.</div>
            <div style="margin-top:8px;font-weight:700;font-size:11.5px;">
              <div style="margin-bottom:10px;">
                वैद्यकीय अधिकाऱ्याचे नाव / Name of Medical Officer: ${moNameText}
              </div>
              <div style="display:flex;justify-content:space-between;align-items:flex-end;">
                <div>
                  <div>नोंदणी क्रमांक / Registration No.: ${moRegText}</div>
                  <div style="margin-top:40px;">दिनांक / Date: ${escapeHtml(displayDate)}</div>
                </div>
                <div style="width:45%;text-align:center;">
                  <div style="border-bottom:1px solid #000000;margin-bottom:4px;height:40px;"></div>
                  <div>स्वाक्षरी व शिक्का / Signature &amp; Seal</div>
                </div>
              </div>
            </div>
          </div>

          <div style="text-align:center;font-size:10px;color:#333333;border-top:1px solid #000000;padding-top:6px;margin-top:10px;font-style:italic;">
            Confidential — For Ayush Institute's Use Only
          </div>
        </div>
      </body>
    </html>
  `;
}

/**
 * Fetches `/followup/prescription/:sessionId` and opens the Follow-up Summary PDF.
 */
export async function printFollowupSummaryPdf(sessionId: string): Promise<void> {
  const data = await getFollowupPrintData(sessionId);
  const html = buildPlanSummaryHtml(data);
  await generateAndSharePdf(
    html,
    `Followup_Summary_${sessionId}`,
    'Follow-up Summary PDF',
  );
}

/**
 * Fetches `/print/consent/:patientId` and opens the bilingual High-Risk & Informed Consent Form PDF.
 */
export async function printConsentFormPdf(patientId: string): Promise<void> {
  const data = await getConsentPrintData(patientId);
  const html = buildConsentFormHtml(data);
  await generateAndSharePdf(
    html,
    `Consent_Form_${patientId}`,
    'Consent Form PDF',
  );
}

// ─── Assessments & Index Page Clinical PDF Builders (Web AssessmentPrintTemplate parity) ───

function renderCheckboxSvg(checked: boolean): string {
  if (checked) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="#007b8e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;vertical-align:middle;"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
  }
  return `<svg viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:12px;height:12px;vertical-align:middle;"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
}

function renderAssessmentTableHtml(res: any, isInline: boolean): string {
  const {answer, answer_raw, columns, has_row_labels, show_total_score} = res;
  const tableHasRowLabels =
    res.hasRowLabels !== false && has_row_labels !== false;
  const hideEmptyDashes = Boolean(
    res.hide_empty_dashes ?? res.hideEmptyDashes,
  );
  const isLargePrint = Boolean(res.large_table_print ?? res.largeTablePrint);
  const emptyPlaceholder = hideEmptyDashes ? '' : '—';

  const tableFontSize = isLargePrint ? '13.5px' : '11.5px';
  const tableHeaderFontSize = isLargePrint ? '11px' : '9.5px';
  const tablePadding = isLargePrint ? '8px 10px' : '6px 8px';
  const tableLineHeight = isLargePrint ? '1.45' : '1.35';
  const totalLabelFontSize = isLargePrint ? '11px' : '10px';
  const totalValueFontSize = isLargePrint ? '15px' : '13px';
  const totalPadding = isLargePrint ? '10px' : '8px';

  // Format A: Array of resolved row objects (from GET /print/assessment/:id & /print/patient/:id)
  if (Array.isArray(answer)) {
    let tableColumns: any[] = columns || [];
    if (tableColumns.length === 0 && answer.length > 0 && Array.isArray(answer[0]?.cells)) {
      tableColumns = answer[0].cells.map((c: any) => ({
        id: c.col_id,
        label: c.col_label || c.col_id,
        col_type: c.col_type,
      }));
    }

    const dataColumns =
      tableHasRowLabels && tableColumns.length > 0
        ? tableColumns.slice(1)
        : tableColumns;
    const rowHeaderLabel =
      tableHasRowLabels && tableColumns.length > 0
        ? tableColumns[0]?.label || tableColumns[0]?.value || 'Item'
        : 'Item';

    // Identify answered rows, preserving parent section rows when any child sub-row has data
    const mappedRows = answer.map((row: any) => {
      const cells: any[] = Array.isArray(row?.cells) ? row.cells : [];
      const hasVal = dataColumns.some((col: any, colIdx: number) => {
        let cell = cells.find((c: any) => c.col_id === col.id);
        if (!cell) {
          const targetIdx =
            tableHasRowLabels && cells.length === tableColumns.length
              ? colIdx + 1
              : colIdx;
          cell = cells[targetIdx];
        }
        if (!cell) return false;
        const val = cell.value;
        const isCheckbox =
          cell.col_type === 'checkbox' || row.cell_type === 'checkbox';
        if (isCheckbox) return val !== undefined;
        return val !== undefined && val !== null && val !== '';
      });
      return {...row, _hasVal: hasVal};
    });

    const answeredRows: any[] = [];
    for (let i = 0; i < mappedRows.length; i++) {
      const row = mappedRows[i];
      if (row._hasVal) {
        answeredRows.push(row);
      } else if (!row.is_sub_row && !row.isSubRow) {
        let hasChildWithValue = false;
        for (let j = i + 1; j < mappedRows.length; j++) {
          if (!mappedRows[j].is_sub_row && !mappedRows[j].isSubRow) break;
          if (mappedRows[j]._hasVal) {
            hasChildWithValue = true;
            break;
          }
        }
        if (hasChildWithValue) {
          answeredRows.push(row);
        }
      }
    }

    if (answeredRows.length === 0) {
      return `<span style="font-style:italic;color:#64748b;font-size:12px;">No data recorded</span>`;
    }

    const shouldShowRowLabels =
      tableHasRowLabels &&
      answeredRows.some((row: any) =>
        [
          row.__rowLabel,
          row.row_label,
          row.label,
          row.sr_no,
          row.srNo,
        ].some(v => v !== undefined && v !== null && String(v).trim() !== ''),
      );

    const hasTotalScore =
      Boolean(show_total_score) && answer_raw?.savedTotalScore !== undefined;

    const headerCells = `
      ${
        shouldShowRowLabels
          ? `<th style="border-bottom:1.5px solid #0f172a;border-right:1px solid #cbd5e1;color:#64748b;padding:${tablePadding};text-align:left;font-weight:700;text-transform:uppercase;font-size:${tableHeaderFontSize};letter-spacing:0.5px;">${escapeHtml(rowHeaderLabel)}</th>`
          : ''
      }
      ${dataColumns
        .map(
          (col: any, idx: number, arr: any[]) =>
            `<th style="border-bottom:1.5px solid #0f172a;border-right:${idx === arr.length - 1 ? 'none' : '1px solid #cbd5e1'};color:#64748b;padding:${tablePadding};text-align:left;font-weight:700;text-transform:uppercase;font-size:${tableHeaderFontSize};letter-spacing:0.5px;">${escapeHtml(col.label || col.value || 'Value')}</th>`,
        )
        .join('')}`;

    const bodyRows = answeredRows
      .map((row: any, rowIdx: number, arr: any[]) => {
        const isLastRow = rowIdx === arr.length - 1 && !hasTotalScore;
        const isSub = Boolean(row.is_sub_row || row.isSubRow);
        const srNo = row.sr_no || row.srNo;
        const displayRowLabel =
          row.__rowLabel ?? row.row_label ?? row.label ?? row.row_id;
        const cells: any[] = Array.isArray(row.cells) ? row.cells : [];

        const dataCellsHtml = dataColumns
          .map((col: any, colIdx: number, colArr: any[]) => {
            let cell = cells.find((c: any) => c.col_id === col.id);
            if (!cell) {
              const targetIdx =
                tableHasRowLabels && cells.length === tableColumns.length
                  ? colIdx + 1
                  : colIdx;
              cell = cells[targetIdx] || {};
            }
            const hasReferenceValue =
              cell.reference_value !== undefined &&
              cell.reference_value !== null &&
              cell.reference_value !== '';
            const isRef =
              cell.col_type === 'reference_range' ||
              col.col_type === 'reference_range' ||
              col.colType === 'reference_range' ||
              hasReferenceValue;
            const val = cell.value;
            const isCheckbox =
              !isRef &&
              (row.cell_type === 'checkbox' ||
                cell.col_type === 'checkbox' ||
                col.col_type === 'checkbox' ||
                typeof val === 'boolean');
            const isLastCol = colIdx === colArr.length - 1;

            let contentHtml = '';
            if (isRef) {
              contentHtml = escapeHtml(cell.reference_value || emptyPlaceholder);
            } else if (isCheckbox) {
              contentHtml = `<span style="display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;">${renderCheckboxSvg(Boolean(val))}</span>`;
            } else if (val === undefined || val === null || val === '') {
              contentHtml = emptyPlaceholder;
            } else {
              const strVal = row.unit ? `${val} ${row.unit}` : String(val);
              contentHtml = escapeHtml(strVal);
            }

            return `<td style="padding:${tablePadding};text-align:left;color:#0f172a;border-bottom:${isLastRow ? 'none' : '1px solid #cbd5e1'};border-right:${isLastCol ? 'none' : '1px solid #cbd5e1'};">${contentHtml}</td>`;
          })
          .join('');

        return `
          <tr style="page-break-inside:avoid;">
            ${
              shouldShowRowLabels
                ? `<td style="padding:${tablePadding};padding-left:${isSub ? '20px' : isLargePrint ? '10px' : '8px'};font-weight:600;color:#0f172a;border-bottom:${isLastRow ? 'none' : '1px solid #cbd5e1'};border-right:1px solid #cbd5e1;background:${isSub ? '#ffffff' : '#fdfdfd'};">${srNo ? `<span style="color:#64748b;margin-right:4px;font-family:monospace;">${escapeHtml(srNo)}.</span>` : ''}${escapeHtml(displayRowLabel)}</td>`
                : ''
            }
            ${dataCellsHtml}
          </tr>`;
      })
      .join('');

    const totalRowHtml = hasTotalScore
      ? `<tr style="background:#fafafa;">
          <td colspan="${Math.max(1, dataColumns.length + (shouldShowRowLabels ? 0 : -1))}" style="padding:${totalPadding};text-align:right;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;font-size:${totalLabelFontSize};border-top:1px solid #cbd5e1;border-right:1px solid #cbd5e1;">Total Score</td>
          <td style="padding:${totalPadding};text-align:center;border-top:1px solid #cbd5e1;"><strong style="color:#007b8e;font-size:${totalValueFontSize};font-family:monospace;">${escapeHtml(answer_raw.savedTotalScore)}</strong></td>
        </tr>`
      : '';

    return `
      <div style="margin-top:${isInline ? '0px' : '8px'};margin-bottom:12px;">
        <table style="width:100%;border-collapse:collapse;font-size:${tableFontSize};line-height:${tableLineHeight};border:1px solid #cbd5e1;">
          <thead><tr style="background:#fafafa;">${headerCells}</tr></thead>
          <tbody>${bodyRows}${totalRowHtml}</tbody>
        </table>
      </div>`;
  }

  // Format B: Keyed object rows (backup advanced table format)
  if (answer && typeof answer === 'object') {
    let tableRows: any[] = res.rows || [];
    let tableColumns: any[] = res.columns || columns || [];

    if (tableRows.length === 0) {
      tableRows = Object.keys(answer)
        .filter(k => k !== 'savedTotalScore')
        .map(k => ({id: k, label: answer[k]?.__rowLabel || k}));
    }

    if (tableColumns.length === 0 && tableRows[0]?.id && answer[tableRows[0].id]) {
      const colKeys = Object.keys(answer[tableRows[0].id]).filter(
        k => k !== '__rowLabel',
      );
      tableColumns = tableHasRowLabels
        ? [{id: 'label_col', value: 'Item'}, ...colKeys.map(k => ({id: k, value: k}))]
        : colKeys.map(k => ({id: k, value: k}));
    }

    const dataColumns =
      tableHasRowLabels && tableColumns.length > 0
        ? tableColumns.slice(1)
        : tableColumns;
    const rowHeaderLabel =
      tableHasRowLabels && tableColumns.length > 0
        ? tableColumns[0]?.label || tableColumns[0]?.value || 'Item'
        : '';

    const answeredRows = tableRows.filter((row: any) => {
      const rowAns = answer[row.id];
      if (!rowAns) return false;
      return dataColumns.some((col: any) => {
        const val = rowAns[col.id];
        if (typeof val === 'boolean') return true;
        return val !== undefined && val !== null && val !== '';
      });
    });

    if (answeredRows.length === 0) {
      return `<span style="font-style:italic;color:#64748b;font-size:12px;">No data recorded</span>`;
    }

    const hasTotalScore =
      Boolean(show_total_score) && answer.savedTotalScore !== undefined;

    const headerCells = `
      ${
        tableHasRowLabels
          ? `<th style="border-bottom:1.5px solid #0f172a;border-right:1px solid #cbd5e1;color:#64748b;padding:${tablePadding};text-align:left;font-weight:700;text-transform:uppercase;font-size:${tableHeaderFontSize};letter-spacing:0.5px;">${escapeHtml(rowHeaderLabel)}</th>`
          : ''
      }
      ${dataColumns
        .map(
          (col: any, idx: number, arr: any[]) =>
            `<th style="border-bottom:1.5px solid #0f172a;border-right:${idx === arr.length - 1 ? 'none' : '1px solid #cbd5e1'};color:#64748b;padding:${tablePadding};text-align:left;font-weight:700;text-transform:uppercase;font-size:${tableHeaderFontSize};letter-spacing:0.5px;">${escapeHtml(col.label || col.value || `Column ${idx + 1}`)}</th>`,
        )
        .join('')}`;

    const bodyRows = answeredRows
      .map((row: any, rowIdx: number, arr: any[]) => {
        const rowAns = answer[row.id] || {};
        const isLastRow = rowIdx === arr.length - 1 && !hasTotalScore;
        const srNo = row.sr_no || row.srNo;
        const isSub = Boolean(row.isSubRow || row.is_sub_row);
        const rowLabel =
          rowAns.__rowLabel ??
          rowAns.row_label ??
          row.label ??
          row.row_label ??
          row.id;

        const dataCellsHtml = dataColumns
          .map((col: any, colIdx: number, colArr: any[]) => {
            const displayVal = rowAns[col.id];
            const referenceValue = row.referenceValues?.[col.id];
            const hasReferenceValue =
              referenceValue !== undefined &&
              referenceValue !== null &&
              referenceValue !== '';
            const isRef =
              col.colType === 'reference_range' ||
              col.col_type === 'reference_range' ||
              hasReferenceValue;
            const isCheckbox =
              !isRef &&
              ((row.cellType === 'per_column' && col.colType === 'checkbox') ||
                row.cellType === 'checkbox' ||
                col.colType === 'checkbox' ||
                typeof displayVal === 'boolean');
            const isLastCol = colIdx === colArr.length - 1;

            let contentHtml = '';
            if (isRef) {
              contentHtml = escapeHtml(referenceValue || emptyPlaceholder);
            } else if (isCheckbox) {
              contentHtml = `<span style="display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;">${renderCheckboxSvg(Boolean(displayVal))}</span>`;
            } else if (
              displayVal === undefined ||
              displayVal === null ||
              displayVal === ''
            ) {
              contentHtml = emptyPlaceholder;
            } else {
              contentHtml = escapeHtml(
                row.unit ? `${displayVal} ${row.unit}` : String(displayVal),
              );
            }

            return `<td style="padding:${tablePadding};text-align:left;color:#0f172a;border-bottom:${isLastRow ? 'none' : '1px solid #cbd5e1'};border-right:${isLastCol ? 'none' : '1px solid #cbd5e1'};">${contentHtml}</td>`;
          })
          .join('');

        return `
          <tr style="page-break-inside:avoid;">
            ${
              tableHasRowLabels
                ? `<td style="padding:${tablePadding};padding-left:${isSub ? '20px' : isLargePrint ? '10px' : '8px'};font-weight:600;color:#0f172a;border-bottom:${isLastRow ? 'none' : '1px solid #cbd5e1'};border-right:1px solid #cbd5e1;background:${isSub ? '#ffffff' : '#fdfdfd'};">${srNo ? `<span style="color:#64748b;margin-right:4px;font-family:monospace;">${escapeHtml(srNo)}.</span>` : ''}${escapeHtml(rowLabel)}</td>`
                : ''
            }
            ${dataCellsHtml}
          </tr>`;
      })
      .join('');

    const totalRowHtml = hasTotalScore
      ? `<tr style="background:#fafafa;">
          <td colspan="${Math.max(1, dataColumns.length + (tableHasRowLabels ? 0 : -1))}" style="padding:${totalPadding};text-align:right;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;font-size:${totalLabelFontSize};border-top:1px solid #cbd5e1;border-right:1px solid #cbd5e1;">Total Score</td>
          <td style="padding:${totalPadding};text-align:center;border-top:1px solid #cbd5e1;"><strong style="color:#007b8e;font-size:${totalValueFontSize};font-family:monospace;">${escapeHtml(answer.savedTotalScore)}</strong></td>
        </tr>`
      : '';

    return `
      <div style="margin-top:${isInline ? '0px' : '8px'};margin-bottom:12px;">
        <table style="width:100%;border-collapse:collapse;font-size:${tableFontSize};line-height:${tableLineHeight};border:1px solid #cbd5e1;">
          <thead><tr style="background:#fafafa;">${headerCells}</tr></thead>
          <tbody>${bodyRows}${totalRowHtml}</tbody>
        </table>
      </div>`;
  }

  return `<span style="color:#64748b;">—</span>`;
}

function renderAssessmentAnswerHtml(res: any, isInline: boolean): string {
  const {type, answer, answer_raw, blanks} = res || {};

  if (type === 'table') {
    return renderAssessmentTableHtml(res, isInline);
  }

  if (type === 'inline_blanks' && Array.isArray(blanks)) {
    if (blanks.length === 0) {
      return `<span style="font-style:italic;color:#64748b;font-size:12px;">No inputs recorded</span>`;
    }
    const linesHtml = blanks
      .map((b: any) => {
        const parts = String(b.blank_label || '').split('[blank]');
        const renderedParts = parts
          .map((part: string, idx: number, arr: string[]) => {
            const isLast = idx === arr.length - 1;
            const valKey = `${b.blank_id}_${idx}`;
            const val = answer?.[valKey] ?? (idx === 0 ? b.value : undefined);
            if (isLast) return `<span>${escapeHtml(part)}</span>`;
            const isLong = typeof val === 'string' && val.trim().length > 40;
            const blankSpan = isLong
              ? `<span style="display:inline;margin:0 4px;color:#007b8e;font-weight:600;word-break:break-word;">${escapeHtml(val || ' ')}</span>`
              : `<span style="display:inline-block;min-width:48px;text-align:center;padding:0 6px;margin:0 4px;color:#007b8e;font-weight:700;border-bottom:1px solid #64748b;word-break:break-word;">${escapeHtml(val || ' ')}</span>`;
            return `<span>${escapeHtml(part)}</span>${blankSpan}`;
          })
          .join('');
        return `<div style="margin-bottom:6px;page-break-inside:avoid;overflow-wrap:break-word;">${renderedParts}</div>`;
      })
      .join('');

    return `<div style="margin-top:${isInline ? '0px' : '4px'};line-height:1.8;font-size:12.5px;color:#0f172a;">${linesHtml}</div>`;
  }

  if (type === 'nested_mcq') {
    const rawNested =
      answer_raw && typeof answer_raw === 'object' && answer_raw.selectedParent
        ? answer_raw
        : answer && typeof answer === 'object' && !Array.isArray(answer)
        ? answer
        : null;

    if (rawNested) {
      const {selectedParent, subSelections} = rawNested;
      if (!selectedParent) return `<span style="color:#64748b;">—</span>`;
      const subsHtml =
        Array.isArray(subSelections) && subSelections.length > 0
          ? `<ul style="margin:4px 0 0 0;padding-left:20px;color:#0f172a;line-height:1.5;">${subSelections
              .map((sub: string) => `<li style="margin-bottom:2px;">${escapeHtml(sub)}</li>`)
              .join('')}</ul>`
          : '';
      return `<div style="margin-top:${isInline ? '0px' : '2px'};font-size:12.5px;color:#0f172a;page-break-inside:avoid;"><div style="font-weight:600;">${escapeHtml(selectedParent)}</div>${subsHtml}</div>`;
    }
  }

  if (answer === null || answer === undefined || answer === '') {
    return `<span style="color:#64748b;">—</span>`;
  }

  if (Array.isArray(answer)) {
    return `<div style="margin-top:${isInline ? '0px' : '2px'};font-size:12.5px;color:${isInline ? '#007b8e' : '#0f172a'};font-weight:${isInline ? '600' : 'normal'};page-break-inside:avoid;">${escapeHtml(answer.join(', '))}</div>`;
  }

  if (typeof answer === 'object') {
    const rowsHtml = Object.entries(answer)
      .map(
        ([k, v]) => `
        <div style="display:flex;justify-content:space-between;border-bottom:1px dotted #e2e8f0;padding-bottom:2px;">
          <span style="color:#64748b;">${escapeHtml(k)}</span>
          <span style="color:#0f172a;font-weight:500;">${escapeHtml(typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v))}</span>
        </div>`,
      )
      .join('');
    return `<div style="margin-top:${isInline ? '0px' : '4px'};font-size:12px;display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;page-break-inside:avoid;">${rowsHtml}</div>`;
  }

  const displayStr =
    typeof answer === 'boolean' ? (answer ? 'Yes' : 'No') : String(answer);
  return `<div style="font-size:12.5px;color:${isInline ? '#007b8e' : '#0f172a'};font-weight:${isInline ? '600' : 'normal'};margin-top:${isInline ? '0px' : '2px'};line-height:1.5;page-break-inside:avoid;overflow-wrap:break-word;">${escapeHtml(displayStr)}</div>`;
}

function isSimpleInlineAnswer(res: any): boolean {
  const {type, answer} = res || {};
  if (type === 'table' || type === 'inline_blanks' || type === 'nested_mcq') {
    return false;
  }
  if (answer === null || answer === undefined || answer === '') return false;
  if (typeof answer === 'object' && !Array.isArray(answer)) return false;
  return true;
}

function renderAssessmentBlockHtml(
  assessment: any,
  options?: {includeHeader?: boolean},
): string {
  if (!assessment) return '';
  const includeHeader = options?.includeHeader ?? true;
  const responses: any[] = Array.isArray(assessment.responses)
    ? assessment.responses
    : [];

  const grouped: Array<Array<{res: any; idx: number}>> = [];
  let sideBySideBuf: Array<{res: any; idx: number}> = [];

  responses.forEach((res: any, idx: number) => {
    if (res?.type === 'table' && res?.print_side_by_side) {
      sideBySideBuf.push({res, idx});
      if (sideBySideBuf.length === 2) {
        grouped.push(sideBySideBuf);
        sideBySideBuf = [];
      }
    } else {
      if (sideBySideBuf.length > 0) {
        grouped.push(sideBySideBuf);
        sideBySideBuf = [];
      }
      grouped.push([{res, idx}]);
    }
  });
  if (sideBySideBuf.length > 0) {
    grouped.push(sideBySideBuf);
  }

  const responsesHtml =
    grouped.length === 0
      ? `<div style="font-style:italic;font-size:13px;color:#64748b;">No detailed responses recorded.</div>`
      : grouped
          .map(group => {
            const isSideBySide = group.length > 1;
            const itemsHtml = group
              .map(({res, idx}) => {
                if (res?.type === 'section_header') return '';
                const qLabel = res?.question || res?.question_title || '';
                const hasQ = qLabel.trim().length > 0;
                const inline = hasQ && isSimpleInlineAnswer(res);
                const num = String(idx + 1).padStart(2, '0');

                if (hasQ && inline) {
                  return `
                    <div style="page-break-inside:avoid;display:flex;align-items:baseline;flex-wrap:wrap;gap:6px;">
                      <span style="color:#64748b;font-family:monospace;font-size:11px;font-weight:700;">${num}.</span>
                      <span style="font-weight:600;font-size:12.5px;color:#0f172a;">${escapeHtml(qLabel)}:</span>
                      <div style="flex:1 1 180px;min-width:0;">${renderAssessmentAnswerHtml(res, true)}</div>
                    </div>`;
                }
                if (hasQ) {
                  return `
                    <div style="page-break-inside:${res?.type === 'table' ? 'auto' : 'avoid'};">
                      <div style="display:flex;align-items:baseline;gap:6px;">
                        <span style="color:#64748b;font-family:monospace;font-size:11px;font-weight:700;">${num}.</span>
                        <span style="font-weight:600;font-size:12.5px;color:#0f172a;">${escapeHtml(qLabel)}</span>
                      </div>
                      <div style="padding-left:20px;padding-top:2px;">${renderAssessmentAnswerHtml(res, false)}</div>
                    </div>`;
                }
                return `
                  <div style="page-break-inside:${res?.type === 'table' ? 'auto' : 'avoid'};display:flex;align-items:flex-start;gap:6px;">
                    <span style="color:#64748b;font-family:monospace;font-size:11px;font-weight:700;margin-top:${res?.type === 'table' ? '0px' : '2px'};">${num}.</span>
                    <div style="flex:1;">${renderAssessmentAnswerHtml(res, true)}</div>
                  </div>`;
              })
              .join('');

            return `
              <div style="display:${isSideBySide ? 'grid' : 'block'};grid-template-columns:${isSideBySide ? `repeat(${group.length},1fr)` : '1fr'};gap:${isSideBySide ? '16px' : '0'};margin-bottom:10px;">
                ${itemsHtml}
              </div>`;
          })
          .join('');

  return `
    <div style="margin-bottom:30px;break-inside:auto;">
      ${
        includeHeader
          ? `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
              <h3 style="margin:0;font-size:20px;color:#0f172a;font-weight:700;text-transform:uppercase;letter-spacing:-0.4px;">
                ${escapeHtml(assessment.assessment_name || 'Clinical Assessment')}
              </h3>
              <div style="text-align:right;font-size:11px;color:#64748b;">
                <span style="font-family:monospace;display:block;">DATE: ${formatDateLong(assessment.date_taken)}</span>
                ${
                  assessment.doctor
                    ? `<span style="font-weight:600;color:#0f172a;">Attending: ${escapeHtml(assessment.doctor)}</span>`
                    : ''
                }
              </div>
            </div>`
          : ''
      }
      ${
        assessment.general_notes
          ? `
        <div style="margin-bottom:16px;padding:8px 12px;background:#f8fafc;border-left:3px solid #007b8e;page-break-inside:avoid;">
          <span style="font-size:9.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#007b8e;display:block;margin-bottom:2px;">Provider Notes</span>
          <p style="margin:0;font-size:12px;color:#0f172a;font-style:italic;line-height:1.5;">&ldquo;${escapeHtml(assessment.general_notes)}&rdquo;</p>
        </div>`
          : ''
      }
      <div>${responsesHtml}</div>
    </div>`;
}

function buildAllAssessmentsHtml(data: any): string {
  const {
    patient,
    organization,
    assessments = [],
    therapy_plans = [],
    sessions = [],
    user,
  } = data || {};
  const assessmentsList: any[] = Array.isArray(assessments) ? assessments : [];
  const plansList: any[] = Array.isArray(therapy_plans) ? therapy_plans : [];
  const sessionsList: any[] = Array.isArray(sessions) ? sessions : [];

  const hasAssessments = assessmentsList.length > 0;
  const hasPlans = plansList.length > 0;
  const hasSessions = sessionsList.length > 0;

  let contentHtml = '';
  if (!hasAssessments && !hasPlans && !hasSessions) {
    contentHtml = `<div style="text-align:center;color:#64748b;font-style:italic;padding:40px;">No clinical assessments, therapy plans, or sessions found for this patient.</div>`;
  } else {
    const parts: string[] = [];

    if (hasAssessments) {
      parts.push(`
        <div>
          ${buildSectionBannerHtml('Clinical Assessments')}
          ${assessmentsList
            .map(
              (ass, idx) => `
            <div style="${idx > 0 ? 'page-break-before:always;break-before:page;' : ''}">
              ${renderAssessmentBlockHtml(ass, {includeHeader: true})}
            </div>`,
            )
            .join('')}
        </div>`);
    }

    if (hasPlans) {
      parts.push(`
        <div style="${hasAssessments ? 'page-break-before:always;break-before:page;' : ''}">
          ${buildSectionBannerHtml('Treatment plan (IPD)')}
          ${plansList
            .map(
              (plan, idx) => `
            <div style="${idx > 0 ? 'page-break-before:always;break-before:page;' : ''}">
              ${buildTherapyPlanBlockHtml(plan)}
            </div>`,
            )
            .join('')}
        </div>`);
    }

    if (hasSessions) {
      parts.push(`
        <div style="${hasAssessments || hasPlans ? 'page-break-before:always;break-before:page;' : ''}">
          ${buildSectionBannerHtml('Councellor Sessions')}
          ${renderSessionsSectionsHtml(sessionsList)}
        </div>`);
    }

    contentHtml = parts.join('');
  }

  return buildClinicalPageShell({
    organization,
    patient,
    contentHtml,
    user,
  });
}

function buildSingleAssessmentHtml(data: any): string {
  const {patient, organization, assessment, user} = data || {};
  const headerBottomHtml = `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:10px;">
      <h1 style="margin:0;font-size:20px;font-weight:700;color:#0f172a;text-transform:uppercase;letter-spacing:-0.4px;">
        ${escapeHtml(assessment?.assessment_name || 'Clinical Assessment')}
      </h1>
      <div style="text-align:right;font-size:11px;color:#64748b;">
        <span style="font-family:monospace;display:block;">Assessment DATE: ${formatDateLong(assessment?.date_taken)}</span>
        ${
          assessment?.doctor
            ? `<span style="font-weight:600;color:#0f172a;">Attending: ${escapeHtml(assessment.doctor)}</span>`
            : ''
        }
      </div>
    </div>`;

  const contentHtml = assessment
    ? renderAssessmentBlockHtml(assessment, {includeHeader: false})
    : `<div style="text-align:center;color:#64748b;padding:30px;">No assessment data found.</div>`;

  return buildClinicalPageShell({
    organization,
    patient,
    headerBottomHtml,
    contentHtml,
    user,
    clinicianName: assessment?.doctor,
    clinicianLabel: assessment?.doctor || 'Clinician',
  });
}

function buildIndexPageHtml(
  data: any,
  indexRows: IndexPageRow[],
  footerSummary: IndexFooterSummary,
): string {
  const {patient, organization} = data || {};
  const orgName = organization?.name || 'Clinical Organization';

  const rowsHtml = indexRows
    .map(
      (item, idx) => `
      <tr>
        <td style="border-bottom:1px solid #cbd5e1;border-right:1px solid #cbd5e1;padding:10px 12px;color:#64748b;font-weight:600;">${String(idx + 1).padStart(2, '0')}</td>
        <td style="border-bottom:1px solid #cbd5e1;border-right:1px solid #cbd5e1;padding:10px 12px;font-weight:600;color:#0f172a;">${escapeHtml(item.name)}</td>
        <td style="border-bottom:1px solid #cbd5e1;border-right:1px solid #cbd5e1;padding:10px 12px;text-align:center;font-weight:600;color:#0f172a;">${escapeHtml(item.from || '')}</td>
        <td style="border-bottom:1px solid #cbd5e1;padding:10px 12px;text-align:center;font-weight:600;color:#0f172a;">${escapeHtml(item.to || '')}</td>
      </tr>`,
    )
    .join('');

  const contentHtml = `
    <div style="display:grid;grid-template-columns:1fr 1fr;border:1px solid #cbd5e1;border-bottom:none;background:#ffffff;font-size:12px;">
      <div style="padding:10px 12px;border-right:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;">
        <span style="color:#64748b;font-weight:700;text-transform:uppercase;font-size:10px;margin-right:8px;">Admission Date:</span>
        <span style="color:#0f172a;font-weight:600;">${patient?.admission_date ? formatDateLong(patient.admission_date) : 'N/A'}</span>
      </div>
      <div style="padding:10px 12px;border-bottom:1px solid #cbd5e1;">
        <span style="color:#64748b;font-weight:700;text-transform:uppercase;font-size:10px;margin-right:8px;">Dis. Date:</span>
        <span style="color:#0f172a;font-weight:600;">${patient?.discharge_date ? formatDateLong(patient.discharge_date) : 'N/A'}</span>
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #cbd5e1;">
      <thead>
        <tr>
          <th rowspan="2" style="background:#e6f4f6;color:#64748b;padding:10px 12px;text-align:left;font-weight:700;font-size:11px;text-transform:uppercase;width:7%;border-bottom:2px solid #cbd5e1;border-right:1px solid #cbd5e1;">No.</th>
          <th rowspan="2" style="background:#e6f4f6;color:#64748b;padding:10px 12px;text-align:left;font-weight:700;font-size:11px;text-transform:uppercase;border-bottom:2px solid #cbd5e1;border-right:1px solid #cbd5e1;">Document Name</th>
          <th colspan="2" style="background:#e6f4f6;color:#64748b;padding:6px 12px;text-align:center;font-weight:700;font-size:11px;text-transform:uppercase;border-bottom:1px solid #cbd5e1;">Page Reference</th>
        </tr>
        <tr>
          <th style="background:#e6f4f6;color:#64748b;padding:6px 12px;text-align:center;font-weight:700;font-size:10px;text-transform:uppercase;width:15%;border-bottom:2px solid #cbd5e1;border-right:1px solid #cbd5e1;">From</th>
          <th style="background:#e6f4f6;color:#64748b;padding:6px 12px;text-align:center;font-weight:700;font-size:10px;text-transform:uppercase;width:15%;border-bottom:2px solid #cbd5e1;">To</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div style="margin-top:24px;font-size:12px;color:#64748b;">
      This client record file contains page No.
      <span style="border-bottom:1px dashed #0f172a;padding:0 16px;color:#0f172a;font-weight:600;">${escapeHtml(footerSummary.from || '')}</span>
      to
      <span style="border-bottom:1px dashed #0f172a;padding:0 16px;color:#0f172a;font-weight:600;">${escapeHtml(footerSummary.to || '')}</span>
      as described in the index.
    </div>

    <div style="display:flex;justify-content:space-between;margin-top:80px;padding:0 16px;page-break-inside:avoid;">
      <div style="text-align:center;width:200px;">
        <div style="border-bottom:1px solid #64748b;width:100%;margin-bottom:6px;"></div>
        <span style="display:block;font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;">HR Manager</span>
        <span style="font-size:12px;display:block;color:#0f172a;font-weight:600;margin-top:4px;">${escapeHtml(orgName)}</span>
      </div>
      <div style="text-align:center;width:200px;">
        <div style="border-bottom:1px solid #64748b;width:100%;margin-bottom:6px;"></div>
        <span style="display:block;font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;">M.R.D</span>
        <span style="font-size:12px;display:block;color:#0f172a;font-weight:600;margin-top:4px;">${escapeHtml(orgName)}</span>
      </div>
    </div>`;

  return buildClinicalPageShell({
    organization,
    patient,
    sectionTitle: 'Index',
    contentHtml,
    showFooter: false,
  });
}

/**
 * Fetches `/print/patient/:patientId?lang=en|mr` and prints/shares all patient clinical assessments.
 */
export async function printAllAssessmentsPdf(
  patientId: string,
  lang: PrintLang = 'en',
): Promise<void> {
  const data = await getPatientPrintData(patientId, lang);
  const html = buildAllAssessmentsHtml(data);
  await generateAndSharePdf(
    html,
    `Clinical_Assessments_${patientId}_${lang}`,
    'Clinical Assessments PDF',
  );
}

/**
 * Fetches `/print/assessment/:assessmentId`, translates if Marathi selected, and prints/shares PDF.
 */
export async function printSingleAssessmentPdf(
  assessmentId: string,
  lang: PrintLang = 'en',
): Promise<void> {
  let data = await getSingleAssessmentPrintData(assessmentId);
  if (lang === 'mr') {
    data = await translatePrintData(data, 'mr');
  }
  const html = buildSingleAssessmentHtml(data);
  await generateAndSharePdf(
    html,
    `Assessment_${assessmentId}_${lang}`,
    'Assessment Report PDF',
  );
}

/**
 * Fetches `/print/patient/:patientId?lang=en` and prints/shares the editable Index Page PDF.
 */
export async function printIndexPagePdf(
  patientId: string,
  indexRows: IndexPageRow[],
  footerSummary: IndexFooterSummary,
): Promise<void> {
  const data = await getPatientPrintData(patientId, 'en');
  const html = buildIndexPageHtml(data, indexRows, footerSummary);
  await generateAndSharePdf(
    html,
    `Patient_Index_${patientId}`,
    'Patient File Index PDF',
  );
}

// ─── Payment Receipt & Billing Statement PDF Builders (Web PaymentPrintTemplate parity) ───

const PAYMENT_ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const PAYMENT_TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function paymentTwoDigits(n: number): string {
  return n < 20
    ? PAYMENT_ONES[n]
    : PAYMENT_TENS[Math.floor(n / 10)] +
        (n % 10 ? ` ${PAYMENT_ONES[n % 10]}` : '');
}

function paymentThreeDigits(n: number): string {
  return (
    (n >= 100
      ? `${PAYMENT_ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' : ''}`
      : '') + paymentTwoDigits(n % 100)
  );
}

function intToIndianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  const lakh = Math.floor((n % 1e7) / 1e5);
  const thousand = Math.floor((n % 1e5) / 1e3);
  const rest = n % 1e3;
  if (crore) parts.push(`${intToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${paymentTwoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${paymentTwoDigits(thousand)} Thousand`);
  if (rest) parts.push(paymentThreeDigits(rest));
  return parts.join(' ');
}

function formatAmountInWords(amount: number): string {
  const val = Math.abs(Number(amount) || 0);
  const rupees = Math.floor(val);
  const paise = Math.round((val - rupees) * 100);
  return `${intToIndianWords(rupees)} Rupees${
    paise ? ` and ${paymentTwoDigits(paise)} Paise` : ''
  } only`;
}

function formatPaymentINR(n?: number): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n || 0);
  } catch {
    return `₹${Number(n || 0).toFixed(2)}`;
  }
}

function fmtPaymentDate(d?: string | null): string {
  if (!d) return '-';
  try {
    return new Date(d).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return d;
  }
}

function fmtPaymentDateTime(d?: string | null): string {
  if (!d) return '-';
  try {
    return new Date(d).toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return d;
  }
}

function getOrgAddressLines(org: any): string[] {
  if (!org) return [];
  const b = org.branch;
  if (b) {
    return [
      b.street,
      [b.city, b.state, b.pincode].filter(Boolean).join(', '),
    ].filter(Boolean);
  }
  const a = org.address;
  if (!a) return [];
  if (typeof a === 'string') return [a];
  return [
    a.street || a.address1 || a.line1 || a.address,
    [a.city, a.state, a.zip || a.pincode || a.postal_code]
      .filter(Boolean)
      .join(', '),
  ].filter(Boolean);
}

function buildPaymentHeaderHtml(org: any): string {
  const addrLines = getOrgAddressLines(org)
    .map(l => `<div>${escapeHtml(l)}</div>`)
    .join('');
  return `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:14px;border-bottom:2px solid #0079a8;">
      <div>
        <div style="font-size:16px;font-weight:800;text-transform:uppercase;color:#000;margin-bottom:6px;">
          ${escapeHtml(org?.name || 'Institute')}
        </div>
        <div style="font-size:10px;color:#555555;line-height:1.6;">
          ${addrLines}
          ${org?.phone ? `<div>Phone no.: ${escapeHtml(org.phone)}</div>` : ''}
          ${org?.email ? `<div>Email: ${escapeHtml(org.email)}</div>` : ''}
          ${org?.tax_id ? `<div>GSTIN : ${escapeHtml(org.tax_id)}</div>` : ''}
        </div>
      </div>
      ${
        org?.logo
          ? `<img src="${escapeHtml(org.logo)}" style="height:96px;width:auto;max-width:220px;object-fit:contain;" />`
          : ''
      }
    </div>`;
}

function buildPaymentPartyHtml(label: string, patient: any): string {
  const ageGender = [patient?.age ? `Age: ${patient.age}` : '', patient?.gender]
    .filter(Boolean)
    .join(' | ');
  return `
    <div style="font-size:10px;color:#555555;line-height:1.6;">
      <div style="font-weight:700;color:#000;font-size:11px;">${escapeHtml(label)}</div>
      <div style="font-weight:700;color:#222222;font-size:11px;margin:6px 0 2px;text-transform:uppercase;">
        ${escapeHtml(patient?.name || '-')}
      </div>
      ${patient?.UHID ? `<div>UHID: ${escapeHtml(patient.UHID)}</div>` : ''}
      ${ageGender ? `<div>${escapeHtml(ageGender)}</div>` : ''}
      ${patient?.phone ? `<div>Phone: ${escapeHtml(patient.phone)}</div>` : ''}
      ${patient?.address_full ? `<div>${escapeHtml(patient.address_full)}</div>` : ''}
    </div>`;
}

function buildPaymentPrintFooterHtml(data: any): string {
  const headName = data?.organization?.head?.name;
  return `
    <div style="margin-top:24px;font-size:10px;color:#555555;page-break-inside:avoid;">
      <div style="display:flex;justify-content:space-between;">
        <div>
          <div>Thanks for doing business with us!</div>
          <div style="margin-top:6px;font-size:11px;">
            Generated on ${escapeHtml(fmtPaymentDateTime(data?.generated_at))}
            ${data?.generated_by ? ` by ${escapeHtml(data.generated_by)}` : ''}
            ${data?.payment?.recorded_by_name ? ` | Recorded by ${escapeHtml(data.payment.recorded_by_name)}` : ''}
          </div>
        </div>
        <div style="text-align:center;min-width:180px;">
          <div style="height:36px;"></div>
          <div style="border-top:1px solid #000;padding-top:4px;">
            <strong style="color:#000;">Authorized Signatory</strong>
            ${headName ? `<div>${escapeHtml(headName)}</div>` : ''}
          </div>
        </div>
      </div>
    </div>`;
}

function paymentSummaryRow(label: string, value: string, bold = false): string {
  return `
    <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:10.5px;color:#222222;font-weight:${bold ? '700' : '400'};">
      <span>${escapeHtml(label)}</span>
      <span style="font-weight:700;">${escapeHtml(value)}</span>
    </div>`;
}

function paymentTotalBar(label: string, value: string): string {
  return `
    <div style="display:flex;justify-content:space-between;background:#0079a8;color:#fff;padding:8px 10px;border-radius:4px;font-weight:700;font-size:11px;margin-top:8px;">
      <span>${escapeHtml(label)}</span>
      <span>${escapeHtml(value)}</span>
    </div>`;
}

function buildPaymentReceiptHtml(data: any): string {
  const {payment, patient, organization, account_snapshot: snap} = data || {};
  const isRefund = data?.print_type === 'REFUND_RECEIPT';
  const isVoided = payment?.status === 'VOIDED';
  const purposeLabel =
    PAYMENT_PURPOSE_LABELS[payment?.purpose] || payment?.purpose || 'Other';

  const items: {name: string; amount: number}[] = (
    payment?.line_items || []
  ).map((i: any) => ({name: i.name, amount: Number(i.amount) || 0}));
  const itemsTotal = items.reduce((s, i) => s + i.amount, 0);
  const remainder = Math.round(((payment?.amount || 0) - itemsTotal) * 100) / 100;
  if (!items.length) {
    items.push({
      name: `${isRefund ? 'Refund' : 'Payment'} towards ${purposeLabel}`,
      amount: payment?.amount || 0,
    });
  } else if (remainder > 0.004) {
    items.push({name: `${purposeLabel} (other)`, amount: remainder});
  }

  const kv = (k: string, v?: unknown) =>
    v === undefined || v === null || v === ''
      ? ''
      : `<div>${escapeHtml(k)}: ${escapeHtml(v)}</div>`;

  const rowsHtml = items
    .map(
      (it, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td style="font-weight:600;">${escapeHtml(it.name)}</td>
        <td style="text-align:right;font-weight:700;">${escapeHtml(formatPaymentINR(it.amount))}</td>
      </tr>`,
    )
    .join('');

  const snapHtml = snap
    ? `
      <div style="margin-top:16px;padding-top:8px;border-top:1px solid #e5e7eb;">
        ${snap.package_name ? paymentSummaryRow('Package', snap.package_name) : ''}
        ${snap.has_package ? paymentSummaryRow('Net Payable', formatPaymentINR(snap.net_payable)) : ''}
        ${paymentSummaryRow('Total Paid', formatPaymentINR(snap.total_paid))}
        ${
          snap.has_package
            ? paymentSummaryRow(
                snap.balance < 0 ? 'Credit' : 'Balance Due',
                formatPaymentINR(Math.abs(snap.balance)),
                true,
              )
            : ''
        }
      </div>`
    : '';

  const voidWatermark = isVoided
    ? `<div style="position:absolute;top:38%;left:0;right:0;text-align:center;font-size:90px;font-weight:900;color:rgba(185,28,28,0.10);transform:rotate(-25deg);pointer-events:none;">VOID</div>`
    : '';

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { size: A4; margin: 12mm 14mm; }
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; color: #222222; background: #fff; margin: 0; }
          .pp-table { width: 100%; border-collapse: collapse; margin-top: 14px; }
          .pp-table th { background: #0079a8; color: #fff; font-size: 10.5px; font-weight: 700; text-align: left; padding: 6px 8px; }
          .pp-table td { font-size: 10.5px; padding: 6px 8px; border-bottom: 1px solid #e5e7eb; color: #222222; vertical-align: top; }
          .pp-total-row td { font-weight: 700; border-top: 1px solid #000; border-bottom: 2px solid #000; }
        </style>
      </head>
      <body>
        <div style="position:relative;padding:4px;">
          ${voidWatermark}
          ${buildPaymentHeaderHtml(organization)}
          <div style="text-align:center;color:#0079a8;font-size:16px;font-weight:700;margin:14px 0 12px;">
            ${isRefund ? 'Refund Receipt' : 'Payment Receipt'}
          </div>
          <div style="display:flex;justify-content:space-between;">
            ${buildPaymentPartyHtml(isRefund ? 'Refunded To' : 'Received From', patient)}
            <div style="text-align:right;font-size:10px;color:#555555;line-height:1.6;">
              <div style="font-weight:700;color:#000;font-size:11px;">Receipt Details</div>
              <div style="margin-top:6px;">
                ${kv('Receipt No.', payment?.receipt_number)}
                ${kv('Date', fmtPaymentDate(payment?.date))}
                ${kv('Payment Mode', PAYMENT_MODE_LABELS[payment?.mode] || payment?.mode)}
                ${kv('Reference No.', payment?.transaction_ref)}
                ${kv('Branch', payment?.location_name)}
                ${isRefund && payment?.original_receipt ? kv('Against Receipt', payment.original_receipt.receipt_number) : ''}
              </div>
            </div>
          </div>
          <table class="pp-table">
            <thead>
              <tr>
                <th style="width:40px;">#</th>
                <th>Item name</th>
                <th style="width:140px;text-align:right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="pp-total-row">
                <td></td>
                <td>Total</td>
                <td style="text-align:right;">${escapeHtml(formatPaymentINR(payment?.amount))}</td>
              </tr>
            </tbody>
          </table>
          <div style="display:flex;justify-content:space-between;gap:40px;margin-top:22px;">
            <div style="flex:1;font-size:10px;color:#555555;">
              <div style="font-weight:700;color:#000;font-size:11px;">Amount In Words</div>
              <div style="margin:4px 0 16px;">${escapeHtml(formatAmountInWords(payment?.amount || 0))}</div>
              ${
                payment?.notes
                  ? `<div style="font-weight:700;color:#000;font-size:11px;">Notes</div><div style="margin:4px 0 16px;">${escapeHtml(payment.notes)}</div>`
                  : ''
              }
              ${
                isVoided
                  ? `<div style="color:#b91c1c;font-weight:700;">This receipt was voided on ${escapeHtml(fmtPaymentDate(payment?.voided_at))}.${payment?.void_reason ? ` Reason: ${escapeHtml(payment.void_reason)}` : ''}</div>`
                  : ''
              }
            </div>
            <div style="width:260px;">
              ${paymentSummaryRow(isRefund ? 'Amount Refunded' : 'Amount Received', formatPaymentINR(payment?.amount))}
              ${paymentTotalBar(isRefund ? 'Total Refunded' : 'Total Received', formatPaymentINR(payment?.amount))}
              ${snapHtml}
            </div>
          </div>
          ${buildPaymentPrintFooterHtml(data)}
        </div>
      </body>
    </html>`;
}

function buildPatientStatementHtml(data: any): string {
  const {organization, patient, package: pkg, transactions, summary} = data || {};
  const pkgItems: any[] = Array.isArray(pkg?.items) ? pkg.items : [];
  const txList: any[] = Array.isArray(transactions) ? transactions : [];

  const kv = (k: string, v?: unknown) =>
    v === undefined || v === null || v === ''
      ? ''
      : `<div>${escapeHtml(k)}: ${escapeHtml(v)}</div>`;

  const pkgTableHtml = pkgItems.length
    ? `
      <table class="pp-table" style="margin-top:20px;">
        <thead>
          <tr>
            <th style="width:40px;">#</th>
            <th>Package item</th>
            <th style="width:140px;text-align:right;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${pkgItems
            .map(
              (it: any, idx: number) => `
            <tr>
              <td>${idx + 1}</td>
              <td style="font-weight:600;">${escapeHtml(it.name)}</td>
              <td style="text-align:right;">${escapeHtml(formatPaymentINR(it.amount))}</td>
            </tr>`,
            )
            .join('')}
        </tbody>
      </table>`
    : '';

  const txRowsHtml = txList.length
    ? txList
        .map((t: any) => {
          const voided = t.status === 'VOIDED';
          const refund = t.entry_type === 'REFUND';
          const modeText = PAYMENT_MODE_LABELS[t.mode] || t.mode || '-';
          const purposeText =
            PAYMENT_PURPOSE_LABELS[t.purpose] || t.purpose || '-';
          return `
            <tr style="${voided ? 'color:#9ca3af;' : ''}">
              <td>${escapeHtml(fmtPaymentDate(t.date))}</td>
              <td>${escapeHtml(t.receipt_number || '-')}${refund ? ' (Refund)' : ''}${voided ? ' (Void)' : ''}</td>
              <td>${escapeHtml(purposeText)}</td>
              <td>${escapeHtml(modeText)}</td>
              <td style="text-align:right;${voided ? 'text-decoration:line-through;' : refund ? 'color:#b91c1c;' : ''}">
                ${refund ? '-' : ''}${escapeHtml(formatPaymentINR(t.amount))}
              </td>
              <td style="text-align:right;">${escapeHtml(formatPaymentINR(t.running_paid))}</td>
            </tr>`;
        })
        .join('')
    : `<tr><td colspan="6" style="text-align:center;color:#555555;">No payments recorded.</td></tr>`;

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { size: A4; margin: 12mm 14mm; }
          * { box-sizing: border-box; }
          body { font-family: Arial, Helvetica, sans-serif; color: #222222; background: #fff; margin: 0; }
          .pp-table { width: 100%; border-collapse: collapse; }
          .pp-table th { background: #0079a8; color: #fff; font-size: 10.5px; font-weight: 700; text-align: left; padding: 6px 8px; }
          .pp-table td { font-size: 10.5px; padding: 6px 8px; border-bottom: 1px solid #e5e7eb; color: #222222; vertical-align: top; }
          .pp-table tr { page-break-inside: avoid; break-inside: avoid; }
        </style>
      </head>
      <body>
        <div style="padding:4px;">
          ${buildPaymentHeaderHtml(organization)}
          <div style="text-align:center;color:#0079a8;font-size:16px;font-weight:700;margin:14px 0 12px;">
            Billing Statement
          </div>
          <div style="display:flex;justify-content:space-between;">
            ${buildPaymentPartyHtml('Statement For', patient)}
            <div style="text-align:right;font-size:10px;color:#555555;line-height:1.6;">
              <div style="font-weight:700;color:#000;font-size:11px;">Statement Details</div>
              <div style="margin-top:6px;">
                ${kv('Date', fmtPaymentDate(data?.generated_at))}
                ${kv('Package', pkg?.name)}
                ${kv('Package Start', pkg?.start_date ? fmtPaymentDate(pkg.start_date) : '')}
              </div>
            </div>
          </div>
          ${pkgTableHtml}
          <div style="font-weight:700;margin:22px 0 8px;font-size:11px;">Transactions</div>
          <table class="pp-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Receipt No.</th>
                <th>Purpose</th>
                <th>Mode</th>
                <th style="text-align:right;">Amount</th>
                <th style="text-align:right;">Paid till date</th>
              </tr>
            </thead>
            <tbody>${txRowsHtml}</tbody>
          </table>
          <div style="display:flex;justify-content:flex-end;margin-top:22px;">
            <div style="width:270px;">
              ${paymentSummaryRow('Package Amount', formatPaymentINR(summary?.gross_amount))}
              ${
                (summary?.discount_amount || 0) > 0
                  ? paymentSummaryRow('Discount', `- ${formatPaymentINR(summary.discount_amount)}`)
                  : ''
              }
              ${paymentSummaryRow('Net Payable', formatPaymentINR(summary?.net_payable))}
              ${paymentSummaryRow('Total Collected', formatPaymentINR(summary?.total_collected))}
              ${
                (summary?.total_refunded || 0) > 0
                  ? paymentSummaryRow('Total Refunded', `- ${formatPaymentINR(summary.total_refunded)}`)
                  : ''
              }
              ${paymentSummaryRow('Net Paid', formatPaymentINR(summary?.net_paid))}
              ${paymentTotalBar(
                (summary?.balance ?? 0) < 0 ? 'Credit' : 'Balance Due',
                formatPaymentINR(Math.abs(summary?.balance ?? 0)),
              )}
            </div>
          </div>
          ${buildPaymentPrintFooterHtml(data)}
        </div>
      </body>
    </html>`;
}

/**
 * Fetches `/print/payment/receipt/:paymentId` and shares/prints the Payment or Refund Receipt PDF.
 */
export async function printPaymentReceiptPdf(
  paymentId: string,
  label = 'Receipt',
): Promise<void> {
  const data = await getPaymentReceiptPrintData(paymentId);
  const html = buildPaymentReceiptHtml(data);
  const safeName = label.replace(/[^a-zA-Z0-9_-]/g, '_');
  await generateAndSharePdf(html, `Payment_Slip_${safeName}`, 'Payment Receipt PDF');
}

/**
 * Fetches `/print/payment/package/:patientId` and shares/prints the Patient Billing Statement PDF.
 */
export async function printPatientStatementPdf(
  patientId: string,
  patientName = 'Patient',
): Promise<void> {
  const data = await getPatientStatementPrintData(patientId);
  const html = buildPatientStatementHtml(data);
  const safeName = patientName.replace(/[^a-zA-Z0-9_-]/g, '_');
  await generateAndSharePdf(
    html,
    `Billing_Statement_${safeName}`,
    'Billing Statement PDF',
  );
}

