import { addDoc, collection, doc, updateDoc, onSnapshot, query, where } from 'firebase/firestore';

import { firestore } from './firebaseClient';

import { SessionEndReason } from '@/types/domain';
import { visitsFromSessions } from '@/utils/sitePriority';

const SESSIONS_COLLECTION = 'sessions';

/** Full per-person history avoids losing the last site to attendance date-window limits. */
export function subscribeToSiteVisits(
  personId: string,
  onChange: (visits: Record<string, number>, fromCache: boolean) => void,
  onError: (error: Error) => void
) {
  return onSnapshot(
    query(collection(firestore, SESSIONS_COLLECTION), where('personId', '==', personId)),
    { includeMetadataChanges: true },
    snapshot => {
      const sessions = snapshot.docs.map(record => ({
        siteId: String(record.data().siteId ?? ''),
        start: Number(record.data().start ?? 0),
      }));
      onChange(visitsFromSessions(sessions), snapshot.metadata.fromCache);
    },
    onError
  );
}

/** Opens a session (check-in or resume) and returns its id, which closeSession needs later. */
export async function openSession(personId: string, siteId: string, start: number): Promise<string> {
  const ref = await addDoc(collection(firestore, SESSIONS_COLLECTION), { personId, siteId, start });
  return ref.id;
}

/** Closes a session (check-out or pause). firestore.rules only lets the owner of the session do this, once. */
export async function closeSession(
  sessionId: string,
  end: number,
  endReason: SessionEndReason
): Promise<void> {
  await updateDoc(doc(firestore, SESSIONS_COLLECTION, sessionId), { end, endReason });
}
