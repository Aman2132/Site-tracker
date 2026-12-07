import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import { INVENTORY } from '@/constants/config';
import { colors, fontFamily, radius, spacing, typography } from '@/constants/theme';
import { SiteInventoryAllocation } from '@/types/domain';
import { allocationBalance, formatQuantity, parseQuantity } from '@/utils/inventory';

/**
 * Sheet for a supervisor to log consumption against a site stock allocation.
 */
export default function SiteAllocationUsageSheet({
  allocation,
  onSave,
  onClose,
}: {
  allocation: SiteInventoryAllocation | null;
  onSave: (
    allocation: SiteInventoryAllocation,
    quantity: number,
    note: string
  ) => Promise<string | null>;
  onClose: () => void;
}) {
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!allocation) return;
    setQuantity('');
    setNote('');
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
  const balance = allocationBalance(allocation);
  const parsedAmount = parseQuantity(quantity);
  const nextBalance =
    parsedAmount != null ? Math.round((balance - parsedAmount) * 1000) / 1000 : balance;
  const exceedsAllocated = parsedAmount != null && nextBalance < -1e-9;

  const save = async (amount: number | null) => {
    if (amount == null) {
      setError('Enter how much was used (a number above 0).');
      return;
    }
    setBusy(true);
    const problem = await onSave(allocation, amount, note);
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <Text style={styles.title}>Use {allocation.name}</Text>
        <Text style={[styles.sub, balance < -1e-9 && styles.subOver]}>
          {balance < -1e-9
            ? `${formatQuantity(balance)} ${allocation.unit} (${formatQuantity(allocation.usedQuantity)} used of ${formatQuantity(allocation.quantity)} allocated)`
            : `${formatQuantity(balance)} ${allocation.unit} left of ${formatQuantity(allocation.quantity)} allocated`}
        </Text>

        <Text style={styles.label}>USED NOW</Text>
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.quantity]}
            value={quantity}
            onChangeText={text => {
              setQuantity(text);
              setError(null);
            }}
            placeholder="0"
            placeholderTextColor={colors.textFaint}
            keyboardType="decimal-pad"
            autoFocus
            maxLength={12}
          />
          <Text style={styles.unit}>{allocation.unit}</Text>
          {balance > 0 && (
            <TouchableOpacity
              style={styles.all}
              onPress={() => setQuantity(formatQuantity(balance))}
              activeOpacity={0.8}
            >
              <Text style={styles.allText}>All left</Text>
            </TouchableOpacity>
          )}
        </View>

        {exceedsAllocated && (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              Warning: Usage exceeds allocated stock. Balance will show as {formatQuantity(nextBalance)}{' '}
              {allocation.unit} on the dashboard.
            </Text>
          </View>
        )}

        <Text style={styles.label}>NOTE (OPTIONAL)</Text>
        <TextInput
          style={[styles.input, styles.note]}
          value={note}
          onChangeText={setNote}
          placeholder="Where it went, work done…"
          placeholderTextColor={colors.textFaint}
          maxLength={INVENTORY.maxNoteChars}
          multiline
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity
          style={styles.save}
          onPress={() => save(parseQuantity(quantity))}
          disabled={busy}
          activeOpacity={0.85}
        >
          <Text style={styles.saveText}>{busy ? 'Saving…' : 'Record usage'}</Text>
        </TouchableOpacity>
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
  subOver: { color: colors.dangerText, fontFamily: fontFamily.semibold },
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
  unit: { fontFamily: fontFamily.semibold, fontSize: 15, color: colors.textMuted },
  all: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.workerSoft,
  },
  allText: { fontFamily: fontFamily.bold, fontSize: 13, color: colors.workerDeep },
  note: { minHeight: 64, textAlignVertical: 'top' },
  warningBox: {
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  warningText: { fontFamily: fontFamily.semibold, fontSize: 12.5, color: colors.warningText },
  error: { fontFamily: fontFamily.medium, fontSize: 13, color: colors.dangerText },
  save: {
    minHeight: 52,
    marginTop: spacing.md,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.worker,
  },
  saveText: { fontFamily: fontFamily.bold, fontSize: 15, color: colors.white },
});
