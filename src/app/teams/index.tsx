import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState, TextField } from '@/components/ui';
import { createTeam, findTeamByName, listTeams, type Team } from '@/features/teams/db';
import { space, useColors } from '@/theme';

export default function TeamsScreen() {
  const c = useColors();
  const db = useSQLiteContext();
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    listTeams(db).then(setTeams).catch(() => setTeams([]));
  }, [db]);
  useFocusEffect(load);

  async function create() {
    if (name.trim().length < 2) return setError('Enter a team name.');
    setSaving(true);
    try {
      if (await findTeamByName(db, name)) {
        setError('You already have a team with that name.');
        return;
      }
      const team = await createTeam(db, name);
      setName('');
      setError(null);
      router.push({ pathname: '/teams/[id]', params: { id: team.id } });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FlatList
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.list}
      data={teams ?? []}
      keyExtractor={(t) => t.id}
      keyboardShouldPersistTaps="handled"
      ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <TextField label="New team" value={name} onChangeText={setName} placeholder="e.g. Sunday Strikers" autoCapitalize="words" maxLength={30} error={error} />
          <Button title="Create team" variant="secondary" onPress={create} loading={saving} />
        </View>
      }
      ListEmptyComponent={
        teams ? (
          <EmptyState
            android="groups"
            ios="person.3"
            title="No teams yet"
            message="Save your teams and players once, then pick them when you start a match. Teams you score are saved automatically."
          />
        ) : undefined
      }
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push({ pathname: '/teams/[id]', params: { id: item.id } })}>
          {({ pressed }) => (
            <Card style={[styles.card, pressed && { backgroundColor: c.surface2 }]}>
              <AppText variant="heading">{item.name}</AppText>
              <AppText variant="caption" color="muted">
                {item.playerCount} player{item.playerCount === 1 ? '' : 's'}
              </AppText>
            </Card>
          )}
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, paddingBottom: space.xxl },
  header: { gap: space.sm, marginBottom: space.lg },
  card: { gap: 2 },
});
