import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/constants/theme';

export default function SiteCheckInTag({ current, previous }: { current: boolean; previous: boolean }) {
  if (!current && !previous) return null;
  return (
    <View style={[styles.tag, current && styles.current]}>
      {current && <View style={styles.dot} />}
      <Text style={[styles.text, current && styles.currentText]}>
        {current ? 'Checked in' : 'Last checked in'}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    backgroundColor: colors.background,
  },
  current: { backgroundColor: colors.successBg },
  dot: { width: spacing.sm, height: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.success },
  text: { ...typography.bodySmall, color: colors.textMuted },
  currentText: { color: colors.successText },
});
