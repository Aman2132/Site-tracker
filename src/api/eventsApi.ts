import { addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';

import { firestore } from './firebaseClient';

import { AppEvent, AttendanceLocation, EventKind, EventType } from '@/types/domain';

const EVENTS_COLLECTION = 'events';
const MAX_EVENTS = 100;

/**
 * Live activity feed for the owner's Activity screen — newest first.
 * `onError` fires if Firestore ends the listener (e.g. permission denied
 * after sign-out); the listener is dead after that and must be re-subscribed.
 */
export function subscribeToEvents(
  onChange: (events: AppEvent[]) => void,
  onError: (error: Error) => void
): () => void {
  const eventsQuery = query(
    collection(firestore, EVENTS_COLLECTION),
    orderBy('at', 'desc'),
    limit(MAX_EVENTS)
  );
  return onSnapshot(
    eventsQuery,
    snapshot => {
      onChange(
        snapshot.docs.map(d => {
          const data = d.data() as {
            text: string;
            kind: EventKind;
            at: { toMillis(): number } | number;
            type?: EventType;
            personId?: string;
            siteId?: string;
            occurredAt?: number;
            location?: AttendanceLocation;
          };
          const at = typeof data.at === 'number' ? data.at : (data.at?.toMillis() ?? Date.now());
          return {
            id: d.id,
            text: data.text,
            kind: data.kind,
            at,
            ...(data.type ? { type: data.type } : {}),
            ...(data.personId ? { personId: data.personId } : {}),
            ...(data.siteId ? { siteId: data.siteId } : {}),
            ...(data.occurredAt != null ? { occurredAt: data.occurredAt } : {}),
            ...(data.location ? { location: data.location } : {}),
          };
        })
      );
    },
    onError
  );
}

/** What the dashboard filters on; every field is optional, so older call sites keep working. */
export interface EventDetails {
  type?: EventType;
  personId?: string;
  siteId?: string;
  occurredAt?: number;
  location?: AttendanceLocation;
}

/** Persists a new activity event so it reaches every device watching the feed. */
export async function logEvent(text: string, kind: EventKind, details: EventDetails = {}): Promise<void> {
  // Firestore rejects `undefined`, so absent details are dropped rather than sent.
  const present = Object.fromEntries(Object.entries(details).filter(([, value]) => value != null));
  await addDoc(collection(firestore, EVENTS_COLLECTION), { text, kind, ...present, at: serverTimestamp() });
}
