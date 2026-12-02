import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, TextField } from '@/components/ui';
import { Sheet } from '@/features/scoring/ui/sheet';
import { fonts, radius, space, useColors } from '@/theme';

import type { BookingStatus, City, Slot, VenueCard } from './api';
import { addDays, dateParts, rupees, STATUS_TEXT, statusColor, time12, todayIST } from './format';
import { useCities } from './hooks';

// ---------- Venue card ----------

export function VenueCardView({ venue }: { venue: VenueCard }) {
  const c = useColors();
  const types = venue.groundTypes.map((t) => (t === 'turf' ? 'Turf' : 'Full ground')).join(' · ');
  return (
    <Pressable
      onPress={() => router.push(`/venues/${venue.id}`)}
      style={({ pressed }) => [styles.card, { backgroundColor: pressed ? c.surface2 : c.surface, borderColor: c.border }]}>
      <View style={[styles.cardIcon, { backgroundColor: c.primarySoft }]}>
        {venue.photo ? (
          <Image source={venue.photo} style={styles.cardPhoto} contentFit="cover" transition={150} recyclingKey={venue.photo} />
        ) : (
          <Icon android="stadium" ios="sportscourt" color="primary" />
        )}
      </View>
      <View style={styles.flex}>
        <AppText variant="heading" numberOfLines={1}>
          {venue.name}
        </AppText>
        <AppText variant="caption" color="muted" numberOfLines={1}>
          {[venue.area, venue.distanceKm != null ? `${venue.distanceKm} km` : null].filter(Boolean).join(' · ')}
        </AppText>
        <View style={styles.cardMeta}>
          <AppText variant="caption" color="textSoft">
            {types}
          </AppText>
          <Rating avg={venue.rating.avg} count={venue.rating.count} />
        </View>
      </View>
      <View style={styles.price}>
        <AppText variant="caption" color="muted">
          from
        </AppText>
        <AppText variant="heading" color="primary">
          {rupees(venue.priceFromPaise)}
        </AppText>
      </View>
    </Pressable>
  );
}

export function Rating({ avg, count }: { avg: number; count: number }) {
  if (!count) {
    return (
      <AppText variant="caption" color="primary">
        New
      </AppText>
    );
  }
  return (
    <AppText variant="caption" color="textSoft">
      ★ {avg.toFixed(1)} ({count})
    </AppText>
  );
}

// ---------- Status pill ----------

export function StatusPill({ status }: { status: BookingStatus }) {
  const c = useColors();
  const tone = statusColor(status);
  const fg = c[tone];
  return (
    <View style={[styles.pill, { borderColor: fg }]}>
      <AppText variant="caption" style={{ color: fg, fontFamily: fonts.bold }}>
        {STATUS_TEXT[status]}
      </AppText>
    </View>
  );
}

// ---------- Date strip ----------

export function DateStrip({ value, onChange, days }: { value: string; onChange: (d: string) => void; days: number }) {
  const c = useColors();
  const today = todayIST();
  const dates = useMemo(() => Array.from({ length: days + 1 }, (_, i) => addDays(today, i)), [today, days]);
  const listRef = useRef<FlatList<string>>(null);
  return (
    <FlatList
      ref={listRef}
      horizontal
      data={dates}
      keyExtractor={(d) => d}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.dateStrip}
      renderItem={({ item }) => {
        const p = dateParts(item);
        const on = item === value;
        return (
          <Pressable
            onPress={() => onChange(item)}
            style={[styles.dateItem, { backgroundColor: on ? c.primary : c.surface, borderColor: on ? c.primary : c.border }]}>
            <AppText variant="caption" style={{ color: on ? c.onPrimary : c.muted }}>
              {item === today ? 'Today' : p.weekday}
            </AppText>
            <AppText variant="heading" style={{ color: on ? c.onPrimary : c.text }}>
              {p.day}
            </AppText>
            <AppText variant="caption" style={{ color: on ? c.onPrimary : c.muted }}>
              {p.month}
            </AppText>
          </Pressable>
        );
      }}
    />
  );
}

// ---------- Slot grid ----------

const SLOT_STATUS_TEXT: Record<Slot['status'], string> = {
  free: '',
  held: 'On hold',
  booked: 'Booked',
  blocked: 'Unavailable',
  past: 'Over',
};

