# Ground/Turf Booking: Plan v2 (final)

Status: **finalized 2026-11-28, not started.** v2 supersedes v1. It adds Razorpay,
refunds, receipts, complaints, reviews, location, and an optional registration fee.
Spans two repos: the website (`crickrate`, Next.js + MongoDB) and this app.

## 1. Summary of decisions
| Topic | Decision |
|---|---|
| Owner onboarding | Website form → admin review → approve → credentials + login link emailed (Resend) |
| Owner portal | Website `/venue-owners` (NextAuth, role `venue_owner`) |
| Bookable units | Turfs (hourly slots) and full grounds (sessions, incl. Full Day) |
| Payment gateway | **Razorpay**. Money is collected into **CrickRate's account**, and CrickRate pays venues out |
| Online payment | **Paid = auto-confirmed**. Slot held 10 min during checkout |
| Pay at venue | Allowed per venue. Booking stays `requested` until the owner confirms (2h hold) |
| Offline payments | Owner records cash/UPI/bank payments manually. A receipt is emailed either way |
| Platform fee | Commission % and convenience fee are built in, **default 0%**, set per venue by admin |
| Registration fee | Built in, **disabled** (fee = 0). Admin can turn it on any time |
| Refunds | Tiered and owner-configurable. Default 100% >24h, 50% 6–24h, 0% <6h. Owner/admin cancellation = 100% |
| New venue by existing owner | Needs admin review. New grounds in an active venue go live instantly |
| Complaints | Player raises one in the app, optionally linked to a booking. Visible to player, venue and CrickRate |
| Reviews | After a completed booking. Ratings shown on listings |
| Location | State → City from a fixed list, plus a map pin. App defaults to the device's city (see §9) |

## 2. Roles
| Who | Where | Login |
|---|---|---|
| Player | Mobile app | Firebase phone/Google (`AppUser`) |
| Venue owner | Website `/venue-owners` | Email + password issued on approval (`User`, role `venue_owner`) |
| Admin | Website `/admin` | Existing admin login (`User`, role `admin`) |

Access is by role: owners can't reach `/admin`, and every owner query is limited
to their own venues.

## 3. Owner journey
1. **Apply** at `/venue-owners/apply`: business name, owner name, phone, email,
   state/city, address, number of grounds, photos, and payout bank details (account
   name, number, IFSC, optional GSTIN/PAN). Saved as a `pending` `VenueApplication`.
2. **Admin review** at `/admin/venue-applications`: approve or reject, with notes.
3. **Approve:** this creates the `User` + `Venue`, generates a temporary password,
   and emails the login details and link via Resend (until Resend is configured,
   the password is shown once for sharing by hand).
   - *Registration fee (if enabled):* the owner is emailed a Razorpay payment link
     instead. The account activates when the `payment_link.paid` webhook arrives.
4. **First login** forces a password change. Forgot-password uses an email link.
5. **Grounds:** add/edit grounds (name, type, surface, photos, amenities).
6. **Slots and prices:**
   - Turf: opening hours per weekday, slot length (60/90/120), price per slot,
     peak/off-peak bands.
   - Ground: named sessions per weekday (start, end, price), including Full Day.
   - Venue settings: allow pay-at-venue (yes/no), refund tiers, cancellation policy text.
7. **List / unlist** a ground. Unlisting hides it from search. Existing bookings stay.
   Blackout dates/times are available for maintenance or the owner's own events.
8. **View bookings:** dashboard (pending, today, upcoming) and a calendar per ground.
   For each booking: player name, phone (call/WhatsApp), team, note, payment
   history, matches played on CrickRate, and past bookings at this venue.
9. **Confirm / reject / cancel** bookings. Cancelling a paid booking triggers a full refund.
10. **Manual booking** for phone/walk-in customers: pick a slot and enter customer
    name, phone and optional email. If the phone matches an `AppUser`, the booking
    shows in their app. Payment can be recorded straight away or later.
