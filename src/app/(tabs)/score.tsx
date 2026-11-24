import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { BrandHeader } from '@/components/brand-header';
import { AppText, Button, Card, EmptyState, LivePill } from '@/components/ui';
import { deleteMatch, listMatches, type LocalMatch } from '@/features/scoring/db';
import { space, useColors } from '@/theme';

export default function ScoreScreen() {
  const c = useColors();
  const db = useSQLiteContext();
  const [matches, setMatches] = useState<LocalMatch[] | null>(null);

  const load = useCallback(() => {
    listMatches(db).then(setMatches).catch(() => setMatches([]));
  }, [db]);

  // Reload whenever the tab is shown, so scores reflect what was just entered.
  useFocusEffect(load);

  function confirmDelete(m: LocalMatch) {
    Alert.alert('Delete this match?', `${matchTitle(m)} will be removed from this phone. This can’t be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteMatch(db, m.id).then(load),
      },
    ]);
  }

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <BrandHeader title="Score" />
      <FlatList
        data={matches ?? []}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Button title="+ New match" onPress={() => router.push('/match/new')} />
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button title="Tournaments" variant="secondary" onPress={() => router.push('/tournaments')} />
              </View>
              <View style={styles.flex}>
                <Button title="My teams" variant="secondary" onPress={() => router.push('/teams')} />
              </View>
            </View>
            {matches && matches.length > 0 ? (
              <AppText variant="caption" color="muted">
                Saved on this phone · long-press a match to delete it
              </AppText>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          matches ? (
            <EmptyState
              android="scoreboard"
              ios="list.number"
              title="No matches yet"
              message="Score ball by ball with undo. Works without internet."
            />
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/match/[id]', params: { id: item.id } })}
            onLongPress={() => confirmDelete(item)}>
            {({ pressed }) => (
              <Card style={[styles.card, pressed && { backgroundColor: c.surface2 }]}>
                <View style={styles.cardTop}>
                  <AppText variant="heading" numberOfLines={1} style={styles.flex}>
                    {matchTitle(item)}
                  </AppText>
                  {item.status === 'in_progress' ? <LivePill /> : null}
                </View>
                <AppText color="textSoft">{item.summary ?? 'Not started'}</AppText>
                <AppText variant="caption" color={item.resultText ? 'primary' : 'muted'}>
                  {item.resultText ??
                    [`${item.config.oversPerInnings} overs`, item.ground?.name, formatDate(item.createdAt)].filter(Boolean).join(' · ')}
                </AppText>
              </Card>
            )}
          </Pressable>
        )}
      />
    </View>
  );
}

function matchTitle(m: LocalMatch) {
  return `${m.config.teams[0].name} vs ${m.config.teams[1].name}`;
}

function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: space.lg, paddingBottom: space.xxl },
  header: { gap: space.sm, marginBottom: space.lg },
  row: { flexDirection: 'row', gap: space.sm },
  card: { gap: space.xs },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
