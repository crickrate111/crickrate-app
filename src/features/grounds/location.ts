/**
 * Optional GPS for suggesting the ground you're at. Everything works without it.
 * The native module is checked first so an app binary built before expo-location was added
 * (an older dev build) simply hides the option instead of crashing.
 */
import { requireOptionalNativeModule } from 'expo';

type LocationModule = typeof import('expo-location');

export const locationAvailable = requireOptionalNativeModule('ExpoLocation') != null;

function location(): LocationModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-location');
}

export type Coords = { lat: number; lng: number };

/** Asks for permission if needed. Resolves null if denied or unavailable. */
export async function getCurrentCoords(): Promise<Coords | null> {
  if (!locationAvailable) return null;
  const Location = location();
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return null;
  const pos =
    (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 500 })) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

/** Distance in km between two points (haversine). */
export function distanceKm(a: Coords, b: Coords): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m away` : `${km.toFixed(km < 10 ? 1 : 0)} km away`;
}

/** Place names for a point, most specific first (city, district…), plus the state. Null if unavailable. */
export async function reverseGeocode(coords: Coords): Promise<{ names: string[]; region: string | null } | null> {
  if (!locationAvailable) return null;
  try {
    const [place] = await location().reverseGeocodeAsync({ latitude: coords.lat, longitude: coords.lng });
    if (!place) return null;
    const names = [place.city, place.district, place.subregion].filter((n): n is string => !!n);
    return { names: [...new Set(names)], region: place.region ?? null };
  } catch {
    return null;
  }
}
