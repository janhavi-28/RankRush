# RankRush architecture

FastAPI serves the static Next.js export and API on one origin. React handles the submission form, branded social artwork, share controls, and navigation. SQLite is the default store; optional PostgreSQL and Supabase code remains available but is not configured for this local build.

| Component | Responsibility |
| --- | --- |
| `frontend/app` | URL-first editor, leaderboard, dashboard, rewards, reports |
| `backend/app.py` | Auth, instant publication, referral ledger, ranking, reviews, moderation |
| `backend/metadata.py` | URL normalization, bounded DNS-pinned HTTPS fetches, metadata and images |
| `backend/storage.py` | SQLite transactions and optional PostgreSQL adapter |
| `database/schema.sql` | Tables, indexes, reports, moderation audit |
| `backend/scoring.py` | Channel names and India week boundary; reference scoring model |

## Publication and migration

The metadata endpoint fetches public HTTPS website details for a signed-in builder. Fields remain editable. Publishing checks website availability, validates submitted JPEG data, and rejects a normalized URL already listed. Publication, link creation, and any referred first-publication award are one database transaction. A draft stays private. Published listings are locked in this build.

On startup, legacy `under_review` rows are moved to `published`, retaining their original fields, owner, revision, and ledger. Missing links are added. The migration is idempotent. Rejected legacy rows remain private and can be edited and published by their owner. The `decisions` table remains for historical records.

## Attribution and ranking

Links use `/p/{id}?ref={code}` with X, LinkedIn, Reddit, WhatsApp, or generic channel codes. The browser records a visit only when the page is visible. A valid code, visitor cookie/account binding, owner exclusion, and bot filter gate points. The ledger prevents repeat awards. Cookies are an approximation of unique people.

Weekly rank sums positive ledger points by product from Monday 00:00 IST. Ties share a rank. The gap to the next higher score and #1 is the number needed to **overtake**, so it includes one point beyond the target score. Spending changes available points, not the ranking or lifetime earnings. Dashboard metrics use recorded opens, visits, and outbound actions.

## Reports

Signed-in nonowners can report a published listing. Reports do not change rank or visibility automatically. Admins can dismiss open reports or hide the product, recording a reason and audit row. A hidden product is excluded from public pages and new awards. Existing ledger rows and listing data remain.

## Production limits

Metadata fetches require HTTPS, pin a validated public DNS address, check each redirect, limit response sizes, and enforce timeouts. This is a local pilot; add rate limits, abuse review, upload inspection, retention rules, migrations, and backups before public deployment. Hosted auth and external social crawler previews remain untested here.
