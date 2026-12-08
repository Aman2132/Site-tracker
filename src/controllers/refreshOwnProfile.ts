import { fetchPersonProfile } from '@/api/peopleApi';
import { HAS_FIREBASE_CONFIG } from '@/constants/config';
import { signOutUser } from '@/services/authService';
import { useAuthStore } from '@/store/useAuthStore';
import { PersonProfile } from '@/types/domain';

const DEACTIVATED_MESSAGE = 'This account has been deactivated. Ask your site owner to reactivate it.';
const NO_PROFILE_MESSAGE = "This account isn't set up on the crew yet. Ask your site owner.";

/**
 * Re-reads the signed-in user's `people/{uid}` document so admin changes
 * (appRole, siteIds, active, job title) apply without restarting the app.
 * Transient fetch errors leave the current session intact.
 */
export async function refreshOwnProfile(): Promise<PersonProfile | null> {
  const existing = useAuthStore.getState().profile ?? null;
  if (!existing || !HAS_FIREBASE_CONFIG) return existing;

  let fresh: PersonProfile | null;
  try {
    fresh = await fetchPersonProfile(existing.id);
  } catch (error) {
    console.warn('[auth] profile refresh failed —', error);
    return existing;
  }

  if (useAuthStore.getState().profile?.id !== existing.id) return null;

  if (!fresh) {
    useAuthStore.getState().setSignedOutReason(NO_PROFILE_MESSAGE);
    await signOutUser().catch(error => console.warn('[auth] sign-out (no profile) failed —', error));
    return null;
  }

  if (fresh.active === false) {
    useAuthStore.getState().setSignedOutReason(DEACTIVATED_MESSAGE);
    await signOutUser().catch(error => console.warn('[auth] sign-out (deactivated) failed —', error));
    return null;
  }

  const merged: PersonProfile = { ...existing, ...fresh };
  useAuthStore.getState().setProfile(merged);
  return merged;
}
