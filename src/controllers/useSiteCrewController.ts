import { useCallback, useEffect, useMemo, useState } from 'react';

import { fetchSiteCrew, SitePresence, subscribeToSitePresence } from '@/api/peopleApi';
import { HAS_FIREBASE_CONFIG, SITE_CREW } from '@/constants/config';
import { useAuthStore } from '@/store/useAuthStore';
import { PersonProfile } from '@/types/domain';
import { buildSiteCrew, hereCount, myPosition } from '@/utils/siteCrew';

/**
 * Worker Home screen: who else works at the site I'm checked in at, who of
 * them is on site right now, and where (for the site map). Reads only that
 * site's crew (one small query) and only that site's live check-ins. A person
 * who paused sharing shows as "on a break" with no position.
 */
export function useSiteCrewController(siteId: string | undefined) {
  const myId = useAuthStore(state => state.profile?.id);
  // Tagged with the site they belong to, so switching sites never shows the old site's crew.
  const [assigned, setAssigned] = useState<{ siteId: string; people: PersonProfile[] } | null>(null);
  const [presence, setPresence] = useState<{ siteId: string; bySite: Record<string, SitePresence> } | null>(
    null
  );
  const [now, setNow] = useState(() => Date.now());
  const [refreshNonce, setRefreshNonce] = useState(0);

  // A phone that goes silent sends nothing, so "no signal" is noticed by re-checking on a timer.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), SITE_CREW.refreshMs);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!siteId || !HAS_FIREBASE_CONFIG) return;
    let cancelled = false;
    fetchSiteCrew(siteId)
      .then(people => !cancelled && setAssigned({ siteId, people }))
      .catch(error => console.warn('[crew] could not load the site crew —', error));
    return () => {
      cancelled = true;
    };
  }, [siteId]);

  useEffect(() => {
    if (!siteId || !HAS_FIREBASE_CONFIG) return;
    return subscribeToSitePresence(
      siteId,
      bySite => setPresence({ siteId, bySite }),
      error => console.warn('[crew] live check-ins stopped —', error)
    );
  }, [siteId, refreshNonce]);

  const refresh = useCallback(async () => {
    setNow(Date.now());
    if (!siteId || !HAS_FIREBASE_CONFIG) return;
    await fetchSiteCrew(siteId)
      .then(people => setAssigned({ siteId, people }))
      .catch(error => console.warn('[crew] could not load the site crew —', error));
    setRefreshNonce(n => n + 1);
  }, [siteId]);

  const crew = useMemo(() => {
    if (!siteId || assigned?.siteId !== siteId) return [];
    const live = presence?.siteId === siteId ? presence.bySite : {};
    return buildSiteCrew(assigned.people, live, myId ?? '', now, SITE_CREW.signalLostAfterMs);
  }, [siteId, assigned, presence, myId, now]);

  const me = useMemo(
    () => (siteId && presence?.siteId === siteId ? myPosition(presence.bySite, myId ?? '') : undefined),
    [siteId, presence, myId]
  );

  return {
    crew,
    me,
    now,
    hereCount: hereCount(crew),
    loading: !!siteId && HAS_FIREBASE_CONFIG && assigned?.siteId !== siteId,
    refresh,
  };
}
