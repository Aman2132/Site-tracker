import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/constants/theme';
import { timeAgo } from '@/utils/formatters';
import { SiteCrewMember } from '@/utils/siteCrew';

export default function SiteMapSelection({ member, now, onDirections, onClose }: {
  member: SiteCrewMember;
  now: number;
  onDirections: () => void;
  onClose: () => void;
}) {
  return (
    <View style={styles.panel}>
      <Text style={styles.name}>{member.name}</Text>
      <Text style={styles.detail}>
        {member.status === 'noSignal' ? 'No signal · ' : ''}
        {member.position?.lastFixAt ? `Updated ${timeAgo(member.position.lastFixAt, now)}` : 'Update time unknown'}
      </Text>
      <Text style={styles.detail}>Directions use this shared position. The destination will not follow them.</Text>
      <View style={styles.actions}>
        <TouchableOpacity accessibilityRole="button" onPress={onDirections} style={styles.button}>
          <Text style={styles.action}>Directions</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close selected crew member" onPress={onClose} style={styles.button}>
          <Text style={styles.action}>Close</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'absolute', top: spacing.md, left: spacing.md, right: spacing.md, padding: spacing.md, gap: spacing.xs, backgroundColor: colors.surface, borderRadius: radius.md },
  name: { ...typography.subheading, color: colors.text },
  detail: { ...typography.bodySmall, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: spacing.sm },
  button: { padding: spacing.md, borderRadius: radius.sm, backgroundColor: colors.primarySoft },
  action: { ...typography.bodyMedium, color: colors.primary },
});
