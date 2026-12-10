import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (id: string) => `siteVisits:v1:${id}`;
const writes = new Map<string, Promise<void>>();

export async function loadSiteVisits(personId: string): Promise<Record<string, number>> {
  const raw = await AsyncStorage.getItem(key(personId));
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  return Object.fromEntries(
    Object.entries(parsed).filter(
      ([, value]) => typeof value === 'number' && Number.isFinite(value) && value > 0
    )
  );
}

export function saveSiteVisits(personId: string, visits: Record<string, number>): Promise<void> {
  const raw = JSON.stringify(visits);
  const next = (writes.get(personId) ?? Promise.resolve())
    .catch(() => {})
    .then(() => AsyncStorage.setItem(key(personId), raw));
  writes.set(personId, next);
  return next;
}
