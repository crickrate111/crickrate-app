import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, EmptyState, Icon } from '@/components/ui';
import type { City } from '@/features/booking/api';
import { detectCity, useSelectedCity } from '@/features/booking/city';
import { useVenues } from '@/features/booking/hooks';
import { CityPickerSheet, VenueCardView } from '@/features/booking/ui';
import type { Coords } from '@/features/grounds/location';
import { usePullRefresh } from '@/lib/use-pull-refresh';
import { radius, space, useColors } from '@/theme';

type TypeFilter = 'all' | 'turf' | 'ground';

export default function VenuesScreen() {
  const c = useColors();
  const { city, setCity } = useSelectedCity();
  const [coords, setCoords] = useState<Coords | null>(null);
  const [nearMe, setNearMe] = useState(false);
  const [type, setType] = useState<TypeFilter>('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateNote, setLocateNote] = useState<string | null>(null);

  const venues = useVenues({
    cityId: nearMe ? undefined : city?.id,
    near: nearMe && coords ? coords : undefined,
    type: type === 'all' ? undefined : type,
  });
  const { refreshing, onRefresh } = usePullRefresh(venues.refetch);

  async function locate(opts: { thenNearMe?: boolean; fromPicker?: boolean } = {}) {
    setLocating(true);
    setLocateNote(null);
    const found = await detectCity();
    setLocating(false);
    if (found.coords) setCoords(found.coords);
    if (found.city) {
      setCity(found.city);
      if (opts.fromPicker) setPickerOpen(false);
    } else if (!found.coords) {
      setLocateNote('Location is off or not allowed. Pick your city instead.');
      setPickerOpen(true);
    } else if (!opts.thenNearMe) {
      setLocateNote('We couldn’t match your location to a city. Pick one below.');
      setPickerOpen(true);
    }
    if (opts.thenNearMe && found.coords) setNearMe(true);
  }

  // First visit: work out the city from the phone's location.
  const triedDetect = useRef(false);
  useEffect(() => {
    if (city || triedDetect.current) return;
    triedDetect.current = true;
    locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city]);

  function pickCity(next: City) {
    setCity(next);
    setNearMe(false);
    setPickerOpen(false);
  }

  function toggleNearMe() {
    if (nearMe) return setNearMe(false);
    if (coords) return setNearMe(true);
    locate({ thenNearMe: true });
  }

  const list = venues.data?.venues ?? [];
  const placeLabel = nearMe ? 'Near you' : (city?.name ?? 'Choose city');

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <Stack.Screen
        options={{
          title: 'Book a ground',
          headerRight: () => (
            <Pressable onPress={() => router.push('/bookings')} hitSlop={12}>
              <AppText variant="label" style={{ color: '#ffffff' }}>
                My bookings
              </AppText>
            </Pressable>
          ),
        }}
      />

      <View style={styles.filters}>
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={({ pressed }) => [styles.cityButton, { borderColor: c.border, backgroundColor: pressed ? c.surface2 : c.surface }]}>
          <Icon android="location_on" ios="mappin.and.ellipse" size={18} color="primary" />
          <AppText variant="label" numberOfLines={1} style={styles.flex}>
            {placeLabel}
          </AppText>
          <AppText variant="caption" color="primary">
            Change
          </AppText>
        </Pressable>
        <View style={styles.chips}>
          <Chip label="Near me" selected={nearMe} onPress={toggleNearMe} />
          <Chip label="All" selected={type === 'all'} onPress={() => setType('all')} />
          <Chip label="Turfs" selected={type === 'turf'} onPress={() => setType('turf')} />
          <Chip label="Grounds" selected={type === 'ground'} onPress={() => setType('ground')} />
        </View>
        {locateNote ? (
          <AppText variant="caption" color="muted">
            {locateNote}
          </AppText>
        ) : null}
      </View>

      {!city && !nearMe ? (
        locating ? (
          <View style={styles.center}>
            <ActivityIndicator color={c.primary} />
            <AppText color="muted">Finding venues near you…</AppText>
          </View>
        ) : (
          <EmptyState
            android="location_on"
            ios="mappin.and.ellipse"
            title="Where do you play?"
            message="Pick your city to see turfs and grounds you can book."
            action={<Button title="Choose city" onPress={() => setPickerOpen(true)} />}
          />
        )
      ) : venues.isPending ? (
        <ActivityIndicator color={c.primary} style={styles.loader} />
      ) : venues.isError ? (
        <EmptyState
          android="wifi_off"
          ios="wifi.slash"
          title="Couldn’t load venues"
          message={venues.error.message}
          action={<Button title="Try again" variant="secondary" onPress={() => venues.refetch()} />}
        />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(v) => v.id}
          renderItem={({ item }) => <VenueCardView venue={item} />}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: space.md }} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.primary]} tintColor={c.primary} />}
          ListEmptyComponent={
            <EmptyState
              android="stadium"
              ios="sportscourt"
              title={nearMe ? 'No venues within 25 km' : `No venues in ${city?.name} yet`}
              message="We’re adding turfs and grounds every week. Try another city, or tell your local turf to list on CrickRate."
              action={<Button title="Change city" variant="secondary" onPress={() => setPickerOpen(true)} />}
            />
          }
        />
      )}

      <CityPickerSheet
        visible={pickerOpen}
        current={city}
        onPick={pickCity}
        onClose={() => setPickerOpen(false)}
        onUseLocation={() => locate({ fromPicker: true })}
        locating={locating}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  filters: { padding: space.lg, paddingBottom: space.sm, gap: space.md },
  cityButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  list: { padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl, flexGrow: 1 },
  loader: { paddingVertical: space.xxl },
  center: { alignItems: 'center', gap: space.md, paddingVertical: space.xxl },
});
