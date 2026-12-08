import { act, renderHook } from '@testing-library/react-native';

import { refreshPhotoStamp } from '@/controllers/photoStampActions';
import { usePhotoNoteController } from '@/controllers/usePhotoNoteController';
import { setLocalPhotoInventory, setLocalPhotoNote } from '@/services/photoQueueStorage';
import { countPhotoStampNoteLines } from '@/services/photoStampService';
import { useAuthStore } from '@/store/useAuthStore';
import { useInventoryStore } from '@/store/useInventoryStore';
import { usePhotoStore } from '@/store/usePhotoStore';
import { Photo } from '@/types/domain';

jest.mock('@/controllers/useInventoryController', () => ({ useSiteInventoryFeed: jest.fn() }));
jest.mock('@/api/inventoryApi', () => ({ logInventoryUsage: jest.fn() }));
jest.mock('@/constants/config', () => ({
  PHOTO_NOTE: { maxChars: 120, maxStampLines: 3 },
  INVENTORY: { maxNoteChars: 500 },
}));
jest.mock('@/services/photoStampService', () => ({ countPhotoStampNoteLines: jest.fn() }));
jest.mock('@/services/photoQueueStorage', () => ({
  addLocalPhoto: jest.fn(async () => undefined),
  setLocalPhotoNote: jest.fn(async () => undefined),
  setLocalPhotoInventory: jest.fn(async () => undefined),
}));
jest.mock('@/controllers/photoStampActions', () => ({
  refreshPhotoStamp: jest.fn(async (photo: unknown) => photo),
}));

const photo: Photo = {
  id: 'local-1-test',
  uri: 'file:///photo.jpg',
  personId: 'worker',
  task: 'Inspection',
  lat: 27.7,
  lng: 85.3,
  accuracy: 5,
  takenAt: 1,
  plusCode: 'code',
  synced: false,
};

beforeEach(() => {
  jest.clearAllMocks();
  usePhotoStore.getState().clear();
  usePhotoStore.setState({ photos: [photo], noteEditingIds: [photo.id] });
  useAuthStore.setState({
    profile: { id: 'worker', name: 'Crew Member', role: 'Mason', appRole: 'worker', color: '#1a73e8' },
  });
  useInventoryStore.setState({
    entries: [
      {
        id: 'inv-1',
        personId: 'worker',
        personName: 'Crew Member',
        siteId: 's1',
        name: 'Cement',
        quantity: 20,
        unit: 'bags',
        receivedAt: 1,
      },
    ],
  });
});

it('persists the final note before regenerating the stamped image', async () => {
  const { result } = renderHook(() => usePhotoNoteController());
  await act(async () => {
    expect(await result.current.saveNote('  Final inspection  ', null, null)).toBeNull();
  });
  expect(setLocalPhotoNote).toHaveBeenCalledWith('worker', photo.id, 'Final inspection');
  expect(refreshPhotoStamp).toHaveBeenCalledWith(expect.objectContaining({ note: 'Final inspection' }));
  expect((setLocalPhotoNote as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
    (refreshPhotoStamp as jest.Mock).mock.invocationCallOrder[0]
  );
});

it('keeps the note saved and reports a retryable error when rendering fails', async () => {
  (refreshPhotoStamp as jest.Mock).mockRejectedValueOnce(new Error('out of memory'));
  const { result } = renderHook(() => usePhotoNoteController());
  await act(async () => {
    expect(await result.current.saveNote('Keep this note', null, null)).toContain('tap Save to retry');
  });
  expect(usePhotoStore.getState().photos[0].note).toBe('Keep this note');
  expect(usePhotoStore.getState().noteEditingIds).toEqual([photo.id]);
});

it('prevents editing an image already being uploaded', async () => {
  usePhotoStore.setState({ noteEditingIds: [], syncStatus: { [photo.id]: 'syncing' } });
  const { result } = renderHook(() => usePhotoNoteController());
  act(() => result.current.openNote(photo.id));
  expect(usePhotoStore.getState().noteEditingIds).toEqual([]);
  await act(() => result.current.saveNote('Too late', null, null));
  expect(setLocalPhotoNote).not.toHaveBeenCalled();
  expect(refreshPhotoStamp).not.toHaveBeenCalled();
});

it('blocks plain workers from linking or consuming inventory, and allows supervisors', async () => {
  const { result } = renderHook(() => usePhotoNoteController());
  expect(result.current.linkable).toEqual([]);
  await act(async () => {
    expect(await result.current.saveNote('Note', 'inv-1', 5)).toMatch(/Only supervisors/);
  });

  act(() => {
    useAuthStore.setState({
      profile: {
        id: 'worker',
        name: 'Site Supervisor',
        role: 'Supervisor',
        appRole: 'supervisor',
        color: '#1a73e8',
      },
    });
  });
  expect(result.current.linkable.map(e => e.id)).toEqual(['inv-1']);
});

it('rejects a note over 120 characters before writing or stamping it', async () => {
  const { result } = renderHook(() => usePhotoNoteController());
  await act(async () => {
    expect(await result.current.saveNote('a'.repeat(121), null, null)).toContain('120 characters');
  });
  expect(setLocalPhotoNote).not.toHaveBeenCalled();
  expect(refreshPhotoStamp).not.toHaveBeenCalled();
});

it('requires the entire note to fit and accepts a note exactly at the line limit', async () => {
  const stamped = { ...photo, localStamp: { sourceUri: photo.uri, timeLabel: 'capture time' } };
  usePhotoStore.setState({ photos: [stamped] });
  const { result } = renderHook(() => usePhotoNoteController());
  jest.mocked(countPhotoStampNoteLines).mockResolvedValueOnce(4).mockResolvedValueOnce(3);
  await act(async () => {
    expect(await result.current.saveNote('a\nb\nc\nd', null, null)).toContain('3 lines');
  });
  expect(setLocalPhotoNote).not.toHaveBeenCalled();
  await act(async () => {
    expect(await result.current.saveNote('a\nb\nc', null, null)).toBeNull();
  });
  expect(setLocalPhotoNote).toHaveBeenCalledWith('worker', photo.id, 'a\nb\nc');
});

it('links an item from My Photos without changing or restamping the saved note', async () => {
  const savedNote = 'Existing note';
  usePhotoStore.setState({ photos: [{ ...photo, note: savedNote }] });
  const { result } = renderHook(() => usePhotoNoteController({ inventoryOnly: true }));
  await act(async () => {
    expect(await result.current.saveNote('', 'inventory-item', null)).toBeNull();
  });
  expect(setLocalPhotoInventory).toHaveBeenCalledWith('worker', photo.id, 'inventory-item');
  expect(usePhotoStore.getState().photos[0].note).toBe(savedNote);
  expect(setLocalPhotoNote).not.toHaveBeenCalled();
  expect(refreshPhotoStamp).not.toHaveBeenCalled();
});
