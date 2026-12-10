import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera } from 'react-native-vision-camera';

import CameraPermissionGate from '@/components/worker/CameraPermissionGate';
import CameraProblemOverlay from '@/components/worker/CameraProblemOverlay';
import CameraRoundButton from '@/components/worker/CameraRoundButton';
import CameraShutterButton from '@/components/worker/CameraShutterButton';
import CameraZoomControl from '@/components/worker/CameraZoomControl';
import CapturePreview from '@/components/worker/CapturePreview';
import FocusIndicator from '@/components/worker/FocusIndicator';
import GpsAccuracyBadge from '@/components/worker/GpsAccuracyBadge';
import LastCaptureThumb from '@/components/worker/LastCaptureThumb';
import PhotoNoteSheet from '@/components/worker/PhotoNoteSheet';
import TaskEditorSheet from '@/components/worker/TaskEditorSheet';
import { colors, fontFamily, radius, spacing } from '@/constants/theme';
import { useCameraController } from '@/controllers/useCameraController';
import { useCapturePreviewController } from '@/controllers/useCapturePreviewController';
import { useCaptureTaskController } from '@/controllers/useCaptureTaskController';
import { usePhotoNoteController } from '@/controllers/usePhotoNoteController';
import { WorkerTabParamList } from '@/types/navigation';

/**
 * Camera tab (workers and owners). Camera permission is settled first; the
 * viewfinder — which then asks for location and gallery access — only mounts
 * once it's granted, so the prompts never overlap.
 */
export default function CameraScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<WorkerTabParamList>>();
  return (
    <CameraPermissionGate onClose={() => navigation.goBack()}>
      <CameraView />
    </CameraPermissionGate>
  );
}

