import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
  DOCUMENT_TYPES,
  deletePatientDocument,
  uploadPatientDocumentDirect,
  type DocumentCategoryType,
  type PatientDocument,
} from '../api/patientRepository';
import {
  cleanupTempCacheFile,
  DocumentPickerModuleMissingError,
  formatDocumentDate,
  formatFileSize,
  getDocumentExtension,
  isImageFile,
  isPdfFile,
  openOrShareRemoteDocument,
  pickGeneralDocument,
  pickPhotoFromCamera,
  pickPhotoFromLibrary,
  type PendingDocumentFile,
} from '../utils/documentUploadUtils';

type UploadMode = 'document' | 'photo';

type DocumentsDialogState =
  | {
      type: 'uploadInfo';
      mode: UploadMode;
      file: PendingDocumentFile;
    }
  | {
      type: 'preview';
      doc: PatientDocument;
    }
  | {
      type: 'delete';
      doc: PatientDocument;
    }
  | null;

interface PatientDocumentsTabProps {
  patientId: string;
  documents: PatientDocument[];
  onRefreshPatient: () => Promise<void>;
}

export default function PatientDocumentsTab({
  patientId,
  documents,
  onRefreshPatient,
}: PatientDocumentsTabProps) {
  const insets = useSafeAreaInsets();

  const [dialog, setDialog] = useState<DocumentsDialogState>(null);
  const [documentName, setDocumentName] = useState('');
  const [selectedDocType, setSelectedDocType] =
    useState<DocumentCategoryType>('Medical Report');

  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const [openingDocId, setOpeningDocId] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);

  const pendingFileRef = useRef<PendingDocumentFile | null>(null);

  useEffect(() => {
    return () => {
      if (pendingFileRef.current) {
        cleanupTempCacheFile(pendingFileRef.current);
      }
    };
  }, []);

  const openUploadModal = (mode: UploadMode, file: PendingDocumentFile) => {
    pendingFileRef.current = file;
    setDocumentName(file.displayNameWithoutExt || file.fileName);
    setSelectedDocType('Medical Report');
    setDialog({type: 'uploadInfo', mode, file});
  };

  const closeUploadModal = () => {
    const file =
      dialog?.type === 'uploadInfo' ? dialog.file : pendingFileRef.current;
    pendingFileRef.current = null;
    setDialog(null);
    setDocumentName('');
    if (file) {
      cleanupTempCacheFile(file);
    }
  };

  const handlePickPhotoSource = (source: 'camera' | 'library') => {
    setTimeout(async () => {
      try {
        const picked =
          source === 'camera'
            ? await pickPhotoFromCamera()
            : await pickPhotoFromLibrary();
        if (picked) {
          openUploadModal('photo', picked);
        }
      } catch (err: any) {
        Alert.alert(
          'Photo Error',
          err?.message || 'Unable to select photo. Please try again.',
        );
      }
    }, 80);
  };

  const handlePressAddPhoto = () => {
    if (isUploading) return;
    Alert.alert('Add Photo', 'Select how you would like to add a photo:', [
      {
        text: 'Take Photo',
        onPress: () => handlePickPhotoSource('camera'),
      },
      {
        text: 'Choose from Gallery',
        onPress: () => handlePickPhotoSource('library'),
      },
      {text: 'Cancel', style: 'cancel'},
    ]);
  };

  const handlePressAddDocument = async () => {
    if (isUploading) return;
    try {
      const picked = await pickGeneralDocument();
      if (picked) {
        openUploadModal('document', picked);
      }
    } catch (err: any) {
      if (err instanceof DocumentPickerModuleMissingError) {
        Alert.alert('Document Picker Unavailable', err.message, [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Pick Image Instead',
            onPress: () => handlePickPhotoSource('library'),
          },
        ]);
        return;
      }
      Alert.alert(
        'Selection Error',
        err?.message || 'Unable to select document. Please try again.',
      );
    }
  };

  const handleConfirmUpload = async () => {
    if (dialog?.type !== 'uploadInfo' || isUploading) return;
    const trimmedName = documentName.trim();
    if (!trimmedName) {
      Alert.alert('Required', 'Please enter a document name.');
      return;
    }

    const fileToUpload = dialog.file;
    setDialog(null);
    setIsUploading(true);
    setUploadProgress(0);

    try {
      await uploadPatientDocumentDirect({
        patientId,
        localFilePath: fileToUpload.localFilePath,
        fileName: fileToUpload.fileName,
        mimeType: fileToUpload.mimeType,
        fileSize: fileToUpload.fileSize,
        documentName: trimmedName,
        documentType: selectedDocType,
        onProgress: setUploadProgress,
      });

      await onRefreshPatient();
      Alert.alert('Uploaded', 'Document uploaded successfully.');
    } catch (err: any) {
      Alert.alert(
        'Upload Failed',
        err?.response?.data?.error ||
          err?.response?.data?.msg ||
          err?.message ||
          'Failed to upload document. Please try again.',
      );
    } finally {
      pendingFileRef.current = null;
      await cleanupTempCacheFile(fileToUpload);
      setIsUploading(false);
      setUploadProgress(0);
      setDocumentName('');
    }
  };

  const handleOpenDocument = async (doc: PatientDocument) => {
    if (!doc.document_url) {
      Alert.alert('Unavailable', 'Document URL is invalid or missing.');
      return;
    }
    setOpeningDocId(doc._id);
    try {
      await openOrShareRemoteDocument(doc);
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.message || 'Failed to open document on this device.',
      );
    } finally {
      setOpeningDocId(null);
    }
  };

  const handleRowPress = (doc: PatientDocument) => {
    const ext = getDocumentExtension(doc);
    if (isImageFile(ext, doc.document_url)) {
      setPreviewLoading(true);
      setPreviewFailed(false);
      setDialog({type: 'preview', doc});
      return;
    }
    handleOpenDocument(doc);
  };

  const handleConfirmDelete = async () => {
    if (dialog?.type !== 'delete' || isDeleting) return;
    const targetDoc = dialog.doc;
    setIsDeleting(true);
    try {
      await deletePatientDocument(patientId, targetDoc._id);
      setDialog(null);
      await onRefreshPatient();
      Alert.alert('Deleted', 'Document deleted successfully.');
    } catch (err: any) {
      Alert.alert(
        'Delete Failed',
        err?.response?.data?.error ||
          err?.response?.data?.msg ||
          err?.message ||
          'Failed to delete document.',
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const getFileBadge = (
    extOrMime?: string,
    fileName?: string,
  ): {
    icon: string;
    color: string;
    bgColor: string;
  } => {
    if (isPdfFile(extOrMime, fileName)) {
      return {icon: 'file-pdf-box', color: '#D32F2F', bgColor: '#FEF2F2'};
    }
    if (isImageFile(extOrMime, fileName)) {
      return {icon: 'image-outline', color: '#0284C7', bgColor: '#EFF6FF'};
    }
    return {icon: 'file-document-outline', color: '#007B8E', bgColor: '#F0FDFA'};
  };

  return (
    <View style={styles.card}>
      {/* Upload Action Cards or Spinner */}
      {isUploading ? (
        <View style={styles.uploadingContainer}>
          <ActivityIndicator size="large" color="#007B8E" />
          <Text style={styles.uploadingTitle}>
            Uploading document, please wait...
          </Text>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {width: `${Math.max(4, Math.min(100, uploadProgress))}%`},
              ]}
            />
          </View>
          <Text style={styles.progressPercent}>{uploadProgress}%</Text>
        </View>
      ) : (
        <View style={styles.uploadBtnRow}>
          <TouchableOpacity
            style={styles.uploadActionCard}
            activeOpacity={0.75}
            onPress={handlePressAddDocument}>
            <MaterialCommunityIcons
              name="paperclip"
              size={22}
              color="#007B8E"
            />
            <Text style={styles.uploadActionTitle}>ADD DOCUMENT</Text>
            <Text style={styles.uploadActionSub}>PDF, IMAGES</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.uploadActionCard}
            activeOpacity={0.75}
            onPress={handlePressAddPhoto}>
            <MaterialCommunityIcons
              name="camera"
              size={22}
              color="#007B8E"
            />
            <Text style={styles.uploadActionTitle}>ADD PHOTO</Text>
            <Text style={styles.uploadActionSub}>JPG, PNG, GIF</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Documents List or Empty State */}
      {!isUploading &&
        (documents.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyBoxText}>No general documents found.</Text>
          </View>
        ) : (
          <View style={styles.listContainer}>
            {documents.map(doc => {
              const ext = getDocumentExtension(doc);
              const badge = getFileBadge(ext, doc.document_url);
              const isOpening = openingDocId === doc._id;

              return (
                <TouchableOpacity
                  key={doc._id}
                  style={styles.docStripCard}
                  activeOpacity={0.8}
                  onPress={() => handleRowPress(doc)}>
                  <View
                    style={[
                      styles.docIconWrap,
                      {backgroundColor: badge.bgColor},
                    ]}>
                    <MaterialCommunityIcons
                      name={badge.icon}
                      size={22}
                      color={badge.color}
                    />
                  </View>

                  <View style={styles.docInfoCol}>
                    <Text style={styles.docNameText} numberOfLines={2}>
                      {doc.document_name || 'Document'}
                    </Text>
                    <Text style={styles.docMetaText} numberOfLines={2}>
                      {formatDocumentDate(doc.document_upload_date)} •{' '}
                      {doc.document_type || 'Other'}
                      {doc.file_size
                        ? ` • ${formatFileSize(doc.file_size)}`
                        : ''}
                    </Text>
                  </View>

                  <View style={styles.docActionsRow}>
                    <TouchableOpacity
                      style={styles.downloadBtn}
                      disabled={isOpening}
                      onPress={() => handleOpenDocument(doc)}
                      hitSlop={{top: 6, bottom: 6, left: 6, right: 4}}>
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
                    <TouchableOpacity
                      style={styles.deleteBtn}
                      onPress={() => setDialog({type: 'delete', doc})}
                      hitSlop={{top: 6, bottom: 6, left: 4, right: 6}}>
                      <MaterialCommunityIcons
                        name="trash-can-outline"
                        size={18}
                        color="#DC2626"
                      />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}

      {/* Unified Dialog Modal */}
      <Modal
        visible={Boolean(dialog)}
        transparent
        animationType="fade"
        navigationBarTranslucent={false}
        onRequestClose={() => {
          if (dialog?.type === 'uploadInfo') {
            closeUploadModal();
          } else if (dialog?.type === 'delete') {
            if (!isDeleting) setDialog(null);
          } else {
            setDialog(null);
          }
        }}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable
            style={[
              styles.modalOverlay,
              {
                paddingTop: Math.max(insets.top + 12, 24),
                paddingBottom: Math.max(insets.bottom + 12, 24),
              },
            ]}
            onPress={() => {
              if (dialog?.type === 'uploadInfo') {
                closeUploadModal();
              } else if (dialog?.type === 'delete') {
                if (!isDeleting) setDialog(null);
              } else {
                setDialog(null);
              }
            }}>
            <ScrollView
              contentContainerStyle={styles.modalScrollCenter}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}>
              <Pressable style={styles.modalCard} onPress={() => {}}>
                {/* Mode 1: Document / Photo Information */}
                {dialog?.type === 'uploadInfo' ? (
                  <>
                    <View style={styles.modalHeader}>
                      <Text style={styles.modalTitle}>
                        {dialog.mode === 'photo'
                          ? 'Photo Information'
                          : 'Document Information'}
                      </Text>
                      <TouchableOpacity
                        onPress={closeUploadModal}
                        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                        <MaterialCommunityIcons
                          name="close"
                          size={22}
                          color="#64748B"
                        />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.modalBody}>
                      {(() => {
                        const badge = getFileBadge(
                          dialog.file.mimeType,
                          dialog.file.fileName,
                        );
                        return (
                          <View style={styles.filePreviewStrip}>
                            <View
                              style={[
                                styles.filePreviewIconBox,
                                {backgroundColor: badge.bgColor},
                              ]}>
                              <MaterialCommunityIcons
                                name={badge.icon}
                                size={22}
                                color={badge.color}
                              />
                            </View>
                            <View style={styles.filePreviewMetaRow}>
                              <Text
                                style={styles.filePreviewName}
                                numberOfLines={1}>
                                {dialog.file.fileName}
                              </Text>
                              <Text style={styles.filePreviewSize}>
                                {formatFileSize(dialog.file.fileSize)}
                              </Text>
                            </View>
                          </View>
                        );
                      })()}

                      <Text style={styles.fieldLabel}>
                        {dialog.mode === 'photo'
                          ? 'PHOTO NAME *'
                          : 'DOCUMENT NAME *'}
                      </Text>
                      <TextInput
                        style={styles.nameInput}
                        value={documentName}
                        onChangeText={setDocumentName}
                        placeholder={
                          dialog.mode === 'photo'
                            ? 'Enter photo name'
                            : 'Enter document name'
                        }
                        placeholderTextColor="#94A3B8"
                        returnKeyType="done"
                      />

                      <Text style={styles.docTypeLabel}>Document Type:</Text>
                      <View style={styles.chipsWrap}>
                        {DOCUMENT_TYPES.map(cat => {
                          const active = selectedDocType === cat;
                          return (
                            <TouchableOpacity
                              key={cat}
                              style={[
                                styles.typeChip,
                                active && styles.typeChipActive,
                              ]}
                              activeOpacity={0.75}
                              onPress={() => setSelectedDocType(cat)}>
                              <Text
                                style={[
                                  styles.typeChipText,
                                  active && styles.typeChipTextActive,
                                ]}>
                                {cat}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>

                    <View style={styles.modalFooter}>
                      <TouchableOpacity
                        style={styles.cancelBtn}
                        onPress={closeUploadModal}>
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.uploadSubmitBtn,
                          !documentName.trim() && styles.uploadSubmitDisabled,
                        ]}
                        disabled={!documentName.trim()}
                        onPress={handleConfirmUpload}>
                        <Text style={styles.uploadSubmitText}>Upload</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : null}

                {/* Mode 2: Image Preview */}
                {dialog?.type === 'preview' ? (
                  <>
                    <View style={styles.modalHeader}>
                      <Text style={styles.modalTitle} numberOfLines={1}>
                        {dialog.doc.document_name || 'Image Preview'}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setDialog(null)}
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
                          Unable to display image inline. Tap Open / Download
                          below.
                        </Text>
                      ) : (
                        <Image
                          source={{uri: dialog.doc.document_url}}
                          style={styles.previewImage}
                          resizeMode="contain"
                          onLoadEnd={() => setPreviewLoading(false)}
                          onError={() => {
                            setPreviewLoading(false);
                            setPreviewFailed(true);
                          }}
                        />
                      )}
                    </View>

                    <View style={styles.modalFooter}>
                      <TouchableOpacity
                        style={styles.cancelBtn}
                        onPress={() => setDialog(null)}>
                        <Text style={styles.cancelBtnText}>Close</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.uploadSubmitBtn}
                        onPress={() => {
                          const target = dialog.doc;
                          setDialog(null);
                          handleOpenDocument(target);
                        }}>
                        <Text style={styles.uploadSubmitText}>
                          Open / Download
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : null}

                {/* Mode 3: Delete Document Confirmation */}
                {dialog?.type === 'delete' ? (
                  <>
                    <View style={styles.modalHeader}>
                      <View style={styles.deleteHeaderTitleRow}>
                        <MaterialCommunityIcons
                          name="delete-outline"
                          size={22}
                          color="#DC2626"
                        />
                        <Text style={styles.modalTitle}>Delete Document</Text>
                      </View>
                      <TouchableOpacity
                        disabled={isDeleting}
                        onPress={() => setDialog(null)}
                        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}>
                        <MaterialCommunityIcons
                          name="close"
                          size={22}
                          color="#64748B"
                        />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.modalBody}>
                      <Text style={styles.deleteDocName}>
                        {dialog.doc.document_name || 'Document'}
                      </Text>
                      <Text style={styles.deleteWarningText}>
                        This action cannot be undone.
                      </Text>
                    </View>

                    <View style={styles.modalFooter}>
                      <TouchableOpacity
                        style={styles.cancelBtn}
                        disabled={isDeleting}
                        onPress={() => setDialog(null)}>
                        <Text style={styles.cancelBtnText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.deleteConfirmBtn,
                          isDeleting && styles.deleteConfirmDisabled,
                        ]}
                        disabled={isDeleting}
                        onPress={handleConfirmDelete}>
                        {isDeleting ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.uploadSubmitText}>Delete</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                ) : null}
              </Pressable>
            </ScrollView>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  uploadBtnRow: {
    flexDirection: 'row',
    gap: 12,
  },
  uploadActionCard: {
    flex: 1,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#007B8E',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    paddingVertical: 18,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadActionTitle: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  uploadActionSub: {
    marginTop: 3,
    fontSize: 10.5,
    color: '#64748B',
    fontWeight: '500',
    textAlign: 'center',
  },
  uploadingContainer: {
    paddingVertical: 28,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    alignItems: 'center',
  },
  uploadingTitle: {
    marginTop: 12,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F766E',
    textAlign: 'center',
  },
  progressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: '#CBD5E1',
    borderRadius: 999,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#007B8E',
    borderRadius: 999,
  },
  progressPercent: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#007B8E',
  },
  emptyBox: {
    marginTop: 14,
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
  },
  listContainer: {
    marginTop: 14,
    gap: 10,
  },
  docStripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  docIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docInfoCol: {
    flex: 1,
  },
  docNameText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  docMetaText: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  docActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  downloadBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#F0FDFA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    paddingHorizontal: 18,
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
    gap: 10,
  },
  deleteHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalBody: {
    padding: 16,
  },
  filePreviewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  filePreviewIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filePreviewMetaRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  filePreviewName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  filePreviewSize: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '500',
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  nameInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
  },
  docTypeLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  typeChipActive: {
    backgroundColor: '#007B8E',
    borderColor: '#007B8E',
  },
  typeChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  typeChipTextActive: {
    color: '#FFFFFF',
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
  uploadSubmitBtn: {
    flex: 1,
    backgroundColor: '#007B8E',
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadSubmitDisabled: {
    backgroundColor: '#CBD5E1',
  },
  uploadSubmitText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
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
  deleteDocName: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 6,
  },
  deleteWarningText: {
    fontSize: 13,
    color: '#DC2626',
  },
  deleteConfirmBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmDisabled: {
    opacity: 0.7,
  },
});

