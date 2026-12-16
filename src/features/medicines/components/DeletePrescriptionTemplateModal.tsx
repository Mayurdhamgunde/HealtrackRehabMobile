/**
 * DeletePrescriptionTemplateModal
 *
 * Confirmation dialog matching Web `PrescriptionTemplateMaster.tsx` to remove
 * an organization prescription template (`DELETE /prescription-templates/:id`).
 */
import React, {useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  deletePrescriptionTemplate,
  extractMedicineError,
  type PrescriptionTemplate,
} from '../api/medicinesRepository';

interface DeletePrescriptionTemplateModalProps {
  visible: boolean;
  template: PrescriptionTemplate | null;
  onClose: () => void;
  onDeleted: () => void;
}

export default function DeletePrescriptionTemplateModal({
  visible,
  template,
  onClose,
  onDeleted,
}: DeletePrescriptionTemplateModalProps) {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!template) {
      return;
    }
    setDeleting(true);
    try {
      await deletePrescriptionTemplate(template._id);
      onDeleted();
    } catch (err) {
      Alert.alert(
        'Error',
        extractMedicineError(err, 'Failed to delete template.'),
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent={false}
      onRequestClose={() => {
        if (!deleting) {
          onClose();
        }
      }}>
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={() => {
            if (!deleting) {
              onClose();
            }
          }}
        />
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={30}
              color="#EF4444"
            />
          </View>
          <Text style={styles.title}>Are you sure you want to delete?</Text>
          <Text style={styles.subtitle}>
            You are about to delete the template{' '}
            <Text style={styles.boldText}>
              &ldquo;{template?.template_name}&rdquo;
            </Text>
            . This action cannot be undone.
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onClose}
              disabled={deleting}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.deleteBtn, deleting && styles.btnDisabled]}
              onPress={handleConfirm}
              disabled={deleting}>
              {deleting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.deleteText}>Delete this template</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    elevation: 8,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 18,
  },
  boldText: {
    fontWeight: '700',
    color: '#0F172A',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  deleteBtn: {
    flex: 1.3,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.55,
  },
});