export function SlotGrid({ slots, selected, onTap }: { slots: Slot[]; selected: string[]; onTap: (key: string) => void }) {
  const c = useColors();
  return (
    <View style={styles.grid}>
      {slots.map((s) => {
        const on = selected.includes(s.key);
        const free = s.status === 'free';
        return (
          <Pressable
            key={s.key}
            disabled={!free}
            onPress={() => onTap(s.key)}
            style={[
              styles.slot,
              {
                backgroundColor: on ? c.success : free ? c.surface : c.surface2,
                borderColor: on ? c.success : free ? 'rgba(34,197,94,0.45)' : c.border,
                opacity: free || on ? 1 : 0.55,
              },
            ]}>
            {s.label ? (
              <AppText variant="label" style={{ color: on ? '#ffffff' : c.text }} numberOfLines={1}>
                {s.label}
              </AppText>
            ) : null}
            <AppText variant={s.label ? 'caption' : 'label'} style={{ color: on ? '#ffffff' : s.label ? c.textSoft : c.text }}>
              {time12(s.start)}
              {s.label ? ` – ${time12(s.end)}` : ''}
            </AppText>
            <AppText variant="caption" style={{ color: on ? '#ffffff' : free ? c.success : c.muted }}>
              {free ? rupees(s.pricePaise) : SLOT_STATUS_TEXT[s.status]}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- City picker ----------

export function CityPickerSheet({
  visible,
  current,
  onPick,
  onClose,
  onUseLocation,
  locating,
}: {
  visible: boolean;
  current: City | null;
  onPick: (city: City) => void;
  onClose: () => void;
  onUseLocation: () => void;
  locating: boolean;
}) {
  const c = useColors();
  const cities = useCities();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = (cities.data ?? []).filter((x) => !q || x.name.toLowerCase().includes(q) || x.state.toLowerCase().includes(q));

  return (
    <Sheet visible={visible} title="Choose your city" subtitle="Cities with venues on CrickRate" onClose={onClose}>
      <Button title={locating ? 'Finding you…' : 'Use my location'} variant="secondary" onPress={onUseLocation} loading={locating} />
      <TextField label="Search" value={query} onChangeText={setQuery} placeholder="City or state" autoCorrect={false} />
      {cities.isPending ? (
        <ActivityIndicator color={c.primary} style={styles.loader} />
      ) : cities.isError ? (
        <AppText color="muted">Couldn’t load cities. {cities.error.message}</AppText>
      ) : list.length === 0 ? (
        <AppText color="muted">
          {q ? 'No matching city with venues yet.' : 'No venues are listed yet. Check back soon!'}
        </AppText>
      ) : (
        <ScrollView style={styles.cityList} nestedScrollEnabled>
          {list.map((city) => (
            <Pressable
              key={city.id}
              onPress={() => onPick(city)}
              style={({ pressed }) => [styles.cityRow, { borderColor: c.border, backgroundColor: pressed ? c.surface2 : 'transparent' }]}>
              <View style={styles.flex}>
                <AppText variant="label">{city.name}</AppText>
                <AppText variant="caption" color="muted">
                  {city.state}
                </AppText>
              </View>
              <AppText variant="caption" color="muted">
                {city.venueCount} venue{city.venueCount === 1 ? '' : 's'}
              </AppText>
              {current?.id === city.id ? <Icon android="check" ios="checkmark" size={18} color="primary" /> : null}
            </Pressable>
          ))}
        </ScrollView>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { paddingVertical: space.lg },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardIcon: { width: 56, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cardPhoto: { width: 56, height: 56 },
  cardMeta: { flexDirection: 'row', gap: space.md, marginTop: 2 },
  price: { alignItems: 'flex-end' },
  pill: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  dateStrip: { gap: space.sm, paddingHorizontal: space.lg },
  dateItem: {
    width: 58,
    alignItems: 'center',
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  slot: {
    width: '31.5%',
    minHeight: 64,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    justifyContent: 'center',
    gap: 2,
  },
  cityList: { maxHeight: 360 },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});

// ---------- Photos ----------

/** Horizontal photo strip (venue + ground photos). Renders nothing without photos. */
export function PhotoStrip({ photos }: { photos: string[] }) {
  const c = useColors();
  if (photos.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={photoStyles.strip}>
      {photos.map((uri) => (
        <Image
          key={uri}
          source={uri}
          style={[photoStyles.photo, { backgroundColor: c.surface2 }, photos.length === 1 && photoStyles.single]}
          contentFit="cover"
          transition={200}
          recyclingKey={uri}
        />
      ))}
    </ScrollView>
  );
}

const photoStyles = StyleSheet.create({
  strip: { gap: space.sm, paddingHorizontal: space.lg },
  photo: { width: 280, height: 180, borderRadius: radius.lg },
  single: { width: 340 },
});
