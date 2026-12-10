import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import {
  createInventoryEntry,
  inventoryEntryExists,
  logInventoryUsage,
  recordSiteAllocationUsage,
  subscribeToSiteAllocations,
  subscribeToSiteInventory,
  updateLegacyInventoryBySupervisor,
  updateSiteAllocationBySupervisor,
} from '@/api/inventoryApi';
import { fetchSitesByIds } from '@/api/sitesApi';
import { HAS_FIREBASE_CONFIG, INVENTORY } from '@/constants/config';
import { refreshOwnProfile } from '@/controllers/refreshOwnProfile';
import { useInventoryUsageController } from '@/controllers/useInventoryUsageController';
import { usePullToRefresh } from '@/controllers/usePullToRefresh';
import { loadOutbox, saveOutbox } from '@/services/inventoryOutbox';
import { useAuthStore } from '@/store/useAuthStore';
import { useInventoryStore } from '@/store/useInventoryStore';
import { useShiftStore } from '@/store/useShiftStore';
import { useSiteVisitStore } from '@/store/useSiteVisitStore';
import { InventoryDraft, InventoryEntry, SiteInventoryAllocation } from '@/types/domain';
import {
  allocationEditProblem,
  allocationUsageProblem,
  cleanText,
  draftProblem,
  isAllocationDepleted,
  isUsedUp,
  itemSuggestions,
  lastUnitFor,
  mergeInventory,
  usageProblem,
} from '@/utils/inventory';
import { canEditSiteInventory, hasOwnerAccess } from '@/utils/roles';
import { prioritizeSites } from '@/utils/sitePriority';

/** Entries handed to Firestore this app run; shared so two screens never send one twice. */
const inFlight = new Set<string>();

async function dropFromOutbox(personId: string, id: string) {
  const outbox = useInventoryStore.getState().outbox.filter(e => e.id !== id);
  useInventoryStore.getState().setOutbox(outbox);
  await saveOutbox(personId, outbox);
}

/**
 * Sends one saved entry. A fresh one goes straight to Firestore (it shows at
 * once, marked pending, and lands when there's signal). One left over from an
 * earlier app run is checked first: it may have reached the server before the
 * app closed.
 */
async function send(personId: string, entry: InventoryEntry, fresh: boolean): Promise<string | null> {
  if (inFlight.has(entry.id)) return null;
  inFlight.add(entry.id);
  try {
    if (fresh || !(await inventoryEntryExists(entry.id))) await createInventoryEntry(entry);
    await dropFromOutbox(personId, entry.id);
    return null;
  } catch (error) {
    console.warn('[inventory] send failed —', error);
    return error instanceof Error ? error.message : 'Could not send.';
  } finally {
    inFlight.delete(entry.id);
  }
}

/**
 * Keeps the inventory store live with site stock allocations (`siteInventory`)
 * and legacy deliveries (`inventory`) for every active assigned person.
 */
