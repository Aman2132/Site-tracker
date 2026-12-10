import { act, renderHook } from '@testing-library/react-native';

import { subscribeToSiteVisits } from '@/api/sessionsApi';
import { useSiteVisitHistoryController } from '@/controllers/useSiteVisitHistoryController';
import { loadSiteVisits } from '@/services/siteVisitStorage';
import { useSiteVisitStore } from '@/store/useSiteVisitStore';

jest.mock('@/constants/config', () => ({ HAS_FIREBASE_CONFIG: true }));
jest.mock('@/api/sessionsApi', () => ({ subscribeToSiteVisits: jest.fn(() => jest.fn()) }));
jest.mock('@/services/siteVisitStorage', () => ({
  loadSiteVisits: jest.fn(async () => ({})),
  saveSiteVisits: jest.fn(async () => undefined),
}));

beforeEach(() => {
  jest.clearAllMocks();
  useSiteVisitStore.setState({ byPerson: {} });
});

it('does not overwrite authoritative session history when a slower disk read completes', async () => {
  let finishLoad!: (visits: Record<string, number>) => void;
  jest.mocked(loadSiteVisits).mockReturnValueOnce(
    new Promise(resolve => {
      finishLoad = resolve;
    })
  );
  renderHook(() => useSiteVisitHistoryController('person-a'));
  const receive = jest.mocked(subscribeToSiteVisits).mock.calls[0][1];
  act(() => receive({ current: 100, previous: 50 }, false));
  await act(async () => finishLoad({ obsolete: 200 }));
  expect(useSiteVisitStore.getState().byPerson['person-a']).toEqual({ current: 100, previous: 50 });
});

it('keeps users separate and accepts authoritative removal of old sessions', async () => {
  const { rerender } = renderHook(({ id }: { id: string }) => useSiteVisitHistoryController(id), {
    initialProps: { id: 'person-a' },
  });
  await act(async () => {});
  const receiveA = jest.mocked(subscribeToSiteVisits).mock.calls[0][1];
  act(() => receiveA({ a: 100 }, false));
  rerender({ id: 'person-b' });
  await act(async () => {});
  const receiveB = jest.mocked(subscribeToSiteVisits).mock.calls[1][1];
  act(() => {
    receiveA({ wrong: 200 }, false);
    receiveB({ b: 50 }, false);
  });
  expect(useSiteVisitStore.getState().byPerson['person-a']).toEqual({ a: 100 });
  expect(useSiteVisitStore.getState().byPerson['person-b']).toEqual({ b: 50 });
  act(() => receiveB({}, false));
  expect(useSiteVisitStore.getState().byPerson['person-b']).toEqual({});
});
