import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { fonts, radius, space, useColors } from '@/theme';

export type PickerOption = {
  id: string;
  name: string;
  /** Right-hand detail, e.g. "23 (17)" or "2-0-14-1". */
  detail?: string;
  /** If set, the option is shown greyed out with this reason. */
  disabledReason?: string;
};

/** List of players to choose from, plus an inline "add a new player" field. */
export function PlayerPicker({
  options,
  onPick,
  onAdd,
  addLabel = 'Add a new player',
  selectedId,
}: {
  options: PickerOption[];
  onPick: (id: string) => void;
  /** Creates the player and returns their id; the new player is then picked. */
  onAdd: (name: string) => Promise<string>;
  addLabel?: string;
  selectedId?: string | null;
}) {
  const c = useColors();
  const [adding, setAdding] = useState(options.length === 0);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  async function add() {
    const trimmed = name.trim();
    if (trimmed.length < 1 || saving) return;
    setSaving(true);
    try {
      const id = await onAdd(trimmed);
      setName('');
      setAdding(false);
      onPick(id);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.wrap}>
      {options.map((o) => {
        const disabled = !!o.disabledReason;
        const selected = o.id === selectedId;
        return (
          <Pressable
            key={o.id}
            disabled={disabled}
            onPress={() => onPick(o.id)}
            style={({ pressed }) => [
              styles.option,
              {
                backgroundColor: selected ? c.primarySoft : pressed ? c.surface2 : c.surface,
                borderColor: selected ? c.primary : c.border,
                opacity: disabled ? 0.45 : 1,
              },
            ]}>
            <View style={styles.flex}>
              <AppText variant="label">{o.name}</AppText>
              {o.disabledReason ? (
                <AppText variant="caption" color="muted">
                  {o.disabledReason}
                </AppText>
              ) : null}
            </View>
            {o.detail ? (
              <AppText variant="caption" color="muted">
                {o.detail}
              </AppText>
            ) : null}
          </Pressable>
        );
      })}

      {adding ? (
        <View style={[styles.addRow, { borderColor: c.primary, backgroundColor: c.surface }]}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Player name"
            placeholderTextColor={c.muted2}
            autoFocus
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={add}
            maxLength={40}
            cursorColor={c.primary}
            style={[styles.input, { color: c.text }]}
          />
          <View style={styles.addButton}>
            <Button title="Add" onPress={add} loading={saving} disabled={!name.trim()} />
          </View>
        </View>
      ) : (
        <Pressable onPress={() => setAdding(true)} style={[styles.option, styles.dashed, { borderColor: c.borderPrimary }]}>
          <AppText variant="label" color="primary">
            + {addLabel}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: space.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  dashed: { borderStyle: 'dashed', justifyContent: 'center' },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingLeft: space.lg,
    paddingRight: space.xs,
    paddingVertical: space.xs,
  },
  input: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, paddingVertical: space.sm },
  addButton: { minWidth: 80 },
});
