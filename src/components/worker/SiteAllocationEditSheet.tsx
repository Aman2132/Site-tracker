import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import { INVENTORY } from '@/constants/config';
import { colors, fontFamily, radius, spacing, typography } from '@/constants/theme';
import { SiteInventoryAllocation } from '@/types/domain';
import { formatQuantity } from '@/utils/inventory';

/**
 * Sheet for a supervisor to adjust total used quantity and/or add a note on a
 * site allocation (`siteInventory`). Saves mark the item as updated by supervisor.
 */
export default function SiteAllocationEditSheet({
  allocation,
  onSave,
  onClose,
}: {
  allocation: SiteInventoryAllocation | null;
  onSave: (
    allocation: SiteInventoryAllocation,
    nextUsedQuantity: number,
    note: string
  ) => Promise<string | null>;
  onClose: () => void;
}) {
  const [used, setUsed] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!allocation) return;
    setUsed(formatQuantity(allocation.usedQuantity));
    setNote(allocation.supervisorNote ?? '');
    setError(null);
  }, [allocation]);

  useEffect(() => {
    if (!allocation) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [allocation, onClose]);

  if (!allocation) return null;

  const save = async () => {
    const normalized = used.trim().replace(',', '.');
    const value = Number(normalized);
    if (!/^\d*\.?\d+$/.test(normalized) || !Number.isFinite(value)) {
      setError('Enter a valid used quantity (0 or more).');
      return;
    }
    setBusy(true);
    const problem = await onSave(allocation, value, note);
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <Text style={styles.title}>Edit {allocation.name}</Text>
        <Text style={styles.sub}>
          Allocated to site: {formatQuantity(allocation.quantity)} {allocation.unit}. Changes are highlighted for the admin.
        </Text>

        <Text style={styles.label}>TOTAL USED ({allocation.unit.toUpperCase()})</Text>
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.quantity]}
            value={used}
            onChangeText={text => {
              setUsed(text);
              setError(null);
            }}
            placeholder="0"
            placeholderTextColor={colors.textFaint}
            keyboardType="decimal-pad"
            autoFocus
            maxLength={12}
          />
          <Text style={styles.unit}>/ {formatQuantity(allocation.quantity)} {allocation.unit}</Text>
        </View>

        <Text style={styles.label}>SUPERVISOR NOTE (OPTIONAL)</Text>
        <TextInput
          style={[styles.input, styles.note]}
          value={note}
          onChangeText={setNote}
          placeholder="Condition, adjustment reason, wastage…"
          placeholderTextColor={colors.textFaint}
          maxLength={INVENTORY.maxNoteChars}
          multiline
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.actions}>
          <TouchableOpacity style={[styles.button, styles.secondary]} onPress={onClose} disabled={busy}>
            <Text style={styles.secondaryText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.primary]} onPress={save} disabled={busy}>
            <Text style={styles.primaryText}>{busy ? 'Saving…' : 'Save update'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlayScrim },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  title: { fontFamily: fontFamily.extrabold, fontSize: 18, color: colors.text },
  sub: { ...typography.bodySmall, color: colors.textMuted },
  label: { ...typography.label, color: colors.textMuted, marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: fontFamily.medium,
    fontSize: 16,
    color: colors.text,
  },
  quantity: { flex: 1, fontFamily: fontFamily.bold, fontSize: 22 },
  unit: { fontFamily: fontFamily.semibold, fontSize: 14, color: colors.textMuted },
  note: { minHeight: 64, textAlignVertical: 'top' },
  error: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.dangerText },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  button: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.worker },
  primaryText: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.white },
  secondary: { backgroundColor: colors.workerSoft },
  secondaryText: { fontFamily: fontFamily.bold, fontSize: 14, color: colors.workerDeep },
});
