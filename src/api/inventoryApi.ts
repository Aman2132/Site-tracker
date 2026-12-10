import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

import { firestore } from './firebaseClient';

import {
  InventoryEntry,
  SiteInventoryAllocation,
  UsageLogEntry,
  InventoryUsageRecord,
  PendingInventoryUsage,
  Photo,
} from '@/types/domain';
import { formatQuantity } from '@/utils/inventory';

const INVENTORY_COLLECTION = 'inventory';
const SITE_INVENTORY_COLLECTION = 'siteInventory';
const PROJECT_INVENTORY_COLLECTION = 'projectInventory';
const INVENTORY_USAGE_COLLECTION = 'inventoryUsage';
/** Firestore caps a field `in` query at this many values, same as sitesApi's documentId one. */
const IN_QUERY_LIMIT = 30;
const EPSILON = 1e-9;

const roundQty = (value: number) => Math.round(value * 1000) / 1000;

export interface InventoryActor {
  id: string;
  name: string;
}

/** A fresh id made on the phone, so an entry saved offline keeps the same id when it reaches the server. */
export function newInventoryId(): string {
  return doc(collection(firestore, INVENTORY_COLLECTION)).id;
}

function toEntry(id: string, data: Record<string, unknown>, pending: boolean): InventoryEntry {
  return {
    id,
    personId: String(data.personId ?? ''),
    personName: String(data.personName ?? ''),
    siteId: String(data.siteId ?? ''),
    name: String(data.name ?? ''),
    quantity: Number(data.quantity ?? 0),
    unit: String(data.unit ?? ''),
    receivedAt: Number(data.receivedAt ?? 0),
    ...(typeof data.note === 'string' && data.note ? { note: data.note } : {}),
    ...(typeof data.usedQuantity === 'number' ? { usedQuantity: data.usedQuantity } : {}),
    ...(typeof data.packCount === 'number' && typeof data.packSize === 'number'
      ? { packCount: data.packCount, packSize: data.packSize }
      : {}),
    ...(Array.isArray(data.usage) ? { usage: data.usage as UsageLogEntry[] } : {}),
    ...(typeof data.editedAt === 'number' ? { editedAt: data.editedAt } : {}),
    ...(typeof data.supervisorUpdatedAt === 'number'
      ? { supervisorUpdatedAt: data.supervisorUpdatedAt }
      : {}),
    ...(typeof data.supervisorUpdatedBy === 'string' && data.supervisorUpdatedBy
      ? { supervisorUpdatedBy: data.supervisorUpdatedBy }
      : {}),
    ...(typeof data.supervisorUpdatedById === 'string' && data.supervisorUpdatedById
      ? { supervisorUpdatedById: data.supervisorUpdatedById }
      : {}),
    ...(typeof data.supervisorUpdateSummary === 'string' && data.supervisorUpdateSummary
      ? { supervisorUpdateSummary: data.supervisorUpdateSummary }
      : {}),
    ...(typeof data.supervisorReviewedAt === 'number'
      ? { supervisorReviewedAt: data.supervisorReviewedAt }
      : {}),
    ...(pending ? { pending } : {}),
  };
}

function toAllocation(id: string, data: Record<string, unknown>): SiteInventoryAllocation {
  return {
    id,
    projectId: String(data.projectId ?? ''),
    projectItemId: String(data.projectItemId ?? ''),
    siteId: String(data.siteId ?? ''),
    name: String(data.name ?? ''),
    unit: String(data.unit ?? ''),
    quantity: Number(data.quantity ?? 0),
    usedQuantity: Number(data.usedQuantity ?? 0),
    allocatedAt: Number(data.allocatedAt ?? 0),
    ...(typeof data.editedAt === 'number' ? { editedAt: data.editedAt } : {}),
    ...(typeof data.supervisorUpdatedAt === 'number'
      ? { supervisorUpdatedAt: data.supervisorUpdatedAt }
      : {}),
    ...(typeof data.supervisorUpdatedBy === 'string' && data.supervisorUpdatedBy
      ? { supervisorUpdatedBy: data.supervisorUpdatedBy }
      : {}),
    ...(typeof data.supervisorUpdatedById === 'string' && data.supervisorUpdatedById
      ? { supervisorUpdatedById: data.supervisorUpdatedById }
      : {}),
    ...(typeof data.supervisorUpdateSummary === 'string' && data.supervisorUpdateSummary
      ? { supervisorUpdateSummary: data.supervisorUpdateSummary }
      : {}),
    ...(typeof data.supervisorNote === 'string' && data.supervisorNote
      ? { supervisorNote: data.supervisorNote }
      : {}),
    ...(typeof data.supervisorReviewedAt === 'number'
      ? { supervisorReviewedAt: data.supervisorReviewedAt }
      : {}),
  };
}

