import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/auth-provider';

import { bookingApi, type BookingRequest } from './api';

export const bookingKeys = {
  cities: ['booking', 'cities'] as const,
  venues: (q: object) => ['booking', 'venues', q] as const,
  venue: (id: string) => ['booking', 'venue', id] as const,
  slots: (groundId: string, date: string) => ['booking', 'slots', groundId, date] as const,
  mine: (uid: string | undefined, scope: string) => ['booking', 'mine', uid, scope] as const,
  one: (uid: string | undefined, id: string) => ['booking', 'one', uid, id] as const,
};

export function useCities() {
  return useQuery({
    queryKey: bookingKeys.cities,
    queryFn: ({ signal }) => bookingApi.cities(signal),
    staleTime: 30 * 60_000,
  });
}

export function useVenues(q: { cityId?: string; near?: { lat: number; lng: number }; type?: 'turf' | 'ground' }) {
  return useQuery({
    queryKey: bookingKeys.venues(q),
    queryFn: ({ signal }) => bookingApi.venues(q, signal),
    enabled: !!q.cityId || !!q.near,
    placeholderData: keepPreviousData,
    staleTime: 2 * 60_000,
  });
}

export function useVenue(id: string) {
  return useQuery({
    queryKey: bookingKeys.venue(id),
    queryFn: ({ signal }) => bookingApi.venue(id, signal),
    staleTime: 5 * 60_000,
  });
}

/** Slots change as people book, so refetch often and whenever the screen regains focus. */
export function useSlots(groundId: string | undefined, date: string) {
  return useQuery({
    queryKey: bookingKeys.slots(groundId ?? '', date),
    queryFn: ({ signal }) => bookingApi.availability(groundId!, date, signal),
    enabled: !!groundId,
    staleTime: 15_000,
    refetchInterval: 60_000,
  });
}

export function useMyBookings(scope: 'upcoming' | 'past') {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid;
  return useQuery({
    queryKey: bookingKeys.mine(uid, scope),
    queryFn: ({ signal }) => bookingApi.mine(scope, signal),
    enabled: !!uid,
    staleTime: 30_000,
    // A pending request changes when the venue responds.
    refetchInterval: scope === 'upcoming' ? 60_000 : false,
  });
}

export function useBooking(id: string) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid;
  return useQuery({
    queryKey: bookingKeys.one(uid, id),
    queryFn: ({ signal }) => bookingApi.booking(id, signal),
    enabled: !!uid && !!id,
    refetchInterval: (query) => (query.state.data?.status === 'requested' ? 30_000 : false),
  });
}

export function useRequestBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BookingRequest) => bookingApi.request(body),
    onSettled: (_data, _err, body) => {
      // On success the slot is now held; on a clash someone else took it. Either way, refresh.
      qc.invalidateQueries({ queryKey: bookingKeys.slots(body.groundId, body.date) });
      qc.invalidateQueries({ queryKey: ['booking', 'mine'] });
    },
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => bookingApi.cancel(id, reason),
    onSuccess: (booking) => {
      qc.invalidateQueries({ queryKey: ['booking', 'mine'] });
      qc.invalidateQueries({ queryKey: ['booking', 'one'] });
      if (booking.ground) qc.invalidateQueries({ queryKey: bookingKeys.slots(booking.ground.id, booking.date) });
    },
  });
}

export function useVenueReviews(venueId: string) {
  return useInfiniteQuery({
    queryKey: ['booking', 'reviews', venueId],
    queryFn: ({ pageParam, signal }) => bookingApi.venueReviews(venueId, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    staleTime: 5 * 60_000,
  });
}

export function useSubmitReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rating, text }: { id: string; rating: number; text: string }) => bookingApi.review(id, rating, text),
    onSuccess: (booking) => {
      qc.invalidateQueries({ queryKey: ['booking', 'mine'] });
      qc.invalidateQueries({ queryKey: ['booking', 'one'] });
      if (booking.venue) {
        qc.invalidateQueries({ queryKey: ['booking', 'reviews', booking.venue.id] });
        qc.invalidateQueries({ queryKey: bookingKeys.venue(booking.venue.id) });
      }
    },
  });
}
