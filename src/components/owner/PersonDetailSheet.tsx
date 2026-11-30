import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { ReactNode } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import InitialsAvatar from '@/components/common/InitialsAvatar';
import { BATTERY } from '@/constants/config';
import { colors, fontFamily, radius, shadow, spacing, typography } from '@/constants/theme';
import { ActivityKind, Person } from '@/types/domain';
import { formatAccuracy, formatBatteryPercent, timeAgo } from '@/utils/formatters';

type IconName = keyof typeof Ionicons.glyphMap;

const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  vehicle: 'IN VEHICLE',
  walk: 'WALKING',
  still: 'STATIONARY',
  stale: 'NO SIGNAL',
};

const ACTIVITY_ICON: Record<ActivityKind, IconName> = {
  vehicle: 'car',
  walk: 'walk',
  still: 'body',
  stale: 'cloud-offline',
};

interface PersonDetailSheetProps {
  person: Person;
  onClose: () => void;
  /** Opens the last known position in the phone's maps app. Hidden for someone with no position yet. */
  onOpenMaps?: () => void;
  onDirections?: () => void;
  showContact?: boolean;
  /** Extra section under the details — the Crew screen puts the owner's edit controls here. */
  children?: ReactNode;
}

/**
 * Full field set: activity, time since fix, accuracy, battery, a maps link,
 * and an explicit stale/paused banner rather than presenting a last-known
 * point as if it were live.
 */
export default function PersonDetailSheet({ person, onClose, onOpenMaps, onDirections, showContact, children }: PersonDetailSheetProps) {
  const insets = useSafeAreaInsets();
  const isStale = person.kind === 'stale' || person.paused;
  // lastFixAt is 0 for someone who has never reported a position (see
  // peopleApi.ts) — timeAgo(Date.now() - 0) would read as ~56,000 years.
  const hasFix = person.lastFixAt > 0;
  const updatedLabel = hasFix ? timeAgo(person.lastFixAt) : 'Never';
  const batteryIcon: IconName =
    person.battery == null
      ? 'battery-full-outline'
      : person.battery < BATTERY.lowLevel
        ? 'battery-dead'
        : person.battery < 0.6
          ? 'battery-half'
          : 'battery-full';

  return (
    <View style={[styles.sheet, shadow.xl, { paddingBottom: insets.bottom + spacing.lg }]}>
      <LinearGradient colors={[`${person.color}29`, 'rgba(255,255,255,0)']} style={styles.headGlow} />
      <View style={styles.grabber} />

      <TouchableOpacity onPress={onClose} style={styles.closeButton} hitSlop={8}>
        <Ionicons name="close" size={18} color={colors.textMuted} />
      </TouchableOpacity>

      <View style={styles.headRow}>
        <InitialsAvatar
          name={person.name}
          color={person.color}
          imageUri={person.avatar}
          size={50}
          faded={isStale}
          ringed
        />
        <View style={styles.headText}>
          <Text style={styles.name}>{person.name}</Text>
          <Text style={styles.role}>{person.role}</Text>
          {showContact && person.email ? <Text style={styles.contact}>{person.email}</Text> : null}
          {showContact && person.phone ? <Text style={styles.contact}>{person.phone}</Text> : null}
        </View>
      </View>

      {person.active === false && (
        <View style={[styles.banner, styles.bannerInactive]}>
          <Ionicons name="person-remove" size={14} color={colors.dangerText} />
          <Text style={[styles.bannerText, styles.bannerTextInactive]}>Deactivated · can't sign in</Text>
        </View>
      )}

      {isStale && (
        <View style={styles.banner}>
          <Ionicons name="warning" size={14} color={colors.warningText} />
          <Text style={styles.bannerText}>Not live · last seen {updatedLabel}</Text>
        </View>
      )}

      <View style={styles.grid}>
        <Row icon={ACTIVITY_ICON[person.kind]} label="Activity" value={ACTIVITY_LABEL[person.kind]} />
        <Row icon="time-outline" label="Updated" value={updatedLabel} />
        <Row icon="locate-outline" label="Accuracy" value={formatAccuracy(person.accuracy)} />
        <Row icon={batteryIcon} label="Battery" value={formatBatteryPercent(person.battery)} />
      </View>

      {hasFix && onOpenMaps && (
        <TouchableOpacity
          style={styles.mapsButton}
          onPress={onOpenMaps}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Open ${person.name}'s last position in Maps`}
        >
          <Ionicons name="navigate-outline" size={15} color={colors.primary} />
          <Text style={styles.mapsText}>Open in Maps</Text>
        </TouchableOpacity>
      )}

      {hasFix && onDirections && (
        <>
          <TouchableOpacity style={styles.mapsButton} onPress={onDirections} accessibilityRole="button" accessibilityLabel={`Directions to ${person.name}`}>
            <Ionicons name="navigate-outline" size={spacing.lg} color={colors.primary} />
            <Text style={styles.mapsText}>Directions</Text>
          </TouchableOpacity>
          <Text style={styles.destinationNote}>Uses the last shared position. The destination will not follow them.</Text>
        </>
      )}
      {children}
    </View>
  );
}

function Row({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={16} color={colors.textMuted} style={styles.rowIcon} />
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  destinationNote: { ...typography.bodySmall, color: colors.textMuted, marginTop: spacing.xs },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: spacing.xl,
    overflow: 'hidden',
  },
  headGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 140,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  closeButton: {
    position: 'absolute',
    top: spacing.lg,
    right: spacing.lg,
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.sm,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  headText: { flex: 1 },
  name: { ...typography.heading, color: colors.text },
  role: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.textMuted, marginTop: 1 },
  contact: { ...typography.bodySmall, color: colors.textMuted },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.warningBg,
    borderRadius: radius.sm + 2,
    padding: spacing.md - 2,
    marginBottom: spacing.md,
  },
  bannerText: { fontFamily: fontFamily.medium, color: colors.warningText, fontSize: 12 },
  bannerInactive: { backgroundColor: colors.dangerBg },
  bannerTextInactive: { color: colors.dangerText },
  grid: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 3,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowIcon: { width: 22 },
  rowLabel: { fontFamily: fontFamily.regular, flex: 1, color: colors.textMuted, fontSize: 13 },
  rowValue: { fontFamily: fontFamily.bold, color: colors.text, fontSize: 13 },
  mapsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    marginTop: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  mapsText: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.primary },
});
