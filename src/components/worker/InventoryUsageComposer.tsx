import React, { useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import InventoryPhotoGallery from './InventoryPhotoGallery';

import { INVENTORY } from '@/constants/config';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { InventoryUsageDraft, Photo, SiteInventoryAllocation } from '@/types/domain';
import { allocationBalance, formatQuantity, parseQuantity } from '@/utils/inventory';

interface Props {
  draft: InventoryUsageDraft | null;
  visible: boolean;
  siteName: string;
  allocations: SiteInventoryAllocation[];
  photos: Photo[];
  problem: string | null;
  busy: boolean;
  canSave: boolean;
  onChange: (changes: Partial<InventoryUsageDraft>) => void;
  onClose: () => void;
  onDiscard: () => void;
  onSave: () => void;
  onTakePhoto: () => void;
}

/** Both camera and inventory land here with the same labels and save action. */
export default function InventoryUsageComposer(props: Props) {
  const { draft, photos, allocations } = props;
  const [choosing, setChoosing] = useState(false);
  const [changingItem, setChangingItem] = useState(false);
  const [search, setSearch] = useState('');
  const insets = useSafeAreaInsets();
  const allocation = allocations.find(item => item.id === draft?.allocationId);
  const amount = parseQuantity(draft?.quantity ?? '');
  const selected = photos.filter(photo => draft?.proofPhotoIds.includes(photo.id));
  const available = photos
    .filter(photo => photo.siteId === draft?.siteId && photo.mediaType !== 'video')
    .sort((a, b) => b.takenAt - a.takenAt);
  return (
    <Modal visible={props.visible && Boolean(draft)} onRequestClose={props.onClose} animationType="slide">
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Record usage</Text>
          <TouchableOpacity onPress={props.onClose}>
            <Text style={styles.link}>Save for later</Text>
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.body}>{props.siteName}</Text>
          <Text style={styles.label}>ITEM</Text>
          {allocation && !changingItem && (
            <TouchableOpacity
              style={styles.choice}
              onPress={() => setChangingItem(true)}
              disabled={props.busy}
            >
              <Text style={styles.body}>
                {allocation.name} · {formatQuantity(allocationBalance(allocation))} {allocation.unit} left
              </Text>
              <Text style={styles.link}>Change item</Text>
            </TouchableOpacity>
          )}
          {(!allocation || changingItem) && (
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Find inventory item"
              style={styles.input}
              editable={!props.busy}
            />
          )}
          {draft &&
            (!allocation || changingItem) &&
            allocations
              .filter(
                item =>
                  item.siteId === draft.siteId &&
                  item.name.toLowerCase().includes(search.trim().toLowerCase())
              )
              .map(item => (
                <TouchableOpacity
                  key={item.id}
                  disabled={props.busy}
                  style={[styles.choice, item.id === draft.allocationId && styles.selected]}
                  onPress={() => {
                    props.onChange({ allocationId: item.id });
                    setChangingItem(false);
                    setSearch('');
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: item.id === draft.allocationId }}
                >
                  <Text style={styles.body}>
                    {item.name} · {formatQuantity(allocationBalance(item))} {item.unit} left
                  </Text>
                </TouchableOpacity>
              ))}
          <Text style={styles.label}>QUANTITY USED NOW {allocation ? `(${allocation.unit})` : ''}</Text>
          <TextInput
            value={draft?.quantity ?? ''}
            onChangeText={quantity => props.onChange({ quantity })}
            keyboardType="decimal-pad"
            placeholder="0"
            style={styles.input}
            maxLength={12}
            editable={!props.busy}
          />
          {allocation && amount != null && (
            <Text style={styles.body}>
              Remaining after this update: {formatQuantity(allocationBalance(allocation) - amount)}{' '}
              {allocation.unit}
            </Text>
          )}
          {allocation && amount != null && amount > allocationBalance(allocation) && (
            <Text style={styles.warning}>
              Usage exceeds allocated stock. This will show a negative balance.
            </Text>
          )}
          <Text style={styles.label}>NOTE (OPTIONAL)</Text>
          <TextInput
            value={draft?.note ?? ''}
            onChangeText={note => props.onChange({ note })}
            placeholder="Where it was used, work done…"
            style={styles.input}
            multiline
            maxLength={INVENTORY.maxNoteChars}
            editable={!props.busy}
          />
          <Text style={styles.label}>PHOTOS OF USAGE (OPTIONAL)</Text>
          <InventoryPhotoGallery photos={selected} />
          {draft?.proofPhotoIds.map(id => (
            <TouchableOpacity
              key={id}
              onPress={() =>
                props.onChange({ proofPhotoIds: draft.proofPhotoIds.filter(value => value !== id) })
              }
              disabled={props.busy}
            >
              <Text style={styles.link}>
                Remove photo {draft.proofPhotoIds.indexOf(id) + 1}
                {!selected.some(photo => photo.id === id) ? ' (unavailable)' : ''}
              </Text>
            </TouchableOpacity>
          ))}
          <View style={styles.header}>
            <TouchableOpacity onPress={props.onTakePhoto} disabled={props.busy || !props.canSave}>
              <Text style={styles.link}>Take photo</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setChoosing(!choosing)} disabled={props.busy}>
              <Text style={styles.link}>{choosing ? 'Done choosing' : 'Choose site photos'}</Text>
            </TouchableOpacity>
          </View>
          {choosing && (
            <>
              <Text style={styles.body}>
                Choose up to {INVENTORY.maxProofPhotos} photos from this site. Your recent photos and shared
                usage photos appear here.
              </Text>
              <View style={styles.grid}>
                {available.map(photo => {
                  const checked = Boolean(draft?.proofPhotoIds.includes(photo.id));
                  const disabled =
                    props.busy ||
                    (!checked && (draft?.proofPhotoIds.length ?? 0) >= INVENTORY.maxProofPhotos);
                  return (
                    <TouchableOpacity
                      key={photo.id}
                      disabled={disabled}
                      accessibilityLabel="Attach usage photo"
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked, disabled }}
                      style={[styles.photoChoice, checked && styles.selected]}
                      onPress={() =>
                        draft &&
                        props.onChange({
                          proofPhotoIds: checked
                            ? draft.proofPhotoIds.filter(id => id !== photo.id)
                            : [...draft.proofPhotoIds, photo.id],
                        })
                      }
                    >
                      <Image
                        source={{ uri: photo.localThumbUri ?? photo.thumbUrl ?? photo.uri }}
                        style={styles.thumb}
                      />
                      <Text style={styles.body}>{checked ? '✓ Selected' : 'Select'}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {!available.length && (
                <Text style={styles.body}>No photos yet. Take a photo to attach it.</Text>
              )}
            </>
          )}
          <Text style={styles.body}>
            Saving usage also uploads attached photos. Without a connection, your update stays on this phone
            until it can sync.
          </Text>
          {!props.canSave && (
            <Text style={styles.warning}>
              You need editing access and an active check-in at this site to save usage.
            </Text>
          )}
          {props.problem && (
            <Text style={styles.warning} accessibilityLiveRegion="polite">
              {props.problem}
            </Text>
          )}
          <TouchableOpacity onPress={props.onDiscard} disabled={props.busy}>
            <Text style={styles.link}>Discard this usage draft</Text>
          </TouchableOpacity>
        </ScrollView>
        <TouchableOpacity
          onPress={props.onSave}
          disabled={props.busy || !props.canSave}
          style={[styles.save, (!props.canSave || props.busy) && styles.disabled]}
        >
          <Text style={styles.saveText}>{props.busy ? 'Saving…' : 'Save usage'}</Text>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.md,
  },
  title: { ...typography.title, color: colors.text },
  content: { padding: spacing.lg, gap: spacing.md },
  body: { ...typography.bodySmall, color: colors.text },
  label: { ...typography.label, color: colors.textMuted },
  input: {
    ...typography.body,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  choice: { padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  selected: { borderColor: colors.worker, backgroundColor: colors.workerSoft },
  link: { ...typography.bodyMedium, color: colors.primary, paddingVertical: spacing.sm },
  warning: { ...typography.bodySmall, color: colors.dangerText },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photoChoice: { padding: spacing.xs, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  thumb: { width: spacing.xxl * 2, height: spacing.xxl * 2, borderRadius: radius.sm },
  save: {
    backgroundColor: colors.worker,
    padding: spacing.lg,
    margin: spacing.md,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  saveText: { ...typography.bodyMedium, color: colors.white },
  disabled: { opacity: 0.5 },
});
