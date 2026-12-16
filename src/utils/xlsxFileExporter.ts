import {Alert, PermissionsAndroid, Platform} from 'react-native';
import * as XLSX from 'xlsx';
import ReactNativeBlobUtil from 'react-native-blob-util';
import Share from 'react-native-share';

const XLSX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Format a local Date object as `YYYY-MM-DD` without UTC day drift. */
export function formatLocalDateIso(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function openShareSheet(filePath: string, fileName: string): Promise<void> {
  const fileUrl = filePath.startsWith('file://')
    ? filePath
    : `file://${filePath}`;
  await Share.open({
    title: fileName,
    url: fileUrl,
    type: XLSX_MIME_TYPE,
    filename: fileName,
    failOnCancel: false,
  });
}

async function saveToAndroidDownloads(
  cachePath: string,
  fileName: string,
): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }

  const sdkVersion =
    typeof Platform.Version === 'number'
      ? Platform.Version
      : parseInt(String(Platform.Version), 10) || 30;

  if (sdkVersion >= 29) {
    await ReactNativeBlobUtil.media.copyToMediaStore(
      {
        name: fileName,
        parentFolder: '',
        mimeType: XLSX_MIME_TYPE,
      },
      'Download',
      cachePath,
    );
    return true;
  }

  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
    {
      title: 'Storage Permission',
      message:
        'Allow HealTrack Rehab to save the Excel report in your Downloads folder.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    },
  );
  if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
    return false;
  }

  const targetPath = `${ReactNativeBlobUtil.fs.dirs.DownloadDir}/${fileName}`;
  await ReactNativeBlobUtil.fs.cp(cachePath, targetPath);
  return true;
}

/**
 * Serialize an XLSX workbook, write it cleanly on iOS/Android, save to Android
 * Downloads when permitted, and expose Open / Share actions.
 */
export async function saveAndShareXlsxWorkbook(options: {
  workbook: XLSX.WorkBook;
  fileName: string;
  successMessage: string;
}): Promise<void> {
  const {workbook, fileName, successMessage} = options;
  const base64Workbook = XLSX.write(workbook, {
    type: 'base64',
    bookType: 'xlsx',
  });

  const baseDir =
    Platform.OS === 'ios'
      ? ReactNativeBlobUtil.fs.dirs.DocumentDir
      : ReactNativeBlobUtil.fs.dirs.CacheDir;
  const filePath = `${baseDir}/${fileName}`;

  await ReactNativeBlobUtil.fs.writeFile(filePath, base64Workbook, 'base64');

  if (Platform.OS === 'ios') {
    await openShareSheet(filePath, fileName);
    return;
  }

  let savedToDownloads = false;
  try {
    savedToDownloads = await saveToAndroidDownloads(filePath, fileName);
  } catch {
    savedToDownloads = false;
  }

  if (savedToDownloads) {
    Alert.alert('Excel Exported', successMessage, [
      {text: 'OK', style: 'cancel'},
      {
        text: 'Open / Share',
        onPress: () => {
          ReactNativeBlobUtil.open
            .chooser(filePath, {
              mime: XLSX_MIME_TYPE,
              title: 'Open or Share Excel File',
            })
            .catch(() => openShareSheet(filePath, fileName).catch(() => {}));
        },
      },
    ]);
  } else {
    await openShareSheet(filePath, fileName);
  }
}

