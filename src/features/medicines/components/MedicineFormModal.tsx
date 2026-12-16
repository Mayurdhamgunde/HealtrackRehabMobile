/**
 * MedicineFormModal
 *
 * Add or Edit a medicine in the clinic formulary (`POST /drug/create` or
 * `PUT /update/drug/:id`), matching Web `MedicineMaster.tsx` and Backend `drugSchema.js`.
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
import {
  DRUG_TYPES,
  MEAL_TIMINGS,
  createDrug,
  extractMedicineError,
  updateDrug,
  type DrugItem,
} from '../api/medicinesRepository';

interface MedicineFormModalProps {
  visible: boolean;
  editingDrug: DrugItem | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function MedicineFormModal({
  visible,
  editingDrug,
  onClose,
  onSaved,
}: MedicineFormModalProps) {
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;

  const [drugName, setDrugName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [strength, setStrength] = useState('');
  const [mealTiming, setMealTiming] = useState<string>('After Lunch');
  const [drugType, setDrugType] = useState<string>('Tablet');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }
    if (editingDrug) {
      setDrugName(editingDrug.drug_name || '');
      setGenericName(editingDrug.generic_name || '');
      setStrength(editingDrug.strength || '');
      setMealTiming(
        MEAL_TIMINGS.includes(editingDrug.meal_timing as any)
          ? (editingDrug.meal_timing as string)
          : 'After Lunch',
      );
      setDrugType(
        DRUG_TYPES.includes(editingDrug.drug_type as any)
          ? editingDrug.drug_type
          : 'Tablet',
      );
    } else {
      setDrugName('');
      setGenericName('');
      setStrength('');
      setMealTiming('After Lunch');
      setDrugType('Tablet');
    }
  }, [visible, editingDrug]);

  const handleSubmit = async () => {
    if (!drugName.trim() || !genericName.trim()) {
      Alert.alert(
        'Validation',
        'Brand Name and Generic Molecule are required.',
      );
      return;
    }
    setSaving(true);
    try {
      const payload = {
        drug_name: drugName.trim(),
        generic_name: genericName.trim(),
        drug_type: drugType,
        strength: strength.trim(),
        meal_timing: mealTiming,
      };
      if (editingDrug) {
        await updateDrug(editingDrug._id, payload);
      } else {
        await createDrug(payload);
      }
      onSaved();
    } catch (err) {
      Alert.alert('Error', extractMedicineError(err, 'Failed to save medicine'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent={false}
      onRequestClose={() => {
        if (!saving) {
          onClose();
        }
      }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={() => {
            if (!saving) {
              onClose();
            }
          }}
        />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {editingDrug ? 'Edit Medicine' : 'Add New Medicine'}
            </Text>
            <TouchableOpacity
              style={styles.closeBtn}
              disabled={saving}
              onPress={onClose}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                BRAND NAME <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Paracetamol"
                placeholderTextColor="#94A3B8"
                value={drugName}
                onChangeText={setDrugName}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                GENERIC MOLECULE <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Acetaminophen"
                placeholderTextColor="#94A3B8"
                value={genericName}
                onChangeText={setGenericName}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>STRENGTH</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 500mg"
                placeholderTextColor="#94A3B8"
                value={strength}
                onChangeText={setStrength}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>MEAL TIMING</Text>
              <View style={styles.toggleRow}>
                {MEAL_TIMINGS.map(timing => {
                  const active = mealTiming === timing;
                  return (
                    <TouchableOpacity
                      key={timing}
                      style={[
                        styles.toggleBtn,
                        active && styles.toggleBtnActive,
                      ]}
                      onPress={() => setMealTiming(timing)}>
                      <Text
                        style={[
                          styles.toggleText,
                          active && styles.toggleTextActive,
                        ]}>
                        {timing}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>MEDICINE TYPE</Text>
              <View style={styles.chipsWrap}>
                {DRUG_TYPES.map(type => {
                  const active = drugType === type;
                  return (
                    <TouchableOpacity
                      key={type}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setDrugType(type)}>
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}>
                        {type}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <View style={[styles.footer, {paddingBottom: bottomInset + 14}]}>
            <TouchableOpacity
              style={styles.cancelBtn}
              disabled={saving}
              onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && styles.btnDisabled]}
              disabled={saving}
              onPress={handleSubmit}>
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveText}>Save Medicine</Text>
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
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnActive: {
    backgroundColor: '#FFFFFF',
    elevation: 1,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  toggleTextActive: {
    color: '#0D6E7A',
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  chipActive: {
    borderColor: '#0D6E7A',
    backgroundColor: '#0D6E7A',
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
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

