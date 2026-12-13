import { getSupabaseClient } from '@/services/supabase/client';

export const ITEM_IMAGES_BUCKET = 'item-images';
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB (matches bucket limit)

export interface UploadItemImageParams {
  ownerId: string;
  itemId: string;
  localUri: string;
  onProgress?: (percent: number) => void;
}

export interface UploadItemImageResult {
  downloadUrl: string;
  storagePath: string;
}

export function validateImageFileSize(fileSize?: number | null): void {
  if (typeof fileSize === 'number' && fileSize > MAX_IMAGE_SIZE_BYTES) {
    const sizeMb = (fileSize / (1024 * 1024)).toFixed(1);
    throw new Error(
      `Selected image is too large (${sizeMb} MB). Maximum allowed size is 5 MB.`,
    );
  }
}

function detectMimeAndExtension(uri: string, headerContentType: string | null): {
  contentType: string;
  ext: string;
} {
  const lowerHeader = (headerContentType ?? '').toLowerCase();
  const lowerUri = uri.toLowerCase();

  if (lowerHeader.includes('png') || lowerUri.endsWith('.png')) {
    return { contentType: 'image/png', ext: 'png' };
  }
  if (lowerHeader.includes('webp') || lowerUri.endsWith('.webp')) {
    return { contentType: 'image/webp', ext: 'webp' };
  }
  if (lowerHeader.includes('heic') || lowerUri.endsWith('.heic')) {
    return { contentType: 'image/heic', ext: 'heic' };
  }
  return { contentType: 'image/jpeg', ext: 'jpg' };
}

/**
 * Uploads a local image URI to Supabase Storage (`item-images/{ownerId}/{itemId}/...`)
 * using ArrayBuffer (Expo Go iOS/Android reliable) with strict 5 MB validation.
 * Returns ONLY the public CDN URL and internal storage path.
 */
export async function uploadItemImage({
  ownerId,
  itemId,
  localUri,
  onProgress,
}: UploadItemImageParams): Promise<UploadItemImageResult> {
  const supabase = getSupabaseClient();
  onProgress?.(10);

  const response = await fetch(localUri);
  if (!response.ok) {
    throw new Error('Could not read the selected image from your device.');
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength <= 0) {
    throw new Error('Selected image file appears to be empty.');
  }
  validateImageFileSize(arrayBuffer.byteLength);

  const { contentType, ext } = detectMimeAndExtension(
    localUri,
    response.headers.get('content-type'),
  );
  const storagePath = `${ownerId}/${itemId}/${Date.now()}.${ext}`;

  onProgress?.(45);

  const { error: uploadError } = await supabase.storage
    .from(ITEM_IMAGES_BUCKET)
    .upload(storagePath, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data } = supabase.storage
    .from(ITEM_IMAGES_BUCKET)
    .getPublicUrl(storagePath);

  onProgress?.(100);

  return {
    downloadUrl: data.publicUrl,
    storagePath,
  };
}

function extractStoragePathFromPublicUrl(url: string): string | null {
  const marker = `/storage/v1/object/public/${ITEM_IMAGES_BUCKET}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return decodeURIComponent(url.slice(idx + marker.length));
}

/**
 * Safely deletes an item image from Supabase Storage.
 * Ignores missing files so item editing/deletion never fails on cleanup.
 */
export async function deleteItemImage(params: {
  imageStoragePath?: string | null;
  imageUrl?: string | null;
}): Promise<void> {
  const targetPath =
    params.imageStoragePath ||
    (params.imageUrl ? extractStoragePathFromPublicUrl(params.imageUrl) : null);

  if (!targetPath) return;

  try {
    const supabase = getSupabaseClient();
    await supabase.storage.from(ITEM_IMAGES_BUCKET).remove([targetPath]);
  } catch (error) {
    console.warn('[FindIt Storage] Could not delete associated image:', error);
  }
}
