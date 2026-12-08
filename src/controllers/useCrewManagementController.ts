import { useCallback, useMemo, useState } from 'react';

import { logAdminAction } from '@/api/adminAuditApi';
import { logEvent } from '@/api/eventsApi';
import { updatePersonProfile } from '@/api/peopleApi';
import { HAS_FIREBASE_CONFIG } from '@/constants/config';
import { refreshCrewProfiles, useCrewTrackingController } from '@/controllers/useCrewTrackingController';
import { useSiteNamesController } from '@/controllers/useSiteNamesController';
import { openInMaps } from '@/services/linkingService';
import { useAuthStore } from '@/store/useAuthStore';
import { Person, PersonProfileChanges, Role } from '@/types/domain';
import { crewSubtitle } from '@/utils/siteCrew';

/** Active people first, then alphabetical — deactivated ones collect at the bottom. */
function byActiveThenName(a: Person, b: Person): number {
  const aInactive = a.active === false ? 1 : 0;
  const bInactive = b.active === false ? 1 : 0;
  return aInactive - bInactive || a.name.localeCompare(b.name);
}

/**
 * Owner Crew screen: the roster, plus the owner's edits to it — job title,
 * worker/owner role, and deactivate/reactivate. Changes go straight to
 * Firestore; the roster subscription brings them back into the list, so
 * there's no local copy to keep in sync. Each change is also logged to the
 * Activity feed as an audit trail.
 */
export function useCrewManagementController() {
  const { people, loaded } = useCrewTrackingController();
  const myId = useAuthStore(state => state.profile?.id);
  const myName = useAuthStore(state => state.profile?.name);
  const iAmSuperadmin = useAuthStore(state => state.profile?.appRole === 'superadmin');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshError(null);
    setNow(Date.now());
    try {
      await refreshCrewProfiles();
    } catch (error) {
      console.warn('[crew] refresh failed', error);
      setRefreshError("Couldn't refresh the crew. Check your connection and try again.");
    } finally {
      setRefreshing(false);
    }
  }, [refreshing]);

  const crew = useMemo(() => [...people].sort(byActiveThenName), [people]);
  const siteNames = useSiteNamesController(people.map(person => person.siteId));
  const subtitleOf = useCallback(
    (person: Person) =>
      crewSubtitle(person, person.siteId ? siteNames[person.siteId] : undefined, now),
    [siteNames, now]
  );

  // Looked up live, so the sheet shows each saved change as soon as it lands.
  const selectedPerson = crew.find(person => person.id === selectedId) ?? null;

  const select = useCallback((personId: string | null) => {
    setSelectedId(personId);
    setError(null);
  }, []);

  const apply = useCallback(
    async (person: Person, changes: PersonProfileChanges, auditText: string) => {
      if (!HAS_FIREBASE_CONFIG) {
        setError('Connect a Firebase project to manage the crew.');
        return;
      }
      setError(null);
      setSaving(true);
      try {
        await updatePersonProfile(person.id, changes);
        if (myId) {
          logAdminAction(
            auditText,
            { targetType: 'person', targetId: person.id },
            { id: myId, name: myName ?? '' }
          );
        }
        logEvent(`${myName ?? 'The owner'} ${auditText}`, 'info').catch(error =>
          console.warn('[crew] activity log failed —', error)
        );
      } catch (error) {
        console.warn('[crew] profile update failed —', error);
        setError("Couldn't save that change. Check your connection and try again.");
      } finally {
        setSaving(false);
      }
    },
    [myId, myName]
  );

  const saveJobTitle = useCallback(
    (person: Person, jobTitle: string) => {
      const role = jobTitle.trim();
      if (!role || role === person.role) return Promise.resolve();
      return apply(person, { role }, `changed ${person.name}'s job title to ${role}`);
    },
    [apply]
  );

  // firestore.rules: superadmin may set owner/supervisor/worker; owners may toggle worker <-> supervisor.
  const setAppRole = useCallback(
    (person: Person, appRole: 'owner' | 'supervisor' | 'worker') =>
      apply(
        person,
        { appRole },
        appRole === 'owner'
          ? `made ${person.name} an owner`
          : appRole === 'supervisor'
            ? `made ${person.name} a supervisor`
            : `made ${person.name} a worker`
      ),
    [apply]
  );

  const setActive = useCallback(
    (person: Person, active: boolean) =>
      apply(person, { active }, `${active ? 'reactivated' : 'deactivated'} ${person.name}`),
    [apply]
  );

  const assignableRoles: Exclude<Role, 'superadmin'>[] = iAmSuperadmin
    ? ['worker', 'supervisor', 'owner']
    : ['worker', 'supervisor'];
  const canChangeRole =
    selectedPerson != null &&
    selectedPerson.id !== myId &&
    selectedPerson.appRole !== 'superadmin' &&
    (iAmSuperadmin || selectedPerson.appRole === 'worker' || selectedPerson.appRole === 'supervisor');

  return {
    crew,
    loaded,
    refresh,
    refreshing,
    refreshError,
    subtitleOf,
    /** Last known position in the phone's maps app; nothing for someone who never reported one. */
    openInMaps: (person: Person) =>
      person.lastFixAt > 0 ? openInMaps(person.lat, person.lng, person.name) : Promise.resolve(),
    selectedPerson,
    /** The owner can't change their own role or deactivate themselves. */
    selectedIsMe: selectedPerson != null && selectedPerson.id === myId,
    canChangeRole,
    assignableRoles,
    select,
    saveJobTitle,
    setAppRole,
    setActive,
    saving,
    error,
  };
}
