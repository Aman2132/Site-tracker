import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import SiteCheckInTag from './SiteCheckInTag';

import { colors, radius, spacing, typography } from '@/constants/theme';
import { Site } from '@/types/domain';

export default function AssignedSitesCard({
  sites,
  currentSiteId,
  lastCheckedInSiteId,
}: {
  sites: Site[];
  currentSiteId?: string;
  lastCheckedInSiteId?: string;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Your sites</Text>
      {sites.map(site => (
        <View key={site.id} style={styles.row}>
          <Text style={styles.name}>{site.name}</Text>
          <SiteCheckInTag current={site.id === currentSiteId} previous={site.id === lastCheckedInSiteId} />
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  card: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.xl },
  title: { ...typography.subheading, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.bodyMedium, flex: 1, color: colors.text },
});
