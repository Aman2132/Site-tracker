import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import EmptyState from '@/components/common/EmptyState';
import LoadingView from '@/components/common/LoadingView';
import ScreenContainer from '@/components/common/ScreenContainer';
import SiteAllocationRow from '@/components/worker/SiteAllocationRow';
import SiteAllocationUsageSheet from '@/components/worker/SiteAllocationUsageSheet';
import { colors, fontFamily, radius, spacing, typography } from '@/constants/theme';
import { useInventoryController } from '@/controllers/useInventoryController';
import { SiteInventoryAllocation } from '@/types/domain';
import { WorkerTabParamList } from '@/types/navigation';

export default function InventoryScreen() {
  const inventory = useInventoryController();
  const navigation = useNavigation<BottomTabNavigationProp<WorkerTabParamList>>();
  const insets = useSafeAreaInsets();
  const [allocUsageFor, setAllocUsageFor] = useState<SiteInventoryAllocation | null>(null);
  const closeAllocUsage = useCallback(() => setAllocUsageFor(null), []);
  const noSites = inventory.sites.length === 0;

  useEffect(() => {
    setAllocUsageFor(null);
  }, [inventory.checkedInSiteId]);
  const refreshControl = (
    <RefreshControl
      refreshing={inventory.refreshing}
      onRefresh={inventory.refresh}
      colors={[colors.worker]}
      tintColor={colors.worker}
    />
  );

  if (!inventory.loaded) return <LoadingView />;

  if (!inventory.canManage) {
    return (
      <ScreenContainer padded={false}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
          <Text style={styles.title}>Inventory</Text>
        </View>
        <ScrollView contentContainerStyle={styles.emptyList} refreshControl={refreshControl}>
          <EmptyState
            icon="lock-closed-outline"
            message="Only supervisors can view and edit site inventory."
          />
        </ScrollView>
      </ScreenContainer>
    );
  }

  if (!inventory.checkedInSiteId) {
    return (
      <ScreenContainer padded={false}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
          <Text style={styles.title}>Site stock</Text>
        </View>
        <ScrollView contentContainerStyle={styles.emptyList} refreshControl={refreshControl}>
          <EmptyState
            icon="location-outline"
            message={
              inventory.isShiftPaused
                ? "Resume your shift on the site to update the site's inventory details."
                : "Check in on the site to update the site's inventory details."
            }
          />
          <TouchableOpacity
            style={styles.checkInBtn}
            onPress={() => navigation.navigate('Home')}
            activeOpacity={0.85}
          >
            <Ionicons name="log-in-outline" size={18} color={colors.white} />
            <Text style={styles.checkInBtnText}>Go to Check In</Text>
          </TouchableOpacity>
        </ScrollView>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer padded={false}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.lg }]}>
        <Text style={styles.title}>Site stock</Text>
        <View style={styles.checkedInPill}>
          <View style={styles.checkedInDot} />
          <Text style={styles.checkedInText} numberOfLines={1}>
            {inventory.checkedInSiteName}
          </Text>
        </View>
      </View>

      {noSites && <Text style={styles.hint}>You are not assigned to a site yet. Ask your admin.</Text>}
      {inventory.syncError && <Text style={styles.error}>Not sent yet: {inventory.syncError}</Text>}

      <FlatList
        data={inventory.allocations}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.list, inventory.allocations.length === 0 && styles.emptyList]}
        refreshControl={refreshControl}
        renderItem={({ item }) => (
          <SiteAllocationRow
            allocation={item}
            siteName={inventory.siteNames[item.siteId]}
            onLogUsage={() => setAllocUsageFor(item)}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="cube-outline"
            message={`No project stock has been allocated to ${inventory.checkedInSiteName ?? 'this site'} yet. Ask your admin to allocate stock from the dashboard.`}
          />
        }
      />

      <SiteAllocationUsageSheet
        allocation={allocUsageFor}
        onSave={inventory.logAllocationUsage}
        onClose={closeAllocUsage}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
  },
  title: { ...typography.title, color: colors.text },
  checkedInPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '55%',
    backgroundColor: colors.successBg,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  checkedInDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.successText,
  },
  checkedInText: { fontFamily: fontFamily.bold, fontSize: 12.5, color: colors.successText },
  checkInBtn: {
    alignSelf: 'center',
    marginTop: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.worker,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  checkInBtnText: { fontFamily: fontFamily.bold, fontSize: 14.5, color: colors.white },
  hint: { ...typography.bodySmall, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  error: {
    ...typography.bodySmall,
    color: colors.dangerText,
    marginHorizontal: spacing.xl,
    marginTop: spacing.sm,
  },
  list: { padding: spacing.lg },
  emptyList: { flexGrow: 1 },
});
