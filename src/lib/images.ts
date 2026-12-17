import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export const IMAGE_BUCKET = 'donation-images';

export type PickedImage = {
  uri: string;
  bytes: ArrayBuffer;
  contentType: string;
};

export async function pickImage(
  source: 'library' | 'camera' = 'library',
  config?: { allowsEditing?: boolean }
): Promise<PickedImage | null> {
  if (source === 'camera' && Platform.OS !== 'web') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error(permission.canAskAgain
      ? 'Izinkan akses kamera untuk mengambil foto.'
      : 'Aktifkan izin kamera untuk SisaBaik di Pengaturan perangkat.');
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: config?.allowsEditing ?? true,
    quality: 0.8,
    base64: true,
  };
  const result = await (source === 'camera'
    ? ImagePicker.launchCameraAsync(options)
    : ImagePicker.launchImageLibraryAsync(options));
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset.base64) throw new Error('Foto gagal dibaca. Pilih ulang foto.');
  const bytes = Uint8Array.from(atob(asset.base64), c => c.charCodeAt(0));
  if (bytes.byteLength > 5 * 1024 * 1024) throw new Error('Ukuran foto maksimal 5 MB.');
  return { uri: asset.uri, bytes: bytes.buffer, contentType: 'image/jpeg' };
}

export async function uploadImage(image: PickedImage, folder: string) {
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, image.bytes, { contentType: image.contentType, upsert: false });
  if (error) throw new Error(error.message);
  return { path, url: supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl };
}

export async function removeProfileImage(url: string, userId: string) {
  const base = supabase.storage.from(IMAGE_BUCKET).getPublicUrl('').data.publicUrl;
  if (!url.startsWith(base)) return;
  const path = decodeURIComponent(url.slice(base.length));
  if (!path.startsWith(`${userId}/profiles/`)) return;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove([path]);
  if (error) console.warn('Foto lama tidak dapat dibersihkan:', error.message);
}
