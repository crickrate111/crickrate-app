import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, LivePill } from '@/components/ui';
import { radius, space, useColors } from '@/theme';

import type { ProMatch, ProTeam } from './api';

export function MatchCard({ match, width }: { match: ProMatch; width?: number }) {
  const c = useColors();
  const statusColor = match.state === 'live' ? 'live' : match.state === 'result' ? 'primary' : 'muted';

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/pro/[id]', params: { id: match.id } })}
      style={({ pressed }) => [width ? { width } : null, { opacity: pressed ? 0.85 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${match.home.name} vs ${match.away.name}`}>
      <Card style={[styles.card, width ? { width } : null, match.state === 'live' && { borderColor: c.borderPrimary }]}>
        <View style={styles.top}>
          <AppText variant="eyebrow" color="primary" numberOfLines={1} style={styles.series}>
            {[match.format, match.series].filter(Boolean).join(' · ')}
          </AppText>
          {match.state === 'live' ? <LivePill /> : null}
        </View>

        <TeamRow team={match.home} />
        <TeamRow team={match.away} />

        <View style={[styles.divider, { backgroundColor: c.border }]} />
        <AppText variant="caption" color={statusColor} numberOfLines={2}>
          {match.state === 'upcoming' && match.startsAt ? formatStart(match.startsAt) : match.status}
        </AppText>
      </Card>
    </Pressable>
  );
}

function TeamRow({ team }: { team: ProTeam }) {
  const c = useColors();
  return (
    <View style={styles.team}>
      <View style={[styles.logo, { backgroundColor: c.surface2 }]}>
        {team.logo ? (
          <Image source={team.logo} style={styles.logoImg} contentFit="contain" transition={150} />
        ) : (
          <AppText variant="caption" color="muted">
            {team.short.slice(0, 3)}
          </AppText>
        )}
      </View>
      <AppText variant="label" numberOfLines={1} style={styles.teamName}>
        {team.name}
      </AppText>
      {team.score ? (
        <AppText variant="label" style={styles.score}>
          {team.score}
        </AppText>
      ) : null}
    </View>
  );
}

/** "Today, 8:00 pm" / "Tomorrow, 3:30 pm" / "Sat 28 Nov, 8:00 pm" in the phone's timezone. */
export function formatStart(d: Date): string {
  const now = new Date();
  const dayDiff = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (dayDiff === 0) return `Today, ${time}`;
  if (dayDiff === 1) return `Tomorrow, ${time}`;
  const day = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day}, ${time}`;
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  series: { flex: 1 },
  team: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImg: { width: 26, height: 26 },
  teamName: { flex: 1 },
  score: { fontVariant: ['tabular-nums'] },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: space.xs },
});
