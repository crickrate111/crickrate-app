import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { BrandHeader } from '@/components/brand-header';
import { Button, Chip, EmptyState } from '@/components/ui';
import type { MatchState } from '@/features/pro-matches/api';
import { MatchCard } from '@/features/pro-matches/match-card';
import { useProMatches } from '@/features/pro-matches/use-pro-matches';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { space, useColors } from '@/theme';

const FILTERS: { key: MatchState; label: string; empty: string }[] = [
  { key: 'live', label: 'Live', empty: 'No matches are live right now.' },
  { key: 'upcoming', label: 'Upcoming', empty: 'No upcoming matches listed yet.' },
  { key: 'result', label: 'Results', empty: 'No recent results.' },
];

export default function MatchesScreen() {
  const c = useColors();
  const { data, isPending, isError, error, refetch } = useProMatches();
  const { refreshing, onRefresh } = usePullRefresh(refetch);
  const [picked, setPicked] = useState<MatchState | null>(null);

  // Until the user picks a tab, open on Live if anything is live, otherwise Upcoming.
  const hasLive = data?.some((m) => m.state === 'live') ?? false;
  const filter = picked ?? (hasLive ? 'live' : 'upcoming');
  const visible = data?.filter((m) => m.state === filter) ?? [];
  const count = (s: MatchState) => data?.filter((m) => m.state === s).length ?? 0;

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <BrandHeader title="Matches" />

      <View style={[styles.filters, { borderColor: c.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {FILTERS.map((f) => (
            <Chip
              key={f.key}
              label={data ? `${f.label} (${count(f.key)})` : f.label}
              selected={filter === f.key}
              onPress={() => setPicked(f.key)}
            />
          ))}
        </ScrollView>
      </View>

      {isPending ? (
        <ActivityIndicator color={c.primary} style={styles.loader} />
      ) : isError ? (
        <EmptyState
          android="wifi_off"
          ios="wifi.slash"
          title="Couldn't load matches"
          message={error.message}
          action={<Button title="Try again" variant="secondary" onPress={() => refetch()} />}
        />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <MatchCard match={item} />}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />
          }
          ListEmptyComponent={
            <EmptyState
              android="event_busy"
              ios="calendar.badge.exclamationmark"
              title="Nothing here"
              message={FILTERS.find((f) => f.key === filter)?.empty}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  filters: { borderBottomWidth: StyleSheet.hairlineWidth },
  chips: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.md },
  loader: { paddingVertical: space.xxl },
  list: { padding: space.lg, paddingBottom: space.xxl, flexGrow: 1 },
});
