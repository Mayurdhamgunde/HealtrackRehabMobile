import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useNavigation, useRoute} from '@react-navigation/native';
import type {RouteProp} from '@react-navigation/native';
import BackTopTab from '@/components/common/BackTopTab';
import {
  createPatientPrescription,
  getPrescriptionTemplates,
  templateToMedicineItems,
  type MedicineItem,
  type PrescriptionTemplate,
} from '@/features/medicines/api/medicinesRepository';
import type {RootStackParamList} from '@/app/navigation/types';

const ROUTES = ['Oral', 'IV', 'IM', 'Topical', 'Sublingual', 'Inhalation'];
const FREQUENCIES = ['1-0-1', '1-0-0', '0-0-1', '1-1-1', 'TDS', 'BD', 'SOS', 'Stat'];

export default function CreatePrescriptionScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootStackParamList, 'CreatePrescription'>>();
  const {patientId, patientName, appointmentId} = route.params;

  // Vitals
  const [weight, setWeight] = useState('68');
  const [bp, setBp] = useState('120/80');
  const [prescriptionNotes, setPrescriptionNotes] = useState('');

  // Medicines
  const [medicines, setMedicines] = useState<MedicineItem[]>([
    {
      medicineName: '',
      strength: '',
      route: 'Oral',
      frequency: '1-0-1',
      duration: '7 days',
      quantity: '14 tabs',
    },
  ]);

  // Templates
  const [templates, setTemplates] = useState<PrescriptionTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);

  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadTemplates = useCallback(async () => {
    try {
      setLoadingTemplates(true);
      const list = await getPrescriptionTemplates();
      setTemplates(list);
    } catch (err) {
      console.warn('Error fetching prescription templates:', err);
    } finally {
      setLoadingTemplates(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleApplyTemplate = (tmpl: PrescriptionTemplate) => {
    setSelectedTemplateId(tmpl._id);
    const mapped = templateToMedicineItems(tmpl);
    if (mapped.length > 0) {
      setMedicines(mapped);
    }
    if (tmpl.notes) {
      setPrescriptionNotes(tmpl.notes);
    }
  };

  const updateMedicineField = (
    index: number,
    field: keyof MedicineItem,
    val: string,
  ) => {
    setMedicines(prev => {
      const copy = [...prev];
      copy[index] = {...copy[index], [field]: val};
      return copy;
    });
  };

  const addMedicineRow = () => {
    setMedicines(prev => [
      ...prev,
      {
        medicineName: '',
        strength: '',
        route: 'Oral',
        frequency: '1-0-1',
        duration: '7 days',
        quantity: '',
      },
    ]);
  };

  const removeMedicineRow = (index: number) => {
    if (medicines.length <= 1) {
      Alert.alert('Notice', 'A prescription must contain at least 1 medication.');
      return;
    }
    setMedicines(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async () => {
    const validMeds = medicines.filter(m => m.medicineName.trim().length > 0);
    if (validMeds.length === 0) {
      Alert.alert('Required Field', 'Please enter at least 1 medicine name.');
      return;
    }

    const payload = {
      patientId,
      appointmentId: appointmentId || null,
      prescriptionDate: new Date().toISOString(),
      vitals: {
        weight,
        bp,
      },
      medicines: validMeds,
      notes: prescriptionNotes,
    };

    try {
      setSubmitting(true);
      await createPatientPrescription(patientId, payload);
      Alert.alert(
        'Prescription Saved',
        `Successfully issued prescription for ${patientName || 'patient'} with ${validMeds.length} medications.`,
        [{text: 'OK', onPress: () => navigation.goBack()}],
      );
    } catch (err: any) {
      const msg =
        err?.response?.data?.msg ||
        err?.response?.data?.error ||
        'Failed to save prescription.';
      Alert.alert('Error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <BackTopTab screenName="Issue Prescription" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Patient & Date Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Patient & Clinical Vitals</Text>
          <View style={styles.patientInfoRow}>
            <MaterialCommunityIcons name="account" size={20} color="#007B8E" />
            <Text style={styles.patientNameText}>
              {patientName || 'Patient'}
            </Text>
            <Text style={styles.patientIdText}>ID: {patientId}</Text>
          </View>

          {/* Vitals Ribbon */}
          <View style={styles.vitalsRow}>
            <View style={styles.vitalBox}>
              <Text style={styles.vitalLabel}>Weight (kg)</Text>
              <TextInput
                style={styles.vitalInput}
                value={weight}
                onChangeText={setWeight}
                keyboardType="numeric"
                placeholder="68"
                placeholderTextColor="#777777"
              />
            </View>

            <View style={styles.vitalBox}>
              <Text style={styles.vitalLabel}>Blood Pressure</Text>
              <TextInput
                style={styles.vitalInput}
                value={bp}
                onChangeText={setBp}
                placeholder="120/80"
                placeholderTextColor="#777777"
              />
            </View>
          </View>
        </View>

        {/* Quick Clinical Template Selector */}
        {templates.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Apply Prescription Bundle</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.templatesRow}>
                {templates.map(tmpl => {
                  const isSelected = selectedTemplateId === tmpl._id;
                  return (
                    <TouchableOpacity
                      key={tmpl._id}
                      style={[
                        styles.templateChip,
                        isSelected && styles.templateChipSelected,
                      ]}
                      onPress={() => handleApplyTemplate(tmpl)}>
                      <MaterialCommunityIcons
                        name="clipboard-pulse-outline"
                        size={16}
                        color={isSelected ? '#007B8E' : '#A0AEC0'}
                      />
                      <Text
                        style={[
                          styles.templateChipText,
                          isSelected && styles.templateChipTextSelected,
                        ]}>
                        {tmpl.template_name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
            {loadingTemplates && (
              <ActivityIndicator size="small" color="#007B8E" />
            )}
          </View>
        )}

        {/* Medicines List Header */}
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Prescribed Medications</Text>
          <TouchableOpacity
            style={styles.addRowBtn}
            activeOpacity={0.8}
            onPress={addMedicineRow}>
            <MaterialCommunityIcons name="plus" size={16} color="#007B8E" />
            <Text style={styles.addRowBtnText}>Add Row</Text>
          </TouchableOpacity>
        </View>

        {/* Medicine Cards */}
        {medicines.map((med, index) => (
          <View key={index} style={styles.card}>
            <View style={styles.medCardHeader}>
              <Text style={styles.medCardNumber}>Medication #{index + 1}</Text>
              {medicines.length > 1 && (
                <TouchableOpacity onPress={() => removeMedicineRow(index)}>
                  <MaterialCommunityIcons
                    name="close-circle-outline"
                    size={20}
                    color="#EF4444"
                  />
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.fieldLabel}>Drug / Medicine Name *</Text>
            <TextInput
              style={styles.input}
              value={med.medicineName}
              onChangeText={val =>
                updateMedicineField(index, 'medicineName', val)
              }
              placeholder="e.g. Paracetamol, Acamprosate..."
              placeholderTextColor="#777777"
            />

            <View style={styles.dualRow}>
              <View style={styles.dualBox}>
                <Text style={styles.fieldLabel}>Strength</Text>
                <TextInput
                  style={styles.input}
                  value={med.strength}
                  onChangeText={val =>
                    updateMedicineField(index, 'strength', val)
                  }
                  placeholder="e.g. 500mg"
                  placeholderTextColor="#777777"
                />
              </View>

              <View style={styles.dualBox}>
                <Text style={styles.fieldLabel}>Route</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.miniChipsRow}>
                    {ROUTES.slice(0, 3).map(r => (
                      <TouchableOpacity
                        key={r}
                        style={[
                          styles.miniChip,
                          med.route === r && styles.miniChipSelected,
                        ]}
                        onPress={() => updateMedicineField(index, 'route', r)}>
                        <Text
                          style={[
                            styles.miniChipText,
                            med.route === r && styles.miniChipTextSelected,
                          ]}>
                          {r}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>
            </View>

            {/* Frequency Selection */}
            <Text style={styles.fieldLabel}>Frequency (Dosage Schedule)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.miniChipsRow}>
                {FREQUENCIES.map(freq => (
                  <TouchableOpacity
                    key={freq}
                    style={[
                      styles.miniChip,
                      med.frequency === freq && styles.miniChipSelected,
                    ]}
                    onPress={() =>
                      updateMedicineField(index, 'frequency', freq)
                    }>
                    <Text
                      style={[
                        styles.miniChipText,
                        med.frequency === freq && styles.miniChipTextSelected,
                      ]}>
                      {freq}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.dualRow}>
              <View style={styles.dualBox}>
                <Text style={styles.fieldLabel}>Duration</Text>
                <TextInput
                  style={styles.input}
                  value={med.duration}
                  onChangeText={val =>
                    updateMedicineField(index, 'duration', val)
                  }
                  placeholder="e.g. 5 days"
                  placeholderTextColor="#777777"
                />
              </View>

              <View style={styles.dualBox}>
                <Text style={styles.fieldLabel}>Quantity</Text>
                <TextInput
                  style={styles.input}
                  value={med.quantity}
                  onChangeText={val =>
                    updateMedicineField(index, 'quantity', val)
                  }
                  placeholder="e.g. 10 tabs"
                  placeholderTextColor="#777777"
                />
              </View>
            </View>
          </View>
        ))}

        {/* Clinical Instructions Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Doctor Notes & Instructions</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={prescriptionNotes}
            onChangeText={setPrescriptionNotes}
            placeholder="Special warnings, dietary advice, follow-up instructions..."
            placeholderTextColor="#777777"
            multiline
            numberOfLines={4}
          />
        </View>

        {/* Submit Button */}
        <TouchableOpacity
          style={styles.submitBtn}
          activeOpacity={0.8}
          disabled={submitting}
          onPress={handleSubmit}>
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <View style={styles.submitBtnRow}>
              <MaterialCommunityIcons
                name="clipboard-check"
                size={22}
                color="#FFFFFF"
              />
              <Text style={styles.submitBtnText}>Issue Digital Prescription</Text>
            </View>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#007B8E',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
  },
  card: {
    backgroundColor: '#1E1E1E',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 12,
  },
  patientInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    gap: 8,
  },
  patientNameText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFFFFF',
    flex: 1,
  },
  patientIdText: {
    fontSize: 12,
    color: '#007B8E',
  },
  vitalsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  vitalBox: {
    flex: 1,
  },
  vitalLabel: {
    fontSize: 12,
    color: '#A0AEC0',
    marginBottom: 4,
  },
  vitalInput: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#3D3D3D',
  },
  templatesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  templateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2A2A2A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#3D3D3D',
    gap: 6,
  },
  templateChipSelected: {
    borderColor: '#007B8E',
    backgroundColor: '#13353A',
  },
  templateChipText: {
    fontSize: 12,
    color: '#A0AEC0',
  },
  templateChipTextSelected: {
    color: '#007B8E',
    fontWeight: 'bold',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#007B8E',
  },
  addRowBtnText: {
    fontSize: 12,
    color: '#007B8E',
    fontWeight: 'bold',
  },
  medCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  medCardNumber: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#007B8E',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#A0AEC0',
    marginTop: 8,
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#2A2A2A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#3D3D3D',
  },
  dualRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dualBox: {
    flex: 1,
  },
  miniChipsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 2,
    marginBottom: 4,
  },
  miniChip: {
    backgroundColor: '#2A2A2A',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#3D3D3D',
  },
  miniChipSelected: {
    backgroundColor: '#13353A',
    borderColor: '#007B8E',
  },
  miniChipText: {
    fontSize: 11,
    color: '#A0AEC0',
  },
  miniChipTextSelected: {
    color: '#007B8E',
    fontWeight: 'bold',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  submitBtn: {
    backgroundColor: '#007B8E',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#00A3BC',
  },
  submitBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
});

