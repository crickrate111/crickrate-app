import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, TextField } from '@/components/ui';
import { createGround, listGrounds, type Ground } from '@/features/scoring/db';
import { Sheet } from '@/features/scoring/ui/sheet';
import { radius, space, useColors } from '@/theme';

import { distanceKm, formatDistance, getCurrentCoords, locationAvailable, type Coords } from './location';

const NEARBY_KM = 1.5;

/** Ground selector for match setup. Optional: a match can be saved without a ground. */
export function GroundField({ value, onChange }: { value: Ground | null; onChange: (g: Ground | null) => void }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.field, { borderColor: c.border, backgroundColor: pressed ? c.surface2 : c.surface }]}>
        <View style={styles.flex}>
          {value ? (
            <>
              <AppText variant="label">{value.name}</AppText>
              {value.city ? (
                <AppText variant="caption" color="muted">
                  {value.city}
                </AppText>
              ) : null}
            </>
          ) : (
            <AppText color="muted">Pick or add a ground</AppText>
          )}
        </View>
        <AppText variant="label" color="primary">
          {value ? 'Change' : 'Choose'}
        </AppText>
      </Pressable>
      {value ? (
        <Pressable onPress={() => onChange(null)} hitSlop={8}>
          <AppText variant="caption" color="muted">
            Remove ground
          </AppText>
        </Pressable>
      ) : null}
      {open ? (
        <GroundSheet
          onClose={() => setOpen(false)}
          onPick={(g) => {
            onChange(g);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function GroundSheet({ onClose, onPick }: { onClose: () => void; onPick: (g: Ground) => void }) {
  const c = useColors();
  const db = useSQLiteContext();
  const [grounds, setGrounds] = useState<Ground[] | null>(null);
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [coords, setCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listGrounds(db)
      .then(setGrounds)
      .catch(() => setGrounds([]));
  }, [db]);

  async function locate() {
    setLocating(true);
    setNote(null);
    try {
      const found = await getCurrentCoords();
      if (found) setCoords(found);
      else setNote('Location is off or not allowed. You can still pick or add a ground.');
    } catch {
      setNote('Couldn’t get your location. You can still pick or add a ground.');
    } finally {
      setLocating(false);
    }
  }

  const name = query.trim().replace(/\s+/g, ' ');
  const rows = useMemo(() => {
    const q = name.toLowerCase();
    const list = (grounds ?? [])
      .filter((g) => !q || g.name.toLowerCase().includes(q) || (g.city ?? '').toLowerCase().includes(q))
      .map((g) => ({ g, km: coords && g.lat != null && g.lng != null ? distanceKm(coords, { lat: g.lat, lng: g.lng }) : null }));
    if (coords) list.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity));
    return list;
  }, [grounds, name, coords]);
  const exact = rows.some(({ g }) => g.name.toLowerCase() === name.toLowerCase());

  async function add() {
    if (name.length < 2) return;
    setSaving(true);
    try {
      const ground = await createGround(db, { name, city, lat: coords?.lat, lng: coords?.lng });
      onPick(ground);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <Sheet visible title="Ground" subtitle="Used for ground-wise stats" onClose={onClose}>
      <TextField label="Search or add" value={query} onChangeText={setQuery} placeholder="e.g. Shivaji Park" autoCapitalize="words" maxLength={60} />

      {locationAvailable && !coords ? (
        <Pressable onPress={locate} disabled={locating} hitSlop={6} style={styles.locate}>
          {locating ? <ActivityIndicator size="small" color={c.primary} /> : null}
          <AppText variant="label" color="primary">
            {locating ? 'Finding your location…' : 'Use my location to find nearby grounds'}
          </AppText>
        </Pressable>
      ) : null}
      {note ? (
        <AppText variant="caption" color="muted">
          {note}
        </AppText>
      ) : null}

      {grounds === null ? <ActivityIndicator color={c.primary} /> : null}
      {rows.map(({ g, km }) => (
        <Pressable
          key={g.id}
          onPress={() => onPick(g)}
          style={({ pressed }) => [styles.row, { borderColor: c.border, backgroundColor: pressed ? c.surface2 : 'transparent' }]}>
          <View style={styles.flex}>
            <AppText variant="label">{g.name}</AppText>
            <AppText variant="caption" color="muted">
              {[g.city, km != null ? formatDistance(km) : null].filter(Boolean).join(' · ') || 'Saved ground'}
            </AppText>
          </View>
          {km != null && km <= NEARBY_KM ? (
            <AppText variant="label" color="primary">
              Nearby
            </AppText>
          ) : null}
        </Pressable>
      ))}

      {name.length >= 2 && !exact ? (
        <View style={[styles.add, { borderColor: c.border }]}>
          <AppText variant="label">Add “{name}”</AppText>
          <TextField label="City or area (optional)" value={city} onChangeText={setCity} placeholder="e.g. Mumbai" autoCapitalize="words" maxLength={40} />
          {coords ? (
            <AppText variant="caption" color="muted">
              Your current location will be saved with it.
            </AppText>
          ) : null}
          <Button title="Save ground" onPress={add} loading={saving} />
        </View>
      ) : grounds?.length === 0 && !name ? (
        <AppText variant="caption" color="muted">
          No saved grounds yet. Type a name to add one.
        </AppText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1 },
  locate: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: 1 },
  add: { gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed' },
});
