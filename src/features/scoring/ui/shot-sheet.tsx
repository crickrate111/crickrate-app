import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText, Button, Chip } from '@/components/ui';
import { space } from '@/theme';

import { handOf, type Shot } from '../shots';
import type { MatchController } from '../use-match';
import { ShotPad } from './field';
import { Sheet } from './sheet';

/**
 * "Where did it go?" — one tap on the field records the direction and saves the ball.
 * Skip saves the ball without a direction; Cancel saves nothing.
 */
export function ShotSheet({
  ctl,
  kind,
  label,
  onShot,
  onSkip,
  onCancel,
}: {
  ctl: MatchController;
  kind: 'shot' | 'catch' | null;
  /** What happened on the ball, e.g. "4 runs". */
  label: string;
  onShot: (shot: Shot) => void;
  onSkip: () => void;
  onCancel: () => void;
}) {
  const { width } = useWindowDimensions();
  const inn = ctl.state?.innings.at(-1);
  if (!kind || !inn?.strikerId) return null;
  const batterId = inn.strikerId;
  const hand = handOf(ctl.match?.players ?? [], batterId);
  const size = Math.min(width - space.xl * 2, 340);

  return (
    <Sheet
      visible
      title={kind === 'catch' ? 'Where was it caught?' : 'Where did it go?'}
      subtitle={`${label} · ${ctl.nameOf(batterId)}. Tap the field.`}
      onClose={onCancel}
      footer={<Button title="Skip" variant="secondary" onPress={onSkip} />}>
      <View style={styles.hands}>
        <Chip label="Right-hand bat" selected={hand === 'right'} onPress={() => ctl.setBatHand(batterId, 'right')} />
        <Chip label="Left-hand bat" selected={hand === 'left'} onPress={() => ctl.setBatHand(batterId, 'left')} />
      </View>
      <View style={styles.pad}>
        <ShotPad size={size} hand={hand} onShot={onShot} />
      </View>
      <AppText variant="caption" color="muted" style={styles.hint}>
        You’re looking from behind the batter, towards the bowler.
      </AppText>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hands: { flexDirection: 'row', gap: space.sm },
  pad: { alignItems: 'center', marginTop: space.sm },
  hint: { textAlign: 'center' },
});
