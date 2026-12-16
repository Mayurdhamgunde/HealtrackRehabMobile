import {
  Alert,
  Linking,
  PermissionsAndroid,
  Platform,
  TurboModuleRegistry,
} from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import ImagePicker, {type Image as CropPickerImage} from 'react-native-image-crop-picker';
import Share from 'react-native-share';
import type * as DocumentPickerModule from '@react-native-documents/picker';

export const MAX_DOCUMENT_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB (matches backend & web)

export const DOCUMENT_MAX_ERROR =
  'File Too Large: Please select a file smaller than 50MB.';

export interface PendingDocumentFile {
  localFilePath: string;
  fileName: string;
  displayNameWithoutExt: string;
  mimeType: string;
  fileSize: number | null;
  isTempCacheFile: boolean;
}

export class DocumentPickerModuleMissingError extends Error {
  constructor() {
    super(
      'Native document picker is not linked in this app binary yet. Rebuild the app to select PDF files, or choose an image from Gallery instead.',
    );
    this.name = 'DocumentPickerModuleMissingError';
  }
}

function getDocumentPickerIfLinked(): typeof DocumentPickerModule | null {
  if (!TurboModuleRegistry.get('RNDocumentPicker')) {
    return null;
  }
  return require('@react-native-documents/picker') as typeof DocumentPickerModule;
}

function stripExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0) return name;
  return name.slice(0, idx);
}

function extractExtensionFromNameOrUrl(value?: string): string {
  if (!value) return '';
  const withoutQuery = value.split('?')[0] || '';
  const segment = withoutQuery.split('/').pop() || '';
  const dotIdx = segment.lastIndexOf('.');
  if (dotIdx === -1) return '';
  return segment.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function mimeFromExtension(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'pdf':
      return 'application/pdf';
    case 'doc':
      return 'application/msword';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'png':
      return 'image/png';
    case 'gif':
      return 'image/gif';
    case 'jpg':
    case 'jpeg':
    default:
      return 'image/jpeg';
  }
}

function extensionFromMime(mime?: string | null): string {
  const lower = (mime || '').toLowerCase();
  if (lower.includes('pdf')) return 'pdf';
  if (lower.includes('wordprocessingml') || lower.endsWith('.document')) {
    return 'docx';
  }
  if (lower.includes('msword')) return 'doc';
  if (lower.includes('png')) return 'png';
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  return '';
}

