/**
 * AssignEditPackageModal
 *
 * Modal for assigning a new package to a patient or editing an existing
 * ACTIVE patient package. Uses controlled draft state from the parent screen so
 * opening the Start Date calendar picker (without nested RN Modals) preserves
 * every entered field.
 */
import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {searchPatients} from '@/features/patients/api/patientRepository';
import {
  MODES,
  MODE_LABELS,
  PURPOSES,
  PURPOSE_LABELS,
  formatINR,
  round2,
  toDateYMD,
} from '@/features/payments/api/paymentsRepository';
import {
  cleanItemRows,
  createPackage,
  extractPackageError,
  listPackageTemplates,
  listPackages,
  sumItemRows,
  toItemRows,
  updatePackage,
  type ItemRow,
  type PackagePatient,
  type PackageTemplate,
  type PatientPackage,
} from '../api/packagesRepository';
import ChargeItemsEditor from './ChargeItemsEditor';

export interface PackageFormDraft {
  patient: PackagePatient | null;
  template_id: string;
  name: string;
  items: ItemRow[];
  discount_amount: string;
  discount_reason: string;
  duration_days: string;
  start_date: string; // YYYY-MM-DD
  notes: string;
  revision_note: string;
  received_amount: string;
  received_mode: string;
  received_purpose: string;
  received_ref: string;
}

export function createEmptyPackageDraft(): PackageFormDraft {
  return {
    patient: null,
    template_id: '',
    name: '',
    items: [{name: '', amount: ''}],
    discount_amount: '',
    discount_reason: '',
    duration_days: '',
    start_date: toDateYMD(new Date()),
    notes: '',
    revision_note: '',
    received_amount: '',
    received_mode: 'CASH',
    received_purpose: 'ADMISSION',
    received_ref: '',
  };
}

export function createEditPackageDraft(pkg: PatientPackage): PackageFormDraft {
  return {
    patient: pkg.patient || {_id: pkg.patient_id, name: 'Patient'},
    template_id: pkg.template_id || '',
    name: pkg.name,
    items: toItemRows(pkg.items),
    discount_amount: pkg.discount_amount ? String(pkg.discount_amount) : '',
    discount_reason: pkg.discount_reason || '',
    duration_days: pkg.duration_days ? String(pkg.duration_days) : '',
    start_date: pkg.start_date
      ? toDateYMD(new Date(pkg.start_date))
      : toDateYMD(new Date()),
    notes: pkg.notes || '',
    revision_note: '',
    received_amount: '',
    received_mode: 'CASH',
    received_purpose: 'ADMISSION',
    received_ref: '',
  };
}

interface AssignEditPackageModalProps {
  visible: boolean;
  editingPackage: PatientPackage | null;
  form: PackageFormDraft;
  onChangeForm: React.Dispatch<React.SetStateAction<PackageFormDraft>>;
  onOpenCalendar: () => void;
  onEditExisting: (pkg: PatientPackage) => void;
  onClose: () => void;
  onSaved: (editedId?: string) => void;
}

