import React, { useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ZoomableImage from '@/components/common/ZoomableImage';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { Photo } from '@/types/domain';

/** Shared proof thumbnails and full-size viewer; callers supply resolved photo records. */
export default function InventoryPhotoGallery({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const selected = photos.find(photo => photo.id === open);
  return (
    <>
      <ScrollView horizontal contentContainerStyle={styles.strip}>
        {photos.map(photo => (
          <TouchableOpacity
            key={photo.id}
            onPress={() => setOpen(photo.id)}
            accessibilityLabel="View usage photo"
          >
            <Image
              source={{ uri: photo.localThumbUri ?? photo.thumbUrl ?? photo.uri }}
              style={styles.thumb}
            />
          </TouchableOpacity>
        ))}
      </ScrollView>
      <Modal visible={Boolean(selected)} onRequestClose={() => setOpen(null)} animationType="fade">
        <View style={[styles.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <TouchableOpacity onPress={() => setOpen(null)} style={styles.close}>
            <Text style={styles.closeText}>Close photo</Text>
          </TouchableOpacity>
          {selected && <ZoomableImage key={selected.id} uri={selected.uri} />}
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  strip: { gap: spacing.sm, paddingVertical: spacing.sm },
  thumb: {
    width: spacing.xxl * 2,
    height: spacing.xxl * 2,
    borderRadius: radius.md,
    backgroundColor: colors.border,
  },
  viewer: { flex: 1, backgroundColor: colors.black },
  close: { padding: spacing.lg },
  closeText: { ...typography.bodyMedium, color: colors.white },
});
