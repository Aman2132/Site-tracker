import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import {
  newInventoryUsageId,
  sendInventoryUsage,
  subscribeToInventoryProofPhotos,
  subscribeToInventoryUsage,
} from '@/api/inventoryApi';
import { fetchPersonProfile } from '@/api/peopleApi';
import { HAS_FIREBASE_CONFIG, INVENTORY } from '@/constants/config';
import { usePhotoQueueController } from '@/controllers/usePhotoQueueController';
import { loadInventoryUsageState, saveInventoryUsageState } from '@/services/inventoryUsageStorage';
import { useAuthStore } from '@/store/useAuthStore';
import { useInventoryUsageStore } from '@/store/useInventoryUsageStore';
import { usePhotoStore } from '@/store/usePhotoStore';
import {
  InventoryUsageState,
  InventoryUsageDraft,
  InventoryUsageRecord,
  Photo,
  SiteInventoryAllocation,
} from '@/types/domain';
import { allocationUsageProblem, parseQuantity } from '@/utils/inventory';
import { canEditSiteInventory, hasOwnerAccess } from '@/utils/roles';

const EMPTY: InventoryUsageState = { draft: null, queue: [] };
const sending = new Set<string>();
const submissions = new Map<string, Promise<void>>();

/** A durable draft and outbox shared by the camera and inventory entry points. */
export function useInventoryUsageController(siteId: string, allocations: SiteInventoryAllocation[]) {
  const profile = useAuthStore(state => state.profile);
  const personId = profile?.id;
  const data = useInventoryUsageStore(state => (personId ? state.byPerson[personId] : undefined)) ?? EMPTY;
  const photosLoadedFor = usePhotoStore(state => state.loadedFor);
  const localPhotos = usePhotoStore(state => state.photos);
  const { syncSelected } = usePhotoQueueController();
  const [history, setHistory] = useState<InventoryUsageRecord[]>([]);
  const [proofPhotos, setProofPhotos] = useState<Photo[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    setReady(false);
    if (!personId) return;
    const existing = useInventoryUsageStore.getState().byPerson[personId];
    const load = existing ? Promise.resolve(existing) : loadInventoryUsageState(personId);
    load
      .then(saved => {
        if (!active) return;
        // A camera action may have created a draft while disk was being read.
        const current = useInventoryUsageStore.getState().byPerson[personId];
        useInventoryUsageStore
          .getState()
          .setData(personId, current ? { ...saved, draft: current.draft } : saved);
        setReady(true);
      })
      .catch(() => {
        if (active) setProblem('Could not read saved inventory work. Reopen Inventory to retry.');
      });
    return () => {
      active = false;
    };
  }, [personId]);

  useEffect(() => {
    setHistory([]);
    if (!siteId || !HAS_FIREBASE_CONFIG) return;
    return subscribeToInventoryUsage(siteId, setHistory, () =>
      setProblem('Could not load usage history. Pull down to refresh.')
    );
  }, [siteId, profile?.siteIds?.join(',')]);

  const proofKey = [...new Set(history.flatMap(record => record.proofPhotoIds ?? []))].sort().join(',');
  useEffect(() => {
    setProofPhotos([]);
    if (!proofKey || !HAS_FIREBASE_CONFIG) return;
    return subscribeToInventoryProofPhotos(proofKey.split(','), setProofPhotos);
  }, [proofKey, personId]);

  const changeData = useCallback(
    (next: InventoryUsageState) => {
      if (!personId) return Promise.reject(new Error('Sign in again.'));
      useInventoryUsageStore.getState().setData(personId, next);
      return saveInventoryUsageState(personId, next);
    },
    [personId]
  );

  const updateDraft = useCallback(
    (changes: Partial<InventoryUsageDraft>) => {
      if (!personId) return;
      const current = useInventoryUsageStore.getState().byPerson[personId] ?? EMPTY;
      if (!current.draft) return;
      setProblem(null);
      changeData({ ...current, draft: { ...current.draft, ...changes } }).catch(() =>
        setProblem('Could not save this draft on the phone. Keep this screen open and retry.')
      );
    },
    [personId, changeData]
  );

  const beginUsage = useCallback(
    (allocation: SiteInventoryAllocation) => {
      if (!personId || !canEditSiteInventory(profile, allocation.siteId)) return;
      const current = useInventoryUsageStore.getState().byPerson[personId] ?? EMPTY;
      if (current.draft) {
        setMessage('Your unfinished usage is open. Save or discard it before starting another.');
        return;
      }
      setMessage(null);
      changeData({
        ...current,
        draft: {
          siteId: allocation.siteId,
          allocationId: allocation.id,
          quantity: '',
          note: '',
          proofPhotoIds: [],
        },
      }).catch(() => setProblem('Could not save your draft on this phone.'));
    },
    [personId, profile, changeData]
  );

  const discardDraft = useCallback(async () => {
    if (!personId) return;
    const current = useInventoryUsageStore.getState().byPerson[personId] ?? EMPTY;
    await changeData({ ...current, draft: null }).catch(() => setProblem('Could not discard the draft.'));
    useInventoryUsageStore.getState().setCaptureFor(null);
  }, [personId, changeData]);

  const attachUsagePhoto = useCallback(
    (photoId: string): string | null => {
      if (!personId || !ready) return 'Inventory is still loading.';
      const photo = usePhotoStore
        .getState()
        .photos.find(item => item.id === photoId && item.personId === personId);
      if (!photo?.siteId || !canEditSiteInventory(profile, photo.siteId))
        return 'You need inventory editing access at the photo’s site.';
      const current = useInventoryUsageStore.getState().byPerson[personId] ?? EMPTY;
      if (current.draft && current.draft.siteId !== photo.siteId)
        return 'Save or discard your unfinished usage at the other site first. Your photo is saved in Photos.';
      const draft = current.draft ?? {
        siteId: photo.siteId,
        allocationId: '',
        quantity: '',
        note: '',
        proofPhotoIds: [],
      };
      if (!draft.proofPhotoIds.includes(photoId) && draft.proofPhotoIds.length >= INVENTORY.maxProofPhotos)
        return `Attach up to ${INVENTORY.maxProofPhotos} photos.`;
      const next = {
        ...current,
        draft: { ...draft, proofPhotoIds: [...new Set([...draft.proofPhotoIds, photoId])] },
      };
      changeData(next).catch(() => setProblem('Could not save your attached photo selection.'));
      useInventoryUsageStore.getState().setCaptureFor(null);
      return null;
    },
    [personId, ready, profile, changeData]
  );

  const flush = useCallback(async () => {
    if (!personId || sending.has(personId) || !HAS_FIREBASE_CONFIG || !ready || photosLoadedFor !== personId)
      return;
    const queue = useInventoryUsageStore.getState().byPerson[personId]?.queue ?? [];
    if (!queue.length) return;
    sending.add(personId);
    try {
      const fresh = await fetchPersonProfile(personId, 'server');
      for (const record of queue) {
        if (useAuthStore.getState().profile?.id !== personId) return;
        if (!canEditSiteInventory(fresh, record.siteId))
          throw new Error(
            'Editing access changed. This update is saved on your phone; ask your admin to restore access.'
          );
        const photos = usePhotoStore.getState().photos;
        const unsynced = record.proofPhotoIds.filter(id =>
          photos.some(photo => photo.id === id && !photo.synced)
        );
        if (unsynced.length) await syncSelected(unsynced);
        if (unsynced.some(id => !usePhotoStore.getState().photos.find(photo => photo.id === id)?.synced))
          throw new Error('Waiting for attached photos to upload. Usage will retry automatically.');
        if (useAuthStore.getState().profile?.id !== personId) return;
        await sendInventoryUsage({
          ...record,
          actorRole:
            fresh?.appRole === 'supervisor'
              ? 'supervisor'
              : hasOwnerAccess(fresh?.appRole)
                ? 'admin'
                : 'crew',
        });
        await submissions.get(personId);
        const current = useInventoryUsageStore.getState().byPerson[personId] ?? EMPTY;
        await changeData({ ...current, queue: current.queue.filter(item => item.id !== record.id) });
      }
      setProblem(null);
      setMessage('Usage saved, including any attached photos.');
    } catch (error) {
      setProblem(
        error instanceof Error
          ? error.message
          : 'Waiting for a connection. Your update is saved on this phone.'
      );
    } finally {
      sending.delete(personId);
    }
  }, [personId, ready, photosLoadedFor, changeData, syncSelected]);

  useEffect(() => {
    if (!ready || !data.queue.length) return;
    flush();
    const timer = setInterval(() => flush(), INVENTORY.retryMs);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') flush();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, data.queue.length, flush]);

  const saveUsage = useCallback(
    async (checkedInSiteId: string | null) => {
      if (!personId || !profile || !data.draft || busy || submissions.has(personId)) return;
      const draft = data.draft;
      const allocation = allocations.find(item => item.id === draft.allocationId);
      if (!allocation) {
        setProblem('Select an inventory item.');
        return;
      }
      if (!canEditSiteInventory(profile, allocation.siteId)) {
        setProblem('You do not have editing access for this site.');
        return;
      }
      if (checkedInSiteId !== allocation.siteId && !hasOwnerAccess(profile.appRole)) {
        setProblem('Check in at this site before recording usage.');
        return;
      }
      const quantity = parseQuantity(draft.quantity);
      const error =
        quantity == null
          ? 'Enter the quantity used now.'
          : allocationUsageProblem(allocation, quantity, draft.note, INVENTORY.maxNoteChars);
      if (error || quantity == null) {
        setProblem(error);
        return;
      }
      if (Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 1e-6) {
        setProblem('Use at most three decimal places for the quantity.');
        return;
      }
      if (draft.proofPhotoIds.length > INVENTORY.maxProofPhotos) {
        setProblem(`Attach up to ${INVENTORY.maxProofPhotos} photos.`);
        return;
      }
      const availablePhotos = [...localPhotos, ...proofPhotos];
      if (
        draft.proofPhotoIds.some(
          id =>
            !availablePhotos.some(
              photo => photo.id === id && photo.siteId === draft.siteId && photo.mediaType !== 'video'
            )
        )
      ) {
        setProblem(
          'An attached photo is unavailable or belongs to another site. Remove it and choose again.'
        );
        return;
      }
      let finishSubmission!: () => void;
      submissions.set(
        personId,
        new Promise<void>(resolve => {
          finishSubmission = resolve;
        })
      );
      setBusy(true);
      try {
        const record = {
          id: newInventoryUsageId(),
          allocationId: allocation.id,
          siteId: allocation.siteId,
          name: allocation.name,
          unit: allocation.unit,
          quantity,
          note: draft.note.trim(),
          proofPhotoIds: draft.proofPhotoIds,
          actorId: profile.id,
          actorName: profile.name,
          actorRole:
            profile.appRole === 'supervisor'
              ? ('supervisor' as const)
              : hasOwnerAccess(profile.appRole)
                ? ('admin' as const)
                : ('crew' as const),
          at: Date.now(),
        };
        const current = useInventoryUsageStore.getState().byPerson[personId] ?? EMPTY;
        const next = { draft: null, queue: [...current.queue, record] };
        // Durability precedes success or closing the form.
        await saveInventoryUsageState(personId, next);
        useInventoryUsageStore.getState().setData(personId, next);
        setProblem(null);
        setMessage('Saved on this phone · waiting to sync.');
      } catch {
        setProblem('Could not save on this phone. Your draft is still open; retry.');
      } finally {
        submissions.delete(personId);
        finishSubmission();
        setBusy(false);
      }
    },
    [personId, profile, data, busy, allocations, localPhotos, proofPhotos]
  );

  const photos = useMemo(() => {
    const map = new Map(proofPhotos.map(photo => [photo.id, photo]));
    for (const photo of localPhotos) if (photo.personId === personId) map.set(photo.id, photo);
    return [...map.values()].sort((a, b) => b.takenAt - a.takenAt);
  }, [localPhotos, proofPhotos, personId]);

  return {
    usageDraft: data.draft,
    usageQueue: data.queue,
    usageHistory: history,
    usagePhotos: photos,
    usageProblem: problem,
    usageMessage: message,
    usageBusy: busy,
    usageReady: ready,
    updateUsageDraft: updateDraft,
    beginUsage,
    discardUsageDraft: discardDraft,
    saveUsage,
    retryUsage: flush,
    attachUsagePhoto,
    prepareUsageCapture: () => {
      if (personId) useInventoryUsageStore.getState().setCaptureFor(personId);
    },
  };
}
