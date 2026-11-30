import { nativeApplicationVersion } from 'expo-application';
import Constants from 'expo-constants';

/** The installed app's version, including Android preview builds. */
export function appVersion(): string {
  return nativeApplicationVersion ?? Constants.expoConfig?.version ?? '—';
}
