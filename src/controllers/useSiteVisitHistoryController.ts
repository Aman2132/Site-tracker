import { useEffect } from 'react';

import { subscribeToSiteVisits } from '@/api/sessionsApi';
import { HAS_FIREBASE_CONFIG } from '@/constants/config';
import { loadSiteVisits, saveSiteVisits } from '@/services/siteVisitStorage';
import { useSiteVisitStore } from '@/store/useSiteVisitStore';

const warn = (error: unknown) => console.warn('[site history] could not save or load history', error);
const merge = (a: Record<string, number>, b: Record<string, number>) =>
  Object.fromEntries(
    [...new Set([...Object.keys(a), ...Object.keys(b)])].map(id => [id, Math.max(a[id] ?? 0, b[id] ?? 0)])
  );

/** Update immediately after a successful check-in, including local/demo shifts. */
export function rememberSiteVisit(personId: string, siteId: string, at: number) {
  const visits = merge(useSiteVisitStore.getState().byPerson[personId] ?? {}, { [siteId]: at });
  useSiteVisitStore.getState().setVisits(personId, visits);
  return saveSiteVisits(personId, visits).catch(warn);
}

/** One session-history listener per signed-in person, shared by Home and Inventory. */
export function useSiteVisitHistoryController(personId: string | undefined) {
  useEffect(() => {
    if (!personId) return;
    let active = true;
    let receivedServer = false;
    loadSiteVisits(personId)
      .then(saved => {
        if (!active || receivedServer) return;
        useSiteVisitStore
          .getState()
          .setVisits(personId, merge(saved, useSiteVisitStore.getState().byPerson[personId] ?? {}));
      })
      .catch(warn);
    const stop = HAS_FIREBASE_CONFIG
      ? subscribeToSiteVisits(
          personId,
          (visits, fromCache) => {
            if (!active) return;
            if (!fromCache) receivedServer = true;
            const next = fromCache
              ? merge(useSiteVisitStore.getState().byPerson[personId] ?? {}, visits)
              : visits;
            useSiteVisitStore.getState().setVisits(personId, next);
            if (!fromCache) saveSiteVisits(personId, next).catch(warn);
          },
          warn
        )
      : () => {};
    return () => {
      active = false;
      stop();
    };
  }, [personId]);
}
