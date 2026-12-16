import React, {useState} from 'react';
import {
  ActivityIndicator,
  Alert,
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
import {printConsentFormPdf} from '@/features/plans/utils/printTemplates';
import {
  uploadSignedConsentDocument,
  type ConsentHistoryEntry,
} from '../api/patientRepository';
import {
  cleanupTempCacheFile,
  DocumentPickerModuleMissingError,
  formatDocumentDate,
  isImageFile,
  openOrShareRemoteDocument,
  pickPhotoFromCamera,
  pickPhotoFromLibrary,
  pickSignedConsentDocument,
  type PendingDocumentFile,
} from '../utils/documentUploadUtils';

interface PatientConsentTabProps {
  patientId: string;
  consentHistory: ConsentHistoryEntry[];
  onRefreshPatient: () => Promise<void>;
}

export default function PatientConsentTab({
  patientId,
  consentHistory,
  onRefreshPatient,
}: PatientConsentTabProps) {
  const insets = useSafeAreaInsets();

  const [isGenerating, setIsGenerating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<ConsentHistoryEntry | null>(
    null,
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);

  const handleGenerateForm = async () => {
    if (isGenerating || isUploading) return;
    setIsGenerating(true);
    try {
      await printConsentFormPdf(patientId);
    } catch (err: any) {
      Alert.alert(
        'Print Error',
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          'Failed to load consent form for printing.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const uploadPickedSignedFile = async (
    loader: () => Promise<PendingDocumentFile | null>,
  ) => {
    let picked: PendingDocumentFile | null = null;
    try {
      picked = await loader();
      if (!picked) return;

      setIsUploading(true);
      await uploadSignedConsentDocument(patientId, {
        localFilePath: picked.localFilePath,
        mimeType: picked.mimeType,
        fileName: picked.fileName,
      });
      await onRefreshPatient();
      Alert.alert(
        'Uploaded',
        'Signed consent document uploaded successfully!',
      );
    } catch (err: any) {
      if (err instanceof DocumentPickerModuleMissingError) {
        Alert.alert('Document Picker Unavailable', err.message, [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Pick Image Instead',
            onPress: () => uploadPickedSignedFile(pickPhotoFromLibrary),
          },
        ]);
        return;
      }
      Alert.alert(
        'Upload Failed',
        err?.response?.data?.message ||
          err?.response?.data?.error ||
          err?.message ||
          'Failed to upload signed consent document.',
      );
    } finally {
      if (picked) {
        await cleanupTempCacheFile(picked);
      }
      setIsUploading(false);
    }
  };

  const handlePressUploadSigned = () => {
    if (isUploading || isGenerating) return;
    Alert.alert(
      'Upload Signed Consent',
      'Select a signed consent document (.pdf, .doc, .docx, .jpg, .png):',
      [
        {
          text: 'Choose File (PDF, DOC, Image)',
          onPress: () => uploadPickedSignedFile(pickSignedConsentDocument),
        },
        {
          text: 'Take Photo (Camera)',
          onPress: () =>
            setTimeout(() => uploadPickedSignedFile(pickPhotoFromCamera), 80),
        },
        {
          text: 'Choose from Gallery',
          onPress: () =>
            setTimeout(() => uploadPickedSignedFile(pickPhotoFromLibrary), 80),
        },
        {text: 'Cancel', style: 'cancel'},
      ],
    );
  };

  const handleDownloadConsent = async (
    entry: ConsentHistoryEntry,
    key: string,
  ) => {
    if (!entry.document_url) {
      Alert.alert('Unavailable', 'Document URL is invalid or missing.');
      return;
    }
    setOpeningKey(key);
    try {
      await openOrShareRemoteDocument({
        document_url: entry.document_url,
        document_name: 'Signed_Consent_Document',
      });
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.message || 'Failed to open signed consent document.',
      );
    } finally {
      setOpeningKey(null);
    }
  };

  const handleRowPress = (entry: ConsentHistoryEntry, key: string) => {
    if (isImageFile('', entry.document_url)) {
      setPreviewLoading(true);
      setPreviewFailed(false);
      setPreviewDoc(entry);
      return;
    }
    handleDownloadConsent(entry, key);
  };

  return (
    <View style={styles.card}>
      {/* Header Row with Title + Action Buttons */}
      <View style={styles.headerRow}>
        <Text style={styles.cardTitle}>Consent Forms</Text>
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.secondaryBtn}
            activeOpacity={0.75}
            disabled={isGenerating || isUploading}
            onPress={handleGenerateForm}>
            {isGenerating ? (
              <ActivityIndicator size="small" color="#0F172A" />
            ) : (
              <MaterialCommunityIcons
                name="file-document-outline"
                size={15}
                color="#0F172A"
              />
            )}
            <Text style={styles.secondaryBtnText}>
              {isGenerating ? 'Generating...' : 'Generate Form'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.primaryBtn}
            activeOpacity={0.8}
            disabled={isUploading || isGenerating}
            onPress={handlePressUploadSigned}>
            {isUploading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <MaterialCommunityIcons
                name="upload"
                size={15}
                color="#FFFFFF"
              />
            )}
            <Text style={styles.primaryBtnText}>
              {isUploading ? 'Uploading...' : 'Upload Signed'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {isUploading ? (
        <View style={styles.statusBanner}>
          <ActivityIndicator size="small" color="#007B8E" />
          <Text style={styles.statusBannerText}>
            Uploading signed consent document...
          </Text>
        </View>
      ) : null}

      {/* Signed Consent List or Empty State */}
      {!consentHistory || consentHistory.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyBoxText}>
            No signed consent forms uploaded yet.
          </Text>
        </View>
      ) : (
        <View style={styles.listContainer}>
          {consentHistory.map((doc, idx) => {
            const key = doc._id || `${doc.uploaded_at}-${idx}`;
            const isOpening = openingKey === key;

            return (
              <TouchableOpacity
                key={key}
                style={styles.stripCard}
                activeOpacity={0.8}
                onPress={() => handleRowPress(doc, key)}>
                <View style={styles.stripIconGreen}>
                  <MaterialCommunityIcons
                    name="note-text-outline"
                    size={21}
                    color="#16A34A"
                  />
                </View>

                <View style={styles.stripInfoCol}>
                  <Text style={styles.stripTitle}>Signed Consent Document</Text>
                  <Text style={styles.stripMeta}>
                    Uploaded: {formatDocumentDate(doc.uploaded_at)} by{' '}
                    {doc.uploaded_by_name || 'Staff'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.downloadBtn}
                  disabled={isOpening}
                  onPress={() => handleDownloadConsent(doc, key)}
                  hitSlop={{top: 6, bottom: 6, left: 6, right: 6}}>
                  {isOpening ? (
                    <ActivityIndicator size="small" color="#007B8E" />
                  ) : (
                    <MaterialCommunityIcons
                      name="download"
                      size={18}
                      color="#007B8E"
                    />
                  )}
                </TouchableOpacity>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Image Preview Modal for Signed Image Scans */}
      <Modal
        visible={Boolean(previewDoc)}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => setPreviewDoc(null)}>
        <Pressable
          style={[
            styles.modalOverlay,
            {
              paddingTop: Math.max(insets.top + 12, 24),
              paddingBottom: Math.max(insets.bottom + 12, 24),
            },
          ]}
          onPress={() => setPreviewDoc(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                Signed Consent Document
              </Text>
              <TouchableOpacity
                onPress={() => setPreviewDoc(null)}
                hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                <MaterialCommunityIcons
                  name="close"
                  size={22}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>

            <View style={styles.previewImageStage}>
              {previewLoading && !previewFailed ? (
                <ActivityIndicator size="large" color="#007B8E" />
              ) : null}
              {previewFailed ? (
                <Text style={styles.previewErrorText}>
                  Unable to display image inline. Tap Open / Download below.
                </Text>
              ) : previewDoc?.document_url ? (
                <Image
                  source={{uri: previewDoc.document_url}}
                  style={styles.previewImage}
                  resizeMode="contain"
                  onLoadEnd={() => setPreviewLoading(false)}
                  onError={() => {
                    setPreviewLoading(false);
                    setPreviewFailed(true);
                  }}
                />
              ) : null}
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setPreviewDoc(null)}>
                <Text style={styles.cancelBtnText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.openDownloadBtn}
                onPress={() => {
                  const target = previewDoc;
                  setPreviewDoc(null);
                  if (target) {
                    handleDownloadConsent(target, 'preview');
                  }
                }}>
                <Text style={styles.openDownloadText}>Open / Download</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#007B8E',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  primaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  statusBannerText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F766E',
  },
  emptyBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emptyBoxText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  listContainer: {
    gap: 10,
  },
  stripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  stripIconGreen: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stripInfoCol: {
    flex: 1,
  },
  stripTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  stripMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  downloadBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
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
    maxWidth: 400,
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
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginRight: 10,
  },
  previewImageStage: {
    width: '100%',
    height: 340,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewErrorText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  openDownloadBtn: {
    flex: 1,
    backgroundColor: '#007B8E',
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openDownloadText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