export function useSiteInventoryFeed(refreshNonce = 0) {
  const profile = useAuthStore(state => state.profile);
  const personId = profile?.id;
  const siteIds = profile?.active === false ? [] : (profile?.siteIds ?? []);
  const siteIdsKey = siteIds.join(',');

  useEffect(() => {
    if (!personId || !HAS_FIREBASE_CONFIG || siteIds.length === 0) {
      useInventoryStore.getState().setEntries([]);
      useInventoryStore.getState().setLoaded(true);
      useInventoryStore.getState().setAllocations([]);
      useInventoryStore.getState().setAllocationsLoaded(true);
      return;
    }

    const unsubEntries = subscribeToSiteInventory(
      siteIds,
      list => {
        useInventoryStore.getState().setEntries(list);
        useInventoryStore.getState().setLoaded(true);
      },
      error => {
        console.warn('[inventory] live list stopped —', error);
        useInventoryStore.getState().setLoaded(true);
      }
    );

    const unsubAllocations = subscribeToSiteAllocations(
      siteIds,
      list => {
        useInventoryStore.getState().setAllocations(list);
        useInventoryStore.getState().setAllocationsLoaded(true);
      },
      error => {
        console.warn('[inventory] site allocations stopped —', error);
        useInventoryStore.getState().setAllocationsLoaded(true);
      }
    );

    return () => {
      unsubEntries();
      unsubAllocations();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- siteIdsKey stands in for siteIds
  }, [personId, siteIdsKey, refreshNonce]);
}

/**
 * Assigned-site Inventory tab controller: manages project-allocated site stock
 * (`siteInventory`) and legacy delivery entries (`inventory`). Mutations require site editing access.
 */
export function useInventoryController() {
  const profile = useAuthStore(state => state.profile);
  const personId = profile?.id;
  const canManage = Boolean(profile?.siteIds?.some(id => canEditSiteInventory(profile, id)));
  const entries = useInventoryStore(state => state.entries);
  const outbox = useInventoryStore(state => state.outbox);
  const loaded = useInventoryStore(state => state.loaded);
  const allocations = useInventoryStore(state => state.allocations);
  const allocationsLoaded = useInventoryStore(state => state.allocationsLoaded);
  const sites = useShiftStore(state => state.sites);
  const activeShift = useShiftStore(state => state.active);
  const activeSiteId = activeShift?.siteId;
  const visits = useSiteVisitStore(state => (personId ? state.byPerson[personId] : undefined)) ?? {};
  const sitePriority = prioritizeSites(
    sites.filter(site => profile?.siteIds?.includes(site.id)),
    activeSiteId,
    visits
  );
  const checkedInSiteId = activeShift && !activeShift.paused ? activeShift.siteId : null;
  const isShiftPaused = Boolean(activeShift?.paused);
  const [selectedSite, setSelectedSite] = useState('');
  const selectedSiteId = profile?.siteIds?.includes(selectedSite)
    ? selectedSite
    : checkedInSiteId && profile?.siteIds?.includes(checkedInSiteId)
      ? checkedInSiteId
      : (profile?.siteIds?.[0] ?? '');
  const usage = useInventoryUsageController(selectedSiteId, allocations);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const flush = useCallback(async () => {
    if (!personId || !canManage || !HAS_FIREBASE_CONFIG) return;
    const results = await Promise.all(
      useInventoryStore.getState().outbox.map(entry => send(personId, entry, false))
    );
    setSyncError(results.find(Boolean) ?? null);
  }, [personId, canManage]);

  useSiteInventoryFeed(refreshNonce);

  const refreshWork = useCallback(async () => {
    const fresh = await refreshOwnProfile();
    if (fresh && HAS_FIREBASE_CONFIG) {
      await fetchSitesByIds(fresh.siteIds ?? [])
        .then(list => useShiftStore.getState().setSites(list))
        .catch(error => console.warn('[inventory] load sites failed —', error));
    }
    await flush();
    setRefreshNonce(n => n + 1);
  }, [flush]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshWork);

  useEffect(() => {
    if (!personId || !canManage) return;
    loadOutbox(personId).then(saved => {
      useInventoryStore.getState().setOutbox(saved);
      flush();
    });
  }, [personId, canManage, flush]);

  const waiting = outbox.length > 0 && canManage;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(flush, INVENTORY.retryMs);
    const subscription = AppState.addEventListener('change', state => state === 'active' && flush());
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [waiting, flush]);

  const assignedSitesKey = (profile?.siteIds ?? []).join(',');
  useEffect(() => {
    let current = true;
    if (!personId || !HAS_FIREBASE_CONFIG) return;
    fetchSitesByIds(assignedSitesKey ? assignedSitesKey.split(',') : [])
      .then(list => {
        if (current) useShiftStore.getState().setSites(list);
      })
      .catch(error => console.warn('[inventory] load sites failed', error));
    return () => {
      current = false;
    };
  }, [personId, assignedSitesKey]);

  const items = useMemo(() => mergeInventory(entries, outbox), [entries, outbox]);
  const listed = useMemo(() => [...items].sort((a, b) => Number(isUsedUp(a)) - Number(isUsedUp(b))), [items]);
  const siteNames = useMemo(() => Object.fromEntries(sites.map(s => [s.id, s.name])), [sites]);
  const checkedInSiteName = checkedInSiteId
    ? (siteNames[checkedInSiteId] ?? activeShift?.siteName ?? 'Current site')
    : null;
  const listedAllocations = useMemo(
    () =>
      selectedSiteId
        ? allocations
            .filter(a => a.siteId === selectedSiteId)
            .sort(
              (a, b) =>
                Number(isAllocationDepleted(a) && a.usedQuantity <= a.quantity + 1e-9) -
                  Number(isAllocationDepleted(b) && b.usedQuantity <= b.quantity + 1e-9) ||
                b.allocatedAt - a.allocatedAt
            )
        : [],
    [allocations, selectedSiteId]
  );

  const add = useCallback(
    async (): Promise<string | null> => 'New stock must be added by an admin from the dashboard.',
    []
  );

  const editEntry = useCallback(
    async (entry: InventoryEntry, draft: InventoryDraft, usedQuantity: number): Promise<string | null> => {
      if (!profile) return 'Sign in again.';
      if (!canEditSiteInventory(profile, entry.siteId) || !canEditSiteInventory(profile, draft.siteId))
        return 'You do not have editing access for this site.';
      if (entry.pending) return 'Still sending this item — try again once it has synced.';
      const problem = draftProblem(draft, INVENTORY);
      if (problem) return problem;
      if (!Number.isFinite(usedQuantity) || usedQuantity < 0) {
        return 'Used quantity must be 0 or more.';
      }
      if (!HAS_FIREBASE_CONFIG) return 'Connect Firebase to edit entries.';
      try {
        await updateLegacyInventoryBySupervisor(
          entry.id,
          {
            siteId: draft.siteId,
            name: cleanText(draft.name),
            quantity: draft.quantity,
            unit: cleanText(draft.unit),
            usedQuantity,
            note: draft.note,
            packCount: draft.packCount,
            packSize: draft.packSize,
          },
          { id: profile.id, name: profile.name }
        );
        return null;
      } catch (error) {
        console.warn('[inventory] edit failed —', error);
        return error instanceof Error ? error.message : 'Could not save changes.';
      }
    },
    [profile, canManage]
  );

  const suggest = useCallback(
    (typed: string) => itemSuggestions(items, typed, INVENTORY.suggestionCount),
    [items]
  );
  const unitFor = useCallback((name: string) => lastUnitFor(items, name), [items]);

  /** Only supervisors may log usage or edit deliveries at their sites. */
  const canLogUsage = useCallback(
    (entry: InventoryEntry) => canEditSiteInventory(profile, entry.siteId),
    [profile]
  );
  const canEditEntry = useCallback(
    (entry: InventoryEntry) => canEditSiteInventory(profile, entry.siteId) && !entry.pending,
    [profile]
  );

  const logUsage = useCallback(
    async (entry: InventoryEntry, quantity: number, note: string): Promise<string | null> => {
      if (!profile || !canEditSiteInventory(profile, entry.siteId))
        return 'You do not have editing access for this site.';
      if (entry.pending) return 'Still sending this item — try again once it has synced.';
      const problem = usageProblem(entry, quantity, note, INVENTORY.maxNoteChars);
      if (problem) return problem;
      try {
        await logInventoryUsage(entry.id, quantity, note, { id: profile.id, name: profile.name });
        return null;
      } catch (error) {
        console.warn('[inventory] log usage failed —', error);
        return error instanceof Error ? error.message : 'Could not save that.';
      }
    },
    [profile, canManage]
  );

  const logAllocationUsage = useCallback(
    async (allocation: SiteInventoryAllocation, quantity: number, note: string): Promise<string | null> => {
      if (!profile || !canEditSiteInventory(profile, allocation.siteId))
        return 'You do not have editing access for this site.';
      if (!checkedInSiteId || allocation.siteId !== checkedInSiteId) {
        return "Check in on this site to update the site's inventory details.";
      }
      const problem = allocationUsageProblem(allocation, quantity, note, INVENTORY.maxNoteChars);
      if (problem) return problem;
      if (!HAS_FIREBASE_CONFIG) return 'Connect Firebase to record site usage.';
      try {
        await recordSiteAllocationUsage(allocation.id, quantity, note, {
          id: profile.id,
          name: profile.name,
        });
        return null;
      } catch (error) {
        console.warn('[inventory] allocation usage failed —', error);
        return error instanceof Error ? error.message : 'Could not save usage.';
      }
    },
    [profile, canManage, checkedInSiteId]
  );

  const editAllocation = useCallback(
    async (
      allocation: SiteInventoryAllocation,
      nextUsedQuantity: number,
      note: string
    ): Promise<string | null> => {
      if (!profile || !canEditSiteInventory(profile, allocation.siteId))
        return 'You do not have editing access for this site.';
      const problem = allocationEditProblem(allocation, nextUsedQuantity, note, INVENTORY.maxNoteChars);
      if (problem) return problem;
      if (!HAS_FIREBASE_CONFIG) return 'Connect Firebase to update site stock.';
      try {
        await updateSiteAllocationBySupervisor(allocation.id, nextUsedQuantity, note, {
          id: profile.id,
          name: profile.name,
        });
        return null;
      } catch (error) {
        console.warn('[inventory] allocation edit failed —', error);
        return error instanceof Error ? error.message : 'Could not save changes.';
      }
    },
    [profile, canManage]
  );

  return {
    ...usage,
    adminInventoryAccess: hasOwnerAccess(profile?.appRole),
    allAllocations: allocations,
    canEditDraftSite: canEditSiteInventory(profile, usage.usageDraft?.siteId ?? ''),
    selectedSiteId,
    setSelectedSiteId: setSelectedSite,
    canEditSelectedSite: canEditSiteInventory(profile, selectedSiteId),
    canManage,
    items: listed,
    allocations: listedAllocations,
    loaded: loaded && allocationsLoaded,
    sites: sitePriority.sites,
    currentSiteId: activeSiteId,
    lastCheckedInSiteId: sitePriority.lastCheckedInSiteId,
    siteNames,
    checkedInSiteId,
    checkedInSiteName,
    isShiftPaused,
    defaultSiteId: activeSiteId ?? (sites.length === 1 ? sites[0].id : ''),
    waitingCount: items.filter(e => e.pending).length,
    syncError,
    canLogUsage,
    canEditEntry,
    logUsage,
    logAllocationUsage,
    editAllocation,
    editEntry,
    add,
    suggest,
    unitFor,
    refreshing,
    refresh: onRefresh,
  };
}
