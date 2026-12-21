# RankRush verification

The updated Python suite runs against temporary SQLite databases. It covers instant publication, draft transition, URL duplicate prevention, legacy pending migration and idempotence, link creation, referral scoring, ties and rank gaps, signup and first-publication bonuses, reviews, reward redemption, suspicious-product reports, admin moderation, and metadata fetch restrictions. Existing scoring reference tests remain. Run:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
```

The frontend build is checked with `npm.cmd ci` and `npm.cmd run build` in `frontend/`. Browser checks use desktop and 390 px mobile viewports, watch for page errors and horizontal overflow, and exercise the local sign-in, publish, share, dashboard, report, and reward flow.

Local mode simulates email delivery. Social network previews need a public address and network crawler checks. A cookie approximates a unique visitor; multiple devices and cleared cookies can defeat it. Metadata fetches can fail on sites requiring JavaScript or blocking automated requests; the user can enter details manually if the website availability check passes. No live Supabase or PostgreSQL service was used for this change.
