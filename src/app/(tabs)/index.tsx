import { router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { BrandHeader } from '@/components/brand-header';
import { AppText, Button, Card, EmptyState, Icon, SectionHeader } from '@/components/ui';
import { MatchCard } from '@/features/pro-matches/match-card';
import { useProMatches } from '@/features/pro-matches/use-pro-matches';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { radius, space, useColors } from '@/theme';

export default function HomeScreen() {
  const c = useColors();
  const { data, isPending, isError, error, refetch } = useProMatches();
  const { refreshing, onRefresh } = usePullRefresh(refetch);
  const live = data?.filter((m) => m.state === 'live') ?? [];
  const upcoming = data?.filter((m) => m.state === 'upcoming').slice(0, 3) ?? [];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <BrandHeader />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />
        }>
        <View style={[styles.hero, { backgroundColor: c.primary2 }]}>
          <AppText variant="eyebrow" style={styles.heroEyebrow}>
            Free · Works offline
          </AppText>
          <AppText variant="display" style={styles.heroTitle}>
            Score your next match
          </AppText>
          <AppText style={styles.heroBody}>
            Ball-by-ball scoring for your gully, club or corporate game, with a live link everyone can follow.
          </AppText>
          <View style={styles.heroAction}>
            <Button title="Start scoring" variant="onPrimary" onPress={() => router.navigate('/score')} />
          </View>
        </View>

        <Pressable
          onPress={() => router.push('/venues')}
          style={({ pressed }) => [styles.bookCard, { backgroundColor: pressed ? c.surface2 : c.surface, borderColor: c.border }]}>
          <View style={[styles.bookIcon, { backgroundColor: c.primarySoft }]}>
            <Icon android="stadium" ios="sportscourt" color="primary" />
          </View>
          <View style={styles.flex}>
            <AppText variant="heading">Book a turf or ground</AppText>
            <AppText variant="caption" color="muted">
              See free slots near you and book in seconds
            </AppText>
          </View>
          <Icon android="chevron_right" ios="chevron.right" size={18} color="muted" />
        </Pressable>

        <View style={styles.section}>
          <SectionHeader title="Live now" action="All matches" onAction={() => router.navigate('/matches')} />
          {isPending ? (
            <ActivityIndicator color={c.primary} style={styles.loader} />
          ) : isError ? (
            <Card>
              <EmptyState
                android="wifi_off"
                ios="wifi.slash"
                title="Couldn't load matches"
                message={error.message}
                action={<Button title="Try again" variant="secondary" onPress={() => refetch()} />}
              />
            </Card>
          ) : live.length === 0 ? (
            <Card>
              <AppText color="muted">No pro matches are live right now. Pull down to refresh.</AppText>
            </Card>
          ) : (
            <FlatList
              horizontal
              data={live}
              keyExtractor={(m) => m.id}
              renderItem={({ item }) => <MatchCard match={item} width={300} />}
              ItemSeparatorComponent={() => <View style={{ width: space.md }} />}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carousel}
              style={styles.carouselOuter}
            />
          )}
        </View>

        {upcoming.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title="Coming up" />
            <View style={styles.list}>
              {upcoming.map((m) => (
                <MatchCard key={m.id} match={m} />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl },
  hero: { borderRadius: radius.xl, padding: space.xl, gap: space.sm },
  heroEyebrow: { color: '#ffedd5' },
  heroTitle: { color: '#ffffff' },
  heroBody: { color: '#fff7ed' },
  heroAction: { marginTop: space.sm, alignSelf: 'flex-start' },
  section: {},
  bookCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bookIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  loader: { paddingVertical: space.xl },
  // Let the carousel bleed to the screen edges while cards stay aligned with the content.
  carouselOuter: { marginHorizontal: -space.lg },
  carousel: { paddingHorizontal: space.lg },
  list: { gap: space.md },
});
