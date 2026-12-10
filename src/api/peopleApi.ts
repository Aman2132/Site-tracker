import {
  equalTo,
  onValue,
  orderByChild,
  query as dbQuery,
  ref,
  serverTimestamp,
  update,
} from 'firebase/database';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type QuerySnapshot,
} from 'firebase/firestore';

import { firestore, rtdb } from './firebaseClient';

import {
  ActivityKind,
  OwnProfileChanges,
  Person,
  PersonProfile,
  PersonProfileChanges,
  TrackedFix,
} from '@/types/domain';

/**
 * Crew roster (Firestore `people/{uid}`, static: name/role/color/appRole)
 * merged with live positions (Realtime Database `positions/{uid}`). Two
 * stores because Firestore bills per-read and RTDB bills per-bandwidth —
 * frequent small position writes fit RTDB's free tier far better.
 */

/** Partial on purpose — RTDB writes use update(), so a brand-new worker's first
 *  position may only have lat/lng/accuracy/lastFixAt for a while. */
interface LivePosition {
  lat?: number;
  lng?: number;
  accuracy?: number;
  lastFixAt?: number;
  battery?: number;
  paused?: boolean;
  kind?: ActivityKind;
  /** Site the person is checked in at; null/absent when checked out. */
  siteId?: string | null;
}

const STALE_AFTER_MS = 3 * 60_000;

function mergePersonProfile(profile: PersonProfile, live: LivePosition | undefined): Person {
  const lastFixAt = live?.lastFixAt ?? 0;
  const isStale = lastFixAt === 0 || Date.now() - lastFixAt > STALE_AFTER_MS;
  return {
    ...profile,
    lat: live?.lat ?? 0,
    lng: live?.lng ?? 0,
    accuracy: live?.accuracy ?? 9999,
    lastFixAt,
    battery: live?.battery,
    paused: live?.paused ?? false,
    kind: isStale ? 'stale' : (live?.kind ?? 'still'),
    ...(live?.siteId ? { siteId: live.siteId } : {}),
  };
}

/** Fetches one person's static profile — used right after sign-in to resolve appRole. */
export async function fetchPersonProfile(
  uid: string,
  source: 'default' | 'server' = 'default'
): Promise<PersonProfile | null> {
  const read = source === 'server' ? getDocFromServer : getDoc;
  const snap = await read(doc(firestore, 'people', uid));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<PersonProfile, 'id'>) };
}

/** Keep assignment and inventory permission changes current without signing in again. */
export function subscribeToPersonProfile(
  uid: string,
  onChange: (profile: PersonProfile | null) => void,
  onError: (error: Error) => void
) {
  return onSnapshot(
    doc(firestore, 'people', uid),
    snapshot =>
      onChange(snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as PersonProfile) : null),
    onError
  );
}

/** A small rotating palette for self-registered workers, since they don't pick a color at signup. */
const SELF_SIGNUP_COLORS = ['#1a73e8', '#188038', '#a142f4', '#f29900', '#d93025', '#12b5cb'];

function colorForNewWorker(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  return SELF_SIGNUP_COLORS[hash % SELF_SIGNUP_COLORS.length];
}

/**
 * Creates the Firestore profile for a self-registered worker, right after
 * their Firebase Auth account is made. appRole is always 'worker' here —
 * firestore.rules rejects a create with any other appRole, so owner
 * accounts stay seed-script-only regardless of what a client sends.
 */
export async function createPersonProfile(uid: string, name: string): Promise<void> {
  await setDoc(doc(firestore, 'people', uid), {
    name,
    role: 'Worker',
    appRole: 'worker',
    color: colorForNewWorker(uid),
  });
}

/**
 * Someone editing their own name and photo from the Profile tab.
 * firestore.rules allows a person to change exactly these two fields on
 * their own profile, and nothing else.
 */
export async function updateOwnProfile(uid: string, changes: OwnProfileChanges): Promise<void> {
  await updateDoc(doc(firestore, 'people', uid), changes);
}

/**
 * Owner-only edit of someone's job title, app role or active flag.
 * firestore.rules allows exactly these fields, only for an owner, and never
 * an owner's own appRole/active — so an owner can't lock themselves out.
 */
export async function updatePersonProfile(uid: string, changes: PersonProfileChanges): Promise<void> {
  await updateDoc(doc(firestore, 'people', uid), changes);
}

/**
 * Live crew feed for the owner's Map/Crew screens. Subscribes to the
 * roster once and to positions continuously, re-merging on every change.
 * Call `unsubscribe` on sign-out or `refreshProfiles` for a server read. `onError`
 * fires if either listener is ended by the server (e.g. permission denied);
 * both are torn down then, and the caller must re-subscribe.
 */
