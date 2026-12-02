/**
 * The city whose venues the player is browsing. Remembered on the phone; on
 * first use it's detected from the phone's location (if allowed), else the
 * player picks one.
 */
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState } from 'react';

import { getCurrentCoords, reverseGeocode, type Coords } from '@/features/grounds/location';

import { bookingApi, type City } from './api';

const KEY = 'booking.city';

function readSaved(): City | null {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? (JSON.parse(raw) as City) : null;
  } catch {
    return null;
  }
}

export function useSelectedCity() {
  const [city, setCityState] = useState<City | null>(readSaved);
  const setCity = useCallback((next: City) => {
    Storage.setItemSync(KEY, JSON.stringify(next));
    setCityState(next);
  }, []);
  return { city, setCity };
}

export type Detected = { coords: Coords | null; city: City | null };

/** Phone location → a city from CrickRate's list. Either part may be null. */
export async function detectCity(): Promise<Detected> {
  const coords = await getCurrentCoords().catch(() => null);
  if (!coords) return { coords: null, city: null };
  const place = await reverseGeocode(coords);
  if (!place || place.names.length === 0) return { coords, city: null };
  const city = await bookingApi.resolveCity(place.names, place.region).catch(() => null);
  return { coords, city };
}
