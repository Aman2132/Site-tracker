import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import React from 'react';

import AppTabBar from '@/components/common/AppTabBar';
import { colors, gradients } from '@/constants/theme';
import CameraScreen from '@/screens/common/CameraScreen';
import ProfileScreen from '@/screens/common/ProfileScreen';
import HomeScreen from '@/screens/worker/HomeScreen';
import InventoryScreen from '@/screens/worker/InventoryScreen';
import QueueScreen from '@/screens/worker/QueueScreen';
import SiteMapScreen from '@/screens/worker/SiteMapScreen';
import { useAuthStore } from '@/store/useAuthStore';
import { WorkerTabParamList } from '@/types/navigation';
import { canManageInventoryInApp } from '@/utils/roles';

const Tab = createBottomTabNavigator<WorkerTabParamList>();

const ICONS = {
  Home: 'home',
  Camera: 'camera',
  MyPhotos: 'images',
  Items: 'cube',
  SiteMap: 'map',
  Profile: 'person-circle',
} as const;

export default function WorkerTabNavigator() {
  const appRole = useAuthStore(state => state.profile?.appRole);
  const showInventory = canManageInventoryInApp(appRole);

  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false }}
      // Back (the camera's close button, or the phone's back gesture) returns
      // to the tab you came from, not always the first one.
      backBehavior="history"
      tabBar={props => (
        <AppTabBar {...props} icons={ICONS} accent={colors.worker} accentGradient={gradients.worker} />
      )}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Camera" component={CameraScreen} options={{ tabBarStyle: { display: 'none' } }} />
      <Tab.Screen name="MyPhotos" component={QueueScreen} options={{ title: 'Photos' }} />
      {showInventory && <Tab.Screen name="Items" component={InventoryScreen} />}
      <Tab.Screen name="SiteMap" component={SiteMapScreen} options={{ title: 'Map' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}
