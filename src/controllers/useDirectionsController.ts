import { useCallback } from 'react';
import { Alert } from 'react-native';

import { openDirections } from '@/services/linkingService';
import { GeoPoint } from '@/types/domain';

/** Shared map hand-off with a visible recovery message if no app can open the URL. */
export function useDirectionsController() {
  return useCallback(async (position: GeoPoint) => {
    try {
      await openDirections(position.lat, position.lng);
    } catch {
      Alert.alert('Could not open directions', 'Check that a browser or Google Maps is available, then try again.');
    }
  }, []);
}
