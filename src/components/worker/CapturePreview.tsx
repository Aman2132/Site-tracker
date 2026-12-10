import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, typography } from '@/constants/theme';
import { Photo } from '@/types/domain';

interface CapturePreviewProps {
  photo: Photo;
  uploading: boolean;
  error: string | null;
  editingNote: boolean;
  onClose: () => void;
  onAddNote: () => void;
  onUpload: () => void;
  onUseInventory?: () => void;
  attachingToUsage?: boolean;
}

/** Full-screen review of one capture, with one explicit upload action. */
export default function CapturePreview({
  photo,
  uploading,
  error,
  editingNote,
  onClose,
  onAddNote,
  onUpload,
  onUseInventory,
  attachingToUsage,
}: CapturePreviewProps) {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (editingNote) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [editingNote, onClose]);

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.screen,
        { paddingTop: insets.top, paddingBottom: insets.bottom },
      ]}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back to camera; photo stays saved"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>{photo.synced ? 'Photo uploaded' : 'Preview photo'}</Text>
      </View>
      <Image
        source={{ uri: photo.uri }}
        style={styles.image}
        resizeMode="contain"
        accessibilityLabel="Captured photo"
      />
      <ScrollView style={styles.details} contentContainerStyle={styles.content}>
        {photo.note ? <Text style={styles.body}>{photo.note}</Text> : null}
        {photo.synced ? (
          <View style={styles.status} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            <Text style={styles.body}>Uploaded. You can find it in Photos.</Text>
          </View>
        ) : (
          <>
            <TouchableOpacity
              onPress={onAddNote}
              disabled={uploading}
              style={styles.noteButton}
              accessibilityRole="button"
            >
              <Ionicons name="create-outline" size={20} color={colors.primary} />
              <Text style={styles.link}>{photo.note ? 'Edit note' : 'Add a note (optional)'}</Text>
            </TouchableOpacity>
            <Text style={styles.caption}>
              {uploading
                ? 'Uploading your photo…'
                : 'Saved on this phone. Notes cannot be changed after upload.'}
            </Text>
          </>
        )}
        {error && !photo.synced ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        {onUseInventory && (
          <TouchableOpacity
            onPress={onUseInventory}
            disabled={uploading}
            style={attachingToUsage ? styles.primary : styles.noteButton}
            accessibilityRole="button"
          >
            <Text style={attachingToUsage ? styles.saveInventoryText : styles.link}>
              {attachingToUsage ? 'Attach photo to usage' : 'Use for inventory'}
            </Text>
          </TouchableOpacity>
        )}
        {attachingToUsage && (
          <Text style={styles.caption}>Attach this photo, then save the quantity used in Inventory.</Text>
        )}
        {!(attachingToUsage && onUseInventory) && (
          <TouchableOpacity
            onPress={photo.synced ? onClose : onUpload}
            disabled={uploading}
            style={[styles.primary, uploading && styles.busy]}
            accessibilityRole="button"
          >
            {uploading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Ionicons
                name={photo.synced ? 'camera-outline' : 'cloud-upload-outline'}
                size={20}
                color={colors.white}
              />
            )}
            <Text style={styles.primaryText}>
              {photo.synced
                ? 'Take another photo'
                : uploading
                  ? 'Uploading…'
                  : error
                    ? 'Retry upload'
                    : 'Upload'}
            </Text>
          </TouchableOpacity>
        )}
        {!photo.synced && (
          <TouchableOpacity onPress={onClose} style={styles.back} accessibilityRole="button">
            <Text style={styles.link}>
              {attachingToUsage ? 'Retake photo' : uploading ? 'Back to camera' : 'Upload later'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  saveInventoryText: { ...typography.bodyMedium, color: colors.white },
  screen: { backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
  back: { padding: spacing.md, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.heading, color: colors.text },
  image: { flex: 1, width: '100%', backgroundColor: colors.black },
  details: { flexGrow: 0, maxHeight: '30%' },
  content: { padding: spacing.lg, gap: spacing.sm },
  body: { ...typography.body, color: colors.text },
  link: { ...typography.bodyMedium, color: colors.primary },
  caption: { ...typography.bodySmall, color: colors.textMuted },
  noteButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  error: { ...typography.bodySmall, color: colors.dangerText },
  footer: { padding: spacing.lg, gap: spacing.xs },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.worker,
    borderRadius: radius.md,
  },
  primaryText: { ...typography.subheading, color: colors.white },
  busy: { opacity: 0.7 },
});