11. **Record payments:** online payments update automatically. For offline ones,
    the owner adds a payment entry (cash / UPI direct / bank / other, amount,
    reference). Every payment generates a receipt, emailed to the customer.
12. **Refunds:** online payments are refunded through the Razorpay API. Offline
    payments are recorded as refunded by the owner, with method and reference.
13. **Earnings and payouts:** collected, platform fee, refunds, net payable, and
    payout history with UTR.
14. **Complaints:** see and reply to complaints about their venue.
15. **Reviews:** see reviews, with one public reply per review.

## 4. Player journey (app)
1. Browse venues by city (auto-detected or picked), "Near me", turf/ground filter,
   date. Each card shows photo, price from, distance, ★ rating and review count.
2. Venue page: photos, amenities, address + "Directions" (opens Maps), policies,
   reviews → choose ground → date strip → slot/session grid (free / held / booked).
3. Book: enter team name and note, choose **Pay online** or **Pay at venue** (if
   allowed). An email is required for receipts; it's asked once and saved to `AppUser`.
   - Pay online → Razorpay checkout → **confirmed** instantly.
   - Pay at venue → **requested**, which the owner confirms or rejects within 2h.
4. My bookings: upcoming/past, status, payment status, receipt (download / email
   again), call/WhatsApp venue, cancel (shows the refund amount before confirming),
   "Start match here".
5. After the booking ends: "Rate this ground" prompt (★1–5 plus optional text).
6. Complaints: Help → Raise complaint → optionally pick a booking → category →
   description and photos → follow the thread and status.

## 5. Booking and payment states
**Booking `status`**
```
pending_payment ─paid (webhook)─▶ confirmed ─end time─▶ completed
   │ 10 min, unpaid ─▶ expired
requested ─owner confirms─▶ confirmed
   │ owner rejects ─▶ rejected      │ 2h no action ─▶ expired
confirmed ─player/owner/admin─▶ cancelled
```
**`paymentStatus`** (calculated from payment and refund records):
`unpaid | partially_paid | paid | refund_pending | partially_refunded | refunded`

Rules:
- The server creates the Razorpay order. The booking is confirmed **only** by the
  verified webhook (`payment.captured`). The app's success callback is used for
  display only.
- If a payment is captured after the hold expired and the slot has since been
  taken, it is refunded automatically and the player is told.
- Refund amount = the venue's tier for the time remaining before start, applied
  to the amount paid. A convenience fee (if any) is not refunded on player cancellation.
- Owner or admin cancellation always means a 100% refund.

## 6. Money: collection, ledger, payouts
- All online money lands in CrickRate's Razorpay account.
- A **ledger** per venue (`LedgerEntry`): `+booking_payment`, `−platform_fee`,
  `−refund`, `−payout`, `±adjustment`. Venue balance = sum of entries.
- **Payouts (v1, manual):** admin page lists venues with a payable balance.
  Admin pays by bank transfer and records the amount, UTR and date, which creates
  the `−payout` entry. The owner sees it in Earnings. Suggested cycle: weekly.
- Refund after payout: the venue balance goes negative and is recovered from the
  next payout.
- Offline payments are recorded for receipts and reports but **don't** go into
  the payable balance, since the venue already has that money.
- Later: automated payouts via RazorpayX, penny-drop bank verification.

## 7. Receipts
- A PDF receipt is generated for every payment (online or offline) and every
  refund: receipt number, venue name/address (and GSTIN if given), customer,
  booking details, amount, method, reference, and a "Paid via CrickRate" or
  "Recorded by venue" label.
- Emailed via Resend. Downloadable from My bookings and the owner portal.
- Receipt numbers are sequential per financial year (`CR/2026-27/000123`).

## 8. Complaints and reviews
**Complaints**
- Fields: player, optional bookingId, venueId, category (payment / refund /
  ground condition / staff / no-show / other), description, attachments, status
  `open → in_review → resolved | closed`.
- One message thread visible to the player, the venue owner and CrickRate admin.
  Admin can mark it resolved and, if needed, issue a refund or adjustment from it.
