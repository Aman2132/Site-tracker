import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { usePhotoQueueController } from '@/controllers/usePhotoQueueController';
import { useAuthStore } from '@/store/useAuthStore';
import { useInventoryUsageStore } from '@/store/useInventoryUsageStore';
import { usePhotoStore } from '@/store/usePhotoStore';
import { Photo } from '@/types/domain';
import { canEditSiteInventory, hasOwnerAccess } from '@/utils/roles';

/** Open each finished capture for review. Only Upload approves sending that photo. */
export function useCapturePreviewController(lastCaptureId: string | null) {
  const { syncOne, syncStatus } = usePhotoQueueController();
  const photos = usePhotoStore(state => state.photos);
  const profile = useAuthStore(state => state.profile);
  const captureFor = useInventoryUsageStore(state => state.captureFor);
  const [previewId, setPreviewId] = useState<string | null>(null);

  useEffect(() => {
    if (lastCaptureId) setPreviewId(lastCaptureId);
  }, [lastCaptureId]);

  const closePreview = useCallback(() => setPreviewId(null), []);
  useFocusEffect(
    useCallback(
      () => () => {
        closePreview();
        useInventoryUsageStore.getState().setCaptureFor(null);
      },
      [closePreview]
    )
  );

  const preview = photos.find(photo => photo.id === previewId && photo.personId === profile?.id) ?? null;
  const lastPhoto = useMemo(
    () =>
      photos.reduce<Photo | null>(
        (newest, photo) =>
          photo.personId === profile?.id && (!newest || photo.takenAt > newest.takenAt) ? photo : newest,
        null
      ),
    [photos, profile?.id]
  );
  const upload = useCallback(() => {
    if (preview) return syncOne(preview.id);
  }, [preview, syncOne]);

  return {
    preview,
    canUseInventory: Boolean(
      preview?.siteId && preview.mediaType !== 'video' && canEditSiteInventory(profile, preview.siteId)
    ),
    attachingToUsage: captureFor === profile?.id,
    lastPhoto,
    photosTab: hasOwnerAccess(profile?.appRole) ? 'Photos' : 'MyPhotos',
    openPreview: setPreviewId,
    closePreview,
    upload,
    uploading: !!preview && syncStatus[preview.id] === 'syncing',
    error:
      preview && syncStatus[preview.id] === 'failed'
        ? 'Could not upload. Your photo is safe on this phone. Retry or upload later from Photos.'
        : null,
  };
}