function normalizeAndroidFilePath(rawUri: string): string {
  return rawUri.startsWith('file://') ? rawUri.replace(/^file:\/\//, '') : rawUri;
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return 'N/A';
  const units = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const rounded = Math.round((bytes / Math.pow(1024, i)) * 100) / 100;
  return `${rounded} ${units[i]}`;
}

export function formatDocumentDate(dateStr?: string): string {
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

export function getDocumentExtension(doc: {
  file_extension?: string;
  document_url?: string;
  document_name?: string;
}): string {
  const explicit = (doc.file_extension || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (explicit) return explicit;
  const fromName = extractExtensionFromNameOrUrl(doc.document_name);
  if (fromName) return fromName;
  return extractExtensionFromNameOrUrl(doc.document_url);
}

export function isPdfFile(extOrMime?: string, fileName?: string): boolean {
  const lower = (extOrMime || '').toLowerCase();
  if (lower === 'pdf' || lower.includes('pdf')) return true;
  return extractExtensionFromNameOrUrl(fileName) === 'pdf';
}

export function isImageFile(extOrMime?: string, fileName?: string): boolean {
  const lower = (extOrMime || '').toLowerCase();
  const imageExts = ['jpg', 'jpeg', 'png', 'gif'];
  if (imageExts.includes(lower) || lower.startsWith('image/')) return true;
  return imageExts.includes(extractExtensionFromNameOrUrl(fileName));
}

export async function cleanupTempCacheFile(
  file?: PendingDocumentFile | null,
): Promise<void> {
  if (!file?.isTempCacheFile || !file.localFilePath) return;
  try {
    const exists = await ReactNativeBlobUtil.fs.exists(file.localFilePath);
    if (exists) {
      await ReactNativeBlobUtil.fs.unlink(file.localFilePath);
    }
  } catch {
    // Ignore cleanup errors for temp cache files.
  }
}

async function resolveFileSize(
  reportedSize: number | null | undefined,
  localPath: string,
): Promise<number> {
  if (typeof reportedSize === 'number' && reportedSize > 0) {
    return reportedSize;
  }
  try {
    const stat = await ReactNativeBlobUtil.fs.stat(localPath);
    return Number(stat.size) || 0;
  } catch {
    return 0;
  }
}

async function pickDocumentWithFilter(config: {
  getPickerTypes: (
    types: typeof DocumentPickerModule.types,
  ) => Array<string>;
  allowedExts: string[];
  invalidTypeMessage: string;
}): Promise<PendingDocumentFile | null> {
  const picker = getDocumentPickerIfLinked();
  if (!picker) {
    throw new DocumentPickerModuleMissingError();
  }

  try {
    const results = await picker.pick({
      type: config.getPickerTypes(picker.types),
      mode: 'import',
    });
    const picked = results?.[0];
    if (!picked?.uri) return null;

    let convertMime: string | undefined;
    if (picked.isVirtual && picked.convertibleToMimeTypes?.length) {
      const pdfConv = picked.convertibleToMimeTypes.find(
        m => m.mimeType === 'application/pdf',
      );
      convertMime = (pdfConv || picked.convertibleToMimeTypes[0]).mimeType;
    }

    const effectiveMimeRaw = convertMime || picked.type || '';
    let ext =
      extractExtensionFromNameOrUrl(picked.name || undefined) ||
      extensionFromMime(effectiveMimeRaw);

    if (convertMime === 'application/pdf') {
      ext = 'pdf';
    }

    if (!ext || !config.allowedExts.includes(ext)) {
      Alert.alert('Invalid File Type', config.invalidTypeMessage);
      return null;
    }

    if (
      typeof picked.size === 'number' &&
      picked.size > MAX_DOCUMENT_SIZE_BYTES
    ) {
      Alert.alert('File Too Large', DOCUMENT_MAX_ERROR);
      return null;
    }

    const rawName = (picked.name || `document_${Date.now()}.${ext}`).trim();
    const fileName = rawName.toLowerCase().endsWith(`.${ext}`)
      ? rawName
      : `${rawName}.${ext}`;

    let localFilePath = normalizeAndroidFilePath(picked.uri);
    let isTempCacheFile = false;

    if (!picked.uri.startsWith('file://') || picked.isVirtual) {
      const copyRes = await picker.keepLocalCopy({
        files: [
          {
            uri: picked.uri,
            fileName,
            ...(convertMime ? {convertVirtualFileToType: convertMime} : {}),
          },
        ],
        destination: 'cachesDirectory',
      });
      const first = copyRes[0];
      if (!first || first.status !== 'success') {
        throw new Error(
          first && first.status === 'error'
            ? first.copyError
            : 'Unable to copy selected file to local cache.',
        );
      }
      localFilePath = normalizeAndroidFilePath(first.localUri);
      isTempCacheFile = true;
    }

    const fileSize = await resolveFileSize(picked.size, localFilePath);
    if (fileSize > MAX_DOCUMENT_SIZE_BYTES) {
      await cleanupTempCacheFile({
        localFilePath,
        fileName,
        displayNameWithoutExt: '',
        mimeType: '',
        fileSize,
        isTempCacheFile,
      });
      Alert.alert('File Too Large', DOCUMENT_MAX_ERROR);
      return null;
    }

    return {
      localFilePath,
      fileName,
      displayNameWithoutExt: stripExtension(fileName),
      mimeType: mimeFromExtension(ext),
      fileSize: fileSize || null,
      isTempCacheFile,
    };
  } catch (error: unknown) {
    if (
      picker.isErrorWithCode(error) &&
      error.code === picker.errorCodes.OPERATION_CANCELED
    ) {
      return null;
    }
    throw error;
  }
}

export async function pickGeneralDocument(): Promise<PendingDocumentFile | null> {
  return pickDocumentWithFilter({
    getPickerTypes: t => [t.pdf, t.images],
    allowedExts: ['pdf', 'jpg', 'jpeg', 'png', 'gif'],
    invalidTypeMessage: 'Please select a PDF or image file (JPG, PNG, GIF).',
  });
}

export async function pickSignedConsentDocument(): Promise<PendingDocumentFile | null> {
  return pickDocumentWithFilter({
    getPickerTypes: t => [t.pdf, t.doc, t.docx, t.images],
    allowedExts: ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png'],
    invalidTypeMessage:
      'Please select a PDF, Word document (.doc/.docx), or image file (.jpg/.png).',
  });
}

async function requestCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.CAMERA,
    {
      title: 'Camera Permission',
      message:
        'HealTrack Rehab needs camera access to photograph clinical documents.',
      buttonPositive: 'Allow',
      buttonNegative: 'Deny',
    },
  );
  if (granted === PermissionsAndroid.RESULTS.GRANTED) {
    return true;
  }
  if (granted === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
    Alert.alert(
      'Camera Permission Required',
      'Camera access was permanently denied. Enable Camera permission in App Settings to take photos.',
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Open Settings', onPress: () => Linking.openSettings()},
      ],
    );
  } else {
    Alert.alert(
      'Camera Permission Denied',
      'Please allow camera access to take a photo.',
    );
  }
  return false;
}

