import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState, TextField } from '@/components/ui';
import {
  addPlayerToTeam,
  deleteTeam,
  findTeamByName,
  getTeam,
  removePlayerFromTeam,
  renameTeam,
  teamsOfPlayer,
  updatePlayer,
  type SavedPlayer,
  type Team,
} from '@/features/teams/db';
import { PlayerSheet, type PlayerDraft } from '@/features/teams/player-sheet';
import { tournamentsOfTeam } from '@/features/tournaments/db';
import { formatPhone } from '@/lib/phone';
import { space, useColors } from '@/theme';

export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const db = useSQLiteContext();
  const [data, setData] = useState<{ team: Team; players: SavedPlayer[] } | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  // undefined = closed, null = adding, player = editing
  const [editing, setEditing] = useState<SavedPlayer | null | undefined>(undefined);

  const load = useCallback(
    () =>
      getTeam(db, id)
        .then((found) => {
          setData(found);
          if (found) setName(found.team.name);
        })
        .catch(() => setData(null)),
    [db, id],
  );
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (data === undefined) return <ActivityIndicator color={c.primary} style={styles.loader} />;
  if (data === null) return <EmptyState android="error" ios="exclamationmark.triangle" title="Team not found" />;
  const { team, players } = data;

  async function saveName() {
    const next = name.trim();
    if (next === team.name) return;
    if (next.length < 2) return setNameError('Enter a team name.');
    const clash = await findTeamByName(db, next);
    if (clash && clash.id !== team.id) return setNameError('You already have a team with that name.');
    setNameError(null);
    await renameTeam(db, team.id, next);
    await load();
  }

  async function save(draft: PlayerDraft): Promise<string | null> {
    try {
      if (editing) {
        await updatePlayer(db, editing.id, draft);
      } else {
        if (draft.phone && players.some((p) => p.phone === draft.phone)) return 'That number is already in this team.';
        const { player, reused } = await addPlayerToTeam(db, team.id, draft);
        if (reused) {
          const others = (await teamsOfPlayer(db, player.id)).filter((t) => t !== team.name);
          Alert.alert(
            `${player.name} added`,
            `This number is already saved${others.length ? ` (plays for ${others.join(', ')})` : ''}, so their stats stay linked.`,
          );
        }
      }
      setEditing(undefined);
      await load();
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }

  function remove(player: SavedPlayer) {
    Alert.alert(`Remove ${player.name}?`, 'They’ll be removed from this team. Their match history stays.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await removePlayerFromTeam(db, team.id, player.id);
          setEditing(undefined);
          await load();
        },
      },
    ]);
  }

  async function confirmDelete() {
    const inTournaments = await tournamentsOfTeam(db, team.id);
    if (inTournaments.length) {
      Alert.alert('Can’t delete this team', `It’s in ${inTournaments.join(', ')}. Delete the tournament first.`);
      return;
    }
    Alert.alert(`Delete ${team.name}?`, 'The team is removed. Its players and past matches stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTeam(db, team.id);
          router.back();
        },
      },
    ]);
  }

  return (
    <>
      <Stack.Screen options={{ title: team.name }} />
      <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TextField label="Team name" value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} autoCapitalize="words" maxLength={30} error={nameError} />

        <View style={styles.headRow}>
          <AppText variant="eyebrow" color="primary" style={styles.flex}>
            Players ({players.length})
          </AppText>
          <Pressable onPress={() => setEditing(null)} hitSlop={8}>
            <AppText variant="label" color="primary">
              + Add player
            </AppText>
          </Pressable>
        </View>

        {players.length === 0 ? (
          <Card>
            <AppText color="muted">No players yet. Add them here, or as they come in to bat or bowl during a match.</AppText>
          </Card>
        ) : (
          <Card style={styles.players}>
            {players.map((p, i) => (
              <Pressable key={p.id} onPress={() => router.push({ pathname: '/players/[id]', params: { id: p.id } })}>
                {({ pressed }) => (
                  <View style={[styles.player, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border }, pressed && { opacity: 0.6 }]}>
                    <View style={styles.flex}>
                      <AppText variant="label">{p.name}</AppText>
                      <AppText variant="caption" color="muted">
                        {[p.phone ? formatPhone(p.phone) : 'No number', roleText(p)].filter(Boolean).join(' · ')}
                      </AppText>
                    </View>
                    <Pressable onPress={() => setEditing(p)} hitSlop={10}>
                      <AppText variant="caption" color="primary">
                        Edit
                      </AppText>
                    </Pressable>
                  </View>
                )}
              </Pressable>
            ))}
          </Card>
        )}

        <Button title="Delete team" variant="secondary" onPress={confirmDelete} />
      </ScrollView>

      {editing !== undefined ? (
        <PlayerSheet
          key={editing?.id ?? 'new'}
          player={editing}
          onClose={() => setEditing(undefined)}
          onSave={save}
          onRemove={editing ? () => remove(editing) : undefined}
        />
      ) : null}
    </>
  );
}

function roleText(p: SavedPlayer) {
  const bat = p.bats ? `${p.bats === 'left' ? 'Left' : 'Right'}-hand bat` : null;
  const bowl = p.bowls ? `${p.bowls === 'pace' ? 'Pace' : 'Spin'}` : null;
  return [bat, bowl].filter(Boolean).join(', ');
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { marginTop: space.xxl },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  headRow: { flexDirection: 'row', alignItems: 'center' },
  players: { paddingVertical: space.xs },
  player: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
});
