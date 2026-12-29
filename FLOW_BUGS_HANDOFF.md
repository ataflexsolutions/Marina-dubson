# Marina Dubson — Flowchart Bug Handoff

**Purpose:** Fix gaps so the product matches the client / admin / reporter flowcharts.  
**Do not redesign UI.** Prefer minimal API + status-machine fixes.  
**Repo:** `/Volumes/AtAflex Solutions/Website/Maria-Dubson`

---

## Flowcharts (source of truth)

1. **Client:** Submit request → Get confirmation → Share case info → Attend → Receive transcript → Pay invoice → Next via portal  
2. **Overall:** New (website/phone/email) vs Existing (portal) → Marina reviews → Take herself OR forward to reporters → Cover → Produce → Deliver → Bill → Next via portal  
3. **Reporter:** Sign in → Browse open jobs → Accept → Connect with client → Cover → Produce → Deliver & get paid  
4. **Admin:** Receive (form/phone/email/portal) → Review → Take / post to market → Monitor → Invoice client + pay reporter → Onboard to portal  
5. **Handoff:** Post job → Reporter selects → Marina confirms (shares client details) → Cover/produce → Upload transcript → Bill client → Pay reporter  

---

## Priority 1 — Blockers (fix first)

### B1. Reporter accept / decline returns 403
- **Flow:** Reporter → Select job / decline back to board  
- **Bug:** `app/reporter/portal/page.tsx` PATCHes `/api/bookings/[id]` with `bookingStatus` / `reporterId`, but `app/api/bookings/[id]/route.ts` only allows **admin** or **client owner** (`contact.email === payload.email`). Reporters are forbidden; status fields are admin-only.  
- **Fix:** Allow assigned reporter (or marketplace claim flow) to accept/decline via a dedicated endpoint or extend PATCH with reporter-scoped rules (accept → ACCEPTED/ASSIGNED per status design; decline → clear `reporterId`, reopen marketplace).

### B2. ASSIGNED breaks client confirmation
- **Flow:** Client → Get confirmation  
- **Bug:** Assign/claim paths set `ASSIGNED` (`app/api/bookings/assign/route.ts`, `app/api/market/bids/route.ts`). Confirm API requires `ACCEPTED` (`app/api/confirmations/route.ts`). Client portal only shows confirm when `ACCEPTED`.  
- **Fix:** Unify status machine: either assign → `ACCEPTED`, or allow confirm from `ASSIGNED`, and update client UI accordingly.

### B3. Jobs board hides ASSIGNED jobs
- **Flow:** Marina → Monitor the job  
- **Bug:** `app/admin/jobs/page.tsx` sectors = SUBMITTED/PENDING | ACCEPTED/CONFIRMED | COMPLETED — no `ASSIGNED`.  
- **Fix:** Add ASSIGNED to “Confirmed / Active” (or its own sector) after B2 status decision.

### B4. Transcripts invisible to client after upload
- **Flow:** Receive transcript / Reporter deliver  
- **Bug:** `POST /api/documents` stores `contactId: contactId || null`. Reporter upload often omits `contactId`. Client `GET` filters by user’s `contactId` (plus RATE_SHEET). Transcripts keyed only by `bookingId` disappear for the client.  
- **Evidence:** `app/api/documents/route.ts`, `app/reporter/portal/page.tsx` upload.  
- **Fix:** On transcript upload, resolve `contactId` from booking; client GET should also return docs for bookings owned by that contact.

### B5. Website inquiry does not become a booking
- **Flow:** New client → website → Marina reviews → take / forward  
- **Bug:** Contact form → `/api/contact-inquiries` only. Admin inquiries are READ/RESPONDED/ARCHIVED with no “Create booking / Take job / Post to market”.  
- **Evidence:** `app/contact/page.tsx`, `app/admin/inquiries/page.tsx`, `app/api/contact-inquiries/[id]/route.ts`.  
- **Fix:** Admin action: convert inquiry → booking (and optional marketplace flag).

---

## Priority 2 — Incomplete vs flowcharts

### I1. No structured case info (names, terms, exhibits)
- Booking only has free-text `specialRequirements`.  
- **Files:** `prisma/schema.prisma` Booking; `app/client/bookings/new/page.tsx`.  
- **Fix:** Add fields or a case-info document type + client upload UI.

### I2. No rough → certified transcript lifecycle
- Document category enum has single `TRANSCRIPT`.  
- **Fix:** Categories or status: ROUGH_DRAFT / CERTIFIED; notify client on certify.

### I3. Realtime is billing-only
- `hasRealtime` flag exists; no attend/stream UI or session API.  
- **Fix:** Either implement minimal “realtime details” share, or document as out-of-scope billing flag.

