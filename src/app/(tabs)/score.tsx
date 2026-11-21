import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BrandHeader } from '@/components/brand-header';
import { AppText, Button, Card, Icon } from '@/components/ui';
import { radius, space, useColors } from '@/theme';

const FEATURES: { android: AndroidSymbol; ios: SFSymbol; title: string; body: string }[] = [
  { android: 'groups', ios: 'person.3', title: 'Teams & players', body: 'Add players by phone number.' },
  { android: 'undo', ios: 'arrow.uturn.backward', title: 'Ball-by-ball with undo', body: 'Fix a wrong tap instantly.' },
  { android: 'cloud_off', ios: 'icloud.slash', title: 'Works offline', body: 'No signal at the ground? Keep scoring.' },
  { android: 'link', ios: 'link', title: 'Live match link', body: 'Share it and anyone can follow along.' },
];

export default function ScoreScreen() {
  const c = useColors();
  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <BrandHeader title="Score a match" />
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="display">Free scoring for every match</AppText>
        <AppText color="muted">
          Set up teams, toss and overs, then score every ball. Your scorecard and player stats build themselves.
        </AppText>

        <View style={styles.features}>
          {FEATURES.map((f) => (
            <Card key={f.title} style={styles.feature}>
              <View style={[styles.featureIcon, { backgroundColor: c.primarySoft }]}>
                <Icon android={f.android} ios={f.ios} color="primary" />
              </View>
              <View style={styles.flex}>
                <AppText variant="label">{f.title}</AppText>
                <AppText variant="caption" color="muted">
                  {f.body}
                </AppText>
              </View>
            </Card>
          ))}
        </View>

        <Button title="Start a new match (coming soon)" disabled />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.md, paddingBottom: space.xxl },
  features: { gap: space.sm, marginVertical: space.md },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  featureIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
