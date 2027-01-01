# RankRush — Summary

## What it is
- Founder-focused referral-ranked product discovery platform.
- Rankings come strictly from verified referrals and engagement (no pay-to-rank).
- Flow: List product -> Share short `/r/<code>` link -> Earn points -> Climb leaderboard -> Unlock rewards.

## Free Plan
- Up to 2 active published products.
- Dashboard shows points (available/lifetime + recent activity) and product rows with **Delete** and **Upgrade ($29/mo)** (no View / graphs).
- Compete on Today, Weekly, and All-time leaderboards.
- Short referral links (`/r/<code>`) for X, LinkedIn, Reddit, WhatsApp, and generic sharing.
- Earn and spend points without losing leaderboard rank.
- Watermark stays visible on social preview images; basic preview styling.
- Advanced analytics available via points (50 pts for 48 hours).
- No homepage left/right sponsor rail spots.

## Paid Premium (\$29/month)
- Unlimited active published products.
- Homepage left and right sponsor rails (5 per side, 10 active spots total).
- Clicking any sponsor spot or Dashboard **Upgrade** button opens Razorpay Checkout directly.
- Automatic activation via Razorpay Checkout (no manual approval needed).
- RankRush watermark removed from social preview images by default.
- Full 10-color background and accent palette for social previews, plus custom title and tagline (in Dashboard).
- Full product dashboard with **View** (24h hourly and 7d daily sparklines, unique visitors, link clicks, website clicks, traffic sources) and **Delete**.
- Still referral-only on the leaderboard (does not buy a higher rank).

## Points & Rewards
- 50 pts: Advanced analytics for 48 hours (always free on Paid Premium).
- 100 pts: Card customization for 3 days.
- 250 pts: Featured placement for 2 days (48 hours).

## Features Live
- **Weekly Product Awards:** Automatic badges (**Fastest Climber**, **Most Visits**, **Most Loved**) on product cards.
- **First 10 Users Feedback:** 3 quick questions on each product page for genuine early-user feedback.
- **Badges & Achievements:** Automatic milestone badges in Dashboard (**First Launch**, **First Share**, **Traffic Starter**, **Rising Star**, **Leaderboard Legend**, **Community Helper**) with progress tracking.
- **3-tier ownership verification:** Work email / OTP (sent from `contact@aivatika.com`), website code (`.well-known/rankrush.txt`, HTML `<meta>` tag, or DNS `TXT` record), and hosted subdomain detection (`*.vercel.app`, `*.netlify.app`, etc. — `.txt` and `<meta>` only). Unverified products still publish immediately without the **Verified** badge.
- **Safety:** Major public domains blocked; duplicate URLs rejected early on **Fetch website details** (`409`); inline **Delete -> Confirm / Cancel**; Admin panel (`janhavikolekar33@gmail.com` only).
- **Deferred ideas:** See [RESEARCH.md](RESEARCH.md) for ideas parked until 50+ active products.

## Pending Setup (External)
- Add `SMTP_HOST`, `SMTP_PORT`, and `SMTP_PASSWORD` in Render (`SMTP_USER` / `SMTP_FROM` default to `contact@aivatika.com`), and configure Custom SMTP in Supabase Auth to remove the hourly email rate limit.
- Rotate `RAZORPAY_KEY_SECRET` before switching from test mode to live payments.
- Confirm Supabase **Redirect URLs** includes `https://rankrush-et49.onrender.com/**`.
