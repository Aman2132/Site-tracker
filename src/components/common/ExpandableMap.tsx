import { Ionicons } from '@expo/vector-icons';
import React, { PropsWithChildren, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, typography } from '@/constants/theme';

/** Mount only one native map at a time; selection and live data stay in the parent controller. */
export default function ExpandableMap({ children }: PropsWithChildren) {
  const [expanded, setExpanded] = useState(false);
  const insets = useSafeAreaInsets();
  const content = (
    <View style={styles.fill}>
      {children}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={expanded ? 'Close full-screen map' : 'Open full-screen map'}
        onPress={() => setExpanded(!expanded)}
        style={[styles.button, expanded && { bottom: insets.bottom + spacing.md }]}
      >
        <Ionicons name={expanded ? 'contract-outline' : 'expand-outline'} size={spacing.xl} color={colors.primary} />
        <Text style={styles.label}>{expanded ? 'Close full screen' : 'Full screen'}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.fill}>
      {!expanded && content}
      <Modal visible={expanded} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setExpanded(false)}>
        {expanded && <View style={[styles.fill, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>{content}</View>}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  button: {
    position: 'absolute', bottom: spacing.md, left: spacing.md,
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderRadius: radius.pill, padding: spacing.md,
  },
  label: { ...typography.bodyMedium, color: colors.primary },
});