- Admin page `/admin/complaints` with filters. Owners see their venue's
  complaints in the portal.

**Reviews**
- Only for `completed` bookings made by an `AppUser` (online or manual bookings
  linked by phone). One review per booking. Editable for 7 days.
- Rating 1–5 plus optional text. The owner can post one public reply. Admin can hide abusive reviews.
- `Ground` and `Venue` store `ratingAvg` and `ratingCount`, updated on each review.
  Listings show ★ plus count, and the venue page shows recent reviews.

## 9. Location (recommendation)
- **Structured, not free text.** Owners pick **State → City** from a fixed list
  (bundled India states + cities JSON on the website), so "Bengaluru" and
  "Bangalore" can't split listings. Then they **drop a map pin** (or tap "use my
  location" on site), which gives `lat/lng`. Address lines stay free text.
- Venue stores `state`, `city`, `citySlug`, and a GeoJSON `location` with a
  `2dsphere` index.
- **In the app:**
  - First open of Book a ground: request location → `expo-location`
    `reverseGeocodeAsync` → match to a supported city → show that city's venues
    sorted by distance.
  - A city chip at the top opens a picker listing **only cities that have active
    venues**, grouped by state, with search. The choice is saved on the device.
  - Location denied or no venues in the detected city → show the picker.
  - "Near me" sorts by distance (`$geoNear`) across cities, within e.g. 25 km.
- Later: locality/area filter inside big cities.

## 10. Data model (MongoDB, website)
- `VenueApplication`: applicant, venue details, bank details (encrypted),
  status, reviewNotes, reviewedBy/At
- `User` (existing): role `admin | venue_owner`, `phone`, `mustChangePassword`, `status`
- `AppUser` (existing): add `email`
- `Venue`: ownerId, name, address, state, city, citySlug, location (GeoJSON),
  photos, amenities, contactPhone, gstin, bankDetails (encrypted), settings
  `{allowPayAtVenue, refundTiers[], policyText, commissionPct, convenienceFee}`,
  status `pending | active | suspended`, ratingAvg, ratingCount
- `Ground`: venueId, name, type `turf | ground`, surface, photos, schedule
  (weekday → blocks `{label?, startMin, endMin, price}`), listed, ratingAvg, ratingCount
- `Blackout`: groundId, date, startMin, endMin, reason
- `Booking`: groundId, venueId, source `app | owner_manual`, appUserId?,
  customer `{name, phone, email}`, date, startMin, endMin, sessionLabel, price
  snapshot, convenienceFee, status, holdExpiresAt, razorpayOrderId, teamName,
  note, cancelledBy, cancelReason, refundTierApplied
- `Payment`: bookingId, method `razorpay | cash | upi_direct | bank | other`,
  amount, razorpayPaymentId?, reference, recordedBy, receiptNo
- `Refund`: paymentId, bookingId, amount, method, razorpayRefundId?, status, receiptNo
- `LedgerEntry`: venueId, type, amount, bookingId?, paymentId?, refundId?, payoutRef
- `Payout`: venueId, amount, utr, paidAt, recordedBy
- `Complaint` + `ComplaintMessage`: as in §8
- `Review`: bookingId (unique), groundId, venueId, appUserId, rating, text,
  ownerReply, hidden
- `PlatformSettings`: registrationFee (0 = off), default commission/convenience fee
- `PasswordResetToken`, `Counter` (receipt numbers)

**Preventing double booking:** create the booking in a MongoDB transaction
that bumps a per-`(groundId, date)` lock document and re-checks for overlap
against active bookings (`pending_payment`/`requested` with an unexpired hold,
plus `confirmed`) and blackouts. Expired holds count as free when slots are
read. A scheduled job expires holds, marks bookings completed and sends review
prompts.