function processCropPickerImage(
  image: CropPickerImage,
): PendingDocumentFile | null {
  const rawMime = (image.mime || '').toLowerCase();
  const nameFromPath =
    image.filename ||
    image.path?.split('/').pop() ||
    `photo_${Date.now()}.jpg`;
  const ext =
    extensionFromMime(rawMime) || extractExtensionFromNameOrUrl(nameFromPath);

  if (!ext || !isImageFile(ext)) {
    Alert.alert(
      'Invalid File Type',
      'Please select a valid image file (JPG, PNG, GIF).',
    );
    return null;
  }

  if (typeof image.size === 'number' && image.size > MAX_DOCUMENT_SIZE_BYTES) {
    Alert.alert('File Too Large', DOCUMENT_MAX_ERROR);
    return null;
  }

  const normalizedName = nameFromPath.includes('.')
    ? nameFromPath
    : `${nameFromPath}.${ext}`;

  return {
    localFilePath: normalizeAndroidFilePath(image.path),
    fileName: normalizedName,
    displayNameWithoutExt: stripExtension(normalizedName),
    mimeType: mimeFromExtension(ext),
    fileSize: typeof image.size === 'number' ? image.size : null,
    isTempCacheFile: false,
  };
}

export async function pickPhotoFromLibrary(): Promise<PendingDocumentFile | null> {
  try {
    const image = await ImagePicker.openPicker({
      mediaType: 'photo',
      cropping: false,
      compressImageQuality: 0.9,
    });
    return processCropPickerImage(image);
  } catch (error: unknown) {
    const err = error as {code?: string};
    if (err?.code === 'E_PICKER_CANCELLED') {
      return null;
    }
    throw error;
  }
}

export async function pickPhotoFromCamera(): Promise<PendingDocumentFile | null> {
  const hasPermission = await requestCameraPermission();
  if (!hasPermission) return null;

  try {
    const image = await ImagePicker.openCamera({
      mediaType: 'photo',
      cropping: false,
      compressImageQuality: 0.9,
    });
    return processCropPickerImage(image);
  } catch (error: unknown) {
    const err = error as {code?: string};
    if (err?.code === 'E_PICKER_CANCELLED') {
      return null;
    }
    throw error;
  }
}

export async function openOrShareRemoteDocument(doc: {
  document_url: string;
  document_name?: string;
  file_extension?: string;
}): Promise<void> {
  const url = doc.document_url;
  if (!url) {
    Alert.alert('Unavailable', 'Document URL is invalid or missing.');
    return;
  }

  try {
    await Linking.openURL(url);
  } catch {
    const ext = getDocumentExtension(doc) || 'pdf';
    const safeTitle = (doc.document_name || 'document')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 50);
    const localTarget = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${safeTitle}_${Date.now()}.${ext}`;
    const res = await ReactNativeBlobUtil.config({
      path: localTarget,
    }).fetch('GET', url);
    const dlStatus = res.info().status;
    if (dlStatus < 200 || dlStatus >= 300) {
      throw new Error(`Unable to download document (HTTP ${dlStatus}).`);
    }
    const savedPath = res.path() || localTarget;
    const fileUrl =
      Platform.OS === 'android' && !savedPath.startsWith('file://')
        ? `file://${savedPath}`
        : savedPath;
    await Share.open({
      url: fileUrl,
      type: mimeFromExtension(ext),
      title: doc.document_name || 'Document',
      failOnCancel: false,
    });
  }
}
