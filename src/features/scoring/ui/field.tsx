import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { fonts, useColors } from '@/theme';

import type { BatHand } from '../db';
import { shotFromScreen, shotToScreen, ZONE_ANGLES, type Shot, type ZoneStat } from '../shots';

const GRASS = '#16a34a';

/**
 * A cricket field seen from behind the batter (bowler at the top), drawn with plain views.
 * `hand` decides which side is labelled OFF; pass null when shots from both hands are mixed.
 */
export function Field({ size, hand, children }: { size: number; hand: BatHand | null; children?: ReactNode }) {
  const c = useColors();
  const r = size / 2;
  const offRight = hand !== 'left';
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: r, backgroundColor: GRASS + '1f', borderColor: GRASS + '66' },
        ]}
      />
      {/* 30-yard circle */}
      <View
        style={[
          styles.circle,
          styles.inner,
          { width: size * 0.55, height: size * 0.55, borderRadius: size, left: r - size * 0.275, top: r - size * 0.275, borderColor: GRASS + '80' },
        ]}
      />
      {/* Pitch: from the batter (centre) towards the bowler (top). */}
      <View
        style={[
          styles.pitch,
          { width: size * 0.05, height: size * 0.2, left: r - size * 0.025, top: r - size * 0.2, backgroundColor: c.surface3 },
        ]}
      />
      <View style={[styles.batter, { left: r - 4, top: r - 4, backgroundColor: c.text }]} />
      {hand !== null ? (
        <>
          <Label text="OFF" x={offRight ? size - 34 : 6} y={r - 8} />
          <Label text="LEG" x={offRight ? 6 : size - 34} y={r - 8} />
        </>
      ) : null}
      <Label text="Straight" x={r - 26} y={8} width={52} />
      <Label text="Keeper" x={r - 24} y={size - 22} width={48} />
      {children}
    </View>
  );
}

function Label({ text, x, y, width = 28 }: { text: string; x: number; y: number; width?: number }) {
  return (
    <AppText variant="caption" color="muted" style={[styles.label, { left: x, top: y, width }]}>
      {text}
    </AppText>
  );
}

/** Field the scorer taps to record where the ball went. */
export function ShotPad({ size, hand, onShot }: { size: number; hand: BatHand; onShot: (shot: Shot) => void }) {
  const r = size / 2;
  return (
    <View style={{ width: size, height: size }}>
      <Field size={size} hand={hand} />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={(e) => {
          const { locationX, locationY } = e.nativeEvent;
          onShot(shotFromScreen((locationX - r) / r, (r - locationY) / r, hand));
        }}
      />
    </View>
  );
}

export type WheelShot = { shot: Shot; hand: BatHand; runs: number; caught: boolean };

/** Wagon wheel: a line per scoring shot, a ring per catch, optional runs per zone. */
export function WagonWheel({
  size,
  shots,
  zones,
  zoneHand,
}: {
  size: number;
  shots: WheelShot[];
  /** Runs per area; drawn on the field when every shot is from the same hand. */
  zones?: ZoneStat[];
  zoneHand: BatHand | null;
}) {
  const c = useColors();
  const r = size / 2;
  const colour = (runs: number) => (runs >= 6 ? c.live : runs >= 4 ? c.primary : runs >= 2 ? c.textSoft : c.muted2);

  return (
    <Field size={size} hand={zoneHand}>
      {shots.map((s, i) => {
        const { sx, sy } = shotToScreen(s.shot, s.hand);
        const px = r + sx * r;
        const py = r - sy * r;
        if (s.caught) {
          return <View key={i} style={[styles.catch, { left: px - 6, top: py - 6, borderColor: c.live }]} />;
        }
        const len = Math.hypot(sx, sy) * r;
        const deg = (Math.atan2(-sy, sx) * 180) / Math.PI;
        return (
          <View
            key={i}
            style={[
              styles.line,
              {
                left: r,
                top: r - 1,
                width: Math.max(len, 2),
                backgroundColor: colour(s.runs),
                transform: [{ rotate: `${deg}deg` }],
              },
            ]}
          />
        );
      })}
      {zones && zoneHand
        ? zones.map((z) => {
            const a = (ZONE_ANGLES[z.zone] * Math.PI) / 180;
            const { sx, sy } = shotToScreen({ x: Math.sin(a), y: Math.cos(a) }, zoneHand);
            const px = r + sx * r * 0.8;
            const py = r - sy * r * 0.8;
            return (
              <View
                key={z.zone}
                style={[
                  styles.zone,
                  {
                    left: px - 18,
                    top: py - 11,
                    backgroundColor: c.surface,
                    borderColor: z.share >= 0.25 ? c.primary : c.border,
                  },
                ]}>
                <View style={[StyleSheet.absoluteFill, styles.zoneFill, { backgroundColor: c.primary, opacity: Math.min(0.85, z.share * 1.6) }]} />
                <AppText style={[styles.zoneText, { color: z.share >= 0.3 ? c.onPrimary : c.text }]}>{z.runs}</AppText>
              </View>
            );
          })
        : null}
    </Field>
  );
}

const styles = StyleSheet.create({
  circle: { position: 'absolute', borderWidth: 1.5 },
  inner: { borderStyle: 'dashed' },
  pitch: { position: 'absolute', borderRadius: 2 },
  batter: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  label: { position: 'absolute', textAlign: 'center', fontSize: 10 },
  line: { position: 'absolute', height: 2, borderRadius: 1, transformOrigin: 'left center' },
  catch: { position: 'absolute', width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  zone: { position: 'absolute', width: 36, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  zoneFill: { borderRadius: 11 },
  zoneText: { fontFamily: fonts.bold, fontSize: 12 },
});
