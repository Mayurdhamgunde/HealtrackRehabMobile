/**
 * CancelPackageModal
 *
 * Confirmation dialog to cancel an ACTIVE patient package with a required reason.
 * Packages are cancelled, never deleted; recorded payments remain intact.
 */
import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  cancelPackage,
  extractPackageError,
  type PatientPackage,
} from '../api/packagesRepository';

interface CancelPackageModalProps {
  visible: boolean;
  pkg: PatientPackage | null;
  onClose: () => void;
  onCancelled: (pkgId: string) => void;
}

export default function CancelPackageModal({
  visible,
  pkg,
  onClose,
  onCancelled,
}: CancelPackageModalProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setReason('');
    }
  }, [visible, pkg?._id]);

  const handleConfirm = async () => {
    if (!pkg) {
      return;
    }
    if (!reason.trim()) {
      Alert.alert(
        'Reason Required',
        'A reason is required to cancel a package.',
      );
      return;
    }
    setSubmitting(true);
    try {
      await cancelPackage(pkg._id, reason.trim());
      onCancelled(pkg._id);
    } catch (err) {
      Alert.alert('Error', extractPackageError(err, 'Failed to cancel package'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent={false}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={30}
              color="#EF4444"
            />
          </View>
          <Text style={styles.title}>Cancel this package?</Text>
          <Text style={styles.subtitle}>
            <Text style={styles.boldText}>"{pkg?.name}"</Text> will be marked
            cancelled and no longer counted as billed. Any payments already
            recorded are kept. You can then assign a new package to this
            patient.
          </Text>

          <TextInput
            style={styles.textarea}
            placeholder="Reason for cancelling (required)"
            placeholderTextColor="#94A3B8"
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            value={reason}
            onChangeText={setReason}
          />

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.keepBtn}
              onPress={onClose}
              disabled={submitting}>
              <Text style={styles.keepBtnText}>Keep package</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                (!reason.trim() || submitting) && styles.btnDisabled,
              ]}
              onPress={handleConfirm}
              disabled={!reason.trim() || submitting}>
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.cancelBtnText}>Cancel package</Text>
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
    maxWidth: 420,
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
    marginBottom: 16,
  },
  boldText: {
    fontWeight: '700',
    color: '#0F172A',
  },
  textarea: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    minHeight: 84,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    marginBottom: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  keepBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  keepBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.55,
  },
});
