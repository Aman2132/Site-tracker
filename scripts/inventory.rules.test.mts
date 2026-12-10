/** Run against the local emulator only: node --experimental-strip-types --test scripts/inventory.rules.test.mts */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';

import { deleteApp, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, increment, query, collection, runTransaction, updateDoc, where, terminate } from 'firebase/firestore';

const project = 'demo-inventory-permissions';
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host || !/^127\.0\.0\.1:\d+$/.test(host)) throw new Error('Set FIRESTORE_EMULATOR_HOST to a local emulator.');
const port = Number(host.split(':')[1]);
const clients = new Map<string, ReturnType<typeof getFirestore>>();
function client(uid: string) {
  if (!clients.has(uid)) {
    const db = getFirestore(initializeApp({ projectId: project }, uid));
    connectFirestoreEmulator(db, '127.0.0.1', port, { mockUserToken: { sub: uid } });
    clients.set(uid, db);
  }
  return clients.get(uid)!;
}
function value(input: unknown): object {
  if (typeof input === 'string') return { stringValue: input };
  if (typeof input === 'number') return { doubleValue: input };
  if (typeof input === 'boolean') return { booleanValue: input };
  if (Array.isArray(input)) return { arrayValue: { values: input.map(value) } };
  throw new Error('Unexpected test fixture value');
}
async function seed(path: string, data: Record<string, unknown>) {
  const response = await fetch(`http://${host}/v1/projects/${project}/databases/(default)/documents/${path}`, {
    method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([key, item]) => [key, value(item)])) }),
  });
  assert.equal(response.ok, true, await response.text());
}
const denied = async (work: Promise<unknown>) => assert.rejects(work, (error: { code?: string }) => error.code === 'permission-denied');

async function record(uid: string, id: string, photos: string[] = [], extraParent = 0, quantity = 2) {
  const db = client(uid);
  await runTransaction(db, async tx => {
    const usage = doc(db, 'inventoryUsage', id);
    if ((await tx.get(usage)).exists()) return;
    const allocation = doc(db, 'siteInventory', 'allocation');
    const before = (await tx.get(allocation)).data()!;
    const highlight = { supervisorUpdatedAt: 1000, supervisorUpdatedBy: uid, supervisorUpdatedById: uid, supervisorUpdateSummary: 'Used stock', lastUsageId: id };
    tx.update(allocation, { usedQuantity: before.usedQuantity + quantity, ...highlight });
    tx.update(doc(db, 'projectInventory', 'item'), { usedQuantity: increment(quantity + extraParent), ...highlight });
    tx.set(usage, { allocationId: 'allocation', projectItemId: 'item', projectId: 'project', siteId: 'site', name: 'Cement', unit: 'bags', quantity,
      proofPhotoIds: photos, actorId: uid, actorName: uid, actorRole: uid === 'supervisor' ? 'supervisor' : 'crew', at: 1000 });
    for (const photo of photos) tx.set(doc(db, 'inventoryPhotoLinks', photo), { siteId: 'site', usageId: id });
  });
}

after(async () => {
  for (const db of clients.values()) { await terminate(db); await deleteApp(db.app); }
});

test('assigned inventory visibility, delegation, proof privacy and atomic usage', async t => {
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  const loaded = await fetch(`http://${host}/emulator/v1/projects/${project}:securityRules`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content: rules }] } }),
  });
  assert.equal(loaded.ok, true, await loaded.text());
  const cleared = await fetch(`http://${host}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: 'DELETE' });
  assert.equal(cleared.ok, true);
  const profile = (role: string, siteIds = ['site'], inventoryEditSiteIds: string[] = []) => ({ name: role, role: 'Crew', color: 'blue', appRole: role, active: true, siteIds, inventoryEditSiteIds });
  await seed('people/admin', profile('owner'));
  await seed('people/viewer', profile('worker'));
  await seed('people/editor', profile('worker', ['site'], ['site']));
  await seed('people/supervisor', profile('supervisor'));
  await seed('people/outsider', profile('worker', ['other'], ['site']));
  await seed('people/inactive', { ...profile('worker', ['site'], ['site']), active: false });
  await seed('projectInventory/item', { projectId: 'project', quantity: 100, usedQuantity: 0 });
  await seed('siteInventory/allocation', { siteId: 'site', projectId: 'project', projectItemId: 'item', quantity: 20, usedQuantity: 0 });
  await seed('siteInventory/other', { siteId: 'other', projectId: 'other-project', projectItemId: 'other-item', quantity: 20, usedQuantity: 0 });
  for (let i = 0; i < 6; i++) await seed(`photos/proof-${i}`, { personId: 'editor', siteId: 'site', mediaType: 'photo', uri: 'https://example.test/photo.jpg' });
  await seed('photos/wrong-site', { personId: 'editor', siteId: 'other', mediaType: 'photo' });

  await t.test('worker reads only assigned stock and cannot grant own access', async () => {
    assert.equal((await getDoc(doc(client('viewer'), 'siteInventory', 'allocation'))).exists(), true);
    assert.equal((await getDocs(query(collection(client('viewer'), 'siteInventory'), where('siteId', 'in', ['site'])))).size, 1);
    await denied(getDoc(doc(client('viewer'), 'siteInventory', 'other')));
    await denied(updateDoc(doc(client('viewer'), 'people', 'viewer'), { inventoryEditSiteIds: ['site'] }));
    await denied(record('viewer', 'viewer-denied'));
  });
  await t.test('unlinked site photos stay private', async () => {
    await denied(getDoc(doc(client('viewer'), 'photos', 'proof-0')));
  });
  await t.test('delegated worker records six proof photos in one atomic transaction', async () => {
    await record('editor', 'editor-usage', Array.from({ length: 6 }, (_, i) => `proof-${i}`));
    assert.equal((await getDoc(doc(client('viewer'), 'siteInventory', 'allocation'))).data()?.usedQuantity, 2);
    assert.equal((await getDoc(doc(client('viewer'), 'inventoryUsage', 'editor-usage'))).data()?.actorRole, 'crew');
    assert.equal((await getDoc(doc(client('viewer'), 'photos', 'proof-0'))).exists(), true);
    await denied(getDoc(doc(client('outsider'), 'photos', 'proof-0')));
  });
  await t.test('retrying the same id deducts stock once', async () => {
    await record('editor', 'editor-usage', ['proof-0']);
    assert.equal((await getDoc(doc(client('viewer'), 'siteInventory', 'allocation'))).data()?.usedQuantity, 2);
  });
  await t.test('supervisors retain default access; existing proof can be reused', async () => {
    await record('supervisor', 'supervisor-usage', ['proof-0']);
  });
  await t.test('rejects foreign photos, mismatched roll-ups, unassigned and inactive editors', async () => {
    await denied(record('editor', 'wrong-photo', ['wrong-site']));
    await denied(record('editor', 'wrong-rollup', [], 5));
    await denied(record('outsider', 'outsider-denied'));
    await denied(record('inactive', 'inactive-denied'));
  });
  await t.test('admin can grant and revoke editing without changing the worker role', async () => {
    await updateDoc(doc(client('admin'), 'people', 'viewer'), { inventoryEditSiteIds: ['site'] });
    await record('viewer', 'granted-usage');
    await updateDoc(doc(client('admin'), 'people', 'viewer'), { inventoryEditSiteIds: [] });
    await denied(record('viewer', 'revoked-usage'));
    assert.equal((await getDoc(doc(client('viewer'), 'siteInventory', 'allocation'))).exists(), true);
    await denied(updateDoc(doc(client('admin'), 'people', 'viewer'), { inventoryEditSiteIds: ['other'] }));
  });
});