export function subscribeToCrew(onChange: (people: Person[]) => void, onError: (error: Error) => void) {
  const roster = collection(firestore, 'people');
  let profiles: PersonProfile[] = [];
  let positions: Record<string, LivePosition> = {};
  let active = true;
  let serverRevision = 0;

  const emit = () => onChange(profiles.map(profile => mergePersonProfile(profile, positions[profile.id])));

  let unsubProfiles = () => {};
  let unsubPositions = () => {};
  const unsubscribe = () => {
    active = false;
    unsubProfiles();
    unsubPositions();
  };
  const fail = (error: Error) => {
    if (!active) return;
    unsubscribe();
    onError(error);
  };

  const receiveProfiles = (snapshot: QuerySnapshot) => {
    if (!active) return;
    if (!snapshot.metadata.fromCache) serverRevision++;
    profiles = snapshot.docs.map(d => ({ id: d.id, ...(d.data() as Omit<PersonProfile, 'id'>) }));
    emit();
  };

  unsubProfiles = onSnapshot(roster, receiveProfiles, fail);

  unsubPositions = onValue(
    ref(rtdb, 'positions'),
    snapshot => {
      if (!active) return;
      positions = (snapshot.val() as Record<string, LivePosition>) ?? {};
      emit();
    },
    fail
  );

  const refreshProfiles = async () => {
    const revision = serverRevision;
    const snapshot = await getDocsFromServer(roster);
    // A live snapshot received during the read already updated the roster.
    if (active && serverRevision === revision) receiveProfiles(snapshot);
  };

  return { unsubscribe, refreshProfiles };
}

/** Reports the signed-in worker's own position. Fire-and-forget from the caller's side. */
export async function reportPosition(personId: string, fix: TrackedFix, siteId?: string): Promise<void> {
  await update(ref(rtdb, `positions/${personId}`), {
    lat: fix.lat,
    lng: fix.lng,
    accuracy: fix.accuracy,
    kind: fix.kind,
    // Left as-is when unknown, rather than overwritten with a guess.
    ...(fix.battery != null ? { battery: fix.battery } : {}),
    ...(siteId ? { siteId } : {}),
    lastFixAt: serverTimestamp(),
  });
}

/** Marks the worker paused/resumed without waiting for the next GPS fix. */
export async function reportPauseState(personId: string, paused: boolean): Promise<void> {
  await update(ref(rtdb, `positions/${personId}`), { paused });
}

/** Where the person is checked in right now (null once checked out), so the dashboard can filter the live map by site. */
export async function reportCheckedInSite(personId: string, siteId: string | null): Promise<void> {
  await update(ref(rtdb, `positions/${personId}`), { siteId });
}

/**
 * Everyone assigned to a site (people/{uid}.siteIds contains it): one small
 * query, not the whole roster, so a worker's phone reads only its own crew.
 */
export async function fetchSiteCrew(siteId: string): Promise<PersonProfile[]> {
  const snapshot = await getDocs(
    query(collection(firestore, 'people'), where('siteIds', 'array-contains', siteId))
  );
  return snapshot.docs.map(d => ({ id: d.id, ...(d.data() as Omit<PersonProfile, 'id'>) }));
}

/** Live check-in state of one person, as the crew card needs it. */
export interface SitePresence {
  paused?: boolean;
  lastFixAt?: number;
  lat?: number;
  lng?: number;
}

/**
 * Live positions of only the people checked in at `siteId` (positions whose
 * siteId matches). database.rules.json indexes siteId so the server does the
 * filtering; without the index deployed the SDK downloads every position and
 * filters on the phone. Returns the unsubscribe function.
 */
export function subscribeToSitePresence(
  siteId: string,
  onChange: (presence: Record<string, SitePresence>) => void,
  onError: (error: Error) => void
): () => void {
  return onValue(
    dbQuery(ref(rtdb, 'positions'), orderByChild('siteId'), equalTo(siteId)),
    snapshot => onChange((snapshot.val() as Record<string, SitePresence>) ?? {}),
    onError
  );
}

/** Saves this device's Expo push token so a future server-side notifier can reach it. */
export async function savePushToken(personId: string, expoPushToken: string): Promise<void> {
  await setDoc(doc(firestore, 'pushTokens', personId), { expoPushToken, updatedAt: Date.now() });
}

/** Forgets this person's push token, so nothing is sent to them (notifications switched off in Settings). */
export async function deletePushToken(personId: string): Promise<void> {
  await deleteDoc(doc(firestore, 'pushTokens', personId));
}