/** Query in Firestore-sized chunks so every assigned site is included. */
function subscribeToSites<T>(
  collectionName: string,
  siteIds: string[],
  convert: (id: string, data: Record<string, unknown>, pending: boolean) => T,
  onChange: (values: T[]) => void,
  onError: (error: Error) => void
): () => void {
  const ids = [...new Set(siteIds)];
  if (!ids.length) {
    onChange([]);
    return () => {};
  }
  const parts = new Map<number, T[]>();
  const stops: (() => void)[] = [];
  for (let start = 0; start < ids.length; start += IN_QUERY_LIMIT) {
    const part = start;
    stops.push(
      onSnapshot(
        query(
          collection(firestore, collectionName),
          where('siteId', 'in', ids.slice(start, start + IN_QUERY_LIMIT))
        ),
        snapshot => {
          parts.set(
            part,
            snapshot.docs.map(d => convert(d.id, d.data(), d.metadata.hasPendingWrites))
          );
          onChange([...parts.entries()].sort(([a], [b]) => a - b).flatMap(([, values]) => values));
        },
        onError
      )
    );
  }
  return () => stops.forEach(stop => stop());
}

/** Every legacy delivery at the assigned sites, live. */
export function subscribeToSiteInventory(
  siteIds: string[],
  onChange: (entries: InventoryEntry[]) => void,
  onError: (error: Error) => void
): () => void {
  return subscribeToSites(INVENTORY_COLLECTION, siteIds, toEntry, onChange, onError);
}

/** Every project stock allocation at the assigned sites, live. */
export function subscribeToSiteAllocations(
  siteIds: string[],
  onChange: (allocations: SiteInventoryAllocation[]) => void,
  onError: (error: Error) => void
): () => void {
  return subscribeToSites(SITE_INVENTORY_COLLECTION, siteIds, toAllocation, onChange, onError);
}

/**
 * Creates the legacy delivery entry under its phone-made id.
 */
export async function createInventoryEntry(entry: InventoryEntry): Promise<void> {
  const { id, pending: _pending, ...fields } = entry;
  await setDoc(doc(firestore, INVENTORY_COLLECTION, id), { ...fields, createdAt: serverTimestamp() });
}

/** Whether the server already has this entry (an earlier send got through before the app closed). */
export async function inventoryEntryExists(id: string): Promise<boolean> {
  return (await getDoc(doc(firestore, INVENTORY_COLLECTION, id))).exists();
}

/**
 * Appends one usage entry on a legacy delivery and stamps supervisor highlight fields.
 */
export async function logInventoryUsage(
  id: string,
  quantity: number,
  note: string,
  actor?: InventoryActor
): Promise<void> {
  const trimmed = note.trim();
  const now = Date.now();
  const usage: UsageLogEntry = { quantity, at: now, ...(trimmed ? { note: trimmed } : {}) };
  await updateDoc(doc(firestore, INVENTORY_COLLECTION, id), {
    usage: arrayUnion(usage),
    usedQuantity: increment(quantity),
    ...(actor
      ? {
          supervisorUpdatedAt: now,
          supervisorUpdatedBy: actor.name,
          supervisorUpdatedById: actor.id,
          supervisorUpdateSummary: `Logged ${formatQuantity(quantity)} used`,
          supervisorReviewedAt: deleteField(),
        }
      : {}),
  });
}

export interface LegacyInventoryEditChanges {
  siteId: string;
  name: string;
  quantity: number;
  unit: string;
  usedQuantity: number;
  note?: string;
  packCount?: number;
  packSize?: number;
}