function CameraView() {
  const { task, recent, setTask } = useCaptureTaskController();
  const {
    cameraRef,
    device,
    format,
    isActive,
    photoHdr,
    lowLightBoost,
    focusPoint,
    zoom,
    zoomStops,
    setZoom,
    flash,
    flashSupported,
    cycleFlash,
    canFlip,
    flip,
    attempt,
    problem,
    retry,
    onCameraError,
    onCameraInitialized,
    onShutter,
    pinchHandlers,
    isSaving,
    lastCaptureId,
    liveAccuracy,
    hasFix,
  } = useCameraController(task);
  const {
    preview,
    lastPhoto,
    photosTab,
    openPreview,
    closePreview,
    upload,
    uploading,
    error,
    canUseInventory,
    attachingToUsage,
  } = useCapturePreviewController(lastCaptureId);
  const {
    sharedNote,
    sharedInventoryId,
    visible: noteVisible,
    openNote,
    closeNote,
    saveNote,
  } = usePhotoNoteController();
  const isFocused = useIsFocused();
  useFocusEffect(useCallback(() => closeNote, [closeNote]));
  const insets = useSafeAreaInsets();
  const [editingTask, setEditingTask] = useState(false);
  const navigation = useNavigation<BottomTabNavigationProp<WorkerTabParamList>>();

  return (
    <View style={styles.flex}>
      {device ? (
        <View style={styles.flex} {...pinchHandlers}>
          <Camera
            key={attempt}
            ref={cameraRef}
            style={styles.flex}
            device={device}
            format={format}
            zoom={zoom}
            isActive={isActive && !preview}
            photo
            photoHdr={photoHdr}
            lowLightBoost={lowLightBoost}
            photoQualityBalance="quality"
            onError={onCameraError}
            onInitialized={onCameraInitialized}
          />
          {focusPoint && <FocusIndicator x={focusPoint.x} y={focusPoint.y} pointKey={focusPoint.key} />}
        </View>
      ) : (
        <View style={styles.noDeviceWrap}>
          <Ionicons name="camera-outline" size={40} color={colors.onGlassMuted} />
          <Text style={styles.noDeviceTitle}>No camera detected</Text>
          <Text style={styles.noDeviceText}>
            react-native-vision-camera can't find a usable camera. Android Studio emulators often don't expose
            one it recognizes — try a physical device, or set the AVD's back camera to your computer's webcam
            (Device Manager → edit device → Camera).
          </Text>
        </View>
      )}

      {/* The tab bar is hidden on this screen, so this is the visible way out. */}
      <TouchableOpacity
        style={[styles.closeButton, { top: insets.top + spacing.sm }]}
        onPress={() => navigation.goBack()}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Close camera"
      >
        <Ionicons name="close" size={22} color={colors.white} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.taskBar, { top: insets.top + spacing.sm }]}
        onPress={() => setEditingTask(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Change what you are shooting"
      >
        <Ionicons name="pricetag" size={13} color={colors.white} />
        <Text style={styles.taskText}>{task}</Text>
        <Ionicons name="create-outline" size={13} color={colors.onGlassMuted} />
      </TouchableOpacity>

      {flashSupported && (
        <View style={[styles.flashButton, { top: insets.top + spacing.sm }]}>
          <CameraRoundButton
            icon={FLASH_ICONS[flash]}
            caption={flash === 'auto' ? 'AUTO' : undefined}
            onPress={cycleFlash}
            accessibilityLabel={`Flash ${flash}. Tap to change`}
          />
        </View>
      )}

      <View style={[styles.accuracyBar, { top: insets.top + spacing.sm + 40 }]}>
        <GpsAccuracyBadge accuracyMeters={liveAccuracy} />
      </View>

      <View style={styles.controls} pointerEvents="box-none">
        <CameraZoomControl
          stops={zoomStops}
          zoom={zoom}
          neutralZoom={device?.neutralZoom ?? 1}
          onSelect={setZoom}
        />
        <View style={styles.shutterRow}>
          <LastCaptureThumb
            photo={lastPhoto}
            disabled={isSaving}
            onPress={() =>
              lastPhoto && !lastPhoto.synced
                ? openPreview(lastPhoto.id)
                : navigation.navigate(photosTab as never)
            }
          />
          <CameraShutterButton onPress={onShutter} disabled={!device || !isActive || !hasFix || isSaving} />
          {canFlip ? (
            <CameraRoundButton
              icon="camera-reverse-outline"
              onPress={flip}
              accessibilityLabel="Switch between front and back camera"
            />
          ) : (
            <View style={styles.flipPlaceholder} />
          )}
        </View>
      </View>

      {problem && <CameraProblemOverlay message={problem.message} onRetry={retry} />}

      {preview && isFocused && (
        <CapturePreview
          photo={preview}
          uploading={uploading}
          error={error}
          editingNote={noteVisible}
          onClose={closePreview}
          onAddNote={() => openNote(preview.id)}
          onUpload={upload}
          attachingToUsage={attachingToUsage}
          onUseInventory={
            canUseInventory ? () => navigation.navigate('Items', { photoId: preview.id }) : undefined
          }
        />
      )}

      <PhotoNoteSheet
        visible={isFocused && noteVisible}
        note={sharedNote}
        inventoryId={sharedInventoryId}
        items={[]}
        onSave={saveNote}
        onClose={closeNote}
      />

      <TaskEditorSheet
        visible={editingTask}
        task={task}
        recent={recent}
        onSave={setTask}
        onClose={() => setEditingTask(false)}
      />
    </View>
  );
}

const FLASH_ICONS = { off: 'flash-off', auto: 'flash-outline', on: 'flash' } as const;

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.black },
  noDeviceWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl,
    gap: spacing.sm,
  },
  noDeviceTitle: {
    fontFamily: fontFamily.semibold,
    color: colors.white,
    fontSize: 16,
    marginTop: spacing.xs,
  },
  noDeviceText: {
    fontFamily: fontFamily.regular,
    color: colors.onGlassMuted,
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  closeButton: {
    position: 'absolute',
    left: spacing.md,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskBar: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.glass,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 3,
  },
  taskText: { fontFamily: fontFamily.semibold, color: colors.white, fontSize: 12.5 },
  accuracyBar: { position: 'absolute', alignSelf: 'center' },
  flashButton: { position: 'absolute', right: spacing.md },
  shutterRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xxl,
  },
  flipPlaceholder: { width: 44, height: 44 },
  controls: {
    position: 'absolute',
    bottom: 44,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: spacing.lg,
  },
});
