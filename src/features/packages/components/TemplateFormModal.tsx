/**
 * TemplateFormModal
 *
 * Create or edit a reusable Package Template (name, description, default
 * duration, itemized charges, and active availability toggle).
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
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {formatINR} from '@/features/payments/api/paymentsRepository';
import {
  cleanItemRows,
  createPackageTemplate,
  extractPackageError,
  sumItemRows,
  toItemRows,
  updatePackageTemplate,
  type ItemRow,
  type PackageTemplate,
} from '../api/packagesRepository';
import ChargeItemsEditor from './ChargeItemsEditor';

interface TemplateFormModalProps {
  visible: boolean;
  editingTemplate: PackageTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function TemplateFormModal({
  visible,
  editingTemplate,
  onClose,
  onSaved,
}: TemplateFormModalProps) {
  const insets = useSafeAreaInsets();
  const bottomInset =
    insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 48 : 16;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [durationDays, setDurationDays] = useState('');
  const [items, setItems] = useState<ItemRow[]>([{name: '', amount: ''}]);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }
    if (editingTemplate) {
      setName(editingTemplate.name);
      setDescription(editingTemplate.description || '');
      setDurationDays(
        editingTemplate.duration_days
          ? String(editingTemplate.duration_days)
          : '',
      );
      setItems(toItemRows(editingTemplate.items));
      setIsActive(editingTemplate.is_active);
    } else {
      setName('');
      setDescription('');
      setDurationDays('');
      setItems([{name: '', amount: ''}]);
      setIsActive(true);
    }
  }, [visible, editingTemplate]);

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert('Validation', 'Please enter a template name.');
      return;
    }
    const cleaned = cleanItemRows(items);
    if (cleaned.error) {
      Alert.alert('Validation', cleaned.error);
      return;
    }
    const duration = durationDays.trim() ? Number(durationDays) : null;
    if (duration !== null && (!Number.isInteger(duration) || duration < 1)) {
      Alert.alert('Validation', 'Duration must be a whole number of days.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        duration_days: duration,
        items: cleaned.items,
        is_active: isActive,
      };
      if (editingTemplate) {
        await updatePackageTemplate(editingTemplate._id, payload);
      } else {
        await createPackageTemplate(payload);
      }
      onSaved();
    } catch (err) {
      Alert.alert('Error', extractPackageError(err, 'Failed to save template'));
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
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {editingTemplate ? 'Edit Template' : 'New Package Template'}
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
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                TEMPLATE NAME <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 30-day Residential Programme"
                placeholderTextColor="#94A3B8"
                value={name}
                onChangeText={setName}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>DESCRIPTION</Text>
              <TextInput
                style={styles.input}
                placeholder="Short note shown to staff"
                placeholderTextColor="#94A3B8"
                value={description}
                onChangeText={setDescription}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>DEFAULT DURATION (DAYS)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 30"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                value={durationDays}
                onChangeText={setDurationDays}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                CHARGES <Text style={styles.required}>*</Text>
              </Text>
              <ChargeItemsEditor rows={items} onChange={setItems} />
            </View>

            <View style={styles.totalBox}>
              <Text style={styles.totalLabel}>Template total</Text>
              <Text style={styles.totalValue}>
                {formatINR(sumItemRows(items))}
              </Text>
            </View>

            <View style={styles.switchRow}>
              <Switch
                value={isActive}
                onValueChange={setIsActive}
                trackColor={{false: '#CBD5E1', true: '#99F6E4'}}
                thumbColor={isActive ? '#0D6E7A' : '#F8FAFC'}
              />
              <Text style={styles.switchLabel}>
                Active (available when assigning packages)
              </Text>
            </View>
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
              style={[styles.saveBtn, saving && styles.btnDisabled]}
              onPress={handleSubmit}
              disabled={saving}>
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveText}>Save Template</Text>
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
  totalBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  totalValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0D6E7A',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  switchLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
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