/** Supervisor edit of an existing legacy delivery entry, highlighted for admin review. */
export async function updateLegacyInventoryBySupervisor(
  id: string,
  changes: LegacyInventoryEditChanges,
  actor: InventoryActor
): Promise<void> {
  const trimmedNote = changes.note?.trim();
  const now = Date.now();
  await updateDoc(doc(firestore, INVENTORY_COLLECTION, id), {
    siteId: changes.siteId,
    name: changes.name.trim().replace(/\s+/g, ' '),
    quantity: changes.quantity,
    unit: changes.unit.trim(),
    usedQuantity: changes.usedQuantity,
    note: trimmedNote ? trimmedNote : deleteField(),
    packCount: changes.packCount ?? deleteField(),
    packSize: changes.packSize ?? deleteField(),
    editedAt: now,
    supervisorUpdatedAt: now,
    supervisorUpdatedBy: actor.name,
    supervisorUpdatedById: actor.id,
    supervisorUpdateSummary: `Edited (${formatQuantity(changes.quantity)} ${changes.unit.trim()}, ${formatQuantity(changes.usedQuantity)} used)`,
    supervisorReviewedAt: deleteField(),
  });
}

/** Stable ids make retrying a saved usage safe after an interrupted connection. */
export function newInventoryUsageId(): string {
  return doc(collection(firestore, INVENTORY_USAGE_COLLECTION)).id;
}

export function subscribeToInventoryUsage(
  siteId: string,
  onChange: (records: InventoryUsageRecord[]) => void,
  onError: (error: Error) => void
) {
  return onSnapshot(
    query(collection(firestore, INVENTORY_USAGE_COLLECTION), where('siteId', '==', siteId)),
    snapshot => {
      onChange(
        snapshot.docs
          .map(d => ({ id: d.id, ...d.data() }) as InventoryUsageRecord)
          .sort((a, b) => b.at - a.at)
      );
    },
    onError
  );
}

/** Resolve proof by id so a deleted photo disappears instead of leaving a copied URL. */
export function subscribeToInventoryProofPhotos(ids: string[], onChange: (photos: Photo[]) => void) {
  const photos = new Map<string, Photo>();
  const emit = () => onChange([...photos.values()]);
  const stops = [...new Set(ids)].map(id =>
    onSnapshot(
      doc(firestore, 'photos', id),
      snap => {
        if (snap.exists()) photos.set(id, { id, ...snap.data(), synced: true } as Photo);
        else photos.delete(id);
        emit();
      },
      () => {
        photos.delete(id);
        emit();
      }
    )
  );
  emit();
  return () => stops.forEach(stop => stop());
}

/** All stock changes and proof links commit together, once, after photo uploads complete. */
export async function sendInventoryUsage(usage: PendingInventoryUsage): Promise<void> {
  const usageRef = doc(firestore, INVENTORY_USAGE_COLLECTION, usage.id);
  await runTransaction(firestore, async transaction => {
    if ((await transaction.get(usageRef)).exists()) return;
    const allocationRef = doc(firestore, SITE_INVENTORY_COLLECTION, usage.allocationId);
    const allocationSnap = await transaction.get(allocationRef);
    if (!allocationSnap.exists()) throw new Error('That site allocation no longer exists.');
    const allocation = allocationSnap.data();
    if (allocation.siteId !== usage.siteId) throw new Error('The allocation site changed.');
    const nextUsed = roundQty(Number(allocation.usedQuantity ?? 0) + usage.quantity);
    const highlight = {
      supervisorUpdatedAt: usage.at,
      supervisorUpdatedBy: usage.actorName,
      supervisorUpdatedById: usage.actorId,
      supervisorUpdateSummary: `Used ${formatQuantity(usage.quantity)} ${String(allocation.unit)} at site`,
      supervisorReviewedAt: deleteField(),
      lastUsageId: usage.id,
    };
    transaction.update(allocationRef, { usedQuantity: nextUsed, ...highlight });
    transaction.update(doc(firestore, PROJECT_INVENTORY_COLLECTION, String(allocation.projectItemId)), {
      usedQuantity: increment(usage.quantity),
      ...highlight,
    });
    const { id: _id, ...record } = usage;
    transaction.set(usageRef, {
      ...record,
      projectId: String(allocation.projectId),
      projectItemId: String(allocation.projectItemId),
      name: String(allocation.name),
      unit: String(allocation.unit),
      createdAt: serverTimestamp(),
    });
    for (const photoId of usage.proofPhotoIds) {
      transaction.set(doc(firestore, 'inventoryPhotoLinks', photoId), {
        siteId: usage.siteId,
        usageId: usage.id,
      });
    }
  });
}

