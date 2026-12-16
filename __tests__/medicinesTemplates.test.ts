const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const mockDelete = jest.fn();

jest.mock('@/services/api/apiClient', () => ({
  __esModule: true,
  default: {
    get: (...args: any[]) => mockGet(...args),
    post: (...args: any[]) => mockPost(...args),
    put: (...args: any[]) => mockPut(...args),
    delete: (...args: any[]) => mockDelete(...args),
  },
}));

import {
  addDaysToIsoDate,
  calculateScheduleQuantity,
  createPrescriptionTemplate,
  deletePrescriptionTemplate,
  formatDateDDMMYYYY,
  formatMedicationSummary,
  getPrescriptionTemplates,
  parseDoseToken,
  recalculateTemplateSchedules,
  templateToMedicineItems,
  updatePrescriptionTemplate,
  type PrescriptionTemplate,
} from '../src/features/medicines/api/medicinesRepository';

describe('Prescription Templates repository & helpers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('parses integer, decimal, and fractional M-A-E-N dose tokens', () => {
    expect(parseDoseToken('0')).toBe(0);
    expect(parseDoseToken('1')).toBe(1);
    expect(parseDoseToken('1/2')).toBe(0.5);
    expect(parseDoseToken('1 1/2')).toBe(1.5);
    expect(parseDoseToken('2')).toBe(2);
    expect(parseDoseToken('')).toBe(0);
  });

  it('calculates total schedule quantity and end dates across phased frequencies', () => {
    expect(calculateScheduleQuantity('1-0-1-0', '5')).toBe(10);
    expect(calculateScheduleQuantity('1/2-0-1/2-1', '10')).toBe(20);
    expect(calculateScheduleQuantity('1 1/2-0-0-0', '4')).toBe(6);
    expect(calculateScheduleQuantity('0-0-0-0', '5')).toBe(0);
    expect(calculateScheduleQuantity('1-0-1-0', '')).toBe(0);

    expect(addDaysToIsoDate('2026-12-10', 4)).toBe('2026-12-14');
    expect(formatDateDDMMYYYY('2026-12-10')).toBe('10/12/2026');

    const updated = recalculateTemplateSchedules([
      {
        frequency: '1-0-1-0',
        duration: '5',
        start_date: '2026-12-10',
        quantity: '',
      },
      {
        frequency: '1/2-0-0-1',
        duration: '4',
        start_date: '2026-12-15',
        quantity: '',
      },
    ]);
    expect(updated[0].quantity).toBe('10');
    expect(updated[0].end_date).toBe('2026-12-14');
    expect(updated[1].quantity).toBe('6');
    expect(updated[1].end_date).toBe('2026-12-18');
  });

  it('formats medication summaries and maps templates cleanly for CreatePrescriptionScreen', () => {
    const summary = formatMedicationSummary({
      drug_name: 'Chlordiazepoxide',
      strength: '25mg',
      schedules: [
        {frequency: '1-0-1-1', duration: '3', quantity: '9'},
        {frequency: '0-0-1-0', duration: '2', quantity: '2'},
      ],
    });
    expect(summary).toBe('25mg • 1-0-1-1 · 3d +1 phase');

    const tmpl: PrescriptionTemplate = {
      _id: 't1',
      template_name: 'alcohol',
      created_by_doctor_name: 'John Doe',
      medications: [
        {
          drug_name: 'Thiamine',
          strength: '100mg',
          route: 'Oral',
          schedules: [{frequency: '1-0-1-0', duration: '7', quantity: '14'}],
        },
      ],
    };
    expect(templateToMedicineItems(tmpl)).toEqual([
      {
        medicineName: 'Thiamine',
        strength: '100mg',
        route: 'Oral',
        frequency: '1-0-1-0',
        duration: '7 days',
        quantity: '14',
      },
    ]);
  });

  it('normalizes GET /prescription-templates and executes POST, PUT, DELETE requests', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        templates: [
          {
            _id: 'tmpl-1',
            template_name: 'alcohol',
            created_by_doctor_name: 'John Doe',
            medications: [{drug_name: 'Thiamine', schedules: []}],
          },
          {
            _id: 'tmpl-2',
            template_name: 'Legacy Empty',
          },
        ],
      },
    });

    const list = await getPrescriptionTemplates();
    expect(mockGet).toHaveBeenCalledWith('/prescription-templates');
    expect(list).toHaveLength(2);
    expect(list[0].medications).toHaveLength(1);
    expect(list[1].medications).toEqual([]);

    mockPost.mockResolvedValueOnce({
      data: {template: {_id: 'tmpl-3', template_name: 'Detox', medications: []}},
    });
    const created = await createPrescriptionTemplate({
      template_name: 'Detox',
      medications: [{drug_name: 'Librium', schedules: []}],
    });
    expect(mockPost).toHaveBeenCalledWith('/prescription-templates', {
      template_name: 'Detox',
      medications: [{drug_name: 'Librium', schedules: []}],
    });
    expect(created._id).toBe('tmpl-3');

    mockPut.mockResolvedValueOnce({
      data: {template: {_id: 'tmpl-3', template_name: 'Detox v2', medications: []}},
    });
    const updated = await updatePrescriptionTemplate('tmpl-3', {
      template_name: 'Detox v2',
      medications: [{drug_name: 'Librium', schedules: []}],
    });
    expect(mockPut).toHaveBeenCalledWith('/prescription-templates/tmpl-3', {
      template_name: 'Detox v2',
      medications: [{drug_name: 'Librium', schedules: []}],
    });
    expect(updated.template_name).toBe('Detox v2');

    mockDelete.mockResolvedValueOnce({data: {msg: 'Deleted'}});
    await deletePrescriptionTemplate('tmpl-3');
    expect(mockDelete).toHaveBeenCalledWith('/prescription-templates/tmpl-3');
  });
});

