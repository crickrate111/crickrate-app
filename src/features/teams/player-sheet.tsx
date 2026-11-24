import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, TextField } from '@/components/ui';
import type { BatHand } from '@/features/scoring/db';
import { Sheet } from '@/features/scoring/ui/sheet';
import { formatPhone, toE164 } from '@/lib/phone';
import { space } from '@/theme';

import { contactsAvailable, pickContact } from './contacts';
import type { BowlType, SavedPlayer } from './db';

export type PlayerDraft = { name: string; phone: string | null; bats: BatHand | null; bowls: BowlType | null };

/** Add or edit a player. `player` null = adding. */
export function PlayerSheet({
  player,
  onClose,
  onSave,
  onRemove,
}: {
  player: SavedPlayer | null;
  onClose: () => void;
  /** Resolves to an error message to show, or null on success. */
  onSave: (draft: PlayerDraft) => Promise<string | null>;
  onRemove?: () => void;
}) {
  const [name, setName] = useState(player?.name ?? '');
  const [phone, setPhone] = useState(player?.phone ? formatPhone(player.phone) : '');
  const [bats, setBats] = useState<BatHand | null>(player?.bats ?? null);
  const [bowls, setBowls] = useState<BowlType | null>(player?.bowls ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function fromContacts() {
    setError(null);
    try {
      const picked = await pickContact();
      if (!picked) return;
      if (picked.name) setName(picked.name);
      if (picked.phones.length === 1) setPhone(formatPhone(picked.phones[0]));
      else if (picked.phones.length > 1) {
        Alert.alert(
          'Which number?',
          undefined,
          picked.phones.slice(0, 4).map((p) => ({ text: formatPhone(p), onPress: () => setPhone(formatPhone(p)) })),
        );
      } else setError('That contact has no mobile number. You can type one.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function save() {
    const trimmed = name.trim();
    if (trimmed.length < 2) return setError('Enter the player’s name.');
    let e164: string | null = null;
    if (phone.trim()) {
      e164 = toE164(phone);
      if (!e164) return setError('That phone number doesn’t look right.');
    }
    setError(null);
    setSaving(true);
    const err = await onSave({ name: trimmed, phone: e164, bats, bowls });
    setSaving(false);
    if (err) setError(err);
  }

  return (
    <Sheet
      visible
      title={player ? 'Edit player' : 'Add player'}
      subtitle="The phone number links this player’s stats across teams."
      onClose={onClose}
      footer={<Button title={player ? 'Save' : 'Add player'} onPress={save} loading={saving} />}>
      {contactsAvailable ? (
        <Pressable onPress={fromContacts} hitSlop={6} style={styles.contacts}>
          <AppText variant="label" color="primary">
            Pick from contacts
          </AppText>
        </Pressable>
      ) : null}
      <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Rohit Sharma" autoCapitalize="words" maxLength={40} />
      <TextField
        label="Mobile number (optional)"
        value={phone}
        onChangeText={setPhone}
        placeholder="98765 43210"
        keyboardType="phone-pad"
        autoComplete="tel"
        maxLength={18}
      />
      <AppText variant="label" color="textSoft" style={styles.section}>
        Bats
      </AppText>
      <View style={styles.row}>
        <Chip label="Right-hand" selected={bats === 'right'} onPress={() => setBats(bats === 'right' ? null : 'right')} />
        <Chip label="Left-hand" selected={bats === 'left'} onPress={() => setBats(bats === 'left' ? null : 'left')} />
      </View>
      <AppText variant="label" color="textSoft" style={styles.section}>
        Bowls
      </AppText>
      <View style={styles.row}>
        <Chip label="Pace" selected={bowls === 'pace'} onPress={() => setBowls(bowls === 'pace' ? null : 'pace')} />
        <Chip label="Spin" selected={bowls === 'spin'} onPress={() => setBowls(bowls === 'spin' ? null : 'spin')} />
      </View>
      {error ? (
        <AppText variant="label" color="live">
          {error}
        </AppText>
      ) : null}
      {onRemove ? (
        <Pressable onPress={onRemove} hitSlop={8} style={styles.remove}>
          <AppText variant="label" color="live">
            Remove from team
          </AppText>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  contacts: { paddingVertical: space.xs },
  section: { marginTop: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  remove: { marginTop: space.md, paddingVertical: space.xs },
});