### I4. Reporter upload page is a stub
- `app/reporter/upload/page.tsx` uses fake assignments + `simulateUpload`.  
- **Fix:** Wire to real bookings + `/api/documents` (same as portal upload), or remove page and route to portal.

### I5. “Get paid” not linked to delivery
- Upload creates Document only; `ReporterInvoice` is separate admin create (`app/api/admin/reporter-invoices/route.ts`).  
- **Fix:** Optional: after certified upload → draft reporter invoice or admin prompt.

### I6. No direct client ↔ reporter messaging
- `app/api/messages/route.ts` defaults CLIENT/REPORTER → admin; claim chat is admin↔reporter.  
- **Fix:** After Marina confirms assignment, allow booking-scoped client↔reporter thread (or keep admin-mediated and update flowchart expectation).

### I7. No post-job portal onboard
- Admin can create clients manually; no invite from inquiry/completed booking.  
- **Fix:** Invite email + account create from inquiry or completed job.

### I8. Phone / email intake missing
- No intake log → booking from phone/email. Calendar create is standalone.  
- **Fix:** Manual “log request” → same booking create path as inquiry conversion.

---

## Priority 3 — Logic / security

### S1. Payment webhooks force bookingStatus CONFIRMED
- Can overwrite COMPLETED after late payment.  
- **Files:** `app/api/webhooks/stripe/route.ts`, `app/api/webhooks/paypal/route.ts`.  
- **Fix:** Only advance status if current is before CONFIRMED; never downgrade COMPLETED.

### S2. Market leaks client details before Marina confirms
- `app/api/market/route.ts` returns contact; pending claims include full contact.  
- **Fix:** Hide PII until assignment confirmed by admin; show date/place/type only on open board.

### S3. GET /api/bookings/[id] — no ownership check
- Any authenticated user can read any booking + contact.  
- **Fix:** Restrict to admin, owning client, or assigned reporter.

### S4. POST /api/invoices/[id]/payment-link — no auth
- Knowing invoice id generates Stripe checkout.  
- **Fix:** Require auth + ownership/admin.

### S5. POST /api/documents — no booking ownership check
- Any authed user can attach to any bookingId.  
- **Fix:** Admin / booking client / assigned reporter only.

### S6. Cancel blocked for ASSIGNED
- `app/api/bookings/cancel/route.ts` allows SUBMITTED|ACCEPTED|CONFIRMED only.  
- **Fix:** Include ASSIGNED (or map ASSIGNED away in B2).

### S7. Unassign sets ACCEPTED + reporterId null
- `app/admin/bookings/page.tsx` `handleUnassignReporter` — not a clean “back to market” state.  
- **Fix:** Set SUBMITTED + `isMarketplace: true` (or dedicated OPEN status).

### S8. JobClaim status comment vs code
- Schema comment mentions PENDING/ASSIGNED/DECLINED; code uses ACCEPTED. Align schema comments + enums.

### S9. Dead Bid model
- Marketplace uses `JobClaim`; `Bid` mostly unused. Clean up or document as deprecated.

---

## Suggested status machine (align all portals)

| Status | Meaning |
|--------|---------|
| SUBMITTED / PENDING | Intake / open for assignment |
| ASSIGNED *or* ACCEPTED | Reporter chosen (pick **one** name and use everywhere) |
| CONFIRMED | Client confirmed details |
| COMPLETED | Transcript delivered / job done |
| (invoice PAID) | Billing state on Invoice, not a booking rewind |

After choosing ASSIGNED vs ACCEPTED, update: assign API, market bids, confirmations, client portal, admin jobs sectors, cancel, unassign.

---

## Suggested fix order for Claude

1. B2 + status unification  
2. B1 reporter accept/decline  
3. B3 jobs board sectors  
4. B4 transcript visibility  
5. S1 webhook status  
6. S3–S5 auth holes  
7. B5 inquiry → booking  
8. I4 stub upload page  
9. S2 market PII  
10. Remaining I* features as product decides  

---

## Out of scope unless asked

- Full realtime streaming product  
- Visual redesign  
- Git push / Coolify deploy  

---

## Quick verification checklist (after fixes)

- [ ] Existing client books in portal → admin sees job  
- [ ] Admin takes job herself OR posts to market  
- [ ] Reporter sees open job → accepts → no 403  
- [ ] Marina confirms → client can confirm (status aligned)  
- [ ] ASSIGNED/ACCEPTED job visible on admin jobs board  
- [ ] Reporter uploads transcript → client sees it  
- [ ] Invoice pay does not reset COMPLETED → CONFIRMED  
- [ ] Inquiry can be converted to booking  
- [ ] Market open list does not show full client PII before confirm  