export default function AssignEditPackageModal({
  visible,
  editingPackage,
  form,
  onChangeForm,
  onOpenCalendar,
  onEditExisting,
  onClose,
  onSaved,
}: AssignEditPackageModalProps) {
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState<PackagePatient[]>([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [templateOptions, setTemplateOptions] = useState<PackageTemplate[]>([]);
  const [templateDropdownOpen, setTemplateDropdownOpen] = useState(false);
  const [existingActive, setExistingActive] = useState<PatientPackage | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  // Load active templates when opening in create mode
  useEffect(() => {
    if (!visible) {
      setTemplateDropdownOpen(false);
      return;
    }
    if (!editingPackage) {
      let cancelled = false;
      listPackageTemplates({active: true, limit: 100})
        .then(res => {
          if (!cancelled) {
            setTemplateOptions(res.templates);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setTemplateOptions([]);
          }
        });
      return () => {
        cancelled = true;
      };
    }
    return undefined;
  }, [visible, editingPackage]);

  // Debounced patient search
  useEffect(() => {
    if (!visible || editingPackage || form.patient) {
      return;
    }
    const q = patientQuery.trim();
    if (!q) {
      setPatientResults([]);
      return;
    }
    const t = setTimeout(async () => {
      setSearchingPatients(true);
      try {
        const list = await searchPatients(q);
        setPatientResults(
          list.slice(0, 8).map(p => ({
            _id: p._id,
            name:
              (p as {name?: string}).name ||
              [p.patient_first_name, p.patient_middle_name, p.patient_last_name]
                .filter(Boolean)
                .join(' ') ||
              'Unnamed patient',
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
    }, 450);
    return () => clearTimeout(t);
  }, [patientQuery, visible, editingPackage, form.patient]);

  // Duplicate active package check for selected patient
  const selectedPatientId = form.patient?._id;
  useEffect(() => {
    if (!visible || editingPackage || !selectedPatientId) {
      setExistingActive(null);
      return;
    }
    let cancelled = false;
    listPackages({patient_id: selectedPatientId, status: 'ACTIVE', limit: 1})
      .then(res => {
        if (!cancelled) {
          setExistingActive(res.packages[0] || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setExistingActive(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [visible, editingPackage, selectedPatientId]);

  const formGross = sumItemRows(form.items);
  const formDiscount = round2(Number(form.discount_amount) || 0);
  const formNet = round2(formGross - formDiscount);
  const priceChanged =
    !!editingPackage && formNet !== editingPackage.net_amount;
  const formReceived = round2(Math.max(Number(form.received_amount) || 0, 0));
  const formBalanceAfter = round2(formNet - formReceived);

  // Clamp received_amount if formNet drops below the entered payment
  useEffect(() => {
    if (editingPackage || form.received_amount === '') {
      return;
    }
    const maxAllowed = Math.max(formNet, 0);
    if (Number(form.received_amount) > maxAllowed) {
      onChangeForm(f => ({
        ...f,
        received_amount: maxAllowed > 0 ? String(maxAllowed) : '',
      }));
    }
  }, [formNet, editingPackage, form.received_amount, onChangeForm]);

  const applyTemplate = (tplId: string) => {
    setTemplateDropdownOpen(false);
    const tpl = templateOptions.find(t => t._id === tplId);
    if (!tpl) {
      onChangeForm(f => ({...f, template_id: ''}));
      return;
    }
    onChangeForm(f => ({
      ...f,
      template_id: tpl._id,
      name: tpl.name,
      items: toItemRows(tpl.items),
      duration_days: tpl.duration_days
        ? String(tpl.duration_days)
        : f.duration_days,
    }));
  };

  const handleSubmit = async () => {
    if (!form.patient) {
      Alert.alert('Validation', 'Please select a patient.');
      return;
    }
    if (!form.name.trim()) {
      Alert.alert('Validation', 'Please enter a package name.');
      return;
    }
    const cleaned = cleanItemRows(form.items);
    if (cleaned.error) {
      Alert.alert('Validation', cleaned.error);
      return;
    }
    if (formDiscount < 0) {
      Alert.alert('Validation', 'Discount cannot be negative.');
      return;
    }
    if (formDiscount > formGross) {
      Alert.alert(
        'Validation',
        'Discount cannot be more than the package total.',
      );
      return;
    }
    if (formDiscount > 0 && !form.discount_reason.trim()) {
      Alert.alert('Validation', 'Please give a reason for the discount.');
      return;
    }
    if (editingPackage && formNet < (editingPackage.paid || 0)) {
      Alert.alert(
        'Validation',
        `Net payable (${formatINR(formNet)}) cannot be less than the amount already paid (${formatINR(editingPackage.paid)}).`,
      );
      return;
    }
    if (priceChanged && !form.revision_note.trim()) {
      Alert.alert(
        'Validation',
        'Please give a reason for changing the amount charged.',
      );
      return;
    }
    if (!editingPackage) {
      if (Number(form.received_amount) < 0) {
        Alert.alert('Validation', 'The received amount cannot be negative.');
        return;
      }
      if (formReceived > formNet) {
        Alert.alert(
          'Validation',
          'The received amount cannot be more than the net payable.',
        );
        return;
      }
    }

    const duration = form.duration_days.trim()
      ? Number(form.duration_days)
      : null;
    if (duration !== null && (!Number.isInteger(duration) || duration < 1)) {
      Alert.alert('Validation', 'Duration must be a whole number of days.');
      return;
    }

    setSaving(true);
    try {
      if (editingPackage) {
        const changes: Record<string, unknown> = {};
        if (form.name.trim() !== editingPackage.name) {
          changes.name = form.name.trim();
        }
        if (
          JSON.stringify(cleaned.items) !== JSON.stringify(editingPackage.items)
        ) {
          changes.items = cleaned.items;
        }
        if (formDiscount !== (editingPackage.discount_amount || 0)) {
          changes.discount_amount = formDiscount;
        }
        if (
          formDiscount > 0 &&
          form.discount_reason.trim() !== (editingPackage.discount_reason || '')
        ) {
          changes.discount_reason = form.discount_reason.trim();
        }
        if (duration !== (editingPackage.duration_days ?? null)) {
          changes.duration_days = duration;
        }
        if (
          editingPackage.start_date &&
          form.start_date !== toDateYMD(new Date(editingPackage.start_date))
        ) {
          changes.start_date = new Date(
            `${form.start_date}T00:00:00`,
          ).toISOString();
        }
        if (form.notes.trim() !== (editingPackage.notes || '')) {
          changes.notes = form.notes.trim();
        }

        if (!Object.keys(changes).length) {
          onClose();
          return;
        }
        if (priceChanged) {
          changes.revision_note = form.revision_note.trim();
        }
        await updatePackage(editingPackage._id, changes);
        onSaved(editingPackage._id);
      } else {
        await createPackage({
          patient_id: form.patient._id,
          template_id: form.template_id || undefined,
          name: form.name.trim(),
          items: cleaned.items,
          discount_amount: formDiscount,
          discount_reason:
            formDiscount > 0 ? form.discount_reason.trim() : undefined,
          duration_days: duration ?? undefined,
          start_date: new Date(`${form.start_date}T00:00:00`).toISOString(),
          notes: form.notes.trim() || undefined,
          received_payment:
            formReceived > 0
              ? {
                  amount: formReceived,
                  mode: form.received_mode,
                  purpose: form.received_purpose,
                  transaction_ref:
                    form.received_mode !== 'CASH'
                      ? form.received_ref.trim() || undefined
                      : undefined,
                }
              : undefined,
        });
        onSaved();
      }
    } catch (err) {
      Alert.alert('Error', extractPackageError(err, 'Failed to save package'));
    } finally {
      setSaving(false);
    }
  };

  const selectedTemplate = templateOptions.find(
    t => t._id === form.template_id,
  );
  const saveDisabled =
    saving ||
    !!existingActive ||
    (!editingPackage && formReceived > formNet) ||
    (!!editingPackage && formNet < (editingPackage.paid || 0));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent={false}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {editingPackage ? 'Edit Package' : 'Assign Package'}
            </Text>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* PATIENT PICKER */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                PATIENT <Text style={styles.required}>*</Text>
              </Text>
              {form.patient ? (
                <View style={styles.selectedPatient}>
                  <View style={styles.selectedPatientInfo}>
                    <Text style={styles.selectedPatientName}>
                      {form.patient.name}
                    </Text>
                    {(form.patient.phone ||
                      form.patient.email ||
                      form.patient.UHID) && (
                      <Text style={styles.selectedPatientMeta}>
                        {[
                          form.patient.phone,
                          form.patient.email,
                          form.patient.UHID,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    )}
                  </View>
                  {!editingPackage && (
                    <TouchableOpacity
                      onPress={() => {
                        setPatientQuery('');
                        setPatientResults([]);
                        onChangeForm(f => ({...f, patient: null}));
                      }}>
                      <Text style={styles.linkText}>Change</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : (
                <>
                  <View style={styles.searchBox}>
                    <MaterialCommunityIcons
                      name="magnify"
                      size={18}
                      color="#64748B"
                    />
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Search by Name, Phone number, Email"
                      placeholderTextColor="#94A3B8"
                      value={patientQuery}
                      onChangeText={setPatientQuery}
                    />
                  </View>
                  {searchingPatients && (
                    <Text style={styles.helperText}>Searching...</Text>
                  )}
                  {patientResults.length > 0 && (
                    <View style={styles.pickerList}>
                      {patientResults.map(p => (
                        <TouchableOpacity
                          key={p._id}
                          style={styles.pickerItem}
                          onPress={() => {
                            onChangeForm(f => ({...f, patient: p}));
                            setPatientResults([]);
                          }}>
                          <Text style={styles.pickerName}>{p.name}</Text>
                          <Text style={styles.pickerMeta}>
                            {[p.phone, p.email, p.UHID]
                              .filter(Boolean)
                              .join(' · ') || 'No details'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                  {!searchingPatients &&
                    patientQuery.trim().length >= 1 &&
                    patientResults.length === 0 && (
                      <Text style={styles.helperText}>No patients found.</Text>
                    )}
                </>
              )}
            </View>

            {/* EXISTING ACTIVE PACKAGE NOTICE */}
            {existingActive && (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>
                  This patient already has an active package (
                  <Text style={styles.boldText}>{existingActive.name}</Text>,{' '}
                  {formatINR(existingActive.net_amount)}). Edit or cancel that
                  one instead of assigning a new one.
                </Text>
                <TouchableOpacity
                  style={styles.noticeAction}
                  onPress={() => onEditExisting(existingActive)}>
                  <Text style={styles.linkText}>Edit the existing package</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* TEMPLATE PICKER (Create only) */}
            {!editingPackage && templateOptions.length > 0 && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>START FROM A TEMPLATE</Text>
                <TouchableOpacity
                  style={styles.selectButton}
                  onPress={() => setTemplateDropdownOpen(prev => !prev)}>
                  <Text style={styles.selectButtonText} numberOfLines={1}>
                    {selectedTemplate
                      ? `${selectedTemplate.name} — ${formatINR(selectedTemplate.total_amount)}`
                      : 'Custom package (no template)'}
                  </Text>
                  <MaterialCommunityIcons
                    name={templateDropdownOpen ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color="#64748B"
                  />
                </TouchableOpacity>
                {templateDropdownOpen && (
                  <View style={styles.pickerList}>
                    <TouchableOpacity
                      style={[
                        styles.pickerItem,
                        !form.template_id && styles.pickerItemSelected,
                      ]}
                      onPress={() => applyTemplate('')}>
                      <Text style={styles.pickerName}>
                        Custom package (no template)
                      </Text>
                    </TouchableOpacity>
                    {templateOptions.map(tpl => (
                      <TouchableOpacity
                        key={tpl._id}
                        style={[
                          styles.pickerItem,
                          form.template_id === tpl._id &&
                            styles.pickerItemSelected,
                        ]}
                        onPress={() => applyTemplate(tpl._id)}>
                        <Text style={styles.pickerName}>{tpl.name}</Text>
                        <Text style={styles.pickerMeta}>
                          {formatINR(tpl.total_amount)}
                          {tpl.duration_days
                            ? ` · ${tpl.duration_days} days`
                            : ''}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                <Text style={styles.helperText}>
                  Charges are copied to this patient and can be changed freely
                  without affecting the template.
                </Text>
              </View>
            )}

            {/* PACKAGE NAME */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                PACKAGE NAME <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 30-day Residential Programme"
                placeholderTextColor="#94A3B8"
                value={form.name}
                onChangeText={val => onChangeForm(f => ({...f, name: val}))}
              />
            </View>

            {/* CHARGES */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                CHARGES <Text style={styles.required}>*</Text>
              </Text>
              <ChargeItemsEditor
                rows={form.items}
                onChange={items => onChangeForm(f => ({...f, items}))}
              />
            </View>

            {/* DISCOUNT */}
            <View style={styles.rowTwo}>
              <View style={styles.halfCol}>
                <Text style={styles.label}>DISCOUNT (₹)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                  value={form.discount_amount}
                  onChangeText={val =>
                    onChangeForm(f => ({...f, discount_amount: val}))
                  }
                />
              </View>
              {formDiscount > 0 && (
                <View style={styles.halfCol}>
                  <Text style={styles.label}>
                    DISCOUNT REASON <Text style={styles.required}>*</Text>
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Staff referral"
                    placeholderTextColor="#94A3B8"
                    value={form.discount_reason}
                    onChangeText={val =>
                      onChangeForm(f => ({...f, discount_reason: val}))
                    }
                  />
                </View>
              )}
            </View>

            {/* AMOUNT RECEIVED NOW (OPTIONAL - Create mode only) */}
            {!editingPackage && (
              <View style={styles.receivedBox}>
                <Text style={styles.receivedTitle}>
                  AMOUNT RECEIVED NOW (OPTIONAL)
                </Text>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>RECEIVED (₹)</Text>
                  <TextInput
                    style={[
                      styles.input,
                      formNet <= 0 && styles.inputDisabled,
                    ]}
                    placeholder="0"
                    placeholderTextColor="#94A3B8"
                    keyboardType="decimal-pad"
                    editable={formNet > 0}
                    value={form.received_amount}
                    onChangeText={raw => {
                      if (raw === '') {
                        onChangeForm(f => ({...f, received_amount: ''}));
                        return;
                      }
                      const num = Number(raw);
                      const maxAllowed = Math.max(formNet, 0);
                      onChangeForm(f => ({
                        ...f,
                        received_amount:
                          Number.isFinite(num) && num > maxAllowed
                            ? String(maxAllowed)
                            : raw,
                      }));
                    }}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>PAYMENT MODE</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsRow}>
                    {MODES.map(m => {
                      const active = form.received_mode === m;
                      return (
                        <TouchableOpacity
                          key={m}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() =>
                            onChangeForm(f => ({...f, received_mode: m}))
                          }>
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
                  </ScrollView>
                </View>

                {formReceived > 0 && (
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>TOWARDS</Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.chipsRow}>
                        {PURPOSES.map(p => {
                          const active = form.received_purpose === p;
                          return (
                            <TouchableOpacity
                              key={p}
                              style={[styles.chip, active && styles.chipActive]}
                              onPress={() =>
                                onChangeForm(f => ({...f, received_purpose: p}))
                              }>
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
                      </ScrollView>
                    </View>

                    {form.received_mode !== 'CASH' && (
                      <View style={styles.fieldGroup}>
                        <Text style={styles.label}>REFERENCE NO.</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="UPI ref, card slip no., cheque no."
                          placeholderTextColor="#94A3B8"
                          value={form.received_ref}
                          onChangeText={val =>
                            onChangeForm(f => ({...f, received_ref: val}))
                          }
                        />
                      </View>
                    )}
                  </>
                )}

                {formReceived > formNet && formNet >= 0 && (
                  <Text style={styles.warnText}>
                    The received amount cannot be more than the net payable.
                  </Text>
                )}

                <Text style={styles.helperText}>
                  Saved as a payment with its own receipt number, and it shows
                  up in Payments.
                </Text>
              </View>
            )}

            {/* SUMMARY */}
            <View style={styles.summaryBox}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Package total</Text>
                <Text style={styles.summaryValue}>{formatINR(formGross)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Discount</Text>
                <Text style={styles.summaryValue}>
                  - {formatINR(formDiscount)}
                </Text>
              </View>
              <View style={[styles.summaryRow, styles.summaryTotalRow]}>
                <Text style={styles.summaryTotalLabel}>
                  Net payable by patient
                </Text>
                <Text
                  style={[
                    styles.summaryTotalValue,
                    formNet < 0 && styles.warnTextInline,
                  ]}>
                  {formatINR(formNet)}
                </Text>
              </View>
              {!editingPackage && formReceived > 0 && (
                <>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>Received now</Text>
                    <Text style={styles.summaryValue}>
                      - {formatINR(formReceived)}
                    </Text>
                  </View>
                  <View style={[styles.summaryRow, styles.summaryTotalRow]}>
                    <Text style={styles.summaryTotalLabel}>
                      Balance due after receipt
                    </Text>
                    <Text
                      style={[
                        styles.summaryTotalValue,
                        formBalanceAfter > 0
                          ? styles.balanceDue
                          : styles.balanceClear,
                      ]}>
                      {formatINR(formBalanceAfter)}
                    </Text>
                  </View>
                </>
              )}
            </View>

            {editingPackage && formNet < (editingPackage.paid || 0) && (
              <Text style={styles.warnText}>
                Net payable cannot be less than the amount already paid (
                {formatINR(editingPackage.paid)}).
              </Text>
            )}
            {editingPackage && (
              <Text style={styles.helperText}>
                To record payments for this patient, use the Payments page.
              </Text>
            )}

            {/* DURATION & START DATE */}
            <View style={styles.rowTwo}>
              <View style={styles.halfCol}>
                <Text style={styles.label}>DURATION (DAYS)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 30"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  value={form.duration_days}
                  onChangeText={val =>
                    onChangeForm(f => ({...f, duration_days: val}))
                  }
                />
              </View>
              <View style={styles.halfCol}>
                <Text style={styles.label}>START DATE</Text>
                <TouchableOpacity
                  style={styles.dateButton}
                  onPress={onOpenCalendar}>
                  <Text style={styles.dateButtonText}>{form.start_date}</Text>
                  <MaterialCommunityIcons
                    name="calendar-outline"
                    size={18}
                    color="#0D6E7A"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* NOTES */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>NOTES</Text>
              <TextInput
                style={[styles.input, styles.textarea]}
                placeholder="Payment terms, family agreements, anything the accounts team should know"
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                value={form.notes}
                onChangeText={val => onChangeForm(f => ({...f, notes: val}))}
              />
            </View>

            {/* REVISION NOTE (Edit mode when price changes) */}
            {priceChanged && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>
                  REASON FOR CHANGING THE AMOUNT{' '}
                  <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Room upgraded, extended stay"
                  placeholderTextColor="#94A3B8"
                  value={form.revision_note}
                  onChangeText={val =>
                    onChangeForm(f => ({...f, revision_note: val}))
                  }
                />
                <Text style={styles.helperText}>
                  Amount changes from {formatINR(editingPackage?.net_amount)} to{' '}
                  {formatINR(formNet)} and is kept in the package history.
                </Text>
              </View>
            )}
          </ScrollView>

          <View
            style={[
              styles.footer,
              {paddingBottom: bottomInset + 14},
            ]}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onClose}
              disabled={saving}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saveDisabled && styles.btnDisabled]}
              onPress={handleSubmit}
              disabled={saveDisabled}>
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveText}>Save Package</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    flexShrink: 1,
  },
  bodyContent: {
    padding: 20,
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    letterSpacing: 0.4,
  },
  required: {
    color: '#EF4444',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  inputDisabled: {
    backgroundColor: '#F1F5F9',
    color: '#94A3B8',
  },
  textarea: {
    minHeight: 76,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#0D6E7A',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  selectedPatient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#F8FAFC',
    gap: 10,
  },
  selectedPatientInfo: {
    flex: 1,
  },
  selectedPatientName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  selectedPatientMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  pickerList: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  pickerItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  pickerItemSelected: {
    backgroundColor: '#F0FDFA',
  },
  pickerName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  pickerMeta: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  noticeBox: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 18,
    color: '#92400E',
  },
  boldText: {
    fontWeight: '700',
  },
  noticeAction: {
    alignSelf: 'flex-start',
  },
  selectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
  },
  selectButtonText: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingRight: 8,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  halfCol: {
    flex: 1,
    gap: 6,
  },
  receivedBox: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  receivedTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0D6E7A',
    letterSpacing: 0.4,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  chipActive: {
    backgroundColor: '#0D6E7A',
    borderColor: '#0D6E7A',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextActive: {
    color: '#FFFFFF',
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
  },
  summaryLabel: {
    fontSize: 13,
    color: '#475569',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  summaryTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
    marginTop: 2,
  },
  summaryTotalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  summaryTotalValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  balanceDue: {
    color: '#C2410C',
  },
  balanceClear: {
    color: '#15803D',
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  dateButtonText: {
    fontSize: 14,
    color: '#0F172A',
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
  },
  warnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#DC2626',
  },
  warnTextInline: {
    color: '#DC2626',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  saveBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#0D6E7A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.55,
  },
});
