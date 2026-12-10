import { act, renderHook } from '@testing-library/react-native';

import { useCapturePreviewController } from '@/controllers/useCapturePreviewController';
import { usePhotoQueueController } from '@/controllers/usePhotoQueueController';
import { useAuthStore } from '@/store/useAuthStore';
import { usePhotoStore } from '@/store/usePhotoStore';
import { Photo } from '@/types/domain';

jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));
jest.mock('@/controllers/usePhotoQueueController', () => ({ usePhotoQueueController: jest.fn() }));

function photo(id: string, overrides: Partial<Photo> = {}): Photo {
  return {
    id,
    uri: 'file:///photo.jpg',
    lat: 27.7,
    lng: 85.3,
    accuracy: 5,
    plusCode: '7JJVXR9R+2X',
    takenAt: 1,
    personId: 'worker-1',
    task: 'Task',
    synced: false,
    ...overrides,
  };
}

const syncOne = jest.fn(async () => undefined);

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({
    profile: { id: 'worker-1', name: 'Worker', role: 'Helper', appRole: 'worker', color: '#000' },
  });
  usePhotoStore.getState().clear();
  usePhotoStore.setState({
    photos: [photo('older'), photo('new', { takenAt: 2 }), photo('other', { personId: 'worker-2' })],
  });
  jest.mocked(usePhotoQueueController).mockImplementation(() => ({
    photos: [],
    pendingCount: 0,
    syncNow: jest.fn(),
    syncOne,
    syncSelected: jest.fn(),
    syncing: false,
    syncError: null,
    syncStatus: usePhotoStore(state => state.syncStatus),
    refreshing: false,
    refresh: jest.fn(),
  }));
});

it('opens each new capture immediately and uploads only the previewed photo after the upload tap', async () => {
  const { result, rerender } = renderHook(
    ({ id }: { id: string | null }) => useCapturePreviewController(id),
    {
      initialProps: { id: null as string | null },
    }
  );
  expect(result.current.preview).toBeNull();
  rerender({ id: 'new' });
  expect(result.current.preview?.id).toBe('new');
  expect(syncOne).not.toHaveBeenCalled();
  await act(() => result.current.upload());
  expect(syncOne).toHaveBeenCalledWith('new');
  expect(syncOne).toHaveBeenCalledTimes(1);
});

it('keeps dismissed drafts locally without uploading or reopening them on store updates', () => {
  const { result } = renderHook(() => useCapturePreviewController('new'));
  act(() => result.current.closePreview());
  act(() => usePhotoStore.getState().setNote('new', 'Later'));
  expect(result.current.preview).toBeNull();
  expect(usePhotoStore.getState().photos.find(p => p.id === 'new')?.note).toBe('Later');
  expect(syncOne).not.toHaveBeenCalled();
  act(() => result.current.openPreview('new'));
  expect(result.current.preview?.note).toBe('Later');
});

it('scopes progress and errors to the preview and shows success after upload', () => {
  const { result } = renderHook(() => useCapturePreviewController('new'));
  act(() => usePhotoStore.getState().setSyncStatus('older', 'failed'));
  expect(result.current.error).toBeNull();
  act(() => usePhotoStore.getState().setSyncStatus('new', 'syncing'));
  expect(result.current.uploading).toBe(true);
  act(() => usePhotoStore.getState().setSyncStatus('new', 'failed'));
  expect(result.current.error).toContain('safe on this phone');
  act(() => {
    usePhotoStore.getState().markSynced(['new']);
    usePhotoStore.getState().setSyncStatus('new', null);
  });
  expect(result.current.preview?.synced).toBe(true);
  expect(result.current.error).toBeNull();
});

it('never exposes another account’s preview or last photo', () => {
  const { result } = renderHook(() => useCapturePreviewController('other'));
  expect(result.current.preview).toBeNull();
  expect(result.current.lastPhoto?.id).toBe('new');
});

it('offers inventory linking to a delegated worker only at an assigned editing site', () => {
  const profile = useAuthStore.getState().profile!;
  useAuthStore.getState().setProfile({ ...profile, siteIds: ['site'], inventoryEditSiteIds: ['site'] });
  usePhotoStore.getState().setPhotos([photo('new', { siteId: 'site' })], profile.id);
  const { result } = renderHook(() => useCapturePreviewController('new'));
  expect(result.current.canUseInventory).toBe(true);
  act(() => useAuthStore.getState().setProfile({ ...profile, siteIds: ['site'], inventoryEditSiteIds: [] }));
  expect(result.current.canUseInventory).toBe(false);
  expect(syncOne).not.toHaveBeenCalled();
});
