import { useCallback, useState } from 'react';

import { refreshOwnProfile } from './refreshOwnProfile';
import { useDirectionsController } from './useDirectionsController';
import { usePullToRefresh } from './usePullToRefresh';
import { useSiteCrewController } from './useSiteCrewController';

import { HAS_GOOGLE_MAPS_KEY } from '@/constants/config';
import { useShiftStore } from '@/store/useShiftStore';
import { SiteCrewMember } from '@/utils/siteCrew';

/** Map tab: my site-mates' positions at the site I'm checked in at (none while checked out). */
export function useSiteMapController() {
  const active = useShiftStore(state => state.active);
  const siteCrew = useSiteCrewController(active?.siteId);
  const refreshWork = useCallback(async () => {
    await Promise.all([refreshOwnProfile(), siteCrew.refresh()]);
  }, [siteCrew.refresh]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshWork);

  const directions = useDirectionsController();
  const [selection, setSelection] = useState<{ siteId: string; id: string } | null>(null);
  const selectedMember = selection?.siteId === active?.siteId
    ? siteCrew.crew.find(member => member.id === selection?.id && member.position) ?? null
    : null;
  return {
    ...siteCrew,
    siteName: active?.siteName,
    checkedIn: !!active,
    paused: !!active?.paused,
    hasMap: HAS_GOOGLE_MAPS_KEY,
    refreshing,
    refresh: onRefresh,
    selectedMember,
    selectMember: (member: SiteCrewMember) => {
      if (active) setSelection({ siteId: active.siteId, id: member.id });
    },
    clearSelection: () => setSelection(null),
    openDirections: () => selectedMember?.position && directions(selectedMember.position),
  };
}
