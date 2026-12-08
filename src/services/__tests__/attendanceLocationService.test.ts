import * as Location from 'expo-location';

import { getAttendanceLocation } from '@/services/attendanceLocationService';

jest.mock('@/constants/config', () => ({ ATTENDANCE_LOCATION: { timeoutMs: 8000, maxAgeMs: 30000 } }));
jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  getCurrentPositionAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(async () => true),
}));

const position = (timestamp = Date.now(), accuracy: number | null = 8) =>
  ({
    timestamp,
    coords: { latitude: 27.7, longitude: 85.3, accuracy },
  }) as Location.LocationObject;

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

it('records a fresh GPS fix with accuracy and its measurement time', async () => {
  const fix = position();
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValueOnce(fix);
  expect(await getAttendanceLocation()).toEqual({
    lat: 27.7,
    lng: 85.3,
    accuracy: 8,
    capturedAt: fix.timestamp,
  });
  expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({
    accuracy: Location.Accuracy.High,
    mayShowUserSettingsDialog: false,
  });
});

it('does not reuse stale fixes or guess an unknown accuracy', async () => {
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValueOnce(position(Date.now() - 31000));
  expect(await getAttendanceLocation()).toBeNull();
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValueOnce(position(Date.now(), null));
  expect(await getAttendanceLocation()).toBeNull();
});

it('skips a location request when GPS is off instead of opening a settings dialog', async () => {
  jest.mocked(Location.hasServicesEnabledAsync).mockResolvedValueOnce(false);
  expect(await getAttendanceLocation()).toBeNull();
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
});

it('handles GPS or permission failures without blocking attendance', async () => {
  jest.mocked(Location.getCurrentPositionAsync).mockRejectedValueOnce(new Error('GPS unavailable'));
  expect(await getAttendanceLocation()).toBeNull();
});

it('times out rather than holding checkout indefinitely', async () => {
  jest.useFakeTimers();
  jest.mocked(Location.getCurrentPositionAsync).mockImplementationOnce(() => new Promise(() => {}));
  const pending = getAttendanceLocation();
  jest.advanceTimersByTime(8000);
  expect(await pending).toBeNull();
  expect(jest.getTimerCount()).toBe(0);
});
