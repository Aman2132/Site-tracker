import { act, renderHook, waitFor } from '@testing-library/react-native';

import { sendInventoryUsage } from '@/api/inventoryApi';
import { fetchPersonProfile } from '@/api/peopleApi';
import { useInventoryUsageController } from '@/controllers/useInventoryUsageController';
import { loadInventoryUsageState, saveInventoryUsageState } from '@/services/inventoryUsageStorage';
import { useAuthStore } from '@/store/useAuthStore';
import { useInventoryUsageStore } from '@/store/useInventoryUsageStore';
import { usePhotoStore } from '@/store/usePhotoStore';
import { PersonProfile, Photo, SiteInventoryAllocation } from '@/types/domain';

const mockSync = jest.fn(async (_ids: string[]) => {});
jest.mock('@/constants/config', () => ({
  HAS_FIREBASE_CONFIG: true,
  INVENTORY: { maxProofPhotos: 6, maxNoteChars: 300, maxQuantity: 1000000, retryMs: 30000 },
}));
jest.mock('@/controllers/usePhotoQueueController', () => ({
  usePhotoQueueController: () => ({ syncSelected: mockSync }),
}));
jest.mock('@/api/inventoryApi', () => ({
  newInventoryUsageId: jest.fn(() => 'usage-stable-id'),
  sendInventoryUsage: jest.fn(async () => {}),
  subscribeToInventoryUsage: jest.fn(() => jest.fn()),
  subscribeToInventoryProofPhotos: jest.fn(() => jest.fn()),
}));
jest.mock('@/api/peopleApi', () => ({ fetchPersonProfile: jest.fn() }));
jest.mock('@/services/inventoryUsageStorage', () => ({
  loadInventoryUsageState: jest.fn(async () => ({ draft: null, queue: [] })),
  saveInventoryUsageState: jest.fn(async () => {}),
}));

const worker: PersonProfile = {
  id: 'worker',
  name: 'Worker',
  appRole: 'worker',
  role: 'Mason',
  color: 'blue',
  siteIds: ['site', 'other'],
  inventoryEditSiteIds: ['site'],
};
const allocation: SiteInventoryAllocation = {
  id: 'allocation',
  siteId: 'site',
  projectId: 'project',
  projectItemId: 'item',
  name: 'Cement',
  unit: 'bags',
  quantity: 20,
  usedQuantity: 3,
  allocatedAt: 1,
};
const photo: Photo = {
  id: 'photo',
  personId: 'worker',
  siteId: 'site',
  uri: 'file:///photo.jpg',
  synced: false,
  task: 'Work',
  takenAt: 1,
  lat: 27,
  lng: 85,
  accuracy: 5,
  plusCode: 'test',
};
beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.getState().setProfile(worker);
  useInventoryUsageStore.setState({ byPerson: {}, captureFor: null });
  usePhotoStore.getState().setPhotos([photo], worker.id);
  (fetchPersonProfile as jest.Mock).mockResolvedValue(worker);
  (sendInventoryUsage as jest.Mock).mockResolvedValue(undefined);
  (saveInventoryUsageState as jest.Mock).mockResolvedValue(undefined);
  (loadInventoryUsageState as jest.Mock).mockResolvedValue({ draft: null, queue: [] });
  mockSync.mockImplementation(async ids => {
    usePhotoStore.getState().markSynced(ids);
  });
});

async function setup() {
  const hook = renderHook(() => useInventoryUsageController('site', [allocation]));
  await waitFor(() => expect(hook.result.current.usageReady).toBe(true));
  act(() => hook.result.current.beginUsage(allocation));
  act(() => hook.result.current.updateUsageDraft({ quantity: '2', note: 'Foundation' }));
  return hook;
}

it('preserves the entered quantity when attaching a camera photo and rejects photos from another site', async () => {
  const { result } = await setup();
  act(() => {
    expect(result.current.attachUsagePhoto(photo.id)).toBeNull();
  });
  expect(result.current.usageDraft).toMatchObject({
    quantity: '2',
    note: 'Foundation',
    proofPhotoIds: ['photo'],
  });
  act(() => usePhotoStore.getState().addPhoto({ ...photo, id: 'foreign', siteId: 'other' }));
  act(() => {
    expect(result.current.attachUsagePhoto('foreign')).toMatch(/editing access/);
  });
  expect(result.current.usageDraft?.proofPhotoIds).toEqual(['photo']);
});

it('keeps a durable offline update and retries the same id only after its photos upload', async () => {
  (fetchPersonProfile as jest.Mock).mockRejectedValue(new Error('Offline'));
  const { result } = await setup();
  act(() => {
    result.current.attachUsagePhoto(photo.id);
  });
  await act(() => result.current.saveUsage('site'));
  await waitFor(() => expect(result.current.usageProblem).toBe('Offline'));
  expect(result.current.usageDraft).toBeNull();
  expect(result.current.usageQueue).toHaveLength(1);
  expect(sendInventoryUsage).not.toHaveBeenCalled();
  expect(saveInventoryUsageState).toHaveBeenCalledWith(
    worker.id,
    expect.objectContaining({
      draft: null,
      queue: [
        expect.objectContaining({ id: 'usage-stable-id', proofPhotoIds: ['photo'], actorRole: 'crew' }),
      ],
    })
  );
  (fetchPersonProfile as jest.Mock).mockResolvedValue(worker);
  (sendInventoryUsage as jest.Mock).mockRejectedValueOnce(new Error('Connection interrupted'));
  await act(() => result.current.retryUsage());
  expect(mockSync).toHaveBeenCalledWith(['photo']);
  expect(result.current.usageQueue).toHaveLength(1);
  await act(() => result.current.retryUsage());
  await waitFor(() => expect(result.current.usageQueue).toHaveLength(0));
  expect((sendInventoryUsage as jest.Mock).mock.calls.map(([record]) => record.id)).toEqual([
    'usage-stable-id',
    'usage-stable-id',
  ]);
  expect(mockSync).toHaveBeenCalledTimes(1);
});

it('keeps the draft open when saving to disk fails and requires the matching active check-in', async () => {
  const { result } = await setup();
  await act(() => result.current.saveUsage('other'));
  expect(result.current.usageProblem).toMatch(/Check in/);
  (saveInventoryUsageState as jest.Mock).mockRejectedValueOnce(new Error('Disk full'));
  await act(() => result.current.saveUsage('site'));
  expect(result.current.usageDraft?.quantity).toBe('2');
  expect(result.current.usageQueue).toHaveLength(0);
  expect(result.current.usageProblem).toMatch(/Could not save on this phone/);
});

it('keeps queued work local if the admin revoked site editing', async () => {
  (loadInventoryUsageState as jest.Mock).mockResolvedValue({
    draft: null,
    queue: [
      {
        id: 'queued',
        allocationId: 'allocation',
        siteId: 'site',
        quantity: 1,
        actorId: worker.id,
        actorName: worker.name,
        actorRole: 'crew',
        proofPhotoIds: [],
        at: 1,
      },
    ],
  });
  (fetchPersonProfile as jest.Mock).mockResolvedValue({ ...worker, inventoryEditSiteIds: [] });
  const { result } = renderHook(() => useInventoryUsageController('site', [allocation]));
  await waitFor(() => expect(result.current.usageProblem).toMatch(/Editing access changed/));
  expect(result.current.usageQueue).toHaveLength(1);
  expect(sendInventoryUsage).not.toHaveBeenCalled();
});
