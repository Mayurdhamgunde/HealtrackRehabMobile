import React, {useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {Patient} from '../api/patientRepository';

interface PatientCompleteInfoTabProps {
  patient: Patient;
}

interface FieldTileProps {
  label: string;
  value?: string | null;
  fullWidth?: boolean;
}

function formatDateDisplay(dateStr?: string): string {
  if (!dateStr) return 'N/A';
  try {
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return 'N/A';
    return parsed.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'N/A';
  }
}

function formatAnnualIncome(income?: string | number | null): string {
  if (income === null || income === undefined) return 'N/A';
  const trimmed = String(income).trim();
  if (!trimmed) return 'N/A';
  return trimmed.startsWith('₹') ? trimmed : `₹${trimmed}`;
}

function FieldTile({label, value, fullWidth}: FieldTileProps) {
  const displayValue = value && value.trim() ? value.trim() : 'N/A';
  const isEmpty = displayValue === 'N/A';

  return (
    <View style={[styles.tile, !fullWidth && styles.tileHalf]}>
      <Text style={styles.tileLabel} numberOfLines={2}>
        {label}
      </Text>
      <Text
        style={[styles.tileValue, isEmpty && styles.tileValueMuted]}
        selectable>
        {displayValue}
      </Text>
    </View>
  );
}

export default function PatientCompleteInfoTab({
  patient,
}: PatientCompleteInfoTabProps) {
  const insets = useSafeAreaInsets();
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  const resolvedGender = patient.gender || patient.patient_gender || 'N/A';
  const resolvedBloodGroup =
    patient.patient_bloodGroup ||
    patient.patient_blood_group ||
    patient.blood_group ||
    'N/A';
  const resolvedMaritalStatus =
    patient.marital_status || patient.patient_marital_status || 'N/A';

  const idCardLabel = `IDENTITY CARD (${patient.identity_card?.type || 'N/A'})`;
  const primaryGuardianLabel =
    patient.guardian_relation?.trim() || 'Primary Guardian Contact';
  const secondaryGuardianLabel =
    patient.guardian_relation_2?.trim() || 'Secondary Guardian Contact';
  const priorTreatmentText =
    patient.prior_treatment?.trim() || 'No prior treatment history provided.';

  return (
    <View>
      {/* Card 1: Extended Demographics */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Extended Demographics</Text>
          <MaterialCommunityIcons
            name="account-edit-outline"
            size={18}
            color="#94A3B8"
          />
        </View>

        <View style={styles.rowsContainer}>
          <View style={styles.twoColRow}>
            <FieldTile
              label="DATE OF BIRTH"
              value={formatDateDisplay(patient.date_of_birth)}
            />
            <FieldTile label="GENDER" value={resolvedGender} />
          </View>
          <View style={styles.twoColRow}>
            <FieldTile label="BLOOD GROUP" value={resolvedBloodGroup} />
            <FieldTile label="MARITAL STATUS" value={resolvedMaritalStatus} />
          </View>
          <View style={styles.twoColRow}>
            <FieldTile label="EDUCATION" value={patient.education} />
            <FieldTile label="OCCUPATION" value={patient.occupation} />
          </View>
          <View style={styles.twoColRow}>
            <FieldTile label="CASTE/CATEGORY" value={patient.caste} />
            <FieldTile
              label="ANNUAL INCOME"
              value={formatAnnualIncome(patient.annual_income)}
            />
          </View>
        </View>
      </View>

      {/* Card 2: Legal & Witness */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Legal & Witness</Text>
          <MaterialCommunityIcons
            name="shield-account-outline"
            size={18}
            color="#94A3B8"
          />
        </View>

        <View style={styles.rowsContainer}>
          <FieldTile
            label={idCardLabel}
            value={patient.identity_card?.number}
            fullWidth
          />
          <View style={styles.twoColRow}>
            <FieldTile label="WITNESS NAME" value={patient.witness_name} />
            <FieldTile
              label="WITNESS RELATIONSHIP"
              value={patient.witness_relationship}
            />
          </View>

          {patient.witness_photo_url ? (
            <TouchableOpacity
              style={styles.witnessPhotoTile}
              activeOpacity={0.8}
              onPress={() => {
                setPhotoLoading(true);
                setPhotoFailed(false);
                setPhotoPreviewOpen(true);
              }}>
              <Image
                source={{uri: patient.witness_photo_url}}
                style={styles.witnessThumb}
                resizeMode="cover"
              />
              <View style={styles.witnessPhotoInfo}>
                <Text style={styles.tileLabel}>WITNESS PHOTO</Text>
                <Text style={styles.witnessTapHint}>Tap to view full photo</Text>
              </View>
              <MaterialCommunityIcons
                name="magnify-plus-outline"
                size={18}
                color="#007B8E"
              />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Card 3: Additional Contact & Context */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Additional Contact & Context</Text>
          <MaterialCommunityIcons
            name="card-account-phone-outline"
            size={18}
            color="#94A3B8"
          />
        </View>

        <View style={styles.rowsContainer}>
          <View style={styles.twoColRow}>
            <FieldTile
              label={primaryGuardianLabel}
              value={patient.guardian_phone}
            />
            <FieldTile
              label={secondaryGuardianLabel}
              value={patient.guardian_phone_2}
            />
          </View>
          <FieldTile
            label="FACILITY LOCATION"
            value={patient.location_name}
            fullWidth
          />
          <View style={styles.tile}>
            <Text style={styles.tileLabel}>
              PRIOR TREATMENT / MEDICAL CONTEXT
            </Text>
            <Text
              style={[
                styles.contextValue,
                !patient.prior_treatment?.trim() && styles.tileValueMuted,
              ]}
              selectable>
              {priorTreatmentText}
            </Text>
          </View>
        </View>
      </View>

      {/* Witness Photo Preview Modal */}
      {patient.witness_photo_url ? (
        <Modal
          visible={photoPreviewOpen}
          transparent
          animationType="fade"
          navigationBarTranslucent={false}
          onRequestClose={() => setPhotoPreviewOpen(false)}>
          <Pressable
            style={[
              styles.modalOverlay,
              {
                paddingTop: Math.max(insets.top + 12, 24),
                paddingBottom: Math.max(insets.bottom + 12, 24),
              },
            ]}
            onPress={() => setPhotoPreviewOpen(false)}>
            <Pressable style={styles.modalCard} onPress={() => {}}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Witness Photo</Text>
                <TouchableOpacity
                  onPress={() => setPhotoPreviewOpen(false)}
                  hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                  <MaterialCommunityIcons
                    name="close"
                    size={22}
                    color="#64748B"
                  />
                </TouchableOpacity>
              </View>
              <View style={styles.photoStage}>
                {photoLoading && !photoFailed ? (
                  <ActivityIndicator size="large" color="#007B8E" />
                ) : null}
                {photoFailed ? (
                  <Text style={styles.photoError}>
                    Unable to load witness photo.
                  </Text>
                ) : (
                  <Image
                    source={{uri: patient.witness_photo_url}}
                    style={styles.photoFull}
                    resizeMode="contain"
                    onLoadEnd={() => setPhotoLoading(false)}
                    onError={() => {
                      setPhotoLoading(false);
                      setPhotoFailed(true);
                    }}
                  />
                )}
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  rowsContainer: {
    gap: 8,
  },
  twoColRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  tile: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  tileHalf: {
    flex: 1,
  },
  tileLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.25,
    marginBottom: 3,
  },
  tileValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    lineHeight: 18,
  },
  tileValueMuted: {
    color: '#64748B',
    fontWeight: '500',
  },
  contextValue: {
    fontSize: 13,
    fontWeight: '500',
    color: '#0F172A',
    lineHeight: 19,
  },
  witnessPhotoTile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    gap: 12,
  },
  witnessThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  witnessPhotoInfo: {
    flex: 1,
  },
  witnessTapHint: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#007B8E',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  photoStage: {
    width: '100%',
    height: 320,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  photoFull: {
    width: '100%',
    height: '100%',
  },
  photoError: {
    fontSize: 13,
    color: '#64748B',
  },
});
