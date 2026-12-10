import AsyncStorage from '@react-native-async-storage/async-storage';

import type { InventoryUsageState } from '@/types/domain';

const writes = new Map<string, Promise<void>>();
const keyFor = (id: string) => `inventoryUsage:v1:${id}`;

export async function loadInventoryUsageState(personId: string): Promise<InventoryUsageState> {
  await writes.get(personId);
  const raw = await AsyncStorage.getItem(keyFor(personId));
  if (!raw) return { draft: null, queue: [] };
  const parsed: InventoryUsageState = JSON.parse(raw);
  if (!Array.isArray(parsed.queue)) throw new Error('The saved inventory queue could not be read.');
  return parsed;
}

/** Serialize writes so a slow draft save cannot overwrite a newer queued update. */
export function saveInventoryUsageState(personId: string, state: InventoryUsageState): Promise<void> {
  const raw = JSON.stringify(state);
  const next = (writes.get(personId) ?? Promise.resolve())
    .catch(() => {})
    .then(() => AsyncStorage.setItem(keyFor(personId), raw));
  writes.set(personId, next);
  return next;
}
