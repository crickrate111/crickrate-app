import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText, Card, Chip } from '@/components/ui';
import { space, useColors } from '@/theme';

import { collectShots, handOf, summarise } from '../shots';
import type { MatchController } from '../use-match';
import { WagonWheel } from './field';

/** Wagon wheel for one innings, filterable by batter or by bowler. */
export function WagonWheelCard({ ctl, innings }: { ctl: MatchController; innings: number }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [batterId, setBatterId] = useState<string | null>(null);
  const [bowlerId, setBowlerId] = useState<string | null>(null);
  const players = ctl.match?.players ?? [];

  const all = useMemo(
    () => (ctl.match ? collectShots(ctl.match.config, ctl.events).filter((s) => s.innings === innings) : []),
    [ctl.match, ctl.events, innings],
  );
  const shots = all.filter((s) => (!batterId || s.batterId === batterId) && (!bowlerId || s.bowlerId === bowlerId));
  const stats = summarise(shots);
  const hands = new Set(shots.map((s) => handOf(players, s.batterId)));
  const zoneHand = hands.size === 1 ? [...hands][0] : null;
  const batters = unique(all.map((s) => s.batterId));
  const bowlers = unique(all.map((s) => s.bowlerId));
  const size = Math.min(width - space.lg * 4, 320);

  if (all.length === 0) {
    return (
      <Card style={styles.card}>
        <AppText variant="label">Wagon wheel</AppText>
        <AppText color="muted">
          No shot directions in this innings. Turn on “Ask shot direction” from More on the scoring screen.
        </AppText>
      </Card>
    );
  }

  const pct = (n: number) => (stats.total ? Math.round((n / stats.total) * 100) : 0);
  const top = [...stats.zones].filter((z) => z.runs > 0).sort((a, b) => b.runs - a.runs).slice(0, 4);

  return (
    <Card style={styles.card}>
      <AppText variant="label">Wagon wheel</AppText>
      <FilterRow label="Batter" ids={batters} selected={batterId} onSelect={setBatterId} name={ctl.nameOf} />
      <FilterRow label="Bowler" ids={bowlers} selected={bowlerId} onSelect={setBowlerId} name={ctl.nameOf} />

      <View style={styles.wheel}>
        <WagonWheel
          size={size}
          shots={shots.map((s) => ({ shot: s.shot, hand: handOf(players, s.batterId), runs: s.runs, caught: s.caught }))}
          zones={stats.zones}
          zoneHand={zoneHand}
        />
      </View>

      <View style={styles.legend}>
        <Key colour={c.muted2} text="1" />
        <Key colour={c.textSoft} text="2–3" />
        <Key colour={c.primary} text="4" />
        <Key colour={c.live} text="6" />
        <Key colour={c.live} text="Caught" ring />
      </View>

      {stats.total > 0 ? (
        <>
          <AppText color="textSoft">
            Off side {stats.off} ({pct(stats.off)}%) · Leg side {stats.leg} ({pct(stats.leg)}%)
          </AppText>
          <AppText variant="caption" color="muted">
            {stats.fours} fours · {stats.sixes} sixes · {shots.filter((s) => !s.caught).length} shots recorded
          </AppText>
          {top.map((z) => (
            <View key={z.zone} style={styles.zoneRow}>
              <AppText style={styles.zoneName}>{z.name}</AppText>
              <View style={[styles.bar, { backgroundColor: c.surface2 }]}>
                <View style={[styles.barFill, { width: `${Math.round(z.share * 100)}%`, backgroundColor: c.primary }]} />
              </View>
              <AppText variant="label" style={styles.zoneRuns}>
                {z.runs}
              </AppText>
            </View>
          ))}
        </>
      ) : null}
      {zoneHand === null && shots.length > 0 ? (
        <AppText variant="caption" color="muted">
          Pick one batter to see runs by area on the field.
        </AppText>
      ) : null}
    </Card>
  );
}

function FilterRow({
  label,
  ids,
  selected,
  onSelect,
  name,
}: {
  label: string;
  ids: string[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  name: (id: string) => string;
}) {
  if (ids.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
      <Chip label={`All ${label.toLowerCase()}s`} selected={!selected} onPress={() => onSelect(null)} />
      {ids.map((id) => (
        <Chip key={id} label={name(id)} selected={selected === id} onPress={() => onSelect(selected === id ? null : id)} />
      ))}
    </ScrollView>
  );
}

function Key({ colour, text, ring }: { colour: string; text: string; ring?: boolean }) {
  return (
    <View style={styles.key}>
      <View style={ring ? [styles.ring, { borderColor: colour }] : [styles.swatch, { backgroundColor: colour }]} />
      <AppText variant="caption" color="muted">
        {text}
      </AppText>
    </View>
  );
}

function unique(ids: string[]) {
  return [...new Set(ids)];
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  filters: { gap: space.sm },
  wheel: { alignItems: 'center', marginVertical: space.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, justifyContent: 'center' },
  key: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  swatch: { width: 14, height: 3, borderRadius: 2 },
  ring: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
  zoneRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  zoneName: { width: 92 },
  bar: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  zoneRuns: { width: 32, textAlign: 'right' },
});
