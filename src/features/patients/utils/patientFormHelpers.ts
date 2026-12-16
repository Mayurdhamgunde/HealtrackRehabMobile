/**
 * Shared form constants & photo-picking helpers for AddPatientScreen and EditPatientScreen.
 */
import {Alert, Linking, PermissionsAndroid, Platform} from 'react-native';
import ImagePicker, {
  type Image as CropPickerImage,
} from 'react-native-image-crop-picker';

export interface SelectedPhotoFile {
  uri: string;
  type: string;
  name: string;
}

export interface CountryOption {
  name: string;
  code: string;
  flag: string;
  callingCode: string;
}

export const COUNTRIES: CountryOption[] = [
  {name: 'India', code: 'IN', flag: '🇮🇳', callingCode: '91'},
  {name: 'United States', code: 'US', flag: '🇺🇸', callingCode: '1'},
  {name: 'United Kingdom', code: 'GB', flag: '🇬🇧', callingCode: '44'},
  {name: 'Australia', code: 'AU', flag: 'AU', callingCode: '61'},
];

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const IMAGE_PICKER_OPTIONS = {
  width: 400,
  height: 400,
  cropping: true,
  cropperCircleOverlay: true,
  showCropGuidelines: false,
  cropperToolbarTitle: 'Crop Photo',
  cropperActiveWidgetColor: '#007B8E',
  mediaType: 'photo' as const,
  compressImageQuality: 0.9,
  forceJpg: true,
};

/** Parse "+919876543210" into matched CountryOption + 10-digit local number. */
export function parsePhoneWithCountry(fullNumber?: string): {
  country: CountryOption;
  localNumber: string;
} {
  if (!fullNumber) {
    return {country: COUNTRIES[0], localNumber: ''};
  }
  const cleanedFull = fullNumber.replace(/\s+/g, '');
  for (const country of COUNTRIES) {
    const prefix = `+${country.callingCode}`;
    if (cleanedFull.startsWith(prefix)) {
      return {
        country,
        localNumber: cleanedFull.slice(prefix.length).replace(/\D/g, '').slice(0, 10),
      };
    }
  }
  return {
    country: COUNTRIES[0],
    localNumber: fullNumber.replace(/\D/g, '').slice(-10),
  };
}

/** Compute age in years from an ISO or YYYY-MM-DD DOB string. */
export function calculateAgeFromDob(dobString: string): string {
  if (!dobString) return '';
  const dob = new Date(dobString);
  if (Number.isNaN(dob.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < dob.getDate())
  ) {
    age--;
  }
  return age >= 0 ? String(age) : '';
}

function normalizeCropImage(
  image: CropPickerImage,
  filePrefix: string,
): SelectedPhotoFile | null {
  const mime = (image.mime || '').toLowerCase();
  if (mime !== 'image/jpeg' && mime !== 'image/png') {
    Alert.alert(
      'Unsupported File Format',
      'Please select a JPG or PNG image.',
    );
    return null;
  }

  if (typeof image.size === 'number' && image.size > MAX_IMAGE_SIZE_BYTES) {
    Alert.alert(
      'File Too Large',
      'Image size must be 5MB or less. Please select a smaller photo.',
    );
    return null;
  }

  let uri = image.path;
  if (
    Platform.OS === 'android' &&
    uri &&
    !uri.startsWith('file://') &&
    !uri.startsWith('content://')
  ) {
    uri = `file://${uri}`;
  }

  const extension = mime === 'image/png' ? 'png' : 'jpg';
  return {
    uri,
    type: mime,
    name: `${filePrefix}_${Date.now()}.${extension}`,
  };
}

export async function requestAndroidCameraPermission(
  rationaleMessage = 'HealTrack Rehab needs camera access to capture an identification photo.',
): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.CAMERA,
    {
      title: 'Camera Permission',
      message: rationaleMessage,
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
      'Camera access was permanently denied. Please enable Camera permission in App Settings to capture a live photo.',
      [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Open Settings', onPress: () => Linking.openSettings()},
      ],
    );
  } else {
    Alert.alert(
      'Camera Permission Denied',
      'Please allow camera access to capture a live identification photo.',
    );
  }
  return false;
}

export async function pickCroppedPhotoFromGallery(
  filePrefix = 'patient',
): Promise<SelectedPhotoFile | null> {
  try {
    const image = await ImagePicker.openPicker(IMAGE_PICKER_OPTIONS);
    return normalizeCropImage(image, filePrefix);
  } catch (error: any) {
    if (error?.code === 'E_PICKER_CANCELLED') {
      return null;
    }
    Alert.alert(
      'Photo Error',
      error?.message || 'Unable to select photo from gallery.',
    );
    return null;
  }
}

export async function captureCroppedPhotoWithCamera(
  filePrefix = 'patient',
  rationaleMessage?: string,
): Promise<SelectedPhotoFile | null> {
  try {
    const ok = await requestAndroidCameraPermission(rationaleMessage);
    if (!ok) return null;
    const image = await ImagePicker.openCamera(IMAGE_PICKER_OPTIONS);
    return normalizeCropImage(image, filePrefix);
  } catch (error: any) {
    if (error?.code === 'E_PICKER_CANCELLED') {
      return null;
    }
    Alert.alert('Photo Error', error?.message || 'Unable to open camera.');
    return null;
  }
}

export function cleanTempCroppedImages(): void {
  ImagePicker.clean().catch(() => {});
}
