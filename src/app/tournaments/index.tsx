import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, EmptyState } from '@/components/ui';
import { listTournaments } from '@/features/tournaments/db';
import { FORMAT_LABEL } from '@/features/tournaments/labels';
import { space, useColors } from '@/theme';

export default function TournamentsScreen() {
  const c = useColors();
  const db = useSQLiteContext();
  const [items, setItems] = useState<Awaited<ReturnType<typeof listTournaments>> | null>(null);

  useFocusEffect(
    useCallback(() => {
      listTournaments(db)
        .then(setItems)
        .catch(() => setItems([]));
    }, [db]),
  );

  return (
    <FlatList
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.list}
      data={items ?? []}
      keyExtractor={(t) => t.id}
      ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <Button title="+ New tournament" onPress={() => router.push('/tournaments/new')} />
        </View>
      }
      ListEmptyComponent={
        items ? (
          <EmptyState
            android="emoji_events"
            ios="trophy"
            title="No tournaments yet"
            message="Create a league or knockout. Fixtures, points table with NRR and leaderboards update as you score."
          />
        ) : undefined
      }
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push({ pathname: '/tournaments/[id]', params: { id: item.id } })}>
          {({ pressed }) => (
            <Card style={[styles.card, pressed && { backgroundColor: c.surface2 }]}>
              <AppText variant="heading">{item.name}</AppText>
              <AppText variant="caption" color="muted">
                {FORMAT_LABEL[item.format]} · {item.teamCount} teams · {item.overs} overs
              </AppText>
              <AppText variant="caption" color={item.total && item.played === item.total ? 'primary' : 'textSoft'}>
                {item.total === 0
                  ? 'No matches scheduled yet'
                  : item.played === item.total
                    ? 'Completed'
                    : `${item.played} of ${item.total} matches played`}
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
  header: { marginBottom: space.lg },
  card: { gap: 2 },
});