/** Compatibility for older callers; new UI uses its durable outbox. */
export async function recordSiteAllocationUsage(
  allocationId: string,
  quantity: number,
  note: string,
  actor: InventoryActor
): Promise<void> {
  const snap = await getDoc(doc(firestore, SITE_INVENTORY_COLLECTION, allocationId));
  await sendInventoryUsage({
    id: newInventoryUsageId(),
    allocationId,
    siteId: String(snap.data()?.siteId ?? ''),
    quantity,
    note,
    proofPhotoIds: [],
    actorId: actor.id,
    actorName: actor.name,
    actorRole: 'supervisor',
    at: Date.now(),
  });
}

/**
 * Supervisor updates `usedQuantity` and/or `supervisorNote` on a site allocation,
 * keeping parent `projectInventory.usedQuantity` in sync and highlighting the
 * update for admin review.
 */
export async function updateSiteAllocationBySupervisor(
  allocationId: string,
  nextUsedQuantity: number,
  supervisorNote: string,
  actor: InventoryActor
): Promise<void> {
  const trimmedNote = supervisorNote.trim();
  const now = Date.now();

  await runTransaction(firestore, async transaction => {
    const allocationRef = doc(firestore, SITE_INVENTORY_COLLECTION, allocationId);
    const allocationSnap = await transaction.get(allocationRef);
    if (!allocationSnap.exists()) throw new Error('That site allocation no longer exists.');
    const allocation = allocationSnap.data();
    const projectItemId = String(allocation.projectItemId ?? '');
    const projectItemRef = doc(firestore, PROJECT_INVENTORY_COLLECTION, projectItemId);
    const projectItemSnap = await transaction.get(projectItemRef);

    const total = Number(allocation.quantity ?? 0);
    const currentUsed = Number(allocation.usedQuantity ?? 0);
    if (!Number.isFinite(nextUsedQuantity) || nextUsedQuantity < 0 || nextUsedQuantity > total + EPSILON) {
      throw new Error(`Used quantity must be between 0 and ${formatQuantity(total)}.`);
    }

    const clampedNextUsed = Math.min(total, roundQty(nextUsedQuantity));
    const delta = roundQty(clampedNextUsed - currentUsed);
    const unit = String(allocation.unit ?? '');
    const summary =
      delta !== 0
        ? `Updated used: ${formatQuantity(currentUsed)} → ${formatQuantity(clampedNextUsed)} ${unit}`
        : trimmedNote
          ? 'Updated site note'
          : 'Updated site stock';
    const highlight = {
      supervisorUpdatedAt: now,
      supervisorUpdatedBy: actor.name,
      supervisorUpdatedById: actor.id,
      supervisorUpdateSummary: summary,
      supervisorReviewedAt: deleteField(),
    };

    transaction.update(allocationRef, {
      usedQuantity: clampedNextUsed,
      supervisorNote: trimmedNote ? trimmedNote : deleteField(),
      ...highlight,
    });

    if (projectItemSnap.exists()) {
      const projectData = projectItemSnap.data();
      const projectTotal = Number(projectData.quantity ?? 0);
      const nextProjectUsed = Math.max(
        0,
        Math.min(projectTotal, roundQty(Number(projectData.usedQuantity ?? 0) + delta))
      );
      transaction.update(projectItemRef, {
        usedQuantity: nextProjectUsed,
        ...highlight,
      });
    }

    if (delta > 0) {
      const usageRef = doc(collection(firestore, INVENTORY_USAGE_COLLECTION));
      transaction.set(usageRef, {
        projectId: String(allocation.projectId ?? ''),
        projectItemId,
        allocationId,
        siteId: String(allocation.siteId ?? ''),
        name: String(allocation.name ?? ''),
        unit,
        quantity: delta,
        ...(trimmedNote ? { note: trimmedNote } : {}),
        proofPhotoIds: [],
        actorId: actor.id,
        actorName: actor.name,
        actorRole: 'supervisor',
        at: now,
        createdAt: serverTimestamp(),
      });
    }
  });
}
