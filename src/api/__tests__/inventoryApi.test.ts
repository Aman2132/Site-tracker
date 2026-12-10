import { increment, runTransaction } from 'firebase/firestore';

import { sendInventoryUsage } from '@/api/inventoryApi';
import { PendingInventoryUsage } from '@/types/domain';

jest.mock('@/api/firebaseClient', () => ({ firestore: {} }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn((_db: unknown, collection: string, id: string) => `${collection}/${id}`),
  increment: jest.fn((quantity: number) => ({ increment: quantity })),
  deleteField: jest.fn(() => 'delete-field'),
  serverTimestamp: jest.fn(() => 'server-time'),
  runTransaction: jest.fn(),
}));

const usage: PendingInventoryUsage = {
  id: 'stable-id',
  allocationId: 'allocation',
  siteId: 'site',
  quantity: 2,
  note: 'Work done',
  proofPhotoIds: ['photo'],
  actorId: 'worker',
  actorName: 'Worker',
  actorRole: 'crew',
  at: 1000,
};
const transaction = { get: jest.fn(), update: jest.fn(), set: jest.fn() };
beforeEach(() => {
  jest.clearAllMocks();
  (runTransaction as jest.Mock).mockImplementation(async (_db, run) => run(transaction));
  transaction.get.mockImplementation(async (path: string) => ({
    exists: () => path === 'siteInventory/allocation',
    data: () => ({
      siteId: 'site',
      projectId: 'project',
      projectItemId: 'item',
      name: 'Cement',
      unit: 'bags',
      quantity: 20,
      usedQuantity: 3,
    }),
  }));
});

it('commits consumption and photo links together with the actual editor attribution', async () => {
  await sendInventoryUsage(usage);
  expect(transaction.update).toHaveBeenCalledWith(
    'siteInventory/allocation',
    expect.objectContaining({ usedQuantity: 5, lastUsageId: usage.id, supervisorUpdatedById: usage.actorId })
  );
  expect(transaction.update).toHaveBeenCalledWith(
    'projectInventory/item',
    expect.objectContaining({ usedQuantity: increment(2), lastUsageId: usage.id })
  );
  expect(transaction.set).toHaveBeenCalledWith(
    'inventoryUsage/stable-id',
    expect.objectContaining({
      actorRole: 'crew',
      proofPhotoIds: ['photo'],
      quantity: 2,
      projectId: 'project',
    })
  );
  expect(transaction.set).toHaveBeenCalledWith('inventoryPhotoLinks/photo', {
    siteId: 'site',
    usageId: usage.id,
  });
});

it('does not change stock again when the first request committed before its response was lost', async () => {
  transaction.get.mockResolvedValue({ exists: () => true });
  await sendInventoryUsage(usage);
  expect(transaction.get).toHaveBeenCalledTimes(1);
  expect(transaction.update).not.toHaveBeenCalled();
  expect(transaction.set).not.toHaveBeenCalled();
});

it('rejects an allocation that no longer belongs to the draft site before any writes', async () => {
  await expect(sendInventoryUsage({ ...usage, siteId: 'other' })).rejects.toThrow('site changed');
  expect(transaction.update).not.toHaveBeenCalled();
  expect(transaction.set).not.toHaveBeenCalled();
});
