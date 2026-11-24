import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Chip, TextField } from '@/components/ui';
import { space } from '@/theme';

import type { Team } from './db';

/**
 * Team name field that suggests saved teams. Picking one links the match to that team
 * (and its players); a new name becomes a saved team when the match starts.
 */
export function TeamInput({
  label,
  value,
  onChange,
  selectedId,
  onSelect,
  teams,
  excludeId,
}: {
  label: string;
  value: string;
  onChange: (name: string) => void;
  selectedId: string | null;
  onSelect: (team: Team | null) => void;
  teams: Team[];
  excludeId: string | null;
}) {
  const q = value.trim().toLowerCase();
  const suggestions = teams
    .filter((t) => t.id !== excludeId && t.id !== selectedId && (!q || t.name.toLowerCase().includes(q)))
    .slice(0, 6);
  const selected = teams.find((t) => t.id === selectedId) ?? null;

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        value={value}
        onChangeText={(text) => {
          onChange(text);
          const exact = teams.find((t) => t.id !== excludeId && t.name.toLowerCase() === text.trim().toLowerCase());
          onSelect(exact ?? null);
        }}
        placeholder="Type a name or pick a saved team"
        autoCapitalize="words"
        maxLength={30}
      />
      {selected ? (
        <AppText variant="caption" color="primary">
          Saved team · {selected.playerCount} player{selected.playerCount === 1 ? '' : 's'} ready
        </AppText>
      ) : value.trim().length >= 2 ? (
        <AppText variant="caption" color="muted">
          New team. It’ll be saved for next time.
        </AppText>
      ) : null}
      {suggestions.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
          {suggestions.map((t) => (
            <Chip
              key={t.id}
              label={t.name}
              selected={false}
              onPress={() => {
                onChange(t.name);
                onSelect(t);
              }}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  chips: { gap: space.sm },
});
