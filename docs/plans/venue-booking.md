# Ground/Turf Booking: v1 Plan (final)

Status: **finalized 2026-11-26, not started.** Spans two repos: the website
(`crickrate`, Next.js + MongoDB) and this app.

## Scope
Players book turfs and full grounds from listed venues in the app. Venue owners
manage everything on the website. **No payments in the app.** Players and owners
settle directly (UPI, cash, advance), and the owner marks payment status by hand.

## Roles
| Who | Where | Login |
|---|---|---|
| Player | Mobile app | Existing Firebase phone/Google sign-in (`AppUser`) |
| Venue owner | Website `/venue-owners` | Email + password issued by admin (`User`, role `venue_owner`) |
| Admin | Website `/admin` | Existing admin login (`User`, role `admin`) |

Route protection is by role: owners can never reach `/admin`, and every owner
query is limited to that owner's own venues.

## Owner onboarding
1. Public form `/venue-owners/apply`: business name, owner name, phone, email,
   city, approx. number of grounds, optional photos. Saved as a `pending`
   `VenueApplication`. The app has a "List your ground" link to this form.
2. Admin reviews at `/admin/venue-applications`: approve or reject, with notes.
3. Approving creates the `User` (`venue_owner`) and its `Venue`, generates a
   temporary password, and emails the login details plus a link to
   `/venue-owners/login` via **Resend**. Until Resend is configured, the admin
   page shows the temporary password once so it can be shared by hand.
4. The owner must change the password on first login (`mustChangePassword`).
   Forgot-password sends an emailed reset link.
5. An approved owner can add **grounds** to an existing venue instantly. A
   **new venue** (new address) goes to admin review (`pending` → `active`).

## Venues and grounds
- **Venue:** the place (name, address, city, lat/lng, photos, amenities,
  contact phone, optional UPI ID, status `pending | active | suspended`).
- **Ground:** a bookable unit inside a venue (e.g. "Turf A", "Main Ground"):
  `type: turf | ground`, surface, its own schedule and prices.

### Booking modes
| | Turf | Full ground |
|---|---|---|
| Unit | Hourly slots (60/90/120 min) | Named sessions (Morning, Afternoon, Evening, Full Day) |
| Pricing | Per slot, peak/off-peak | Per session |

Both modes use one engine: per weekday, a list of time blocks
`{label?, startMin, endMin, price}`. For turfs, the blocks are generated from
opening hours and slot length. For grounds, the owner defines the sessions.
Sessions may overlap (Full Day overlaps the others), so availability and
booking checks use **time-range overlap**, not matching start times.

## Booking flow
```
REQUESTED (held 2h) ──owner confirms──▶ CONFIRMED
     │ owner rejects ─▶ REJECTED
     │ 2h, no action ─▶ EXPIRED
     └ either side   ─▶ CANCELLED   (also allowed from CONFIRMED)
```
- Payment happens outside the app. The owner sets `paymentStatus:
  unpaid | advance | paid`, plus an optional amount/note.
- The venue page shows phone, WhatsApp and the UPI ID (copy button), with the
  notice: *"Payments are handled directly with the venue. CrickRate is not
  responsible for payments."*
- The booking screen tells players: *"Your name and phone will be shared with
  the venue."*

### Rules (v1 defaults)
| Rule | Value |
|---|---|
| Hold before auto-expiry | 2 hours |
| Free player cancellation | Until 24h before start; after that, contact the owner. Refunds follow the owner's policy (shown as text). |
| Owner cancellation | Any time, with a reason (shown to player) |
| Advance booking window | 30 days |
| Max pending requests per player | 3 |
| Timezone | IST. Dates stored as `YYYY-MM-DD` + minutes from midnight. |

### What owners see per booking
Player name, phone (call/WhatsApp), team name, note, number of matches the
player has played on CrickRate, and the player's past bookings at this venue.
Owners see players only through bookings on their own grounds.

