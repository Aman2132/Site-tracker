import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import InitialsAvatar from '@/components/common/InitialsAvatar';
import ScreenContainer from '@/components/common/ScreenContainer';
import StatRow from '@/components/common/StatRow';
import AssignedSitesCard from '@/components/worker/AssignedSitesCard';
import CheckInCard from '@/components/worker/CheckInCard';
import PauseToggleRow from '@/components/worker/PauseToggleRow';
import ShareStatusCard from '@/components/worker/ShareStatusCard';
import ShiftCard from '@/components/worker/ShiftCard';
import SiteCrewCard from '@/components/worker/SiteCrewCard';
import { colors, fontFamily, glow, gradients, radius, spacing, typography } from '@/constants/theme';
import { refreshOwnProfile } from '@/controllers/refreshOwnProfile';
import { useLocationSharingController } from '@/controllers/useLocationSharingController';
import { usePhotoQueueController } from '@/controllers/usePhotoQueueController';
import { usePullToRefresh } from '@/controllers/usePullToRefresh';
import { useShiftController } from '@/controllers/useShiftController';
import { useSiteCrewController } from '@/controllers/useSiteCrewController';
import { useAuthStore } from '@/store/useAuthStore';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  useLocationSharingController();
  const shift = useShiftController();
  const siteCrew = useSiteCrewController(shift.active?.siteId);
  const { pendingCount } = usePhotoQueueController();
  const profile = useAuthStore(state => state.profile);
  const name = profile?.name ?? '';
  const insets = useSafeAreaInsets();
  const refreshWork = useCallback(async () => {
    const fresh = await refreshOwnProfile();
    if (!fresh) return;
    await Promise.all([shift.refreshSitesWithProfile(fresh), ...(shift.active ? [siteCrew.refresh()] : [])]);
  }, [shift.active, shift.refreshSitesWithProfile, siteCrew.refresh]);
  const { refreshing, onRefresh } = usePullToRefresh(refreshWork);

  return (
    <ScreenContainer padded={false} style={styles.screen}>
      <LinearGradient
        colors={gradients.worker}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + spacing.lg }, glow(colors.worker, 0.32)]}
      >
        <View>
          <Text style={styles.eyebrow}>{greeting().toUpperCase()}</Text>
          <Text style={styles.greeting}>{name}</Text>
        </View>
        {profile ? (
          <InitialsAvatar
            name={profile.name}
            color={profile.color}
            imageUri={profile.avatar}
            size={48}
            ringed
          />
        ) : (
          <LinearGradient colors={gradients.sheen} style={styles.avatarWrap}>
            <Ionicons name="construct" size={20} color={colors.white} />
          </LinearGradient>
        )}
      </LinearGradient>

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.worker]}
            tintColor={colors.worker}
            progressViewOffset={spacing.lg}
          />
        }
      >
        {shift.active ? (
          <>
            <ShareStatusCard paused={shift.paused} />
            <ShiftCard
              siteName={shift.active.siteName}
              checkedInAt={shift.active.checkedInAt}
              busy={shift.busy}
              error={shift.error}
              onCheckOut={shift.checkOut}
            />
            <PauseToggleRow paused={shift.paused} onToggle={shift.togglePause} />
            <AssignedSitesCard
              sites={shift.sites}
              currentSiteId={shift.active.siteId}
              lastCheckedInSiteId={shift.lastCheckedInSiteId}
            />
            <StatRow
              label="Waiting to upload"
              value={pendingCount}
              icon="cloud-upload-outline"
              gradient={gradients.worker}
            />
            {/* Last: it can be a long list, and the controls above must stay in reach. */}
            <SiteCrewCard
              siteName={shift.active.siteName}
              crew={siteCrew.crew}
              hereCount={siteCrew.hereCount}
              loading={siteCrew.loading}
            />
          </>
        ) : (
          <>
            <CheckInCard
              sites={shift.sites}
              lastCheckedInSiteId={shift.lastCheckedInSiteId}
              loading={shift.loading || shift.loadingSites}
              busy={shift.busy}
              error={shift.error}
              onCheckIn={shift.checkIn}
              onRefresh={shift.refreshSites}
            />
            <StatRow
              label="Waiting to upload"
              value={pendingCount}
              icon="cloud-upload-outline"
              gradient={gradients.worker}
            />
          </>
        )}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
    borderBottomLeftRadius: radius.xxl,
    borderBottomRightRadius: radius.xxl,
  },
  eyebrow: { ...typography.eyebrow, color: 'rgba(255,255,255,0.8)' },
  greeting: { fontFamily: fontFamily.extrabold, fontSize: 25, color: colors.white, marginTop: 3 },
  avatarWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  body: { flex: 1, marginTop: -spacing.lg },
  bodyContent: { flexGrow: 1, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
});
