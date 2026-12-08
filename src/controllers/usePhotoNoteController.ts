import { useCallback, useMemo } from 'react';

import { useSiteInventoryFeed } from './useInventoryController';

import { logInventoryUsage } from '@/api/inventoryApi';
import { INVENTORY, PHOTO_NOTE } from '@/constants/config';
import { refreshPhotoStamp } from '@/controllers/photoStampActions';
import { addLocalPhoto, setLocalPhotoInventory, setLocalPhotoNote } from '@/services/photoQueueStorage';
import { countPhotoStampNoteLines } from '@/services/photoStampService';
import { useAuthStore } from '@/store/useAuthStore';
import { useInventoryStore } from '@/store/useInventoryStore';
import { usePhotoStore } from '@/store/usePhotoStore';
import { linkableEntries, usageProblem } from '@/utils/inventory';
import { sharedValue } from '@/utils/photos';
import { canManageInventoryInApp } from '@/utils/roles';

const stampFitMessage = `Shorten the note to fit in ${PHOTO_NOTE.maxStampLines} lines on the photo.`;

/**
 * The capture preview and Photos can edit notes and inventory links before upload.
 * Hold the selected captures back from upload while editing.
 */
export function usePhotoNoteController({ inventoryOnly = false } = {}) {
  const editingIds = usePhotoStore(state => state.noteEditingIds);
  const photos = usePhotoStore(state => state.photos);
  const setNoteEditingIds = usePhotoStore(state => state.setNoteEditingIds);
  const profile = useAuthStore(state => state.profile);
  const myId = profile?.id;
  const canManageInventory = canManageInventoryInApp(profile?.appRole);
  const entries = useInventoryStore(state => state.entries);
  useSiteInventoryFeed();

  /** The selection, minus anything uploaded in the meantime (too late to change). */
  const editing = useMemo(
    () => photos.filter(photo => editingIds.includes(photo.id) && !photo.synced),
    [photos, editingIds]
  );
  /** Only supervisors may link deliveries as proof or log inventory usage from a photo. */
  const linkable = useMemo(() => {
    if (!editing.length || !myId || !canManageInventory) return [];
    return linkableEntries(entries, myId, sharedValue(editing.map(photo => photo.siteId)) || undefined);
  }, [entries, myId, canManageInventory, editing]);

  const openNote = useCallback(
    (ids: string | string[]) => {
      const { syncStatus } = usePhotoStore.getState();
      setNoteEditingIds((Array.isArray(ids) ? ids : [ids]).filter(id => syncStatus[id] !== 'syncing'));
    },
    [setNoteEditingIds]
  );
  const closeNote = useCallback(() => setNoteEditingIds([]), [setNoteEditingIds]);
  /** Adds or drops one capture from the batch being edited. */
  const toggle = useCallback(
    (id: string) => {
      const current = usePhotoStore.getState().noteEditingIds;
      setNoteEditingIds(current.includes(id) ? current.filter(x => x !== id) : [...current, id]);
    },
    [setNoteEditingIds]
  );

  /**
   * Applies changes to the selected captures and, when `used` is given,
   * logs that much of the linked item as
   * consumed — once for the whole batch, with the note as its reason. Checks
   * the usage first so nothing is saved half-way. Resolves with what's wrong, or null.
   */
  const saveNote = useCallback(
    async (input: string, inventoryId: string | null, used: number | null) => {
      const { noteEditingIds, photos: all, syncStatus, setNote, setInventoryId } = usePhotoStore.getState();
      if (!inventoryOnly && input.length > PHOTO_NOTE.maxChars) {
        return `Shorten the note to ${PHOTO_NOTE.maxChars} characters.`;
      }
      const note = inventoryOnly ? null : input.trim();
      const selected = all.filter(
        photo => noteEditingIds.includes(photo.id) && !photo.synced && syncStatus[photo.id] !== 'syncing'
      );
      if (!selected.length) return 'These photos are no longer available to edit.';
      if (note !== null && selected.some(photo => photo.localStamp && photo.mediaType !== 'video')) {
        try {
          if ((await countPhotoStampNoteLines(note)) > PHOTO_NOTE.maxStampLines) return stampFitMessage;
        } catch (error) {
          console.warn('[photos] could not check note layout', error);
          return 'Could not check how the note fits on the photo. Try again.';
        }
        if (usePhotoStore.getState().noteEditingIds !== noteEditingIds) {
          return 'The selected photos changed. Try again.';
        }
      }
      const entry = inventoryId
        ? useInventoryStore.getState().entries.find(e => e.id === inventoryId)
        : undefined;
      // A photo note may be longer than a usage note is allowed to be; the usage log keeps the start.
      const usageNote = ((note ?? sharedValue(selected.map(photo => photo.note))) || 'Photo proof').slice(
        0,
        INVENTORY.maxNoteChars
      );
      if (used != null) {
        if (!canManageInventory) return 'Only supervisors can update inventory.';
        if (!entry) return 'That item is not available any more.';
        const problem = usageProblem(entry, used, usageNote, INVENTORY.maxNoteChars);
        if (problem) return problem;
      }
      for (const photo of selected) {
        if (usePhotoStore.getState().syncStatus[photo.id] === 'syncing') continue;
        try {
          // Restore a missing row from the preview's retained capture before editing.
          await addLocalPhoto(photo);
          if (note !== null) await setLocalPhotoNote(photo.personId, photo.id, note);
          await setLocalPhotoInventory(photo.personId, photo.id, inventoryId);
        } catch (error) {
          console.warn('[photos] could not save photo details —', error);
          return 'Could not save photo details on this phone. Your original is kept. Try again.';
        }
        if (note !== null) {
          setNote(photo.id, note);
        }
        setInventoryId(photo.id, inventoryId);
        if (note === null) continue;
        try {
          await refreshPhotoStamp({ ...photo, note });
        } catch (error) {
          console.warn('[photos] note stamp failed —', error);
          return 'Your note is saved. Could not stamp the photo yet; tap Save to retry.';
        }
      }
      // Not awaited: offline, Firestore only resolves once the server has it; the sheet shouldn't hang.
      if (used != null && entry && profile) {
        logInventoryUsage(entry.id, used, usageNote, { id: profile.id, name: profile.name }).catch(error =>
          console.warn('[inventory] usage from photo failed —', error)
        );
      }
      return null;
    },
    [canManageInventory, inventoryOnly, profile]
  );

  return {
    editing,
    /** Prefilled when every selected capture has the same note / link. */
    sharedNote: sharedValue(editing.map(photo => photo.note)),
    sharedInventoryId: sharedValue(editing.map(photo => photo.inventoryId)) || undefined,
    visible: editingIds.length > 0,
    linkable,
    openNote,
    closeNote,
    toggle,
    saveNote,
  };
}