### Notifications (v1)
- Owner: an email for each new request (Resend), plus a pending-count badge in the portal.
- Player: status in "My bookings" in the app (refreshed on screen focus and
  pull-to-refresh). WhatsApp deep link with a pre-filled message. App push comes later.

## Data model (MongoDB, website)
- `VenueApplication`: applicant fields, status, reviewNotes, reviewedBy, reviewedAt
- `User` (existing): role enum → `admin | venue_owner`; add `phone`, `mustChangePassword`
- `Venue`: ownerId → User, details, status
- `Ground`: venueId, name, type, surface, `schedule` (weekday → blocks), active
- `Blackout`: groundId, date, startMin, endMin, reason
- `Booking`: groundId, venueId, appUserId → AppUser, date, startMin, endMin,
  sessionLabel, price (snapshot), status, paymentStatus, paymentNote, teamName,
  note, holdExpiresAt, cancelledBy, cancelReason, timestamps
- `PasswordResetToken`: userId, tokenHash, expiresAt

**Preventing double booking:** create the booking inside a MongoDB transaction
that (1) upserts/bumps a per-`(groundId, date)` lock document and (2) re-checks
for overlap against `requested | confirmed` bookings (with holds not yet
expired) and blackouts. Two simultaneous requests for the same ground and date
conflict on the lock document, and the second one is retried or rejected.
Expired holds are treated as free when slots are read, and a daily job marks
them `EXPIRED`.

## API (website)
**App** (`/api/v1`, Firebase ID token)
- `GET /venues?city=&type=&near=`, `GET /venues/:id`
- `GET /grounds/:id/availability?date=`
- `POST /bookings`, `GET /bookings/mine`, `POST /bookings/:id/cancel`

**Owner portal** (NextAuth session, role `venue_owner`)
- Venues: create (→ pending), edit
- Grounds: create, edit, schedule
- Blackouts: create, delete
- Bookings: list by ground/date; confirm, reject, cancel, set payment

**Admin**: applications list/approve/reject; venues approve/suspend

## Screens
**Website**
- `/venue-owners` (landing + Apply), `/venue-owners/apply`, `/venue-owners/login`
- Owner dashboard: pending requests, today, upcoming
- My venues → venue → grounds → schedule editor (turf slots / ground sessions)
- Per-ground day/calendar view, booking detail (confirm/reject/payment/cancel)
- `/admin/venue-applications`, `/admin/venues`

**App** (routes in `src/app/venues/`, `src/app/bookings/`; code in `src/features/booking/`)
- Home card "Book a ground"; Profile link "My bookings"; "List your ground" → website
- Venues list (city, nearest via `features/grounds/location.ts`, turf/ground filter)
- Venue page → ground → date strip → slot/session grid (free / held / booked) → request sheet
- My bookings (upcoming/past, status, call/WhatsApp, cancel)
- Confirmed booking → "Start match here" (match setup with the ground filled in)

## Build order
1. **Website backend:** models, roles, availability engine (overlap + transaction), app booking APIs
2. **Owner onboarding:** apply form, admin review, account creation, Resend + manual fallback, first-login password change, reset
3. **Owner portal:** venues/grounds, schedule editor, bookings, confirm/reject/payment, blackouts, booking email
4. **App:** browse, venue page, availability grid, request, My bookings
5. **Polish:** photos (Firebase Storage), WhatsApp templates, "Start match here", hold-expiry job
6. **Later:** payment gateway, push, reviews, recurring bookings, owner earnings reports, link local grounds ↔ venues

## Prerequisites
- Resend account with crickrate.com verified, plus `RESEND_API_KEY` and sender address in website env
- Website deployed so owners and testers can reach it (GitHub push 403 must be resolved)
- MongoDB running as a replica set (Atlas is by default), which transactions need
- Website branch `feat/venue-booking`; commit pending app tournament work before starting
