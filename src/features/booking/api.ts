/**
 * Ground/turf booking: talks to the website's /api/v1 booking endpoints.
 * Money is in paise (₹1 = 100 paise). Dates are India-time "YYYY-MM-DD";
 * times are minutes from that day's midnight (can exceed 1440 for late-night slots).
 */
import { apiGet, apiRequest } from '@/lib/api';

export type City = { id: string; name: string; stateCode: string; state: string; venueCount?: number };

export type VenueCard = {
  id: string;
  name: string;
  area: string;
  city: string;
  cityId: string;
  state: string;
  location: { lat: number; lng: number } | null;
  photo: string | null;
  rating: { avg: number; count: number };
  priceFromPaise: number | null;
  groundTypes: ('turf' | 'ground')[];
  groundCount: number;
  distanceKm: number | null;
};

export type PublicGround = {
  id: string;
  name: string;
  type: 'turf' | 'ground';
  surface: string | null;
  size: string | null;
  description: string | null;
  photos: string[];
  amenities: string[];
  priceFromPaise: number | null;
  openDays: number[];
  hours: { day: string; text: string }[];
  rating: { avg: number; count: number };
};

export type RefundTier = { hoursBefore: number; percent: number };

export type VenueDetail = {
  id: string;
  name: string;
  description: string | null;
  address: { line1: string; line2: string | null; landmark: string | null; pincode: string | null };
  city: string;
  cityId: string;
  state: string;
  location: { lat: number; lng: number } | null;
  photos: string[];
  amenities: string[];
  contactPhone: string;
  upiId: string | null;
  rating: { avg: number; count: number };
  policies: {
    allowPayAtVenue: boolean;
    refundTiers: RefundTier[];
    text: string | null;
    maxAdvanceDays: number;
    convenienceFeePaise: number;
  };
  grounds: PublicGround[];
};

export type SlotStatus = 'free' | 'held' | 'booked' | 'blocked' | 'past';

export type Slot = {
  key: string;
  label: string | null;
  startMin: number;
  endMin: number;
  start: string;
  end: string;
  pricePaise: number;
  status: SlotStatus;
};

export type BookingStatus = 'pending_payment' | 'requested' | 'confirmed' | 'completed' | 'cancelled' | 'rejected' | 'expired';

export type Booking = {
  id: string;
  venue: {
    id: string;
    name: string;
    address: string;
    city: string;
    contactPhone: string;
    upiId: string | null;
    location: { lat: number; lng: number } | null;
  } | null;
  ground: { id: string; name: string; type: 'turf' | 'ground' } | null;
  date: string;
  startMin: number;
  endMin: number;
  start: string;
  end: string;
  sessionLabel: string | null;
  pricePaise: number;
  paymentMode: 'online' | 'at_venue';
  paymentStatus: string;
  status: BookingStatus;
  holdExpiresAt: string | null;
  teamName: string | null;
  note: string | null;
  source: 'app' | 'owner_manual';
  cancelledBy: string | null;
  cancelReason: string | null;
  createdAt: string;
  canCancel: boolean;
  cancellation: { refundPercent: number; policy: RefundTier[] };
  review: Review | null;
  canReview: boolean;
  reviewEditableUntil: string | null;
};

export type Review = {
  id: string;
  author: string;
  rating: number;
  text: string | null;
  ground: string | null;
  createdAt: string;
  edited: boolean;
  ownerReply: { text: string; at: string } | null;
};

export type ReviewPage = { reviews: Review[]; hasMore: boolean; page: number; breakdown?: Record<string, number> };

export type BookingRequest = {
  groundId: string;
  date: string;
  startMin: number;
  endMin: number;
  paymentMode: 'at_venue';
  teamName?: string;
  note?: string;
  phone?: string;
  name?: string;
};

export const bookingApi = {
  cities: (signal?: AbortSignal) => apiGet<{ cities: City[] }>('/api/v1/locations/cities', signal).then((r) => r.cities),

  resolveCity: (names: string[], region: string | null, signal?: AbortSignal) => {
    const qs = new URLSearchParams({ names: names.join(',') });
    if (region) qs.set('region', region);
    return apiGet<{ city: City | null }>(`/api/v1/locations/resolve?${qs}`, signal).then((r) => r.city);
  },

  venues: (
    q: { cityId?: string; near?: { lat: number; lng: number }; type?: 'turf' | 'ground'; page?: number },
    signal?: AbortSignal,
  ) => {
    const qs = new URLSearchParams();
    if (q.cityId) qs.set('city', q.cityId);
    if (q.near) {
      qs.set('lat', String(q.near.lat));
      qs.set('lng', String(q.near.lng));
      qs.set('radiusKm', '25');
    }
    if (q.type) qs.set('type', q.type);
    if (q.page) qs.set('page', String(q.page));
    return apiGet<{ venues: VenueCard[]; hasMore: boolean }>(`/api/v1/venues?${qs}`, signal);
  },

  venue: (id: string, signal?: AbortSignal) =>
    apiGet<{ venue: VenueDetail }>(`/api/v1/venues/${id}`, signal).then((r) => r.venue),

  availability: (groundId: string, date: string, signal?: AbortSignal) =>
    apiGet<{ blocks: Slot[] }>(`/api/v1/grounds/${groundId}/availability?date=${date}`, signal).then((r) => r.blocks),

  request: (body: BookingRequest) =>
    apiRequest<{ booking: Booking }>('/api/v1/bookings', { method: 'POST', body, auth: true }).then((r) => r.booking),

  mine: (scope: 'upcoming' | 'past', signal?: AbortSignal) =>
    apiRequest<{ bookings: Booking[] }>(`/api/v1/bookings?scope=${scope}`, { auth: true, signal }).then((r) => r.bookings),

  booking: (id: string, signal?: AbortSignal) =>
    apiRequest<{ booking: Booking }>(`/api/v1/bookings/${id}`, { auth: true, signal }).then((r) => r.booking),

  review: (id: string, rating: number, text: string) =>
    apiRequest<{ booking: Booking }>(`/api/v1/bookings/${id}/review`, { method: 'POST', body: { rating, text }, auth: true }).then(
      (r) => r.booking,
    ),

  venueReviews: (venueId: string, page: number, signal?: AbortSignal) =>
    apiGet<ReviewPage>(`/api/v1/venues/${venueId}/reviews?page=${page}`, signal),

  cancel: (id: string, reason: string) =>
    apiRequest<{ booking: Booking }>(`/api/v1/bookings/${id}/cancel`, { method: 'POST', body: { reason }, auth: true }).then(
      (r) => r.booking,
    ),
};
