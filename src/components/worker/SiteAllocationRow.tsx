import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import InventoryPhotoGallery from './InventoryPhotoGallery';

import { colors, fontFamily, radius, spacing } from '@/constants/theme';
import { Photo, SiteInventoryAllocation } from '@/types/domain';
import { formatDayTime } from '@/utils/formatters';
import {
  allocationBalance,
  allocationUsedShare,
  formatQuantity,
  isAllocationDepleted,
} from '@/utils/inventory';

/**
 * One project stock allocation assigned to a site (`siteInventory`). Supervisors
 * can record usage (including reporting over-usage beyond the allocated amount);
 * updates are highlighted for admin review.
 */
export default function SiteAllocationRow({
  allocation,
  siteName,
  onLogUsage,
  photos = [],
}: {
  allocation: SiteInventoryAllocation;
  siteName?: string;
  onLogUsage?: () => void;
  photos?: Photo[];
}) {
  const balance = allocationBalance(allocation);
  const overDrawn = balance < -1e-9;
  const depleted = !overDrawn && isAllocationDepleted(allocation);
  const ratio = allocation.quantity > 0 ? balance / allocation.quantity : 1;
  const low = !overDrawn && !depleted && ratio <= 0.25;
  const highlighted =
    allocation.supervisorUpdatedAt != null &&
    (allocation.supervisorReviewedAt == null ||
      allocation.supervisorUpdatedAt > allocation.supervisorReviewedAt);

  return (
    <View style={[styles.card, depleted && styles.cardDone, highlighted && styles.cardHighlighted]}>
      <View style={styles.main}>
        <Text style={[styles.quantity, overDrawn && styles.overDrawn, depleted && styles.done]}>
          {formatQuantity(balance)}{' '}
          <Text style={styles.unit}>
            {overDrawn
              ? `${allocation.unit} of ${formatQuantity(allocation.quantity)}`
              : `${allocation.unit} left of ${formatQuantity(allocation.quantity)}`}
          </Text>
        </Text>
        <Text style={[styles.name, depleted && styles.done]} numberOfLines={2}>
          {allocation.name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {[siteName, `Allocated ${formatDayTime(allocation.allocatedAt)}`].filter(Boolean).join(' · ')}
        </Text>

        <View style={styles.bar}>
          <View
            style={[
              styles.barFill,
              depleted && styles.barDone,
              low && styles.barLow,
              overDrawn && styles.barOver,
              { width: `${allocationUsedShare(allocation) * 100}%` },
            ]}
          />
        </View>
        <Text style={styles.used}>
          {formatQuantity(allocation.usedQuantity)} {allocation.unit} used
        </Text>
        {photos.length > 0 && <InventoryPhotoGallery photos={photos} />}

        {allocation.supervisorNote ? (
          <Text style={styles.note} numberOfLines={3}>
            {allocation.supervisorNote}
          </Text>
        ) : null}

        <View style={styles.badges}>
          {overDrawn ? (
            <View style={[styles.badge, styles.badgeDanger]}>
              <Ionicons name="alert-circle-outline" size={12} color={colors.dangerText} />
              <Text style={[styles.badgeText, styles.badgeTextDanger]}>
                Over allocated ({formatQuantity(balance)})
              </Text>
            </View>
          ) : depleted ? (
            <View style={[styles.badge, styles.badgeDone]}>
              <Ionicons name="checkmark-circle" size={12} color={colors.successText} />
              <Text style={[styles.badgeText, styles.badgeTextDone]}>Depleted</Text>
            </View>
          ) : low ? (
            <View style={[styles.badge, styles.badgeWarn]}>
              <Ionicons name="warning-outline" size={12} color={colors.warningText} />
              <Text style={[styles.badgeText, styles.badgeTextWarn]}>Low stock</Text>
            </View>
          ) : null}

          {highlighted && (
            <View style={[styles.badge, styles.badgeWarn]}>
              <Ionicons name="sparkles-outline" size={12} color={colors.warningText} />
              <Text style={[styles.badgeText, styles.badgeTextWarn]}>Updated · awaiting admin review</Text>
            </View>
          )}
        </View>
      </View>

      {onLogUsage && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.action, styles.actionPrimary]}
            onPress={onLogUsage}
            activeOpacity={0.8}
            accessibilityLabel={`Log usage for ${allocation.name}`}
          >
            <Ionicons name="remove-circle-outline" size={15} color={colors.white} />
            <Text style={styles.actionTextPrimary}>Record usage</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md + 2,
    marginBottom: spacing.sm,
  },
  cardDone: { backgroundColor: colors.background },
  cardHighlighted: { borderColor: colors.warningBorder, borderLeftWidth: 4 },
  main: { flex: 1, gap: spacing.xxs },
  quantity: { fontFamily: fontFamily.extrabold, fontSize: 19, color: colors.text },
  unit: { fontFamily: fontFamily.semibold, fontSize: 13.5, color: colors.textMuted },
  name: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.text },
  meta: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textFaint },
  done: { color: colors.textMuted },
  overDrawn: { color: colors.dangerText },
  bar: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  barFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.worker },
  barLow: { backgroundColor: colors.warning },
  barDone: { backgroundColor: colors.success },
  barOver: { backgroundColor: colors.danger },
  used: { fontFamily: fontFamily.semibold, fontSize: 12, color: colors.textMuted },
  note: { fontFamily: fontFamily.regular, fontSize: 13, color: colors.textMuted, marginTop: spacing.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  badgeDone: { backgroundColor: colors.successBg },
  badgeTextDone: { color: colors.successText },
  badgeWarn: { backgroundColor: colors.warningBg },
  badgeTextWarn: { color: colors.warningText },
  badgeDanger: { backgroundColor: colors.dangerBg },
  badgeTextDanger: { color: colors.dangerText },
  badgeText: { fontFamily: fontFamily.semibold, fontSize: 11.5 },
  actions: { gap: spacing.xs },
  action: {
    minHeight: 40,
    minWidth: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    borderRadius: radius.pill,
    backgroundColor: colors.workerSoft,
    paddingHorizontal: spacing.sm,
  },
  actionPrimary: { backgroundColor: colors.worker },
  actionTextPrimary: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.white },
});
