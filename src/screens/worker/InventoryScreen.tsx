import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { RouteProp, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import InventoryPhotoGallery from '@/components/worker/InventoryPhotoGallery';
import InventoryUsageComposer from '@/components/worker/InventoryUsageComposer';
import SiteAllocationRow from '@/components/worker/SiteAllocationRow';
import SiteCheckInTag from '@/components/worker/SiteCheckInTag';
import { INVENTORY } from '@/constants/config';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useInventoryController } from '@/controllers/useInventoryController';
import { WorkerTabParamList } from '@/types/navigation';
import { formatDayTime } from '@/utils/formatters';
import { formatQuantity } from '@/utils/inventory';

export default function InventoryScreen() {
  const inventory = useInventoryController();
  const navigation = useNavigation<BottomTabNavigationProp<WorkerTabParamList>>();
  const route = useRoute<RouteProp<WorkerTabParamList, 'Items'>>();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const [composerOpen, setComposerOpen] = useState(false);
  const photoId = route.params?.photoId;
  useEffect(() => {
    if (!focused || !photoId || !inventory.usageReady) return;
    const error = inventory.attachUsagePhoto(photoId);
    if (error) Alert.alert('Photo saved in Photos', error);
    else setComposerOpen(true);
    navigation.setParams({ photoId: undefined });
  }, [focused, photoId, inventory.usageReady, inventory.attachUsagePhoto, navigation]);
  const draft = inventory.usageDraft;
  const draftSite = draft?.siteId ?? '';
  const queued = inventory.usageQueue.filter(
    record =>
      record.siteId === inventory.selectedSiteId &&
      !inventory.usageHistory.some(saved => saved.id === record.id)
  );
  const history = [...queued, ...inventory.usageHistory];
  const canRecord =
    inventory.canEditSelectedSite &&
    (inventory.checkedInSiteId === inventory.selectedSiteId || inventory.adminInventoryAccess);
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Text style={styles.title}>Inventory</Text>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={inventory.refreshing} onRefresh={inventory.refresh} />}
      >
        <ScrollView horizontal contentContainerStyle={styles.sites}>
          {inventory.sites.map(site => (
            <TouchableOpacity
              key={site.id}
              style={[styles.chip, styles.siteChip, site.id === inventory.selectedSiteId && styles.selected]}
              onPress={() => inventory.setSelectedSiteId(site.id)}
              accessibilityRole="button"
              accessibilityLabel={
                site.id === inventory.currentSiteId
                  ? `${site.name}, checked in`
                  : site.id === inventory.lastCheckedInSiteId
                    ? `${site.name}, last checked in`
                    : site.name
              }
              accessibilityState={{ selected: site.id === inventory.selectedSiteId }}
            >
              <Text style={styles.body}>{site.name}</Text>
              <SiteCheckInTag
                current={site.id === inventory.currentSiteId}
                previous={site.id === inventory.lastCheckedInSiteId}
              />
            </TouchableOpacity>
          ))}
        </ScrollView>
        {!inventory.selectedSiteId && (
          <Text style={styles.body}>You are not assigned to a site yet. Ask your admin.</Text>
        )}
        {inventory.selectedSiteId && (
          <Text style={styles.body}>
            {inventory.canEditSelectedSite
              ? canRecord
                ? 'You can record usage at this site.'
                : 'Check in at this site to record usage. You can view stock anytime.'
              : 'View only ? Ask your admin for inventory editing access.'}
          </Text>
        )}
        {inventory.usageMessage && (
          <Text style={styles.body} accessibilityLiveRegion="polite">
            {inventory.usageMessage}
          </Text>
        )}
        {inventory.usageProblem && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {inventory.usageProblem}
          </Text>
        )}
        {draft && (
          <TouchableOpacity style={styles.chip} onPress={() => setComposerOpen(true)}>
            <Text style={styles.link}>
              Continue unfinished usage ? {inventory.siteNames[draft.siteId] ?? 'Site'}
            </Text>
          </TouchableOpacity>
        )}
        {inventory.usageQueue.length > 0 && (
          <TouchableOpacity style={styles.chip} onPress={() => inventory.retryUsage()}>
            <Text style={styles.link}>{inventory.usageQueue.length} update(s) waiting to sync ? Retry</Text>
          </TouchableOpacity>
        )}
        {!inventory.loaded && <Text style={styles.body}>Loading stock?</Text>}
        {inventory.allocations.map(item => (
          <SiteAllocationRow
            key={item.id}
            photos={inventory.usagePhotos
              .filter(photo =>
                history.some(
                  record => record.allocationId === item.id && record.proofPhotoIds?.includes(photo.id)
                )
              )
              .slice(0, INVENTORY.maxProofPhotos)}
            allocation={item}
            siteName={inventory.siteNames[item.siteId]}
            onLogUsage={
              canRecord
                ? () => {
                    inventory.beginUsage(item);
                    setComposerOpen(true);
                  }
                : undefined
            }
          />
        ))}
        {inventory.loaded && !inventory.allocations.length && inventory.selectedSiteId && (
          <Text style={styles.body}>No stock has been allocated to this site yet.</Text>
        )}
        <Text style={styles.heading}>Usage history</Text>
        {!history.length && <Text style={styles.body}>No usage recorded at this site yet.</Text>}
        {history.map(record => {
          const item = inventory.allocations.find(value => value.id === record.allocationId);
          const photos = inventory.usagePhotos.filter(photo => record.proofPhotoIds?.includes(photo.id));
          return (
            <View key={record.id} style={styles.history}>
              <Text style={styles.heading}>
                {record.name ?? item?.name ?? 'Inventory item'} ? {formatQuantity(record.quantity)}{' '}
                {record.unit ?? item?.unit ?? ''} used
              </Text>
              <Text style={styles.body}>
                {record.actorName} ? {formatDayTime(record.at)}
                {queued.some(value => value.id === record.id) ? ' ? Waiting to sync' : ''}
              </Text>
              {record.note ? <Text style={styles.body}>{record.note}</Text> : null}
              <InventoryPhotoGallery photos={photos} />
              {(record.proofPhotoIds?.length ?? 0) > photos.length && (
                <Text style={styles.body}>Some attached photos are unavailable.</Text>
              )}
            </View>
          );
        })}
      </ScrollView>
      <InventoryUsageComposer
        draft={draft}
        visible={focused && composerOpen}
        siteName={inventory.siteNames[draftSite] ?? 'Site'}
        allocations={inventory.allAllocations}
        photos={inventory.usagePhotos}
        problem={inventory.usageProblem}
        busy={inventory.usageBusy}
        canSave={
          inventory.canEditDraftSite &&
          (inventory.checkedInSiteId === draftSite || inventory.adminInventoryAccess)
        }
        onChange={inventory.updateUsageDraft}
        onClose={() => setComposerOpen(false)}
        onDiscard={() =>
          Alert.alert('Discard usage draft?', 'The photos will remain in Photos.', [
            { text: 'Keep draft', style: 'cancel' },
            {
              text: 'Discard',
              style: 'destructive',
              onPress: () => {
                inventory.discardUsageDraft();
                setComposerOpen(false);
              },
            },
          ])
        }
        onSave={() => inventory.saveUsage(inventory.checkedInSiteId)}
        onTakePhoto={() => {
          inventory.prepareUsageCapture();
          navigation.navigate('Camera');
        }}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  title: { ...typography.title, color: colors.text, padding: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.md },
  sites: { gap: spacing.sm },
  siteChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.worker, backgroundColor: colors.workerSoft },
  body: { ...typography.bodySmall, color: colors.textMuted },
  heading: { ...typography.bodyMedium, color: colors.text },
  link: { ...typography.bodyMedium, color: colors.primary },
  error: { ...typography.bodySmall, color: colors.dangerText },
  history: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
});