## 11. API (website)
**App** (`/api/v1`, Firebase ID token)
- `GET /locations/cities` (cities with active venues)
- `GET /venues?city=&near=&type=&date=`, `GET /venues/:id`, `GET /venues/:id/reviews`
- `GET /grounds/:id/availability?date=`
- `POST /bookings` (→ Razorpay order or request), `GET /bookings/mine`,
  `GET /bookings/:id`, `POST /bookings/:id/cancel` (returns refund preview and confirms),
  `GET /bookings/:id/receipts/:no`
- `POST /reviews`, `PATCH /reviews/:id`
- `POST /complaints`, `GET /complaints/mine`, `POST /complaints/:id/messages`
- `PATCH /me` (email)

**Webhooks:** `POST /api/webhooks/razorpay`: signature verified, idempotent
(`payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`,
`payment_link.paid`).

**Owner portal** (NextAuth, `venue_owner`): venues, grounds, schedules,
blackouts, list/unlist, bookings (list, manual create, confirm, reject, cancel),
payments (record), refunds (issue/record), earnings/payouts, complaints, review replies.

**Admin:** applications, venues (approve/suspend, fees), payouts, complaints,
reviews (hide), platform settings.

## 12. Screens
**Website**
- `/venue-owners`, `/venue-owners/apply`, `/venue-owners/login`
- Owner: dashboard, venues → grounds → schedule & pricing, calendar, booking
  detail (payments, refunds, receipts), new manual booking, earnings, complaints,
  reviews, settings (policies, refund tiers, bank)
- Admin: venue applications, venues, payouts, complaints, reviews, settings

**App** (`src/app/venues/`, `src/app/bookings/`, `src/app/complaints/`; code in `src/features/booking/`)
- Home card "Book a ground"
- Venue list (city chip, near me, filters)
- Venue page
- Ground slot grid
- Booking sheet
- Razorpay checkout
- My bookings
- Booking detail (receipts, cancel, refund preview)
- Review sheet
- Complaints (list, new, thread)
- "List your ground" (opens the website)

**Razorpay in the app:** native `react-native-razorpay` (needs the dev build,
which already exists; check compatibility with SDK 58 when building).
Fallback: a website-hosted checkout page opened with `expo-web-browser` that
returns through a deep link.

## 13. Build order
1. **Website foundation:** models, roles, location data, availability engine
   (overlap + transaction), app read APIs
2. **Owner onboarding:** apply form, admin review, account creation, Resend, password flows,
   registration-fee path (behind a flag)
3. **Owner portal (core):** venues/grounds, schedules/prices, list/unlist,
   blackouts, bookings view, confirm/reject/cancel, manual bookings
4. **App booking (pay at venue):** browse, location/city, venue page, slot grid,
   request, My bookings. End-to-end usable without Razorpay.
5. **Payments:** Razorpay orders, checkout in the app, webhooks, auto-confirm, offline
   payment recording, ledger, receipts (PDF + email)
6. **Refunds and payouts:** refund tiers, Razorpay refunds, offline refund recording,
   earnings page, admin payouts
7. **Trust:** reviews and ratings, complaints (app + portal + admin)
8. **Polish:** photos, WhatsApp templates, "Start match here", scheduled jobs, emails
9. **Later:** RazorpayX automated payouts, push, recurring bookings, advance/partial
   online payment, locality filter, local ground ↔ venue linking

## 14. Prerequisites and risks
- **Razorpay account** (business KYC), API keys plus webhook secret in website
  env. Use test mode until launch.
- **Compliance:** collecting money on behalf of venues and paying them out is
  regulated in India (RBI payment-aggregator rules). Confirm with Razorpay and a
  CA that this model is allowed on your account, and get advice on GST for receipts and
  commission. Switching to Razorpay Route later stays possible, because the ledger
  already tracks each venue's share.
- **Resend** with crickrate.com verified.
- Encrypt bank details at rest (app-level encryption key in env).
- MongoDB replica set (Atlas) for transactions.
- Website deployed. The GitHub push 403 must be resolved.
- Terms, refund and cancellation policy pages (Razorpay requires them) on the
  website. `/terms` exists; add refund/cancellation pages.
- Website branch `feat/venue-booking`; commit pending app tournament work first.
