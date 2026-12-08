import { act, renderHook } from '@testing-library/react-native';

import { usePhotoNoteController } from '@/controllers/usePhotoNoteController';
import { deleteLocalFiles } from '@/services/localMediaService';
import { loadLocalPhotos } from '@/services/photoQueueStorage';
import { renderPhotoStamp } from '@/services/photoStampService';
import { useAuthStore } from '@/store/useAuthStore';
import { usePhotoStore } from '@/store/usePhotoStore';
import { createFakePhotoDatabase } from '@/test-utils/fakePhotoDatabase';
import { Photo } from '@/types/domain';

jest.mock('@/constants/config', () => ({
  PHOTO_DATABASE: { fileName: 'test.db' },
  PHOTO_NOTE: { maxChars: 120, maxStampLines: 3 },
  INVENTORY: { maxNoteChars: 500 },
}));
const mockDatabase = createFakePhotoDatabase();
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(async () => mockDatabase) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
jest.mock('@/controllers/useInventoryController', () => ({ useSiteInventoryFeed: jest.fn() }));
jest.mock('@/api/inventoryApi', () => ({ logInventoryUsage: jest.fn() }));
jest.mock('@/services/localMediaService', () => ({ deleteLocalFiles: jest.fn() }));
jest.mock('@/services/photoStampService', () => ({
  countPhotoStampNoteLines: jest.fn(async () => 1),
  renderPhotoStamp: jest.fn(async (photo: Photo) => ({
    ...photo,
    uri: 'file:///stamped.jpg',
    localThumbUri: 'file:///stamped_thumb.jpg',
    localStamp: { ...photo.localStamp, renderedNote: photo.note ?? '' },
  })),
}));

const capture: Photo = {
  id: 'local-1-test',
  personId: 'worker',
  uri: 'file:///original.jpg',
  task: 'Inspection',
  lat: 27.7,
  lng: 85.3,
  accuracy: 5,
  takenAt: 1,
  plusCode: 'code',
  synced: false,
  localStamp: { sourceUri: 'file:///original.jpg', timeLabel: 'capture time' },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockDatabase.rows.clear();
  usePhotoStore.getState().clear();
  usePhotoStore.setState({ photos: [capture], noteEditingIds: [capture.id] });
  useAuthStore.setState({
    profile: { id: 'worker', name: 'Crew', role: 'Worker', appRole: 'worker', color: '#000' },
  });
});

it('saves and stamps a note when the preview exists but its SQLite record is missing', async () => {
  const { result } = renderHook(() => usePhotoNoteController());
  await act(async () => {
    expect(await result.current.saveNote('Finished work', null, null)).toBeNull();
  });
  expect(await loadLocalPhotos('worker')).toEqual([
    expect.objectContaining({
      id: capture.id,
      note: 'Finished work',
      uri: 'file:///stamped.jpg',
      localStamp: expect.objectContaining({ sourceUri: capture.uri, renderedNote: 'Finished work' }),
    }),
  ]);
  expect(deleteLocalFiles).not.toHaveBeenCalledWith(expect.arrayContaining([capture.uri]));
});

it('reports a persistence failure without claiming the note was saved or replacing the original', async () => {
  const write = jest.spyOn(mockDatabase, 'runAsync').mockRejectedValueOnce(new Error('disk full'));
  try {
    const { result } = renderHook(() => usePhotoNoteController());
    await act(async () => {
      expect(await result.current.saveNote('Finished work', null, null)).toContain(
        'Could not save photo details'
      );
    });
    expect(usePhotoStore.getState().photos[0]).toEqual(capture);
    expect(renderPhotoStamp).not.toHaveBeenCalled();
    expect(deleteLocalFiles).not.toHaveBeenCalled();
  } finally {
    write.mockRestore();
  }
});
