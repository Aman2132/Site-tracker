import * as Location from 'expo-location';

import { ATTENDANCE_LOCATION } from '@/constants/config';
import { AttendanceLocation } from '@/types/domain';

/** Best-effort fresh fix. Never reuse an old tracking position or block checkout indefinitely. */
export async function getAttendanceLocation(): Promise<AttendanceLocation | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      (async () => {
        // A best-effort attendance snapshot must not open Android's settings
        // resolution dialog when the person has switched GPS off.
        if (!(await Location.hasServicesEnabledAsync())) return null;
        return Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
          mayShowUserSettingsDialog: false,
        });
      })(),
      new Promise<null>(resolve => {
        timer = setTimeout(() => resolve(null), ATTENDANCE_LOCATION.timeoutMs);
      }),
    ]);
    if (!position) return null;
    const { latitude: lat, longitude: lng, accuracy } = position.coords;
    const age = Date.now() - position.timestamp;
    if (
      !Number.isFinite(lat) ||
      Math.abs(lat) > 90 ||
      !Number.isFinite(lng) ||
      Math.abs(lng) > 180 ||
      accuracy == null ||
      !Number.isFinite(accuracy) ||
      accuracy < 0 ||
      !Number.isFinite(age) ||
      age < 0 ||
      age > ATTENDANCE_LOCATION.maxAgeMs
    )
      return null;
    return { lat, lng, accuracy, capturedAt: position.timestamp };
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
